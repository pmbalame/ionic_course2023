import { Component } from '@angular/core';
import { ToastController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';

import { EntityService } from '../../shared/saas/entity.service';
import { PremiumRequest, SaasAdminService } from '../../shared/saas/saas-admin.service';
import { LicenseRow, PlanService } from '../../shared/saas/plan.service';
import { SubscriberKind } from '../../shared/saas/plans';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../auth/auth.service';
import { RTDB_BASE } from '../../shared/config';
import { cleanPayOptions, PayOptions } from '../../shared/payments/pay-options';

/** Requests to move to Premium (clients and entities): approve with an end date, or reject. */
@Component({
  selector: 'app-admin-premium',
  template: `
    <ion-content class="ion-padding">
      <!-- License keys: the customer paid the seller; he types the key in Plans -->
      <h2>{{ 'admin.licTitle' | translate }}</h2>
      <p class="hint">{{ 'admin.licHint' | translate }}</p>
      <div class="lic-form">
        <label>{{ 'admin.licKind' | translate }}
          <select [(ngModel)]="lic.kind" data-pw="lic-kind">
            <option value="client">{{ 'plans.forClients' | translate }}</option>
            <option value="entity">{{ 'plans.forEntities' | translate }}</option>
          </select>
        </label>
        <label>{{ 'admin.licDays' | translate }}
          <select [(ngModel)]="lic.days" data-pw="lic-days">
            <option *ngFor="let d of dayChoices" [ngValue]="d">{{ 'admin.licDaysN' | translate: { n: d, months: d / 30 | number:'1.0-0' } }}</option>
          </select>
        </label>
        <label>{{ 'admin.licCount' | translate }} <input type="number" min="1" max="50" [(ngModel)]="lic.count" /></label>
        <label class="wide">{{ 'admin.licNote' | translate }} <input type="text" maxlength="80" [(ngModel)]="lic.note" /></label>
        <ion-button size="small" (click)="createKeys()" [disabled]="creating" data-pw="lic-create">{{ 'admin.licCreate' | translate }}</ion-button>
      </div>
      <div class="lic-new" *ngIf="newKeys.length" data-pw="lic-new">
        <p>{{ 'admin.licShownOnce' | translate }}</p>
        <code *ngFor="let k of newKeys">{{ k }}</code>
        <ion-button size="small" fill="outline" (click)="copyKeys()">{{ 'admin.licCopy' | translate }}</ion-button>
      </div>
      <table class="lic-list" *ngIf="licenses.length">
        <tr><th>{{ 'admin.licKey' | translate }}</th><th>{{ 'admin.licKind' | translate }}</th><th>{{ 'admin.licDays' | translate }}</th><th>{{ 'admin.licNote' | translate }}</th><th>{{ 'admin.licState' | translate }}</th></tr>
        <tr *ngFor="let l of licenses">
          <td><code>…{{ l.last4 }}</code></td>
          <td>{{ (l.kind === 'entity' ? 'plans.forEntities' : 'plans.forClients') | translate }}</td>
          <td>{{ l.days }}</td>
          <td>{{ l.note }}</td>
          <td>{{ l.usedAt ? (('admin.licUsed' | translate) + ' ' + (l.usedAt | date:'dd/MM/yyyy')) : ('admin.licFree' | translate) }}</td>
        </tr>
      </table>

      <!-- Stay+'s own ways to be paid for Premium outside the app (shown on the plans page) -->
      <h2>{{ 'payOpt.adminTitle' | translate }}</h2>
      <p class="hint">{{ 'payOpt.adminHint' | translate }}</p>
      <div class="lic-form" data-pw="platform-pay">
        <label>{{ 'payOpt.mpesa' | translate }} <input type="tel" maxlength="20" [(ngModel)]="pay.mpesa" /></label>
        <label>{{ 'payOpt.emola' | translate }} <input type="tel" maxlength="20" [(ngModel)]="pay.emola" /></label>
        <label>{{ 'payOpt.mkesh' | translate }} <input type="tel" maxlength="20" [(ngModel)]="pay.mkesh" /></label>
        <label class="wide">{{ 'payOpt.bank' | translate }} <input type="text" maxlength="300" [(ngModel)]="pay.bank" data-pw="platform-bank" /></label>
        <label class="wide">{{ 'payOpt.other' | translate }} <input type="text" maxlength="300" [(ngModel)]="pay.other" /></label>
        <ion-button size="small" (click)="savePay()" data-pw="platform-save">{{ 'common.save' | translate }}</ion-button>
      </div>

      <h2>{{ 'admin.premiumTitle' | translate }}</h2>
      <p class="hint">{{ 'admin.premiumHint' | translate }}</p>
      <div class="sp-empty" *ngIf="!isLoading && requests.length === 0">
        <ion-icon name="star-outline"></ion-icon><p>{{ 'common.emptyList' | translate }}</p>
      </div>
      <ion-card *ngFor="let r of requests">
        <ion-card-header>
          <ion-card-subtitle>
            <ion-badge [color]="r.status === 'pending' ? 'warning' : r.status === 'approved' ? 'success' : 'medium'">
              {{ ('admin.req_' + r.status) | translate }}
            </ion-badge>
            · {{ (r.kind === 'entity' ? 'plans.forEntities' : 'plans.forClients') | translate }} · {{ r.createdAt | date:'dd/MM/yyyy HH:mm' }}
          </ion-card-subtitle>
          <ion-card-title>{{ names[r.subjectId] || r.subjectId }}</ion-card-title>
        </ion-card-header>
        <ion-card-content>
          <p *ngIf="r.note">“{{ r.note }}”</p>
          <div class="actions" *ngIf="r.status === 'pending'">
            <label>{{ 'admin.until' | translate }} <input type="date" [(ngModel)]="until[r.id]" /></label>
            <ion-button size="small" color="success" (click)="resolve(r, true)">{{ 'admin.approve' | translate }}</ion-button>
            <ion-button size="small" color="medium" fill="outline" (click)="resolve(r, false)">{{ 'admin.reject' | translate }}</ion-button>
          </div>
        </ion-card-content>
      </ion-card>
    </ion-content>
  `,
  styles: [`.hint { color: var(--ion-color-medium); font-size: 13px; }
    .lic-form { display: flex; flex-wrap: wrap; gap: 10px 14px; align-items: flex-end; font-size: 13px; }
    .lic-form label { display: flex; flex-direction: column; gap: 4px; }
    .lic-form label.wide { flex: 1; min-width: 180px; }
    .lic-form select, .lic-form input { height: 34px; padding: 0 8px; border: 1px solid var(--sp-border, #ccc); border-radius: 8px; background: var(--sp-card); color: inherit; }
    .lic-new { margin: 14px 0; padding: 12px; border-radius: 12px; background: color-mix(in srgb, var(--sp-highlight, #FFD166) 30%, var(--sp-card)); }
    .lic-new p { margin: 0 0 8px; font-weight: 600; }
    .lic-new code { display: block; font-size: 16px; letter-spacing: .05em; margin: 4px 0; }
    .lic-list { width: 100%; margin: 12px 0 28px; border-collapse: collapse; font-size: 13px; }
    .lic-list th, .lic-list td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--sp-border, #eee); }
    .actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; font-size: 13px; }`]
})
export class AdminPremiumPage {
  requests: PremiumRequest[] = [];
  names: Record<string, string> = {};
  until: Record<string, string> = {};
  isLoading = true;

  // license keys
  readonly dayChoices = [30, 90, 180, 365];
  lic: { kind: SubscriberKind; days: number; count: number; note: string } = { kind: 'client', days: 180, count: 1, note: '' };
  newKeys: string[] = [];
  licenses: LicenseRow[] = [];
  creating = false;
  /** Stay+'s ways to be paid outside the app (platformPay). */
  pay: PayOptions = {};

  constructor(
    private plans: PlanService,
    private admin: SaasAdminService,
    private entities: EntityService,
    private toastCtrl: ToastController,
    private translate: TranslateService,
    private http: HttpClient,
    private auth: AuthService
  ) {}

  /** Saves Stay+'s own payment details (admin only, by the rules). */
  async savePay() {
    try {
      const token = await firstValueFrom(this.auth.token);
      this.pay = cleanPayOptions(this.pay);
      await firstValueFrom(this.http.put(`${RTDB_BASE}/platformPay.json?auth=${token}`, this.pay));
      (await this.toastCtrl.create({ message: this.translate.instant('admin.saved'), duration: 2000, color: 'success' })).present();
    } catch {
      (await this.toastCtrl.create({ message: this.translate.instant('admin.saveError'), duration: 2500, color: 'danger' })).present();
    }
  }

  /** Loads the requests and the names. */
  async ionViewWillEnter() {
    this.isLoading = true;
    this.requests = await this.admin.requests().catch(() => []);
    this.pay = (await firstValueFrom(this.http.get<PayOptions | null>(`${RTDB_BASE}/platformPay.json`)).catch(() => null)) || {};
    this.licenses = (await this.plans.listLicenses().catch(() => ({ licenses: [] as LicenseRow[] }))).licenses;
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    for (const r of this.requests) {
      this.until[r.id] = this.until[r.id] || d.toISOString().slice(0, 10);
      if (r.kind === 'entity' && !this.names[r.subjectId]) {
        const e = await this.entities.getEntity(r.subjectId);
        this.names[r.subjectId] = e ? e.name : r.subjectId;
      }
    }
    this.isLoading = false;
  }

  /** New keys (shown once: only their hash is stored). */
  async createKeys() {
    this.creating = true;
    try {
      const res = await this.plans.createLicenses(this.lic.kind, this.lic.days, Math.max(1, Math.min(50, Math.floor(this.lic.count || 1))), this.lic.note);
      this.newKeys = res.keys;
      this.licenses = (await this.plans.listLicenses()).licenses;
    } catch {
      const t = await this.toastCtrl.create({ message: this.translate.instant('admin.saveError'), duration: 2500, color: 'danger' });
      await t.present();
    }
    this.creating = false;
  }

  async copyKeys() {
    await navigator.clipboard?.writeText(this.newKeys.join('\n')).catch(() => undefined);
    const t = await this.toastCtrl.create({ message: this.translate.instant('admin.licCopied'), duration: 1500 });
    await t.present();
  }

  /** Approves or rejects a request. */
  async resolve(r: PremiumRequest, approve: boolean) {
    try {
      await this.admin.resolve(r, approve, this.until[r.id]);
      await this.ionViewWillEnter();
      const t = await this.toastCtrl.create({ message: this.translate.instant('admin.saved'), duration: 2000, color: 'success' });
      await t.present();
    } catch {
      const t = await this.toastCtrl.create({ message: this.translate.instant('admin.saveError'), duration: 2500, color: 'danger' });
      await t.present();
    }
  }
}
