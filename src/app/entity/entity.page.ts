import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AlertController, LoadingController, ToastController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';

import { BrandingService } from '../shared/saas/branding.service';
import {
  cleanDomain, CURRENCIES, currencyOf, Entity, formatMoney, ServiceId, SERVICES, serviceOn, slugify, whatsappLink
} from '../shared/saas/entity.model';
import {
  FullTheme, isHexColor, presetTheme, resolveTheme, STAYPLUS_THEME, THEME_CORNERS, THEME_FONTS, THEME_PRESETS, ThemeCorners, ThemeFont, ThemeMode
} from '../shared/saas/theme';
import { EntityService, OfferPrice } from '../shared/saas/entity.service';
import { PlanService } from '../shared/saas/plan.service';
import { cleanPayOptions, PayOptions } from '../shared/payments/pay-options';
import { ENTITY_PLANS, LimitCheck } from '../shared/saas/plans';
import { GovernanceService } from '../shared/saas/governance.service';
import { AuthService } from '../auth/auth.service';
import { Organization } from '../shared/profile/organization';
import { firstValueFrom } from 'rxjs';
import { filter, take } from 'rxjs/operators';
import { EntityStatus, statusOf } from '../shared/saas/governance';

/** Max side of the stored logo, in pixels. Small, so it travels fast and works offline. */
const LOGO_SIZE = 256;

/** Colours a Premium entity can pick itself. */
type ColorField = 'primary' | 'secondary' | 'accent' | 'toolbar' | 'background';

/** Tabs of the settings page. */
export type EntityTab = 'brand' | 'services' | 'prices' | 'domain' | 'api';

@Component({
  selector: 'app-entity',
  templateUrl: './entity.page.html',
  styleUrls: ['./entity.page.scss']
})
export class EntityPage implements OnInit, OnDestroy {
  readonly presets = THEME_PRESETS;
  readonly fonts = (Object.keys(THEME_FONTS) as ThemeFont[]).map(id => ({ id, ...THEME_FONTS[id] }));
  readonly corners = (Object.keys(THEME_CORNERS) as ThemeCorners[]).map(id => ({ id, ...THEME_CORNERS[id] }));
  /** Colours a Premium entity can pick itself. */
  readonly colorFields: ColorField[] = ['primary', 'secondary', 'accent', 'toolbar', 'background'];
  readonly plans = ENTITY_PLANS;
  readonly services = SERVICES;
  readonly currencies = CURRENCIES;

  tab: EntityTab = 'brand';

  entity: Entity | null = null;
  isSetup = false;
  isLoading = true;
  isSaving = false;
  submitted = false;
  slugEdited = false;

  form = {
    name: '',
    slug: '',
    description: '',
    city: '',
    address: '',
    whatsapp: '',
    phone: '',
    email: '',
    logo: '',
    theme: { ...STAYPLUS_THEME } as FullTheme,
    services: {} as Partial<Record<ServiceId, boolean>>
  };

  /** Prices tab: currency and the offers being edited. */
  currency = 'MZN';
  offerPrices: OfferPrice[] = [];
  /** Ways to pay outside the automatic payments (saved with the prices). */
  payOptions: PayOptions = {};
  pricesLoaded = false;

  /** Domain tab: one domain per line. */
  domainsText = '';

  offers: LimitCheck | null = null;
  bookings: LimitCheck | null = null;
  raffles: LimitCheck | null = null;
  isPremium = false;

  /** Governance: review status given by Stay+ (pending / approved / suspended, verified). */
  status: EntityStatus | null = null;
  get statusId() {
    return statusOf(this.status);
  }
  /** Terms of use ticked (needed to create the entity). */
  termsAccepted = false;

  private sub = new Subscription();

  constructor(
    private entities: EntityService,
    private planService: PlanService,
    private branding: BrandingService,
    private route: ActivatedRoute,
    private router: Router,
    private translate: TranslateService,
    private loadingCtrl: LoadingController,
    private toastCtrl: ToastController,
    private alertCtrl: AlertController,
    private governance: GovernanceService,
    private auth: AuthService
  ) {}

