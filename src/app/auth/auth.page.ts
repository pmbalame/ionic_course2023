import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AlertController, ModalController } from '@ionic/angular';
import { NgForm } from '@angular/forms';
import { TranslateService } from '@ngx-translate/core';
import { AuthResponseData, AuthService, AuthErrorResponse } from './auth.service';
import { LanguagePickerComponent, LanguageOption } from '../shared/language-picker/language-picker.component';

import { DEFAULT_PHONE_PREFIX, SHOW_FACEBOOK_X_LOGIN } from '../shared/brand';
import { PROFILE_TYPES } from '../shared/profile/profile-types';
import { cleanOrganization, emptyOrganization, isOrganization } from '../shared/profile/organization';
@Component({
  selector: 'app-auth',
  templateUrl: './auth.page.html',
  styleUrls: ['./auth.page.scss']
})
export class AuthPage implements OnInit {
  readonly profileTypes = PROFILE_TYPES;
  readonly showFacebookX = SHOW_FACEBOOK_X_LOGIN;

  /** Phone sign-in: hidden until the button is pressed; then number, then SMS code. */
  phoneStep: 'off' | 'number' | 'code' = 'off';
  phoneNumber = '';
  phoneCode = '';
  phoneBusy = false;
  isLoading = false;
  isLogin = true;
  currentStep = 1;

  // Total steps in the SIMPLIFIED signup flow. Everything beyond basic
  // account + name/age-range now lives in the post-signup "complete your
  // profile" flow instead of blocking account creation.
  totalSteps = 2;

  // 'idle' | 'loading' | 'success' Ã¢â‚¬â€ drives the custom overlay
  loginState: 'idle' | 'loading' | 'success' = 'idle';
  signupState: 'idle' | 'loading' = 'idle';

  // Minimal signup data. Anything not required to create the account
  // (birthday, nationality, ID number, occupation, phone numbers,
  // country/province, payment info) has been moved to a separate
  // "complete your profile" flow filled in after the user is already
  // logged in Ã¢â‚¬â€ see UserProfile / a future ProfilePage.
  signupData = {
    email: '',
    password: '',
    confirmPassword: '',
    profileType: '',
    fullName: '',
    ageRange: '',
    /** Company/institution data, for every type except a private guest. */
    org: emptyOrganization()
  };

  ageRangeOptions = ['18-24', '25-34', '35-44', '45-54', '55-64', '65+'];

  // Available languages, each with a flag-icons CSS class (see
  // https://github.com/lipis/flag-icons). We use image-based flag icons
  // instead of emoji because emoji flags are prone to character-encoding
  // corruption across different editors/platforms/builds.
  languages = [
     { code: 'pt', name: 'Portugu\u00EAs (PT)', flagClass: 'fi fi-pt' },
  { code: 'en', name: 'English', flagClass: 'fi fi-gb' },
  { code: 'es', name: 'Espa\u00F1ol', flagClass: 'fi fi-es' },
  { code: 'fr', name: 'Fran\u00E7ais', flagClass: 'fi fi-fr' },
  { code: 'de', name: 'Deutsch', flagClass: 'fi fi-de' },
  { code: 'it', name: 'Italiano', flagClass: 'fi fi-it' },
  { code: 'nl', name: 'Nederlands', flagClass: 'fi fi-nl' },
  { code: 'pl', name: 'Polski', flagClass: 'fi fi-pl' },
  { code: 'el', name: '\u0395\u03BB\u03BB\u03B7\u03BD\u03B9\u03BA\u03AC', flagClass: 'fi fi-gr' },
  { code: 'ru', name: '\u0420\u0443\u0441\u0441\u043A\u0438\u0439', flagClass: 'fi fi-ru' },
  { code: 'ar', name: '\u0627\u0644\u0639\u0631\u0628\u064A\u0629', flagClass: 'fi fi-sa' },
  { code: 'hi', name: '\u0939\u093F\u0928\u094D\u0926\u0940', flagClass: 'fi fi-in' },
  { code: 'id', name: 'Bahasa Indonesia', flagClass: 'fi fi-id' },
  { code: 'fil', name: 'Filipino', flagClass: 'fi fi-ph' },
  { code: 'zh-CN', name: '\u7B80\u4F53\u4E2D\u6587', flagClass: 'fi fi-cn' },
  { code: 'ja', name: '\u65E5\u672C\u8A9E', flagClass: 'fi fi-jp' },
  { code: 'ko', name: '\uD55C\uAD6D\uC5B4', flagClass: 'fi fi-kr' },
  { code: 'sw', name: 'Kiswahili', flagClass: 'fi fi-ke' },
  { code: 'am', name: '\u12A0\u121B\u122D\u129B', flagClass: 'fi fi-et' },
  { code: 'af', name: 'Afrikaans', flagClass: 'fi fi-za' }
  ];

