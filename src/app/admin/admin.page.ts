import { Component } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { ModalController } from '@ionic/angular';
import { Observable, fromEvent, merge } from 'rxjs';
import { filter, map, startWith } from 'rxjs/operators';
import { AdminService, AdminSessionUser } from '../shared/admin/admin.service';
import { ProfileModalComponent } from './profile-modal/profile-modal.component';
import { COMPANY_NAME } from '../shared/brand';

const SECTIONS = ['overview', 'dashboard', 'users', 'listings', 'entities', 'premium', 'ads', 'governance'];

interface AuthState {
  loading: boolean;
  user: AdminSessionUser | null;
}

@Component({
  selector: 'app-admin',
  templateUrl: './admin.page.html',
  styleUrls: ['./admin.page.scss'],
})
export class AdminPage {
  /** Company in the footer. */
  readonly company = COMPANY_NAME;
  /** Used by the footer copyright line. */
  year = new Date().getFullYear();

  /** Today's date for the footer, e.g. "18 de outubro de 2026". */
  get todayLabel(): string {
    return new Date().toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  /** Current admin section, derived from the URL (/admin/<section>). */
  segment$: Observable<string>;

  /** Toolbar button state: still loading, logged out (user null) or logged in. */
  auth$: Observable<AuthState>;

  /** true while the device has a network connection, false when it drops (updates live). */
  online$: Observable<boolean>;

  constructor(
    private router: Router,
    private adminService: AdminService,
    private modalCtrl: ModalController
  ) {
    this.segment$ = this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(e => e.urlAfterRedirects),
      startWith(this.router.url),
      map(url => {
        const parts = url.split('?')[0].split('/');
        // /admin/saas/<section> for the Stay+ SaaS sections
        const section = parts[2] === 'saas' ? parts[3] : parts[2];
        return SECTIONS.includes(section) ? section : 'dashboard';
      })
    );

    this.auth$ = this.adminService.currentUser$().pipe(
      map((user): AuthState => ({ loading: false, user })),
      startWith<AuthState>({ loading: true, user: null })
    );

    this.online$ = merge(
      fromEvent(window, 'online').pipe(map(() => true)),
      fromEvent(window, 'offline').pipe(map(() => false))
    ).pipe(startWith(navigator.onLine));
  }

  goTo(url: string) {
    this.router.navigateByUrl(url);
  }

  /** Logged-in button: opens the profile modal; "Atualizar perfil" goes to /profile. */
  async openProfileModal(user: AdminSessionUser) {
    const modal = await this.modalCtrl.create({
      component: ProfileModalComponent,
      componentProps: { user },
    });
    await modal.present();

    const { role } = await modal.onWillDismiss();
    if (role === 'update') {
      this.router.navigateByUrl('/profile');
    }
  }
}