  /** Loads the entity (or starts the setup). */
  async ngOnInit() {
    this.isSetup = this.route.snapshot.queryParamMap.get('setup') === '1';
    const tab = this.route.snapshot.queryParamMap.get('tab') as EntityTab | null;
    if (tab && ['brand', 'services', 'prices', 'domain', 'api'].includes(tab)) {
      this.tab = tab;
    }
    this.sub.add(this.planService.entityPlan$.subscribe(p => (this.isPremium = p === 'premium')));
    this.entity = await this.entities.loadMyEntity(true);
    if (this.entity) {
      const e = this.entity;
      this.form = {
        name: e.name,
        slug: e.slug,
        description: e.description || '',
        city: e.city || '',
        address: e.address || '',
        whatsapp: e.whatsapp || '',
        phone: e.phone || '',
        email: e.email || '',
        logo: e.logo || '',
        theme: resolveTheme(e.theme),
        services: { ...(e.services || {}) }
      };
      this.currency = currencyOf(e);
      this.payOptions = { ...(e.payOptions || {}) };
      this.domainsText = (e.domains || []).join('\n');
      this.slugEdited = true;
      this.loadUsage(e.id);
      this.governance.statusOfEntity(e.id).then(st => (this.status = st));
      if (this.tab === 'prices') {
        this.loadPrices();
      }
    } else {
      this.tab = 'brand';
      this.prefillFromOrganization();
    }
    this.isLoading = false;
  }

  /** New entity: starts with the organisation registered at sign-up (name, contacts, city). */
  private async prefillFromOrganization() {
    const profile = await Promise.race([
      firstValueFrom(this.auth.userProfile.pipe(filter(p => !!p), take(1))),
      new Promise<null>(r => setTimeout(() => r(null), 3000))
    ]).catch(() => null);
    const o = profile?.['organization'] as Organization | undefined;
    if (!o || this.entity) {
      return;
    }
    const f = this.form;
    f.name = f.name || o.name;
    f.phone = f.phone || o.phone;
    f.whatsapp = f.whatsapp || o.phone;
    f.email = f.email || o.email || '';
    f.city = f.city || o.city || '';
    f.address = f.address || o.address || '';
    if (!this.slugEdited && f.name) {
      f.slug = slugify(f.name);
    }
  }

  /** Restores the saved colours when leaving. */
  ngOnDestroy() {
    this.sub.unsubscribe();
    // Leaving without saving: back to the saved colours.
    this.branding.applyTheme(this.entities.myEntity?.theme || STAYPLUS_THEME);
  }

  /** Plan usage: offers, bookings, raffles. */
  private async loadUsage(entityId: string) {
    [this.offers, this.bookings, this.raffles] = await Promise.all([
      this.planService.checkEntityOffers(entityId),
      this.planService.checkEntityBookings(entityId),
      this.planService.checkEntityRaffles(entityId)
    ]);
  }

  /** Switches tab; the prices are loaded the first time. */
  onTab(tab: EntityTab) {
    this.tab = tab;
    if (tab === 'prices' && !this.pricesLoaded) {
      this.loadPrices();
    }
  }

  /* ---------------------------- services ---------------------------- */

  /** Is the service on in the form? */
  isOn(id: ServiceId): boolean {
    return serviceOn({ services: this.form.services }, id);
  }

  /** Turns a service on/off (saved with the "Save" button). */
  toggleService(id: ServiceId, on: boolean) {
    this.form.services = { ...this.form.services, [id]: on };
  }

  /** Services of one group (business / city guide). */
  servicesOf(group: 'business' | 'guide') {
    return this.services.filter(x => x.group === group);
  }

  /* ---------------------------- prices ---------------------------- */