  constructor(
    private authService: AuthService,
    private router: Router,
    private alertCtrl: AlertController,
    private translate: TranslateService,
    private modalCtrl: ModalController,
    private route: ActivatedRoute
  ) {}

  /** Page to open after sign-in: the protected page that sent us here, else Discover.
   *  Only app paths are accepted ("/x", never "//host" or a full URL). */
  private afterLoginUrl(): string {
    return this.returnUrl || '/places/tabs/discover';
  }

  /** The page a guest came from, if it is an app path ("/x", never "//host" or a full URL). */
  get returnUrl(): string {
    const back = this.route.snapshot.queryParamMap.get('returnUrl') || '';
    return /^\/(?!\/)/.test(back) && !back.startsWith('/auth') ? back : '';
  }

  async openLanguagePicker() {
    const modal = await this.modalCtrl.create({
      component: LanguagePickerComponent,
      componentProps: {
        languages: this.languages,
        currentCode: this.currentLanguage.code,
        suggestedCodes: ['pt', 'en']
      },
      breakpoints: [0, 0.75, 1],
      initialBreakpoint: 0.75
    });
    await modal.present();

    const { data, role } = await modal.onWillDismiss();
    if (role === 'select' && data) {
      this.selectLanguage(data.code);
    }
  }

  ngOnInit() {}

  get currentLanguage() {
    return this.languages.find(l => l.code === this.translate.currentLang) || this.languages[0];
  }

  selectLanguage(code: string) {
    this.translate.use(code);
  }

  onSwitchAuthMode() {
    this.isLogin = !this.isLogin;
    this.currentStep = 1;
  }

  onSocialLogin(provider: 'google' | 'facebook' | 'twitter' | 'apple') {
    this.loginState = 'loading';

    let signIn$;
    switch (provider) {
      case 'google':
        signIn$ = this.authService.signInWithGoogle();
        break;
      case 'facebook':
        signIn$ = this.authService.signInWithFacebook();
        break;
      case 'twitter':
        signIn$ = this.authService.signInWithTwitter();
        break;
      case 'apple':
        signIn$ = this.authService.signInWithApple();
        break;
    }

    signIn$.subscribe(profile => {
      if (profile) {
        this.loginState = 'success';
        setTimeout(() => {
          this.router.navigateByUrl(this.afterLoginUrl());
        }, 1000);
      } else {
        this.loginState = 'idle';
        this.showAlert(this.signInErrorMessage('auth.couldNotSocialLogin'));
      }
    });
  }

  /** "+258 84 123 4567", "84 123 4567" or "00258..." -> "+258841234567". */
  normalizePhone(raw: string): string {
    let n = (raw || '').replace(/[\s()-]/g, '');
    if (n.startsWith('00')) n = '+' + n.slice(2);
    if (!n.startsWith('+')) n = DEFAULT_PHONE_PREFIX + n.replace(/^0+/, '');
    return /^\+[0-9]{8,15}$/.test(n) ? n : '';
  }

  async onSendPhoneCode() {
    const phone = this.normalizePhone(this.phoneNumber);
    if (!phone) {
      this.showAlert(this.translate.instant('auth.phoneInvalid'));
      return;
    }
    this.phoneBusy = true;
    try {
      const result = await this.authService.startPhoneSignIn(phone, 'recaptcha-container');
      if (result === 'code-sent') {
        this.phoneStep = 'code';
      } else {
        this.afterPhoneLogin();
      }
    } catch {
      this.showAlert(this.signInErrorMessage('auth.phoneSendFailed'));
    } finally {
      this.phoneBusy = false;
    }
  }

