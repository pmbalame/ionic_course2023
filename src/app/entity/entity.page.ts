import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AlertController, LoadingController, ToastController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';

import { BrandingService } from '../shared/saas/branding.service';
import { Entity, EntityTheme, isHexColor, slugify, STAYPLUS_THEME, THEME_PRESETS, whatsappLink } from '../shared/saas/entity.model';
import { EntityService } from '../shared/saas/entity.service';
import { PlanService } from '../shared/saas/plan.service';
import { ENTITY_PLANS, LimitCheck } from '../shared/saas/plans';

/** Max side of the stored logo, in pixels. Small, so it travels fast and works offline. */
const LOGO_SIZE = 256;

@Component({
  selector: 'app-entity',
  templateUrl: './entity.page.html',
  styleUrls: ['./entity.page.scss']
})
export class EntityPage implements OnInit, OnDestroy {
  readonly presets = THEME_PRESETS;
  readonly plans = ENTITY_PLANS;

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
    theme: { ...STAYPLUS_THEME } as EntityTheme
  };

  offers: LimitCheck | null = null;
  bookings: LimitCheck | null = null;
  raffles: LimitCheck | null = null;
  isPremium = false;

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
    private alertCtrl: AlertController
  ) {}

  async ngOnInit() {
    this.isSetup = this.route.snapshot.queryParamMap.get('setup') === '1';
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
        theme: { ...STAYPLUS_THEME, ...e.theme }
      };
      this.slugEdited = true;
      this.loadUsage(e.id);
    }
    this.isLoading = false;
  }

  ngOnDestroy() {
    this.sub.unsubscribe();
    // Leaving without saving: back to the saved colours.
    this.branding.applyTheme(this.entities.myEntity?.theme || STAYPLUS_THEME);
  }

  private async loadUsage(entityId: string) {
    [this.offers, this.bookings, this.raffles] = await Promise.all([
      this.planService.checkEntityOffers(entityId),
      this.planService.checkEntityBookings(entityId),
      this.planService.checkEntityRaffles(entityId)
    ]);
  }

  /* ---------------------------- form ---------------------------- */

  onNameChange() {
    if (!this.slugEdited) {
      this.form.slug = slugify(this.form.name);
    }
  }

  onSlugChange() {
    this.slugEdited = true;
    this.form.slug = slugify(this.form.slug);
  }

  get nameError(): boolean {
    return this.submitted && this.form.name.trim().length < 2;
  }

  get emailError(): boolean {
    return !!this.form.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(this.form.email);
  }

  get whatsappHref(): string {
    return whatsappLink(this.form.whatsapp);
  }

  get tenantLink(): string {
    return this.form.slug ? this.branding.tenantLink(this.form.slug) : '';
  }

  /* ---------------------------- logo ---------------------------- */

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

  removeLogo() {
    this.form.logo = '';
  }

  /* ---------------------------- theme ---------------------------- */

  choosePreset(id: string) {
    const p = this.presets.find(x => x.id === id);
    if (p) {
      this.form.theme = { preset: p.id, primary: p.primary, secondary: p.secondary };
      this.branding.applyTheme(this.form.theme);
    }
  }

  async onCustomColor(which: 'primary' | 'secondary', value: string) {
    if (!this.isPremium) {
      await this.showPremiumOnly();
      return;
    }
    if (isHexColor(value)) {
      this.form.theme = { ...this.form.theme, preset: 'custom', [which]: value };
      this.branding.applyTheme(this.form.theme);
    }
  }

  async showPremiumOnly() {
    const t = (k: string) => this.translate.instant(k) as string;
    const alert = await this.alertCtrl.create({
      header: t('plans.premiumOnlyTitle'),
      message: t('plans.premiumOnlyCustomColors'),
      buttons: [
        { text: t('common.close'), role: 'cancel' },
        { text: t('plans.seePlans'), handler: () => this.router.navigateByUrl('/plans') }
      ]
    });
    await alert.present();
  }

  async copyTenantLink() {
    try {
      await navigator.clipboard.writeText(this.tenantLink);
      this.toast('entity.linkCopied', 'success');
    } catch {
      this.toast('entity.linkCopyFailed', 'warning');
    }
  }

  /* ---------------------------- save ---------------------------- */

  async save() {
    this.submitted = true;
    if (this.nameError || this.emailError || this.isSaving) {
      return;
    }
    this.isSaving = true;
    const loading = await this.loadingCtrl.create({ message: this.translate.instant('entity.saving') });
    await loading.present();
    try {
      const theme = this.isPremium || this.form.theme.preset !== 'custom' ? this.form.theme : { ...STAYPLUS_THEME };
      this.entity = await this.entities.saveMyEntity({ ...this.form, theme });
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
      this.toast(code === 'slug-taken' ? 'entity.slugTaken' : 'entity.saveError', 'danger');
    } finally {
      this.isSaving = false;
    }
  }

  private async toast(key: string, color: string) {
    const t = await this.toastCtrl.create({ message: this.translate.instant(key), duration: 2500, color });
    await t.present();
  }
}