  /** Loads the entity's offers with their prices. */
  async loadPrices() {
    this.offerPrices = await this.entities.myOffers();
    this.pricesLoaded = true;
  }

  /** "1 500 MT" in the chosen currency. */
  money(value: number): string {
    return formatMoney(value, this.currency);
  }

  /** Saves the currency (on the entity) and the changed offer prices. */
  async savePrices() {
    if (this.offerPrices.some(o => !(Number(o.price) > 0))) {
      this.toast('entity.priceInvalid', 'warning');
      return;
    }
    const loading = await this.loadingCtrl.create({ message: this.translate.instant('entity.saving') });
    await loading.present();
    try {
      const payOptions = cleanPayOptions(this.payOptions);
      if (this.entity && (currencyOf(this.entity) !== this.currency || JSON.stringify(this.entity.payOptions || {}) !== JSON.stringify(payOptions))) {
        this.entity = await this.entities.saveMyEntity({ currency: this.currency, payOptions });
        this.payOptions = { ...payOptions };
      }
      await this.entities.saveOfferPrices(this.offerPrices, this.currency);
      await this.loadPrices();
      this.toast('entity.pricesSaved', 'success');
    } catch {
      this.toast('entity.saveError', 'danger');
    } finally {
      await loading.dismiss();
    }
  }

  /* ---------------------------- domain ---------------------------- */

  /** Domains typed in the box, cleaned ('' entries removed). */
  get domainList(): string[] {
    return this.domainsText.split(/[\s,;]+/).map(cleanDomain).filter(Boolean);
  }

  /** Lines that are not a valid domain. */
  get badDomains(): string[] {
    return this.domainsText.split(/[\s,;]+/).filter(x => x && !cleanDomain(x));
  }

  /** Saves the domains (Premium only). */
  async saveDomains() {
    if (!this.isPremium) {
      return this.showPremiumOnly('plans.premiumOnlyDomain');
    }
    if (this.badDomains.length) {
      this.toast('entity.domainInvalid', 'warning');
      return;
    }
    const loading = await this.loadingCtrl.create({ message: this.translate.instant('entity.saving') });
    await loading.present();
    try {
      this.entity = await this.entities.saveDomains(this.domainList);
      this.domainsText = (this.entity.domains || []).join('\n');
      this.toast('entity.domainsSaved', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      this.toast(msg.startsWith('domain-taken') ? 'entity.domainTaken' : 'entity.saveError', 'danger');
    } finally {
      await loading.dismiss();
    }
  }

  /* ---------------------------- form ---------------------------- */

  /** Suggests the short name from the name. */
  onNameChange() {
    if (!this.slugEdited) {
      this.form.slug = slugify(this.form.name);
    }
  }

  /** Cleans the short name typed by the host. */
  onSlugChange() {
    this.slugEdited = true;
    this.form.slug = slugify(this.form.slug);
  }

  /** Name missing after "Save". */
  get nameError(): boolean {
    return this.submitted && this.form.name.trim().length < 2;
  }

  /** E-mail typed but not valid. */
  get emailError(): boolean {
    return !!this.form.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(this.form.email);
  }

  /** wa.me link of the WhatsApp number. */
  get whatsappHref(): string {
    return whatsappLink(this.form.whatsapp);
  }

  /** Link that opens the app with this entity's brand. */
  get tenantLink(): string {
    return this.form.slug ? this.branding.tenantLink(this.form.slug) : '';
  }

  /* ---------------------------- logo ---------------------------- */

  /** Reads the chosen image and shrinks it to 256 px PNG. */
  onLogoFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files && input.files[0];
    input.value = '';
    if (!file || !file.type.startsWith('image/')) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, LOGO_SIZE / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        // PNG keeps transparent logos; it is small at 256px.
        this.form.logo = canvas.toDataURL('image/png');
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  }

  /** Removes the logo. */
  removeLogo() {
    this.form.logo = '';
  }

  /* ---------------------------- theme ---------------------------- */

