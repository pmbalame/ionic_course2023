import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AlertController, LoadingController, NavController } from '@ionic/angular';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { TranslateService } from '@ngx-translate/core';
import { combineLatest, Subscription } from 'rxjs';
import { take } from 'rxjs/operators';

import { BED_TYPES, ROOM_TYPES } from '../../room-types';
import { PlacesService } from '../../places.service';
import { Place } from '../../place.model';
import { AuthService } from '../../../auth/auth.service';

/** The host changes the title, description and price of one of HIS offers. */
@Component({
  selector: 'app-edit-offer',
  templateUrl: './edit-offer.page.html',
  styleUrls: ['./edit-offer.page.scss'],
})
export class EditOfferPage implements OnInit, OnDestroy {
  readonly roomTypes = ROOM_TYPES;
  readonly bedTypes = BED_TYPES;
  place: Place | null = null;
  placeId = '';
  form!: FormGroup;
  isLoading = false;
  submitted = false;
  private placeSub = new Subscription();

  constructor(
    private route: ActivatedRoute,
    private navCtrl: NavController,
    private placesService: PlacesService,
    private authService: AuthService,
    private router: Router,
    private loadingCtrl: LoadingController,
    private alertCtrl: AlertController,
    private translate: TranslateService
  ) {}

  ngOnInit() {
    this.route.paramMap.subscribe(paramMap => {
      if (!paramMap.has('placeId')) {
        this.navCtrl.navigateBack('/places/tabs/offers');
        return;
      }
      this.placeId = paramMap.get('placeId') || '';
      this.isLoading = true;
      this.placeSub = combineLatest([this.placesService.getPlace(this.placeId), this.authService.userId.pipe(take(1))])
        .subscribe({
          next: ([place, userId]) => {
            // Only the host who published it can change it.
            if (place.userId !== userId) {
              this.isLoading = false;
              this.fail('offers.notYours');
              return;
            }
            this.place = place;
            this.form = new FormGroup({
              title: new FormControl(place.title, { validators: [Validators.required, Validators.maxLength(80)] }),
              description: new FormControl(place.description, {
                validators: [Validators.required, Validators.maxLength(500)]
              }),
              price: new FormControl(place.price, { validators: [Validators.required, Validators.min(1)] }),
              rooms: new FormControl(place.rooms || null, { validators: [Validators.min(0), Validators.max(10000)] }),
              beds: new FormControl(place.beds || null, { validators: [Validators.min(0), Validators.max(20000)] }),
              roomType: new FormControl(place.roomType || ''),
              bedType: new FormControl(place.bedType || '')
            });
            this.isLoading = false;
          },
          error: () => {
            this.isLoading = false;
            this.fail('offers.loadError');
          }
        });
    });
  }

  get pricePeriodKey(): string {
    return this.place?.rentalType === 'long_term' ? 'offers.perMonth' : 'offers.perNight';
  }

  showError(name: string): boolean {
    const ctrl = this.form?.get(name);
    return !!ctrl && ctrl.invalid && (ctrl.touched || this.submitted);
  }

  onUpdateOffer() {
    this.submitted = true;
    if (!this.form || this.form.invalid || !this.place) {
      return;
    }
    const v = this.form.value;
    this.loadingCtrl.create({ message: this.translate.instant('offers.saving') }).then(loadingEl => {
      loadingEl.present();
      this.placesService.updatePlace(this.placeId, v.title.trim(), v.description.trim(), +v.price, Math.floor(+v.rooms || 0), Math.floor(+v.beds || 0), v.roomType || '', v.bedType || '').subscribe({
        next: () => {
          loadingEl.dismiss();
          this.router.navigate(['/places/tabs/offers']);
        },
        error: err => {
          console.error('[EditOfferPage] update failed:', err);
          loadingEl.dismiss();
          this.fail('offline.genericError', false);
        }
      });
    });
  }

  private fail(key: string, leave = true) {
    this.alertCtrl
      .create({
        header: this.translate.instant('auth.notice'),
        message: this.translate.instant(key),
        buttons: [
          {
            text: this.translate.instant('auth.okay'),
            handler: () => {
              if (leave) {
                this.router.navigate(['/places/tabs/offers']);
              }
            }
          }
        ]
      })
      .then(alertEl => alertEl.present());
  }

  ngOnDestroy() {
    this.placeSub.unsubscribe();
  }
}