  async onConfirmPhoneCode() {
    const code = (this.phoneCode || '').replace(/\s/g, '');
    if (!/^[0-9]{6}$/.test(code)) {
      this.showAlert(this.translate.instant('auth.phoneCodeInvalid'));
      return;
    }
    this.phoneBusy = true;
    const profile = await this.authService.confirmPhoneCode(code, this.normalizePhone(this.phoneNumber));
    this.phoneBusy = false;
    if (profile) {
      this.afterPhoneLogin();
    } else {
      this.showAlert(this.signInErrorMessage('auth.phoneCodeWrong'));
    }
  }

  private afterPhoneLogin() {
    this.phoneStep = 'off';
    this.phoneCode = '';
    this.loginState = 'success';
    setTimeout(() => this.router.navigateByUrl(this.afterLoginUrl()), 1000);
  }

  /**
   * Turns the Google/phone error code into a message that says what to fix.
   * The code is shown too, so a screenshot tells us exactly what happened.
   */
  private signInErrorMessage(fallbackKey: string): string {
    const code = this.authService.lastSignInError || '';
    const has = (...parts: string[]) => parts.some(p => code.toLowerCase().includes(p.toLowerCase()));
    let key = fallbackKey;
    if (has('canceled', 'cancelled', 'popup-closed', '12501')) return '';
    if (has('operation-not-allowed', 'configuration-not-found')) key = 'auth.providerOff';
    else if (has('unauthorized-domain')) key = 'auth.domainNotAuthorized';
    else if (has('account-exists-with-different-credential')) key = 'auth.otherMethodSameEmail';
    else if (has('invalid-credential', 'invalid-oauth', 'app not active', 'app_not_active', 'invalid key hash')) key = 'auth.providerNotReady';
    else if (code === '10' || has('developer_error', 'app-not-authorized', 'missing-client-identifier', 'invalid-app-credential')) key = 'auth.appNotRegistered';
    else if (has('invalid-phone-number')) key = 'auth.phoneInvalid';
    else if (has('invalid-verification-code')) key = 'auth.phoneCodeWrong';
    else if (has('code-expired', 'session-expired')) key = 'auth.phoneCodeExpired';
    else if (has('too-many-requests', 'quota-exceeded')) key = 'auth.tooManyAttempts';
    else if (has('network')) key = 'auth.networkError';
    const text = this.translate.instant(key);
    return code ? `${text} (${code})` : text;
  }

  onNextStep() {
    if (this.currentStep === 1) {
      if (!this.signupData.email || !this.signupData.password || !this.signupData.profileType) {
        this.showAlert(this.translate.instant('auth.fillAllFields'));
        return;
      }
      if (this.signupData.password !== this.signupData.confirmPassword) {
        this.showAlert(this.translate.instant('auth.passwordsDontMatch'));
        return;
      }
      if (this.signupData.password.length < 6) {
        this.showAlert(this.translate.instant('auth.passwordMinLength'));
        return;
      }
    }
    this.currentStep++;
  }

  onPrevStep() {
    this.currentStep--;
  }

  onLogin(form: NgForm) {
    if (!form.valid) {
      return;
    }

    this.loginState = 'loading';

    this.authService.login(form.value.email, form.value.password).subscribe(
      (resData: AuthResponseData) => {
        this.authService.checkEmailVerified(resData.idToken).subscribe((isVerified: boolean) => {
          if (!isVerified) {
            this.loginState = 'idle';
            this.authService.logout();
            this.alertCtrl.create({
              header: this.translate.instant('auth.emailNotVerifiedTitle'),
              message: this.translate.instant('auth.emailNotVerifiedMessage'),
              buttons: [
                { text: this.translate.instant('auth.resendEmail'), handler: () => { this.authService.sendVerificationEmail(resData.idToken).subscribe(); } },
                { text: this.translate.instant('auth.ok') }
              ]
            }).then((a: any) => a.present());
          } else {
            this.loginState = 'success';
            setTimeout(() => {
              this.router.navigateByUrl(this.afterLoginUrl());
            }, 1000);
          }
        });
      },
      (errRes: AuthErrorResponse & { status?: number }) => {
        this.loginState = 'idle';
        // Without network there is no Firebase error body (errRes.error is a ProgressEvent).
        if (errRes && errRes.status === 0) {
          this.showAlert(this.translate.instant('offline.loginNeedsConnection'));
          return;
        }
        const code = errRes?.error?.error?.message;
        let message = this.authError(code, 'auth.couldNotLogin');
        if (code === 'EMAIL_NOT_FOUND') {
          message = this.translate.instant('auth.emailNotFound');
        } else if (code === 'INVALID_PASSWORD' || code === 'INVALID_LOGIN_CREDENTIALS') {
          message = this.translate.instant('auth.invalidPassword');
        }
        this.showAlert(message);
      }
    );
  }

