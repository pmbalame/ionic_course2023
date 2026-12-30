import { Component, Input } from '@angular/core';
import { ModalController, ToastController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';

import { RateTarget, RatingService } from '../rating.service';

/** "How was the service?" Opened right after a booking and from the bookings list. */
@Component({
  selector: 'app-rate-modal',
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>{{ 'ratings.title' | translate }}</ion-title>
        <ion-buttons slot="end"><ion-button (click)="close()">{{ 'ratings.notNow' | translate }}</ion-button></ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      <p class="q">{{ 'ratings.question' | translate }}</p>
      <h3 *ngIf="target?.placeTitle">{{ target.placeTitle }}</h3>
      <div class="stars"><app-rating-stars [value]="stars" [editable]="true" [size]="38" (valueChange)="stars = $event"></app-rating-stars></div>
      <p class="label" *ngIf="stars">{{ ('ratings.star' + stars) | translate }}</p>
      <ion-item lines="full">
        <ion-textarea [label]="'ratings.comment' | translate" labelPlacement="stacked" [(ngModel)]="comment"
          [autoGrow]="true" maxlength="500"></ion-textarea>
      </ion-item>
      <ion-button expand="block" class="send" (click)="send()" [disabled]="!stars || sending">{{ 'ratings.send' | translate }}</ion-button>
    </ion-content>
  `,
  styles: [`
    .q { color: var(--ion-color-medium); text-align: center; }
    h3 { text-align: center; margin: 4px 0 12px; }
    .stars { display: flex; justify-content: center; margin: 12px 0; }
    .label { text-align: center; font-weight: 600; }
    .send { margin-top: 20px; }
  `]
})
export class RateModalComponent {
  @Input() target!: RateTarget;
  stars = 0;
  comment = '';
  sending = false;

  constructor(
    private modalCtrl: ModalController,
    private ratings: RatingService,
    private toastCtrl: ToastController,
    private translate: TranslateService
  ) {}

  /** Closes without rating. */
  close() {
    this.modalCtrl.dismiss(null, 'cancel');
  }

  /** Saves the rating and closes. */
  async send() {
    if (!this.stars || this.sending) {
      return;
    }
    this.sending = true;
    try {
      await this.ratings.rate(this.target, this.stars, this.comment);
      const t = await this.toastCtrl.create({ message: this.translate.instant('ratings.thanks'), duration: 2500, color: 'success' });
      await t.present();
      this.modalCtrl.dismiss({ stars: this.stars }, 'rated');
    } catch {
      const t = await this.toastCtrl.create({ message: this.translate.instant('ratings.error'), duration: 2500, color: 'danger' });
      await t.present();
    } finally {
      this.sending = false;
    }
  }
}
