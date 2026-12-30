import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AlertController, LoadingController, ModalController, NavController, ToastController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { firstValueFrom, Subscription } from 'rxjs';
import { distinctUntilChanged, take } from 'rxjs/operators';

import { AuthService } from '../auth/auth.service';
import { HttpClient } from '@angular/common/http';
import { PaysuiteService } from '../shared/payments/paysuite.service';
import { MANUAL_ICONS, manualMethods, ManualMethod } from '../shared/payments/pay-options';
import { RTDB_BASE } from '../shared/config';
import { HostService } from '../shared/host/host.service';
import { EntityService } from '../shared/saas/entity.service';
import { PlanService } from '../shared/saas/plan.service';
import {
  AD_REWARD,
  CLIENT_PLANS,
  ENTITY_PLANS,
  LimitCheck,
  Period,
  PERIOD_DAYS,
  PERIODS,
  perWeek,
  PlanId,
  PRICES,
  SubscriberKind,
  TOP_UPS,
  TopUpId,
  yearlySaving,
  PREMIUM_FEATURES,
  PremiumFeature
} from '../shared/saas/plans';
import { RewardedAdComponent } from './rewarded-ad/rewarded-ad.component';
import { goToLogin } from '../auth/login-redirect';

interface Row {
  key: string;
  free: string;
  premium: string;
}

/** Why the page was opened: a free limit that ran out (?reason=...). */
type Reason = TopUpId | '';

/**
 * Paywall: Premium by the week, month or year (M-Pesa / e-Mola, no automatic renewal),
 * packs when a free limit runs out, and "watch an ad" for free clients.
 * Opened as /plans, /plans?kind=entity, /plans?reason=client-bookings ...
 */

@Component({
  selector: 'app-plans',
  templateUrl: './plans.page.html',
  styleUrls: ['./plans.page.scss']
})
export class PlansPage implements OnInit, OnDestroy {
  segment: SubscriberKind = 'client';
  reason: Reason = '';
  isAuthenticated = false;
  isHost = false;
  clientPlan: PlanId = 'free';
  entityPlan: PlanId = 'free';
  /** End of the current Premium, per kind ('' = none / no end). */
  until: Record<SubscriberKind, string> = { client: '', entity: '' };
  /** License key typed by the customer. */
  licenseKey = '';
  redeeming = false;
  /** Stay+'s own ways to be paid for Premium outside the app (platformPay, set by the admin). */
  manual: { id: ManualMethod; detail: string }[] = [];
  readonly manualIcons = MANUAL_ICONS;

  /** Premium is the free 90-day trial. */
  trial: Record<SubscriberKind, boolean> = { client: false, entity: false };
  usage: { clientBookings?: LimitCheck; entityOffers?: LimitCheck; entityBookings?: LimitCheck } = {};
  /** Wallets that pay by push now. Empty = purchases go as a request to the Stay+ team. */
  wallets: ('mpesa' | 'emola')[] = [];
  period: Period = 'monthly';
  showCompare = false;
  busy = false;
  adsLeftToday = AD_REWARD.perDay;

  readonly periods = PERIODS;
  readonly adReward = AD_REWARD;
  clientRows: Row[] = [];
  entityRows: Row[] = [];

  private sub = new Subscription();

