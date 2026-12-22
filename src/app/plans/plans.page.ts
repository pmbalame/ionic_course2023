import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController, ToastController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { firstValueFrom, Subscription } from 'rxjs';
import { take } from 'rxjs/operators';

import { AuthService } from '../auth/auth.service';
import { HostService } from '../shared/host/host.service';
import { EntityService } from '../shared/saas/entity.service';
import { PlanService } from '../shared/saas/plan.service';
import { CLIENT_PLANS, ENTITY_PLANS, LimitCheck, PlanId, SubscriberKind } from '../shared/saas/plans';

interface Row {
  key: string;
  free: string;
  premium: string;
}

@Component({
  selector: 'app-plans',
  templateUrl: './plans.page.html',
  styleUrls: ['./plans.page.scss']
})
export class PlansPage implements OnInit, OnDestroy {
  segment: SubscriberKind = 'client';
  isAuthenticated = false;
  isHost = false;
  clientPlan: PlanId = 'free';
  entityPlan: PlanId = 'free';
  clientBookings: LimitCheck | null = null;
  sending = false;

  readonly clientPrices = { free: CLIENT_PLANS.free.priceMonthly, premium: CLIENT_PLANS.premium.priceMonthly };
  readonly entityPrices = { free: ENTITY_PLANS.free.priceMonthly, premium: ENTITY_PLANS.premium.priceMonthly };

  clientRows: Row[] = [];
  entityRows: Row[] = [];

  private sub = new Subscription();

  constructor(
    private auth: AuthService,
    private host: HostService,
    private entities: EntityService,
    private plans: PlanService,
    private translate: TranslateService,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController,
    private router: Router
  ) {}

  /** Follows the plans and builds the table. */
  ngOnInit() {
    this.buildRows();
    this.sub.add(this.translate.onLangChange.subscribe(() => this.buildRows()));
    this.sub.add(this.auth.userIsAuthenticated.subscribe(a => (this.isAuthenticated = a)));
    this.sub.add(this.host.isHost$.subscribe(h => {
      this.isHost = h;
      if (h) {
        this.segment = 'entity';
      }
    }));
    this.sub.add(this.plans.clientPlan$.subscribe(p => (this.clientPlan = p)));
    this.sub.add(this.plans.entityPlan$.subscribe(p => (this.entityPlan = p)));
    this.loadUsage();
  }

  /** Stops following the plans. */
  ngOnDestroy() {
    this.sub.unsubscribe();
  }

  /** Usage of the current year. */
  private async loadUsage() {
    const uid = await firstValueFrom(this.auth.userId.pipe(take(1)));
    if (uid) {
      this.clientBookings = await this.plans.checkClientBooking(uid);
    }
  }

  /** Translate shortcut. */
  private t(key: string, params?: object): string {
    return this.translate.instant(key, params) as string;
  }

  /** Number or "unlimited". */
  private limit(n: number | null): string {
    return n === null ? this.t('plans.unlimited') : String(n);
  }

  /** "Yes" / "No". */
  private yesNo(v: boolean): string {
    return v ? '✓' : '—';
  }

  /** Comparison table rows. */
  private buildRows() {
    const c = CLIENT_PLANS;
    const e = ENTITY_PLANS;
    this.clientRows = [
      { key: 'plans.rowBookingsYear', free: this.limit(c.free.maxBookingsPerYear), premium: this.limit(c.premium.maxBookingsPerYear) },
      { key: 'plans.rowDiscount', free: c.free.bookingDiscountPercent + '%', premium: c.premium.bookingDiscountPercent + '%' },
      { key: 'plans.rowRaffleEntries', free: 'x' + c.free.raffleEntries, premium: 'x' + c.premium.raffleEntries },
      { key: 'plans.rowNoAds', free: this.yesNo(!c.free.showsAds), premium: this.yesNo(!c.premium.showsAds) },
      { key: 'plans.rowBadge', free: this.yesNo(c.free.badge), premium: this.yesNo(c.premium.badge) },
      { key: 'plans.rowChat', free: '✓', premium: '✓' }
    ];
    this.entityRows = [
      { key: 'plans.rowOffers', free: this.limit(e.free.maxOffers), premium: this.limit(e.premium.maxOffers) },
      { key: 'plans.rowBookingsReceived', free: this.limit(e.free.maxBookingsPerYear), premium: this.limit(e.premium.maxBookingsPerYear) },
      { key: 'plans.rowRaffles', free: this.limit(e.free.maxRafflesPerYear), premium: this.limit(e.premium.maxRafflesPerYear) },
      { key: 'plans.rowLogoPresets', free: '✓', premium: '✓' },
      { key: 'plans.rowCustomColors', free: this.yesNo(e.free.customColors), premium: this.yesNo(e.premium.customColors) },
      { key: 'plans.rowCustomDomain', free: this.yesNo(e.free.customDomain), premium: this.yesNo(e.premium.customDomain) },
      { key: 'plans.rowFeatured', free: this.yesNo(e.free.featured), premium: this.yesNo(e.premium.featured) },
      { key: 'plans.rowNoAds', free: this.yesNo(!e.free.showsAds), premium: this.yesNo(!e.premium.showsAds) },
      { key: 'plans.rowFullReports', free: this.yesNo(e.free.fullReports), premium: this.yesNo(e.premium.fullReports) }
    ];
  }

  /** Plan of the current view (client or entity). */
  get currentPlan(): PlanId {
    return this.segment === 'client' ? this.clientPlan : this.entityPlan;
  }

  /** Sends a Premium request to the admins. */
  async requestPremium() {
    if (!this.isAuthenticated) {
      this.router.navigateByUrl('/auth');
      return;
    }
    let subjectId: string | null;
    if (this.segment === 'entity') {
      const entity = await this.entities.loadMyEntity();
      if (!entity) {
        this.router.navigate(['/entity'], { queryParams: { setup: 1 } });
        return;
      }
      subjectId = entity.id;
    } else {
      subjectId = await firstValueFrom(this.auth.userId.pipe(take(1)));
    }
    if (!subjectId) {
      return;
    }
    const alert = await this.alertCtrl.create({
      header: this.t('plans.requestTitle'),
      message: this.t('plans.requestMessage'),
      inputs: [{ name: 'note', type: 'textarea', placeholder: this.t('plans.requestNote') }],
      buttons: [
        { text: this.t('common.cancel'), role: 'cancel' },
        { text: this.t('plans.requestSend'), role: 'confirm' }
      ]
    });
    await alert.present();
    const { role, data } = await alert.onDidDismiss();
    if (role !== 'confirm') {
      return;
    }
    this.sending = true;
    try {
      await this.plans.requestPremium(this.segment, subjectId, (data?.values?.note || '').trim());
      this.toast('plans.requestSent', 'success');
    } catch {
      this.toast('plans.requestError', 'danger');
    } finally {
      this.sending = false;
    }
  }

  /** Short message at the bottom. */
  private async toast(key: string, color: string) {
    const t = await this.toastCtrl.create({ message: this.t(key), duration: 3000, color });
    await t.present();
  }
}
