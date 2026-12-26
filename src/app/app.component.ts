import { Component, OnDestroy, OnInit } from '@angular/core';
import { AuthService } from './auth/auth.service';
import { Router } from '@angular/router';
import { SplashScreen } from '@capacitor/splash-screen';
import { ActionSheetController, AlertController, Platform } from '@ionic/angular';
import { firstValueFrom, Observable, Subscription, take } from 'rxjs';
import { map } from 'rxjs/operators';
import { TranslateService } from '@ngx-translate/core';
import { AdminService } from './shared/admin/admin.service';
import { SyncService } from './shared/offline/sync.service';
import { OfflineDataService } from './shared/offline/offline-data.service';
import { HostService } from './shared/host/host.service';
import { Brand, BrandingService } from './shared/saas/branding.service';
import { ServiceId, servicesMap } from './shared/saas/entity.model';
import { PlanService } from './shared/saas/plan.service';
import { ChatService } from './shared/saas/chat.service';
import { PlanId } from './shared/saas/plans';
import { COMPANY_NAME } from './shared/brand';


interface LangOption {
  code: string;
  label: string;
  flag: string;
}

import { ContentNode, profileInfo, ProfileType } from './shared/profile/profile-types';
import { goToLogin } from './auth/login-redirect';
@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
})
export class AppComponent implements OnInit, OnDestroy {
  /** Company line at the bottom of the menu. */
  readonly company = COMPANY_NAME;
  private authSub: Subscription = new Subscription;
  private profileSub: Subscription = new Subscription;
  private previousAuthState = false;
  isAuthenticated = false;
  userName = '';
  currentLang = 'pt';

  isAdmin$!: Observable<boolean>;
  isHost$!: Observable<boolean>;
  profileType$!: Observable<ProfileType>;
  publishes$!: Observable<ContentNode[]>;
  readonly profileIcon = (t: string) => profileInfo(t).icon;
  brand$!: Observable<Brand>;
  /** Services on/off for the current entity (menu items). */
  on: Record<ServiceId, boolean> = servicesMap(null);
  clientPlan$!: Observable<PlanId>;
  unreadChats$!: Observable<number>;
  /** True for free users: the guides / reports are Premium only. */
  guidesLocked$!: Observable<boolean>;
  reportsLocked$!: Observable<boolean>;
  private unreadTimer: ReturnType<typeof setInterval> | null = null;

  readonly languages: LangOption[] = [
  { code: 'pt',  label: 'Português',              flag: '🇵🇹' },
  { code: 'en',  label: 'English',                flag: '🇬🇧' },
  { code: 'it',  label: 'Italiano',               flag: '🇮🇹' },
  { code: 'de',  label: 'Deutsch',                flag: '🇩🇪' },
  { code: 'es',  label: 'Español',                flag: '🇪🇸' },
  { code: 'fr',  label: 'Français',               flag: '🇫🇷' },
  { code: 'nl',  label: 'Nederlands',             flag: '🇳🇱' },
  { code: 'pl',  label: 'Polski',                 flag: '🇵🇱' },
  { code: 'el',  label: 'Ελληνικά',               flag: '🇬🇷' },
  { code: 'ru',  label: 'Русский',                flag: '🇷🇺' },
  { code: 'zh-CN',  label: '中文',                    flag: '🇨🇳' },
  { code: 'ja',  label: '日本語',                  flag: '🇯🇵' },
  { code: 'ko',  label: '한국어',                 flag: '🇰🇷' },
  { code: 'ar',  label: 'العربية',               flag: '🇸🇦' },
  { code: 'hi',  label: 'हिन्दी',                flag: '🇮🇳' },
  { code: 'sw',  label: 'Kiswahili',             flag: '🇹🇿' },
  { code: 'af',  label: 'Afrikaans',             flag: '🇿🇦' },
  { code: 'am',  label: 'አማርኛ',                 flag: '🇪🇹' },
  { code: 'fil', label: 'Filipino',              flag: '🇵🇭' },
  { code: 'id',  label: 'Bahasa Indonesia',      flag: '🇮🇩' }
];

   constructor(
    private platform: Platform,
    private authService: AuthService,
    private router: Router,
    private translate: TranslateService,
    private actionSheetCtrl: ActionSheetController,
    private adminService: AdminService,
    private syncService: SyncService,
    private offlineData: OfflineDataService,
    private alertCtrl: AlertController,
    private hostService: HostService,
    public branding: BrandingService,
    private planService: PlanService,
    private chatService: ChatService
  ) {
    this.initializeApp();
    this.initializeLanguage();
  }

