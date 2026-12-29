import { Component, OnInit, OnDestroy } from '@angular/core';
import { ModalController, AlertController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { Observable, Subscription, of } from 'rxjs';
import { catchError, map, switchMap, take } from 'rxjs/operators';
import { AuthService, UserProfile } from '../auth/auth.service';
import { GeonamesService, GeoPlace } from '../shared/geonames/geonames.service';
import { CountryPickerModalComponent, PickerItem } from '../shared/country-picker/country-picker.component';
import { PaymentProofService, ProofUpload } from '../shared/payments/payment-proof.service';
import { HostService } from '../shared/host/host.service';
import { profileInfo, PROFILE_TYPES, ProfileType } from '../shared/profile/profile-types';
import { Router } from '@angular/router';

type PayKind = 'wallet' | 'card' | 'bank' | 'cash';

interface PayMethod {
  id: string;
  labelKey: string;
  kind: PayKind;
  placeholder?: string;
}

interface PayGroup {
  labelKey: string;
  icon: string;
  methods: PayMethod[];
}

const PAY_GROUPS: PayGroup[] = [
  {
    labelKey: 'profile.pay.groupWallet',
    icon: 'phone-portrait-outline',
    methods: [
      { id: 'mpesa', labelKey: 'profile.pay.mpesa', kind: 'wallet', placeholder: '84 123 4567' },
      { id: 'mkesh', labelKey: 'profile.pay.mkesh', kind: 'wallet', placeholder: '82 123 4567' },
      { id: 'emola', labelKey: 'profile.pay.emola', kind: 'wallet', placeholder: '86 123 4567' }
    ]
  },
  {
    labelKey: 'profile.pay.groupCard',
    icon: 'card-outline',
    methods: [
      { id: 'visa', labelKey: 'profile.pay.visa', kind: 'card' },
      { id: 'mastercard', labelKey: 'profile.pay.mastercard', kind: 'card' },
      { id: 'card_other', labelKey: 'profile.pay.cardOther', kind: 'card' }
    ]
  },
  {
    labelKey: 'profile.pay.groupBank',
    icon: 'business-outline',
    methods: [{ id: 'bank', labelKey: 'profile.pay.bankTransfer', kind: 'bank' }]
  },
  {
    labelKey: 'profile.pay.groupCash',
    icon: 'cash-outline',
    methods: [{ id: 'cash', labelKey: 'profile.pay.cash', kind: 'cash' }]
  }
];

const ALL_METHODS: PayMethod[] = PAY_GROUPS.reduce(
  (all, g) => all.concat(g.methods),
  [] as PayMethod[]
);

import { cleanOrganization, emptyOrganization, isOrganization, Organization } from '../shared/profile/organization';
@Component({
  selector: 'app-profile',
  templateUrl: './profile.page.html',
  styleUrls: ['./profile.page.scss'],
})
export class ProfilePage implements OnInit, OnDestroy {
  profile: UserProfile = {};
  readonly profileTypes = PROFILE_TYPES;
  isLoading = true;
  isSaving = false;

  countries: GeoPlace[] = [];
  provinces: GeoPlace[] = [];
  isLoadingCountries = true;
  isLoadingProvinces = false;

  // ---- Payment section (optional) ----
  payGroups = PAY_GROUPS;
  /** Answer to "Deseja actualizar os seus dados de pagamento?" (No by default). */
  editPayment = false;
  /** Proof file chosen but not saved yet (bank transfer only). */
  proofFile: ProofUpload | null = null;
  proofError = '';

  private userId: string | null = null;
  private token: string | null = null;
  private profileSub = new Subscription();

  constructor(
    private authService: AuthService,
    private geonamesService: GeonamesService,
    private modalCtrl: ModalController,
    private alertCtrl: AlertController,
    private translate: TranslateService,
    private proofService: PaymentProofService,
    private hostService: HostService,
    private router: Router
  ) {}

  /** New kind of account: saved at once, then straight to where that kind works. */
  async changeType(type: ProfileType) {
    if (!type || type === (this.profile.profileType || 'guest')) {
      return;
    }
    const t = (k: string, p?: object) => this.translate.instant(k, p) as string;
    const a = await this.alertCtrl.create({
      header: t('profileType.changeTitle'),
      message: t('profileType.changeMessage', { type: t('profileType.' + type) }),
      buttons: [{ text: t('common.cancel'), role: 'cancel' }, { text: t('profileType.change'), role: 'confirm' }]
    });
    await a.present();
    if ((await a.onDidDismiss()).role !== 'confirm' || !(await this.hostService.setProfileType(type))) {
      this.profile = { ...this.profile }; // puts the select back
      return;
    }
    this.profile = { ...this.profile, profileType: type };
    if (type === 'host') {
      this.router.navigate(['/entity'], { queryParams: { setup: 1 } });
    } else if (profileInfo(type).publishes.length) {
      this.router.navigateByUrl('/my-listings');
    }
  }

  /** Profile picture (saved from the profile modal), '' when there is none. */
  get photoUrl(): string {
    return ((this.profile as any).photoUrl as string) || '';
  }

  /** First letter of the name, shown on the avatar when there is no picture. */
  get initial(): string {
    return (this.profile.fullName || '?').trim().charAt(0).toUpperCase();
  }

  // ---- Payment helpers (extra fields live on the same profile record) ----

  /** The profile as "any": the payment extras (bank, expiry...) are not in the UserProfile type. */
  get extra(): any {
    return this.profile;
  }

  get payMethodId(): string {
    return this.extra.paymentMethod || '';
  }

  get payMethod(): PayMethod | undefined {
    return ALL_METHODS.find(m => m.id === this.payMethodId);
  }

  get payKind(): PayKind | '' {
    const m = this.payMethod;
    return m ? m.kind : '';
  }

  get payPlaceholder(): string {
    const m = this.payMethod;
    return (m && m.placeholder) || '';
  }

  /** One-line summary of the saved payment method, '' when there is none. */
  get paymentSummary(): string {
    const m = this.payMethod;
    if (!m) {
      return '';
    }
    const account = String(this.extra.paymentAccount || '');
    const shown = m.kind === 'card' ? (account ? '•••• ' + account.slice(-4) : '') : account;
    return [this.translate.instant(m.labelKey), shown, this.extra.paymentName]
      .filter(Boolean)
      .join(' · ');
  }

  get proofSizeLabel(): string {
    const kb = this.proofFile ? this.proofFile.size / 1024 : 0;
    return kb >= 1024 ? (kb / 1024).toFixed(1) + ' MB' : Math.max(1, Math.round(kb)) + ' KB';
  }

  get proofStatusLabel(): string {
    return this.translate.instant(
      this.extra.paymentProofStatus === 'verified' ? 'profile.pay.proofVerified' : 'profile.pay.proofPending'
    );
  }

  setEditPayment(value: boolean) {
    this.editPayment = value;
    if (!value) {
      this.proofFile = null;
      this.proofError = '';
    }
  }

  selectMethod(id: string) {
    const next = ALL_METHODS.find(m => m.id === id);
    if (!next) {
      return;
    }
    const previous = this.payMethod;
    const e = this.extra;
    e.paymentMethod = id;

    // The same fields mean different things for a wallet, a card and a bank account: start clean.
    if (!previous || previous.kind !== next.kind) {
      e.paymentAccount = '';
      e.paymentExpiry = '';
      e.paymentCardBrand = '';
      e.paymentBank = '';
      this.removeProof();
    }
    if (id !== 'card_other') {
      e.paymentCardBrand = '';
    }
    if (next.kind === 'cash') {
      e.paymentName = ''; // cash has no account and no holder name
    }
  }

  async onProofSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files && input.files[0];
    input.value = ''; // lets the user pick the same file again later
    if (!file) {
      return;
    }
    this.proofError = '';
    try {
      this.proofFile = await this.proofService.prepare(file);
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      this.proofError = this.translate.instant(
        code === 'type' ? 'profile.pay.errProofType'
          : code === 'size' ? 'profile.pay.errProofSize'
          : 'profile.pay.errProofRead'
      );
    }
  }

  removeProof() {
    this.proofFile = null;
    this.proofError = '';
    this.extra.paymentProofName = '';
    this.extra.paymentProofStatus = '';
  }

  /** Returns a message when the payment section is filled in wrongly, '' when it is fine. */
  private validatePayment(): string {
    if (!this.editPayment) {
      return ''; // the user chose not to update payment: nothing to check
    }
    const t = (key: string) => this.translate.instant(key) as string;
    const m = this.payMethod;
    if (!m) {
      return t('profile.pay.errChooseMethod');
    }

    const e = this.extra;
    const account = String(e.paymentAccount || '').replace(/\s+/g, '');
    const holder = String(e.paymentName || '').trim();

    if (m.kind === 'wallet') {
      if (!/^\d{9}$/.test(account.replace(/^\+?258/, '')) || !holder) {
        return t('profile.pay.errWallet');
      }
    } else if (m.kind === 'card') {
      if (!/^\d{4}$/.test(account) || !holder) {
        return t('profile.pay.errCard');
      }
      const expiry = String(e.paymentExpiry || '').trim();
      if (expiry && !/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) {
        return t('profile.pay.errCardExpiry');
      }
      if (m.id === 'card_other' && !String(e.paymentCardBrand || '').trim()) {
        return t('profile.pay.errCardBrand');
      }
    } else if (m.kind === 'bank') {
      if (!String(e.paymentBank || '').trim() || !account || !holder) {
        return t('profile.pay.errBank');
      }
      if (!this.proofFile && !e.paymentProofName) {
        return t('profile.pay.errProofRequired');
      }
    }
    return '';
  }

  ngOnInit() {
    this.geonamesService.getCountries().subscribe(list => {
      this.countries = list;
      this.isLoadingCountries = false;
      // If the saved profile already loaded before countries did, load
      // the matching provinces now that we can look the country up.
      if (this.profile.country) {
        this.loadProvincesForSavedCountry();
      }
    });

    this.authService.userId.pipe(take(1)).subscribe(uid => this.userId = uid);
    this.authService.token.pipe(take(1)).subscribe(t => this.token = t);

    this.profileSub = this.authService.userProfile.subscribe(profile => {
      this.profile = profile ? { ...profile } : {};
      this.org = this.copyOrg(this.profile['organization']);
      this.isLoading = false;
      if (this.profile.country && this.countries.length) {
        this.loadProvincesForSavedCountry();
      }
    });
  }

  ngOnDestroy() {
    this.profileSub.unsubscribe();
  }

  private loadProvincesForSavedCountry() {
    const match = this.countries.find(c => c.name === this.profile.country);
    if (!match) {
      return;
    }
    this.isLoadingProvinces = true;
    this.geonamesService.getChildren(match.geonameId).subscribe(list => {
      this.provinces = list;
      this.isLoadingProvinces = false;
    });
  }

  async openNationalityPicker() {
    if (this.isLoadingCountries) {
      return;
    }
    const items: PickerItem[] = this.countries.map(c => ({ id: c.geonameId, name: c.name }));
    const modal = await this.modalCtrl.create({
      component: CountryPickerModalComponent,
      componentProps: { items, title: this.translate.instant('profile.selectNationality') }
    });
    modal.onDidDismiss().then(res => {
      if (res.role === 'selected' && res.data) {
        this.profile.nationality = (res.data as PickerItem).name;
      }
    });
    await modal.present();
  }

  async openCountryPicker() {
    if (this.isLoadingCountries) {
      return;
    }
    const items: PickerItem[] = this.countries.map(c => ({ id: c.geonameId, name: c.name }));
    const modal = await this.modalCtrl.create({
      component: CountryPickerModalComponent,
      componentProps: { items, title: this.translate.instant('profile.selectCountry') }
    });
    modal.onDidDismiss().then(res => {
      if (res.role === 'selected' && res.data) {
        const selected = res.data as PickerItem;
        this.profile.country = selected.name;
        this.profile.city = '';
        this.provinces = [];
        this.isLoadingProvinces = true;
        this.geonamesService.getChildren(selected.id).subscribe(list => {
          this.provinces = list;
          this.isLoadingProvinces = false;
        });
      }
    });
    await modal.present();
  }

  async openProvincePicker() {
    if (!this.profile.country || this.isLoadingProvinces || this.provinces.length === 0) {
      return;
    }
    const items: PickerItem[] = this.provinces.map(p => ({ id: p.geonameId, name: p.name }));
    const modal = await this.modalCtrl.create({
      component: CountryPickerModalComponent,
      componentProps: { items, title: this.translate.instant('profile.selectProvince') }
    });
    modal.onDidDismiss().then(res => {
      if (res.role === 'selected' && res.data) {
        this.profile.city = (res.data as PickerItem).name;
      }
    });
    await modal.present();
  }

  /** Organisation + legal representative (every type except a private guest). */
  org: Organization = emptyOrganization();

  get isOrg(): boolean {
    return isOrganization(this.profile.profileType);
  }

  private copyOrg(o: Partial<Organization> | undefined): Organization {
    const e = emptyOrganization();
    return { ...e, ...(o || {}), representative: { ...e.representative, ...(o?.representative || {}) } };
  }

  /** Deletes the account after the person types the confirmation word. */
  async deleteAccount() {
    const t = (k: string) => this.translate.instant(k) as string;
    const word = t('privacy.confirmWord');
    const a = await this.alertCtrl.create({
      header: t('privacy.deleteTitle'),
      message: this.translate.instant('privacy.deleteConfirm', { word }) as string,
      inputs: [{ name: 'word', type: 'text', placeholder: word }],
      buttons: [{ text: t('common.cancel'), role: 'cancel' }, { text: t('privacy.deleteButton'), role: 'destructive' }]
    });
    await a.present();
    const res = await a.onDidDismiss();
    if (res.role !== 'destructive') {
      return;
    }
    if (String(res.data?.values?.word || '').trim().toUpperCase() !== word.toUpperCase()) {
      this.showAlert(t('privacy.wordMismatch'));
      return;
    }
    this.isSaving = true;
    const err = await this.authService.deleteAccount();
    this.isSaving = false;
    if (err === 'CREDENTIAL_TOO_OLD_LOGIN_AGAIN' || err === 'TOKEN_EXPIRED' || err === 'INVALID_ID_TOKEN') {
      this.showAlert(t('privacy.loginAgain'));
      return;
    }
    if (err) {
      this.showAlert(`${t('privacy.deleteFailed')} (${err})`);
      return;
    }
    this.showAlert(t('privacy.deleted'));
    this.router.navigateByUrl('/places/tabs/discover');
  }

  saveProfile() {
    if (!this.userId || !this.token) {
      return;
    }
    if (this.isOrg) {
      const org = cleanOrganization(this.org);
      if (typeof org === 'string') {
        this.showAlert(this.translate.instant(org));
        return;
      }
      this.profile['organization'] = org;
    }
    const problem = this.validatePayment();
    if (problem) {
      this.showAlert(problem);
      return;
    }

    const uid = this.userId;
    const token = this.token;
    this.isSaving = true;

    // A new proof is stored in its own node first; the profile is saved only if that worked.
    const proof = this.editPayment && this.payKind === 'bank' ? this.proofFile : null;
    const upload$: Observable<boolean> = proof
      ? this.proofService.save$(uid, token, proof)
      : of(true);

    upload$
      .pipe(
        switchMap(ok => {
          if (!ok) {
            return of(false);
          }
          if (proof) {
            this.extra.paymentProofName = proof.fileName;
            this.extra.paymentProofStatus = 'pending'; // waits for an admin to validate it
          }
          return this.authService.saveUserProfile(uid, token, this.profile).pipe(
            map(() => true),
            catchError(() => of(false))
          );
        })
      )
      .subscribe(ok => {
        this.isSaving = false;
        if (ok) {
          this.proofFile = null;
          this.editPayment = false;
          this.showAlert(this.translate.instant('profile.savedMessage'));
        } else {
          this.showAlert(this.translate.instant('profile.pay.errUpload'));
        }
      });
  }

  private showAlert(message: string) {
    this.alertCtrl.create({
      header: this.translate.instant('auth.notice'),
      message,
      buttons: [this.translate.instant('auth.okay')]
    }).then(a => a.present());
  }
}