  /** Applies a ready-made theme (keeps the chosen font and corners). */
  choosePreset(id: string) {
    const p = this.presets.find(x => x.preset === id);
    if (p) {
      this.form.theme = { ...presetTheme(p), font: this.form.theme.font, corners: this.form.theme.corners };
      this.branding.applyTheme(this.form.theme);
    }
  }

  /** Light/dark mode, font or corners (free for every plan). */
  setOption(key: 'mode', value: ThemeMode): void;
  setOption(key: 'font', value: ThemeFont): void;
  setOption(key: 'corners', value: ThemeCorners): void;
  setOption(key: 'mode' | 'font' | 'corners', value: string) {
    this.form.theme = resolveTheme({ ...this.form.theme, [key]: value });
    this.branding.applyTheme(this.form.theme);
  }

  /** Own colour (Premium only). The current colours become a 'custom' theme. */
  async onCustomColor(which: ColorField, value: string) {
    if (!this.isPremium) {
      await this.showPremiumOnly();
      return;
    }
    if (isHexColor(value)) {
      this.form.theme = resolveTheme({ ...this.form.theme, preset: 'custom', [which]: value });
      this.branding.applyTheme(this.form.theme);
    }
  }

  /** Back to the Stay+ default (Tropical beach). */
  resetTheme() {
    this.form.theme = { ...STAYPLUS_THEME };
    this.branding.applyTheme(this.form.theme);
  }

  /** "Only for Premium" box with a link to the plans. */
  async showPremiumOnly(messageKey = 'plans.premiumOnlyCustomColors') {
    const t = (k: string) => this.translate.instant(k) as string;
    const alert = await this.alertCtrl.create({
      header: t('plans.premiumOnlyTitle'),
      message: t(messageKey),
      buttons: [
        { text: t('common.close'), role: 'cancel' },
        { text: t('plans.seePlans'), handler: () => this.router.navigateByUrl('/plans') }
      ]
    });
    await alert.present();
  }

  /** Copies the dedicated link. */
  async copyTenantLink() {
    try {
      await navigator.clipboard.writeText(this.tenantLink);
      this.toast('entity.linkCopied', 'success');
    } catch {
      this.toast('entity.linkCopyFailed', 'warning');
    }
  }

  /* ---------------------------- save ---------------------------- */

  /** Saves brand and services (creates the entity the first time). */
  async save() {
    this.submitted = true;
    if (this.nameError || this.emailError || this.isSaving) {
      return;
    }
    if (!this.entity && !this.termsAccepted) {
      this.toast('governance.termsRequired', 'warning');
      return;
    }
    this.isSaving = true;
    const loading = await this.loadingCtrl.create({ message: this.translate.instant('entity.saving') });
    await loading.present();
    try {
      const theme = this.isPremium || this.form.theme.preset !== 'custom' ? this.form.theme : { ...STAYPLUS_THEME };
      const isNew = !this.entity;
      this.entity = await this.entities.saveMyEntity({ ...this.form, theme, ...(isNew ? { termsAcceptedAt: new Date().toISOString() } : {}) });
      if (isNew) {
        this.status = { status: 'pending' };
      }
      this.form.slug = this.entity.slug;
      await loading.dismiss();
      this.toast('entity.saved', 'success');
      if (this.isSetup) {
        this.router.navigateByUrl('/places/tabs/offers');
      } else {
        this.loadUsage(this.entity.id);
      }
    } catch (err) {
      await loading.dismiss();
      const code = err instanceof Error ? err.message : '';
      this.toast(code === 'slug-taken' ? 'entity.slugTaken' : code === 'terms-not-accepted' ? 'governance.termsRequired' : 'entity.saveError', 'danger');
    } finally {
      this.isSaving = false;
    }
  }

  /** Short message at the bottom. */
  private async toast(key: string, color: string) {
    const t = await this.toastCtrl.create({ message: this.translate.instant(key), duration: 2500, color });
    await t.present();
  }
}