  initializeApp() {
    this.platform.ready().then(() => {
      SplashScreen.hide();
    });
  }

initializeLanguage(): void {
  const availableLanguages = this.languages.map(language => language.code);

  this.translate.addLangs(availableLanguages);
  this.translate.setDefaultLang('pt');

  const savedLang = localStorage.getItem('sd_lang');

  const langToUse =
    savedLang && availableLanguages.includes(savedLang)
      ? savedLang
      : 'pt';

  this.translate.use(langToUse).subscribe({
    next: translations => {
      this.currentLang = langToUse;
      console.log(`Idioma inicial carregado: ${langToUse}`, translations);
    },
    error: error => {
      console.error(
        `Erro ao carregar o idioma inicial ${langToUse}:`,
        error
      );

      this.currentLang = 'pt';
      localStorage.setItem('sd_lang', 'pt');
      this.translate.use('pt');
    }
  });
}

  async openLanguageSwitcher() {
    const buttons = this.languages.map(lang => ({
      text: `${lang.flag}  ${lang.label}`,
      handler: () => this.setLanguage(lang.code)
    }));

    buttons.push({
      text: this.translate.instant('menu.cancel') || 'Cancel',
      handler: () => {},
      // @ts-ignore
      role: 'cancel'
    } as any);

    const actionSheet = await this.actionSheetCtrl.create({
      header: this.translate.instant('menu.chooseLanguage'),
      buttons
    });
    await actionSheet.present();
  }

  setLanguage(code: string): void {
  if (!this.languages.some(language => language.code === code)) {
    console.error(`Idioma n\u00E3o suportado: ${code}`);
    return;
  }

  this.translate.use(code).subscribe({
    next: translations => {
      console.log(`Idioma carregado: ${code}`, translations);

      this.currentLang = code;
      localStorage.setItem('sd_lang', code);
    },
    error: error => {
      console.error(`Erro ao carregar assets/i18n/${code}.json`, error);

      this.currentLang = 'pt';
      localStorage.setItem('sd_lang', 'pt');
      this.translate.use('pt');
    }
  });
}

  get currentLangFlag(): string {
    return this.languages.find(l => l.code === this.currentLang)?.flag || '\uD83C\uDF0D';
  }

  ngOnInit() {
    this.authService.autoLogin().subscribe();

    // Sends the changes made without network as soon as possible.
    this.syncService.start();

    this.authSub = this.authService.userIsAuthenticated.subscribe(isAuth => {
      this.isAuthenticated = isAuth;
      if (!isAuth && this.previousAuthState !== isAuth) {
        this.router.navigateByUrl('/auth');
      }
    });

    this.authService.userIsAuthenticated.pipe(take(1)).subscribe(isAuth => {
      this.isAuthenticated = isAuth;
    });

    this.profileSub = this.authService.userProfile.subscribe(profile => {
      this.userName = profile?.fullName || '';
    });

    this.isAdmin$ = this.adminService.isCurrentUserAdmin$;
    this.isHost$ = this.hostService.isHost$;
    this.profileType$ = this.hostService.profileType$;
    this.publishes$ = this.hostService.publishes$;
    this.brand$ = this.branding.brand$;
    this.branding.services$.subscribe(on => (this.on = on));
    this.clientPlan$ = this.planService.clientPlan$;
    this.unreadChats$ = this.chatService.unread$;
    // small lock in the menu next to the Premium-only services
    this.guidesLocked$ = this.planService.unlocked$('jobs').pipe(map(v => v === false));
    this.reportsLocked$ = this.planService.unlocked$('reports').pipe(map(v => v === false));
    // Unread messages badge: checked at login and then every minute.
    this.authService.userIsAuthenticated.subscribe(isAuth => {
      if (this.unreadTimer) {
        clearInterval(this.unreadTimer);
        this.unreadTimer = null;
      }
      if (isAuth) {
        this.chatService.refreshUnread();
        this.unreadTimer = setInterval(() => this.chatService.refreshUnread(), 60_000);
      }
    });
    this.branding.init().catch(err => console.warn('[Branding] could not load the entity brand', err));
  }

  onBecomeHost() {
    this.hostService.askToBecomeHost();
  }

  async onLogout() {
    // Changes made offline belong to this account: they are kept on the device
    // and sent the next time this account logs in. Try to send them now first.
    const userId = await firstValueFrom(this.authService.userId);
    const allSent = await this.syncService.flushAndCheck();
    if (allSent) {
      this.authService.logout();
      return;
    }
    const pending = this.offlineData.pendingFor(userId).length;
    const alert = await this.alertCtrl.create({
      header: this.translate.instant('offline.logoutTitle'),
      message: this.translate.instant('offline.logoutMessage', { count: pending }),
      buttons: [
        { text: this.translate.instant('offline.cancel'), role: 'cancel' },
        { text: this.translate.instant('menu.logout'), handler: () => this.authService.logout() }
      ]
    });
    await alert.present();
  }

  onLogin() {
    goToLogin(this.router);
  }

  ngOnDestroy() {
    if (this.authSub) {
      this.authSub.unsubscribe();
    }
    if (this.profileSub) {
      this.profileSub.unsubscribe();
    }
  }
}