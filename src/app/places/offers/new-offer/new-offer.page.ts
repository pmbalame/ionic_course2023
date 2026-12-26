import { Component, OnInit } from '@angular/core';
import { AlertController, LoadingController } from '@ionic/angular';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { switchMap } from 'rxjs/operators';

import { BED_TYPES, ROOM_TYPES } from '../../room-types';
import { PlacesService } from '../../places.service';
import { PlaceLocation } from '../../location.model';
import { EntityService } from '../../../shared/saas/entity.service';
import { PlanService } from '../../../shared/saas/plan.service';
import { currencyOf } from '../../../shared/saas/entity.model';

/** Turns a "data:image/...;base64,..." string (or plain base64) into a Blob to upload. */
export function dataUrlToBlob(data: string): Blob {
  const match = /^data:([^;]+);base64,/.exec(data);
  const contentType = match ? match[1] : 'image/jpeg';
  const base64 = match ? data.slice(match[0].length) : data;
  const bytes = atob(base64);
  const array = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    array[i] = bytes.charCodeAt(i);
  }
  return new Blob([array], { type: contentType });
}

/** yyyy-mm-dd of a date, in local time (what ion-datetime uses). */
function isoDay(date: Date): string {
  const d = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 10);
}

function addDays(day: string, days: number): string {
  const d = new Date(day + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return isoDay(d);
}

/**
 * A host publishes a place/service: title, description, price (MT), kind of
 * rental, the period it is available, where it is and a photo.
 */
@Component({
  selector: 'app-new-offer',
  templateUrl: './new-offer.page.html',
  styleUrls: ['./new-offer.page.scss'],
})
export class NewOfferPage implements OnInit {
  readonly roomTypes = ROOM_TYPES;
  readonly bedTypes = BED_TYPES;
  form!: FormGroup;
  submitted = false;
  today = isoDay(new Date());
  maxDate = addDays(isoDay(new Date()), 3 * 365);
  minDateTo = addDays(this.today, 1);
  openPicker: 'from' | 'to' | null = null;

  /** Calendar language = app language. */
  get lang(): string {
    return this.translate.currentLang || 'pt';
  }

  constructor(
    private placeService: PlacesService,
    private router: Router,
    private loadingCtrl: LoadingController,
    private alertCtrl: AlertController,
    private translate: TranslateService,
    private entities: EntityService,
    private plans: PlanService
  ) {}

  /** Every offer belongs to an entity: without one, the host first sets it up. */
  async ionViewWillEnter() {
    const entity = await this.entities.loadMyEntity();
    if (!entity) {
      this.router.navigate(['/entity'], { queryParams: { setup: 1 } });
    }
  }

  ngOnInit() {
    this.form = new FormGroup({
      title: new FormControl<string | null>(null, {
        validators: [Validators.required, Validators.maxLength(80)]
      }),
      description: new FormControl<string | null>(null, {
        validators: [Validators.required, Validators.maxLength(500)]
      }),
      price: new FormControl<number | null>(null, {
        validators: [Validators.required, Validators.min(1)]
      }),
      rentalType: new FormControl('short_stay', { validators: [Validators.required] }),
      // Rooms and beds (empty = not controlled)
      rooms: new FormControl<number | null>(null, { validators: [Validators.min(0), Validators.max(10000)] }),
      beds: new FormControl<number | null>(null, { validators: [Validators.min(0), Validators.max(20000)] }),
      roomType: new FormControl<string>(''),
      bedType: new FormControl<string>(''),
      dateFrom: new FormControl(this.today, { validators: [Validators.required] }),
      dateTo: new FormControl(addDays(this.today, 30), { validators: [Validators.required] }),
      location: new FormControl<PlaceLocation | null>(null, { validators: [Validators.required] }),
      image: new FormControl<Blob | null>(null, { validators: [Validators.required] })
    });
  }

  /** Error message to show under a field (only after the first "Publish"). */
  showError(name: string): boolean {
    const ctrl = this.form.get(name);
    return !!ctrl && ctrl.invalid && (ctrl.touched || this.submitted);
  }

  get pricePeriodKey(): string {
    return this.form.value.rentalType === 'long_term' ? 'offers.perMonth' : 'offers.perNight';
  }

  onLocationPicked(location: PlaceLocation) {
    this.form.patchValue({ location });
  }

  onImagePicked(imageData: string | File) {
    try {
      const image = typeof imageData === 'string' ? dataUrlToBlob(imageData) : imageData;
      this.form.patchValue({ image });
    } catch (error) {
      console.error('[NewOfferPage] could not read the photo:', error);
      this.form.patchValue({ image: null });
    }
  }

  // ------------------------------------------------------------------ dates

  onDateFromChange(value: string | string[] | null | undefined) {
    const day = String(value || this.today).slice(0, 10);
    this.form.patchValue({ dateFrom: day });
    this.minDateTo = addDays(day, 1);
    if (!this.form.value.dateTo || this.form.value.dateTo < this.minDateTo) {
      this.form.patchValue({ dateTo: addDays(day, 30) });
    }
    this.openPicker = null;
  }

  onDateToChange(value: string | string[] | null | undefined) {
    const day = String(value || this.minDateTo).slice(0, 10);
    this.form.patchValue({ dateTo: day < this.minDateTo ? this.minDateTo : day });
    this.openPicker = null;
  }

  // ------------------------------------------------------------------ publish

  async onCreateOffer() {
    this.submitted = true;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.showAlert('offers.fixErrors');
      return;
    }
    // The photo goes to the server first (Cloud Function): this needs a connection.
    if (!navigator.onLine) {
      this.showAlert('offline.offerNeedsConnection');
      return;
    }

    const entity = await this.entities.loadMyEntity();
    if (!entity) {
      this.router.navigate(['/entity'], { queryParams: { setup: 1 } });
      return;
    }
    const check = await this.plans.checkEntityOffers(entity.id);
    if (!check.allowed) {
      this.showLimitAlert(check.limit || 0);
      return;
    }

    const v = this.form.value;
    this.loadingCtrl.create({ message: this.translate.instant('offers.publishing') }).then(loadingEl => {
      loadingEl.present();
      this.placeService
        .uploadImage(v.image as File)
        .pipe(
          switchMap(uploadRes =>
            this.placeService.addPlace(
              v.title.trim(),
              v.description.trim(),
              +v.price,
              new Date(v.dateFrom + 'T00:00:00'),
              new Date(v.dateTo + 'T23:59:59'),
              v.location,
              uploadRes.imageUrl,
              v.rentalType,
              entity.id,
              currencyOf(entity),
              Math.floor(+v.rooms || 0),
              Math.floor(+v.beds || 0),
              v.roomType || '',
              v.bedType || ''
            )
          )
        )
        .subscribe({
          next: () => {
            loadingEl.dismiss();
            this.form.reset({ rentalType: 'short_stay', dateFrom: this.today, dateTo: addDays(this.today, 30) });
            this.submitted = false;
            this.router.navigate(['/places/tabs/offers']);
          },
          error: err => {
            console.error('[NewOfferPage] could not create the offer:', err);
            loadingEl.dismiss();
            this.showAlert(err && err.status === 0 ? 'offline.offerNeedsConnection' : 'offline.genericError');
          }
        });
    });
  }

  private async showLimitAlert(limit: number) {
    const t = (k: string, p?: object) => this.translate.instant(k, p) as string;
    const alert = await this.alertCtrl.create({
      header: t('plans.limitTitle'),
      message: t('plans.limitOffers', { limit }),
      buttons: [
        { text: t('common.close'), role: 'cancel' },
        { text: t('plans.seeOptions'), handler: () => this.router.navigate(['/plans'], { queryParams: { reason: 'entity-offers' } }) }
      ]
    });
    await alert.present();
  }

  private showAlert(key: string) {
    this.alertCtrl
      .create({
        header: this.translate.instant('auth.notice'),
        message: this.translate.instant(key),
        buttons: [this.translate.instant('auth.okay')]
      })
      .then(a => a.present());
  }
}
