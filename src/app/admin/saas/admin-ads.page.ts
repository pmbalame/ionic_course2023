import { Component } from '@angular/core';
import { AlertController, ToastController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';

import { Ad, AdPlacement, AdsService } from '../../shared/saas/ads.service';

const EMPTY: Partial<Ad> = { title: '', text: '', imageUrl: '', linkUrl: '', advertiser: '', placement: 'all', active: true, startsAt: '', endsAt: '' };

/** Adverts (monetisation): shown to free users only. */
@Component({
  selector: 'app-admin-ads',
  template: `
    <ion-content class="ion-padding">
      <h2>{{ 'admin.adsTitle' | translate }}</h2>
      <p class="hint">{{ 'admin.adsHint' | translate }}</p>

      <ion-list class="form" lines="full">
        <ion-item><ion-input [label]="('admin.adTitle' | translate) + ' *'" labelPlacement="stacked" [(ngModel)]="form.title" maxlength="60"></ion-input></ion-item>
        <ion-item><ion-input [label]="'admin.adText' | translate" labelPlacement="stacked" [(ngModel)]="form.text" maxlength="120"></ion-input></ion-item>
        <ion-item><ion-input [label]="'admin.adAdvertiser' | translate" labelPlacement="stacked" [(ngModel)]="form.advertiser" maxlength="40"></ion-input></ion-item>
        <ion-item><ion-input [label]="'admin.adImage' | translate" labelPlacement="stacked" type="url" [(ngModel)]="form.imageUrl" placeholder="https://..."></ion-input></ion-item>
        <ion-item><ion-input [label]="'admin.adLink' | translate" labelPlacement="stacked" type="url" [(ngModel)]="form.linkUrl" placeholder="https://..."></ion-input></ion-item>
        <ion-item>
          <ion-select [label]="'admin.adPlacement' | translate" labelPlacement="stacked" [(ngModel)]="form.placement" interface="popover">
            <ion-select-option *ngFor="let p of placements" [value]="p">{{ ('admin.place_' + p) | translate }}</ion-select-option>
          </ion-select>
        </ion-item>
        <ion-item>
          <div class="dates">
            <label>{{ 'reports.from' | translate }} <input type="date" [(ngModel)]="form.startsAt" /></label>
            <label>{{ 'reports.to' | translate }} <input type="date" [(ngModel)]="form.endsAt" /></label>
          </div>
        </ion-item>
        <ion-item><ion-toggle [(ngModel)]="form.active">{{ 'admin.adActive' | translate }}</ion-toggle></ion-item>
        <ion-note color="danger" class="err" *ngIf="error">{{ error | translate }}</ion-note>
        <div class="buttons">
          <ion-button fill="clear" color="medium" *ngIf="form.id" (click)="reset()">{{ 'common.cancel' | translate }}</ion-button>
          <ion-button (click)="save()">{{ (form.id ? 'common.save' : 'admin.adCreate') | translate }}</ion-button>
        </div>
      </ion-list>

      <div class="sp-empty" *ngIf="ads.length === 0"><ion-icon name="megaphone-outline"></ion-icon><p>{{ 'common.emptyList' | translate }}</p></div>
      <ion-list>
        <ion-item *ngFor="let a of ads">
          <ion-thumbnail slot="start" *ngIf="a.imageUrl"><img [src]="a.imageUrl" alt="" /></ion-thumbnail>
          <ion-label>
            <h3>{{ a.title }} <ion-badge [color]="a.active ? 'success' : 'medium'">{{ (a.active ? 'admin.adOn' : 'admin.adOff') | translate }}</ion-badge></h3>
            <p>{{ ('admin.place_' + a.placement) | translate }} · {{ a.startsAt || '…' }} – {{ a.endsAt || '…' }}</p>
            <p>{{ a.text }}</p>
          </ion-label>
          <ion-button slot="end" fill="clear" (click)="editAd(a)"><ion-icon name="create-outline" slot="icon-only"></ion-icon></ion-button>
          <ion-button slot="end" fill="clear" color="danger" (click)="remove(a)"><ion-icon name="trash-outline" slot="icon-only"></ion-icon></ion-button>
        </ion-item>
      </ion-list>
    </ion-content>
  `,
  styles: [`.hint { color: var(--ion-color-medium); font-size: 13px; }
    .form { border-radius: 12px; margin-bottom: 20px; max-width: 700px; }
    .dates { display: flex; gap: 16px; padding: 8px 0; font-size: 13px; }
    .buttons { display: flex; justify-content: flex-end; padding: 8px; }
    .err { display: block; padding: 6px 16px; font-size: 12px; }`]
})
export class AdminAdsPage {
  readonly placements: AdPlacement[] = ['all', 'discover', 'place', 'bookings', 'content'];
  ads: Ad[] = [];
  form: Partial<Ad> = { ...EMPTY };
  error = '';

  constructor(
    private adsService: AdsService,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController,
    private translate: TranslateService
  ) {}

  /** Loads the ads. */
  async ionViewWillEnter() {
    this.ads = (await this.adsService.all(true)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  /** Empties the form. */
  reset() {
    this.form = { ...EMPTY };
    this.error = '';
  }

  /** Puts an ad in the form. */
  editAd(a: Ad) {
    this.form = { ...a };
  }

  /** Empty or https link. */
  private validUrl(u?: string): boolean {
    return !u || /^https:\/\/[^\s]+$/.test(u);
  }

  /** Saves the ad. */
  async save() {
    if (!this.form.title?.trim()) {
      this.error = 'admin.adErrTitle';
      return;
    }
    if (!this.validUrl(this.form.imageUrl) || !this.validUrl(this.form.linkUrl)) {
      this.error = 'admin.adErrUrl';
      return;
    }
    this.error = '';
    try {
      await this.adsService.save({ ...this.form, title: this.form.title.trim() });
      this.reset();
      await this.ionViewWillEnter();
      this.toast('admin.saved', 'success');
    } catch {
      this.toast('admin.saveError', 'danger');
    }
  }

  /** Deletes the ad (asks first). */
  async remove(a: Ad) {
    const alert = await this.alertCtrl.create({
      header: this.translate.instant('admin.adDeleteConfirm'),
      buttons: [
        { text: this.translate.instant('common.cancel'), role: 'cancel' },
        { text: this.translate.instant('raffles.delete'), role: 'confirm' }
      ]
    });
    await alert.present();
    if ((await alert.onDidDismiss()).role === 'confirm') {
      await this.adsService.remove(a.id);
      await this.ionViewWillEnter();
    }
  }

  /** Short message at the bottom. */
  private async toast(key: string, color: string) {
    const t = await this.toastCtrl.create({ message: this.translate.instant(key), duration: 2000, color });
    await t.present();
  }
}
