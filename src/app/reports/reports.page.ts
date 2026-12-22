import { Component, OnDestroy } from '@angular/core';
import { ToastController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { firstValueFrom, Subscription } from 'rxjs';
import { take } from 'rxjs/operators';

import { AdminService } from '../shared/admin/admin.service';
import { currencyOf, Entity } from '../shared/saas/entity.model';
import { EntityService } from '../shared/saas/entity.service';
import { PlanService } from '../shared/saas/plan.service';
import { ENTITY_PLANS, PlanId } from '../shared/saas/plans';
import { EntityReport, toCsv } from '../shared/saas/report.logic';
import { ReportService, SignedReport } from '../shared/saas/report.service';

/** Rows of detail shown in the free plan (the full list is a Premium feature). */
const FREE_DETAIL_ROWS = 20;

/** Date -> "YYYY-MM-DD". */
function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Web report of an entity: indicators, places, bookings, ratings and raffles in a period,
 * printable / PDF, signed by hand and saved with a verification code.
 * Hosts see their own entity; administrators choose any entity.
 */
@Component({
  selector: 'app-reports',
  templateUrl: './reports.page.html',
  styleUrls: ['./reports.page.scss']
})
export class ReportsPage implements OnDestroy {
  isAdmin = false;
  entities: Entity[] = [];
  entity: Entity | null = null;

  /** Currency of the entity's prices. */
  get currency(): string {
    return currencyOf(this.entity);
  }
  entityPlan: PlanId = 'free';

  preset: 'month' | 'year' | '12m' | 'custom' = 'year';
  from = '';
  to = '';

  report: EntityReport | null = null;
  isLoading = false;
  generatedAt = new Date();

  signerName = '';
  signerRole = '';
  signature = '';
  saving = false;
  savedReport: SignedReport | null = null;
  history: SignedReport[] = [];

  private sub = new Subscription();

  constructor(
    private admin: AdminService,
    private entityService: EntityService,
    private reports: ReportService,
    private plans: PlanService,
    private translate: TranslateService,
    private toastCtrl: ToastController
  ) {
    this.applyPreset('year');
  }

  /** Stops following the user. */
  ngOnDestroy() {
    this.sub.unsubscribe();
  }

  /** Loads the entity (host) or the list (admin). */
  async ionViewWillEnter() {
    this.isAdmin = await firstValueFrom(this.admin.isCurrentUserAdmin$.pipe(take(1)));
    const own = await this.entityService.loadMyEntity();
    if (this.isAdmin) {
      this.entities = await this.entityService.listEntities();
    }
    const first = own || this.entities[0] || null;
    if (first && !this.entity) {
      await this.selectEntity(first.id);
    }
  }

  /** Premium entities see every row. */
  get fullDetail(): boolean {
    return this.isAdmin || ENTITY_PLANS[this.entityPlan].fullReports;
  }

  /** Rows shown (free plan: first 20). */
  get visibleBookings() {
    const rows = this.report ? this.report.bookings : [];
    return this.fullDetail ? rows : rows.slice(0, FREE_DETAIL_ROWS);
  }

  /** Rows hidden by the free plan. */
  get hiddenRows(): number {
    return this.report ? this.report.bookings.length - this.visibleBookings.length : 0;
  }

  /** Largest bar of the chart. */
  maxDistribution(): number {
    return Math.max(1, ...(this.report?.ratingDistribution || [1]));
  }

  /** Admin: chooses the entity. */
  async selectEntity(id: string) {
    this.entity = (await this.entityService.getEntity(id)) || null;
    this.entityPlan = this.entity ? await this.plans.planOf(this.entity.id) : 'free';
    this.savedReport = null;
    await this.generate();
    this.history = this.entity ? await this.reports.listSigned(this.entity.id).catch(() => []) : [];
  }

  /** Sets the dates of a period preset. */
  applyPreset(p: 'month' | 'year' | '12m' | 'custom') {
    this.preset = p;
    const now = new Date();
    if (p === 'month') {
      this.from = isoDay(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)));
      this.to = isoDay(now);
    } else if (p === 'year') {
      this.from = isoDay(new Date(Date.UTC(now.getUTCFullYear(), 0, 1)));
      this.to = isoDay(now);
    } else if (p === '12m') {
      const d = new Date(now);
      d.setUTCFullYear(d.getUTCFullYear() - 1);
      this.from = isoDay(d);
      this.to = isoDay(now);
    }
  }

  /** Changes the period and rebuilds. */
  async onPreset(p: 'month' | 'year' | '12m' | 'custom') {
    this.applyPreset(p);
    if (p !== 'custom') {
      await this.generate();
    }
  }

  /** Builds the report. */
  async generate() {
    if (!this.entity || !this.from || !this.to || this.from > this.to) {
      return;
    }
    this.isLoading = true;
    this.savedReport = null;
    try {
      this.report = await this.reports.build(this.entity.id, this.from, this.to);
      this.generatedAt = new Date();
    } catch {
      this.report = null;
      this.toast('reports.loadError', 'danger');
    } finally {
      this.isLoading = false;
    }
  }

  /** Prints / saves as PDF. */
  print() {
    window.print();
  }

  /** Downloads the bookings as CSV. */
  downloadCsv() {
    if (!this.report || !this.entity) {
      return;
    }
    const blob = new Blob([toCsv(this.visibleBookings)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `stayplus-${this.entity.slug}-${this.from}_${this.to}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /** Report built and signature drawn. */
  get canSign(): boolean {
    return !!this.report && !!this.signature && this.signerName.trim().length >= 3 && !this.saving;
  }

  /** Saves the signed report with its code. */
  async signAndSave() {
    if (!this.canSign || !this.report || !this.entity) {
      return;
    }
    this.saving = true;
    try {
      this.savedReport = await this.reports.saveSigned({
        entityId: this.entity.id,
        entityName: this.entity.name,
        from: this.from,
        to: this.to,
        kpis: this.report.kpis,
        signerName: this.signerName.trim(),
        signerRole: this.signerRole.trim(),
        signature: this.signature
      });
      this.history = [this.savedReport, ...this.history];
      this.toast('reports.signedSaved', 'success');
    } catch {
      this.toast('reports.signError', 'danger');
    } finally {
      this.saving = false;
    }
  }

  /** Shows a saved signed report again (its signature and code), for printing. */
  openSigned(s: SignedReport) {
    this.from = s.from;
    this.to = s.to;
    this.preset = 'custom';
    this.generate().then(() => {
      this.savedReport = s;
    });
  }

  /** Short message at the bottom. */
  private async toast(key: string, color: string) {
    const t = await this.toastCtrl.create({ message: this.translate.instant(key), duration: 2500, color });
    await t.present();
  }
}
