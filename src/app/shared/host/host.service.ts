import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { combineLatest, firstValueFrom, Observable } from 'rxjs';
import { distinctUntilChanged, map } from 'rxjs/operators';

import { AuthService } from '../../auth/auth.service';

/** The two kinds of account chosen at sign-up. */
export type ProfileType = 'guest' | 'host';

/**
 * Business rule of Stay+:
 *  - a GUEST ("Convidado") looks for places/services and books them;
 *  - a HOST ("Anfitrião") also publishes his own places/services and their prices,
 *    and sees the bookings made on them.
 * Only hosts see the "My offers" tab and can create or edit offers.
 * A guest can become a host from the menu.
 */
@Injectable({ providedIn: 'root' })
export class HostService {
  constructor(
    private auth: AuthService,
    private alertCtrl: AlertController,
    private translate: TranslateService,
    private router: Router
  ) {}

  /** True when the logged-in user has a host profile. */
  get isHost$(): Observable<boolean> {
    return combineLatest([this.auth.userIsAuthenticated, this.auth.userProfile]).pipe(
      map(([isAuth, profile]) => isAuth && profile?.['profileType'] === 'host'),
      distinctUntilChanged()
    );
  }

  /** Turns the current account into a host account (keeps the rest of the profile). */
  async becomeHost(): Promise<boolean> {
    const userId = await firstValueFrom(this.auth.userId);
    const token = await firstValueFrom(this.auth.token);
    if (!userId || !token) {
      return false;
    }
    const profile = (await firstValueFrom(this.auth.userProfile)) || {};
    const saved = await firstValueFrom(
      this.auth.saveUserProfile(userId, token, { ...profile, profileType: 'host' })
    );
    return saved !== null;
  }

  /** Explains that publishing offers is for hosts and offers to switch. */
  async askToBecomeHost(): Promise<void> {
    const t = (k: string) => this.translate.instant(k) as string;
    const alert = await this.alertCtrl.create({
      header: t('host.becomeHostTitle'),
      message: t('host.becomeHostMessage'),
      buttons: [
        { text: t('host.notNow'), role: 'cancel' },
        {
          text: t('host.becomeHost'),
          handler: () => {
            this.becomeHost().then(ok => {
              if (ok) {
                // First the entity (name, logo, theme), then the offers.
                this.router.navigate(['/entity'], { queryParams: { setup: 1 } });
              }
            });
          }
        }
      ]
    });
    await alert.present();
  }
}