  onSignup() {
    const asOrg = this.isOrgSignup;
    // An organisation's "full name" is its legal representative's; age range is for private guests.
    if (asOrg) {
      this.signupData.fullName = this.signupData.org.representative.name;
    }
    const org = asOrg ? cleanOrganization({ ...this.signupData.org, email: this.signupData.org.email || this.signupData.email }) : null;
    if (typeof org === 'string') {
      this.showAlert(this.translate.instant(org));
      return;
    }
    if (!this.signupData.fullName || (!asOrg && !this.signupData.ageRange)) {
      this.showAlert(this.translate.instant('auth.fillAllFields'));
      return;
    }

    this.signupState = 'loading';

    this.authService.signup(this.signupData.email, this.signupData.password).subscribe(
      (resData: AuthResponseData) => {
        this.authService.sendVerificationEmail(resData.idToken).subscribe();
        // Only the minimal signup fields are saved now. Everything else
        // (birthday, nationality, ID number, occupation, phone numbers,
        // country/province, payment info) is filled in later via the
        // "complete your profile" flow, once the user is logged in.
        this.authService.saveUserProfile(resData.localId, resData.idToken, {
          fullName: this.signupData.fullName,
          ...(org ? { organization: org, phone: org.representative.phone } : { ageRange: this.signupData.ageRange }),
          profileType: this.signupData.profileType,
          email: this.signupData.email
        }).subscribe();
        this.signupState = 'idle';
        this.alertCtrl.create({
          header: this.translate.instant('auth.verifyEmailTitle'),
          message: this.translate.instant('auth.verifyEmailMessage', { email: this.signupData.email }),
          buttons: [{ text: this.translate.instant('auth.goToLogin'), handler: () => { this.isLogin = true; this.currentStep = 1; } }]
        }).then((alertEl: any) => alertEl.present());
      },
      (errRes: AuthErrorResponse & { status?: number }) => {
        this.signupState = 'idle';
        if (errRes && errRes.status === 0) {
          this.showAlert(this.translate.instant('offline.loginNeedsConnection'));
          return;
        }
        const code = errRes?.error?.error?.message;
        let message = this.authError(code, 'auth.couldNotSignup');
        if (code === 'EMAIL_EXISTS') {
          message = this.translate.instant('auth.emailExists');
        }
        this.showAlert(message);
      }
    );
  }

  /** Step 2 asks for the organisation and its legal representative instead of personal data. */
  get isOrgSignup(): boolean {
    return isOrganization(this.signupData.profileType);
  }

  onContinueAsGuest() {
    this.router.navigateByUrl(this.returnUrl.startsWith('/places') ? this.returnUrl : '/places/tabs/discover');
  }

  /**
   * Message for a Firebase Auth error code. Setup problems of a new Firebase project
   * (sign-in method off, key restricted to other sites) get a clear hint; unknown codes
   * are shown after the general message, so they can be reported.
   */
  private authError(code: string | undefined, fallbackKey: string): string {
    const c = (code || '').split(' ')[0];
    const t = (k: string) => this.translate.instant(k);
    if (c === 'OPERATION_NOT_ALLOWED' || c === 'CONFIGURATION_NOT_FOUND' || c === 'ADMIN_ONLY_OPERATION') {
      return `${t('auth.signInMethodOff')} (${c})`;
    }
    if (c === 'WEAK_PASSWORD') { return t('auth.passwordMinLength'); }
    if (c === 'INVALID_EMAIL' || c === 'MISSING_EMAIL') { return t('auth.emailInvalid'); }
    if (c.startsWith('TOO_MANY_ATTEMPTS')) { return t('auth.tooManyAttempts'); }
    if (/API_KEY|REFERER|referer|PERMISSION_DENIED/.test(code || '')) { return t('auth.keyBlocked'); }
    return c ? `${t(fallbackKey)} (${c})` : t(fallbackKey);
  }

  private showAlert(message: string) {
    if (!message) return; // the user closed the Google window: nothing to say
    this.alertCtrl.create({
      header: this.translate.instant('auth.notice'),
      message,
      buttons: [this.translate.instant('auth.okay')]
    }).then((alertEl: any) => alertEl.present());
  }
}
