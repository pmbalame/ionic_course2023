import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { combineLatest, firstValueFrom, Observable } from 'rxjs';
import { distinctUntilChanged, map } from 'rxjs/operators';

import { AuthService } from '../../auth/auth.service';
import { ContentNode, profileInfo, ProfileType } from '../profile/profile-types';

export type { ProfileType } from '../profile/profile-types';

/**
 * Business rule of Stay+ (all kinds in shared/profile/profile-types.ts):
 *  - a GUEST looks for places/services and books them (every account can book);
 *  - a HOST also publishes lodging (offers, rooms, prices) and sees the bookings made on them;
 *  - organizers, employers, providers, health units, schools, faith places and institutions
 *    publish in their own section ("My listings").
 * Only hosts see the "My offers" tab. The type can be changed in the profile.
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

  /** Kind of the logged-in account ('guest' when logged out or unknown). */
  get profileType$(): Observable<ProfileType> {
    return combineLatest([this.auth.userIsAuthenticated, this.auth.userProfile]).pipe(
      map(([isAuth, profile]) => (isAuth ? profileInfo(profile?.['profileType']).id : 'guest')),
      distinctUntilChanged()
    );
  }

  /** Sections the account publishes in (events, jobListings...); empty for guests and hosts. */
  get publishes$(): Observable<ContentNode[]> {
    return this.profileType$.pipe(map(t => profileInfo(t).publishes));
  }

  /** Changes the kind of account (keeps the rest of the profile). */
  async setProfileType(type: ProfileType): Promise<boolean> {
    const userId = await firstValueFrom(this.auth.userId);
    const token = await firstValueFrom(this.auth.token);
    if (!userId || !token) {
      return false;
    }
    const profile = (await firstValueFrom(this.auth.userProfile)) || {};
    const saved = await firstValueFrom(this.auth.saveUserProfile(userId, token, { ...profile, profileType: type }));
    return saved !== null;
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