  constructor(
    private auth: AuthService,
    private host: HostService,
    private entities: EntityService,
    private plans: PlanService,
    private paysuite: PaysuiteService,
    private http: HttpClient,
    private translate: TranslateService,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController,
    private loadingCtrl: LoadingController,
    private modalCtrl: ModalController,
    private navCtrl: NavController,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  /** Reads ?kind / ?reason, follows the plans, loads usage and payment methods. */
  ngOnInit() {
    const q = this.route.snapshot.queryParamMap;
    const reason = (q.get('reason') || '') as Reason;
    this.reason = reason in TOP_UPS ? reason : '';
    const feature = q.get('feature') || '';
    this.feature = feature in PREMIUM_FEATURES ? (feature as PremiumFeature) : '';
    const kind = q.get('kind') || (this.reason ? TOP_UPS[this.reason as TopUpId].kind : '');
    if (kind === 'client' || kind === 'entity') {
      this.segment = kind;
    }
    this.buildRows();
    this.sub.add(this.translate.onLangChange.subscribe(() => this.buildRows()));
    this.sub.add(this.auth.userIsAuthenticated.subscribe(a => (this.isAuthenticated = a)));
    this.sub.add(this.host.isHost$.subscribe(h => {
      this.isHost = h;
      if (h && !kind) {
        this.segment = 'entity';
      }
    }));
    this.sub.add(this.plans.clientPlan$.subscribe(p => (this.clientPlan = p)));
    this.sub.add(this.plans.entityPlan$.subscribe(p => (this.entityPlan = p)));
    this.paysuite.pushWallets().then(w => (this.wallets = w));
    this.http.get<any>(`${RTDB_BASE}/platformPay.json`).subscribe({ next: o => (this.manual = manualMethods(o).filter(m => m.id !== 'cash')), error: () => undefined });
    // usage once the login is known (it may load after the page)
    this.sub.add(this.auth.userId.pipe(distinctUntilChanged()).subscribe(uid => uid && this.loadUsage()));
  }

  /** Stops following the plans. */
  /** Activates Premium with a license key bought from a seller. */
  async onRedeem() {
    const key = this.licenseKey.trim();
    if (!key || this.redeeming) {
      return;
    }
    this.redeeming = true;
    try {
      const res = await this.plans.redeemLicense(key);
      this.licenseKey = '';
      this.segment = res.kind;
      await this.loadUsage();
      await this.notice('paywall.licenseOk', { days: res.days, date: new Date(res.until).toLocaleDateString() });
    } catch (err: any) {
      const message = (err && err.error && err.error.message) || this.t('offline.genericError');
      await this.notice('', {}, message);
    } finally {
      this.redeeming = false;
    }
  }

  /**
   * Paid Stay+ outside the app (bank, M-Pesa to the Stay+ number...): sends a request with the
   * plan and the payment reference; the team checks it and activates Premium (or sends a key).
   */
  async paidOutside(m: { id: ManualMethod; detail: string }) {
    if (!(await this.ready())) {
      return;
    }
    const subjectId = this.segment === 'entity'
      ? (await this.entities.loadMyEntity())?.id
      : await firstValueFrom(this.auth.userId.pipe(take(1)));
    if (!subjectId) {
      return;
    }
    const price = PRICES[this.segment][this.period];
    const alert = await this.alertCtrl.create({
      header: this.t('payOpt.' + m.id),
      message: this.t('payOpt.premiumHow', { detail: m.detail, amount: price, plan: this.t('paywall.' + this.period) }),
      inputs: [{ name: 'ref', type: 'text', placeholder: this.t('payOpt.refPlaceholder') }],
      buttons: [{ text: this.t('common.cancel'), role: 'cancel' }, { text: this.t('payOpt.iPaid'), role: 'confirm' }]
    });
    await alert.present();
    const { role, data } = await alert.onDidDismiss();
    if (role !== 'confirm') {
      return;
    }
    const ref = String(data?.values?.ref || '').trim().slice(0, 80);
    try {
      await this.plans.requestPremium(this.segment, subjectId, `[${this.period}] [${m.id}] ${price} MT ${ref}`.trim());
      this.toast(this.t('payOpt.premiumSent'), 'success');
    } catch {
      this.toast(this.t('plans.requestError'), 'danger');
    }
  }

  private async notice(key: string, params: object = {}, text = '') {
    const a = await this.alertCtrl.create({
      header: this.t('paywall.licenseTitle'),
      message: text || this.t(key, params),
      buttons: [this.t('auth.okay')]
    });
    await a.present();
  }

  ngOnDestroy() {
    this.sub.unsubscribe();
  }

  /** Usage of the current year and end of Premium. */
  private async loadUsage() {
    const uid = await firstValueFrom(this.auth.userId.pipe(take(1)));
    if (uid) {
      this.usage.clientBookings = await this.plans.checkClientBooking(uid);
      this.until.client = await this.plans.premiumUntil(uid);
      this.trial.client = await this.plans.isTrial(uid);
    }
    const entity = this.entities.myEntity || (uid ? await this.entities.loadMyEntity().catch(() => null) : null);
    if (entity) {
      [this.usage.entityOffers, this.usage.entityBookings, this.until.entity] = await Promise.all([
        this.plans.checkEntityOffers(entity.id),
        this.plans.checkEntityBookings(entity.id),
        this.plans.premiumUntil(entity.id)
      ]);
      this.trial.entity = await this.plans.isTrial(entity.id);
    }
  }

  /* ---------------------------- what the template shows ---------------------------- */

  /** Plan of the current view. */
  get currentPlan(): PlanId {
    return this.segment === 'client' ? this.clientPlan : this.entityPlan;
  }

  /** Can this person buy for the current view? (entity: must be a host). */
  get canBuy(): boolean {
    return this.segment === 'client' || this.isHost || !this.isAuthenticated;
  }

  price(period: Period): number {
    return PRICES[this.segment][period];
  }

  weekly(period: Period): number {
    return perWeek(this.segment, period);
  }

  get saving(): number {
    return yearlySaving(this.segment);
  }

  /** Benefits list at the top (translation keys). */
  get benefits(): string[] {
    return this.segment === 'client'
      ? ['paywall.bClient1', 'paywall.bClient2', 'paywall.bClient3', 'paywall.bClient4']
      : ['paywall.bEntity1', 'paywall.bEntity2', 'paywall.bEntity3', 'paywall.bEntity4', 'paywall.bEntity5'];
  }

  /** Packs for the current view; the one that matches ?reason first. */
  get packs(): { id: TopUpId; amount: number; price: number; adds: string }[] {
    return (Object.keys(TOP_UPS) as TopUpId[])
      .filter(id => TOP_UPS[id].kind === this.segment)
      .sort((a, b) => (a === this.reason ? -1 : b === this.reason ? 1 : 0))
      .map(id => ({ id, ...TOP_UPS[id] }));
  }

  /** New end date if the selected period is bought today (or after the current Premium). */
  get endsOn(): Date {
    const current = this.until[this.segment] ? new Date(this.until[this.segment]).getTime() : 0;
    return new Date(Math.max(Date.now(), current) + PERIOD_DAYS[this.period] * 86400000);
  }

  /** Premium without an end date (given by the admin): nothing to buy. */
  get premiumForever(): boolean {
    return this.currentPlan === 'premium' && !this.until[this.segment];
  }

  /** "M-Pesa / e-Mola" with what is on. */
  get walletNames(): string {
    return this.wallets.length ? this.wallets.map(w => this.paysuite.walletName(w)).join(' / ') : 'M-Pesa / e-Mola';
  }

  /** Premium-only service that sent the person here (?feature=events ...). */
  feature: PremiumFeature | '' = '';

  /** "Eventos is part of Premium" (banner at the top). */
  get featureText(): string {
    return this.feature ? this.t('paywall.featureLocked', { name: this.t('gate.name.' + this.feature) }) : '';
  }

  /** Shows the limit that ran out (banner at the top). */
  get reasonText(): string {
    // shown once the usage is loaded (so the number is right)
    const check = { 'client-bookings': this.usage.clientBookings, 'entity-bookings': this.usage.entityBookings, 'entity-offers': this.usage.entityOffers }[this.reason as TopUpId];
    if (!this.reason || !check || check.limit === null) {
      return '';
    }
    const key = { 'client-bookings': 'paywall.reasonClientBookings', 'entity-bookings': 'paywall.reasonEntityBookings', 'entity-offers': 'paywall.reasonEntityOffers' }[this.reason];
    return this.t(key, { limit: check.limit });
  }

  /* ---------------------------- actions ---------------------------- */

  /** Close (×) and "continue free": back to where the person was. */
  close() {
    this.navCtrl.back();
  }

  /** Buys the selected period. */
  buyPremium() {
    return this.buy(this.period, this.price(this.period));
  }

  /** Buys a pack. */
  buyPack(id: TopUpId) {
    return this.buy(id, TOP_UPS[id].price);
  }

  /** Watch an ad: +1 booking. */
  async watchAd() {
    if (!(await this.ready())) {
      return;
    }
    const modal = await this.modalCtrl.create({ component: RewardedAdComponent, backdropDismiss: false });
    await modal.present();
    const { data } = await modal.onDidDismiss();
    if (data?.granted) {
      this.adsLeftToday = data.leftToday;
      this.toast(this.t('paywall.adGranted', { count: data.granted }), 'success');
      this.loadUsage();
    }
  }

  /** Common path: login, entity, wallet + number, server push, result. */
  private async buy(item: Period | TopUpId, amount: number) {
    if (!(await this.ready())) {
      return;
    }
    if (!this.wallets.length) {
      return this.requestPremium(item);
    }
    const choice = await this.paysuite.chooseWallet(this.wallets);
    if (!choice) {
      return;
    }
    const loading = await this.loadingCtrl.create({
      message: this.t('checkout.confirmOnPhone', { wallet: this.paysuite.walletName(choice.method) }) + ` (${amount} MT)`,
      backdropDismiss: false
    });
    await loading.present();
    this.busy = true;
    try {
      const res = await this.plans.buy(this.segment, item, choice.method, choice.phone);
      await loading.dismiss();
      const message = res.until
        ? this.t('paywall.paidPremium', { date: new Date(res.until).toLocaleDateString(), reference: res.reference })
        : this.t('paywall.paidPack', { reference: res.reference });
      const alert = await this.alertCtrl.create({ header: this.t('checkout.paidTitle'), message, buttons: [this.t('auth.okay')] });
      await alert.present();
      this.loadUsage();
    } catch (err) {
      await loading.dismiss();
      const alert = await this.alertCtrl.create({
        header: this.t('checkout.errorTitle'),
        message: this.paysuite.errorMessage(err),
        buttons: [this.t('auth.okay')]
      });
      await alert.present();
    } finally {
      this.busy = false;
    }
  }

  /** Logged in, online and (for entities) with an entity. Otherwise sends the person there. */
  private async ready(): Promise<boolean> {
    if (!this.isAuthenticated) {
      goToLogin(this.router);
      return false;
    }
    if (!navigator.onLine) {
      this.toast(this.t('offline.payNeedsConnection'), 'warning');
      return false;
    }
    if (this.segment === 'entity' && !(await this.entities.loadMyEntity())) {
      this.router.navigate(['/entity'], { queryParams: { setup: 1 } });
      return false;
    }
    return true;
  }

  /** Phone payments off: asks the Stay+ team (premiumRequests/), as before. */
  private async requestPremium(item: Period | TopUpId) {
    const subjectId = this.segment === 'entity'
      ? (await this.entities.loadMyEntity())?.id
      : await firstValueFrom(this.auth.userId.pipe(take(1)));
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
    this.busy = true;
    try {
      await this.plans.requestPremium(this.segment, subjectId, `[${item}] ${(data?.values?.note || '').trim()}`.trim());
      this.toast(this.t('plans.requestSent'), 'success');
    } catch {
      this.toast(this.t('plans.requestError'), 'danger');
    } finally {
      this.busy = false;
    }
  }

  /* ---------------------------- helpers ---------------------------- */

  private t(key: string, params?: object): string {
    return this.translate.instant(key, params) as string;
  }

  private async toast(message: string, color: string) {
    const t = await this.toastCtrl.create({ message, duration: 3000, color });
    await t.present();
  }

  private limit(n: number | null): string {
    return n === null ? this.t('plans.unlimited') : String(n);
  }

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
      { key: 'plans.rowChat', free: '—', premium: '✓' },
      { key: 'paywall.rowGuides', free: '—', premium: '✓' },
      { key: 'paywall.rowEssentials', free: '✓', premium: '✓' }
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
      { key: 'paywall.rowReports', free: this.yesNo(e.free.fullReports), premium: this.yesNo(e.premium.fullReports) },
      { key: 'plans.rowChat', free: '—', premium: '✓' },
      { key: 'paywall.rowGuides', free: '—', premium: '✓' },
      { key: 'paywall.rowApi', free: '—', premium: '✓' }
    ];
  }
}
