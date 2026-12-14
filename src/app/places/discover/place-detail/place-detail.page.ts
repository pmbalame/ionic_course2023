import { Component, OnInit, OnDestroy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  NavController,
  ModalController,
  AlertController
} from '@ionic/angular';
import { Subscription } from 'rxjs';
import { switchMap, take } from 'rxjs/operators';

import { PlacesService } from '../../places.service';
import { Place } from '../../place.model';
import { CreateBookingComponent } from '../../../bookings/create-booking/create-booking.component';
import { AuthService } from '../../../auth/auth.service';
import { MapModalComponent } from '../../../../app/shared/map-modal/map-modal.component';
import { TranslateService } from '@ngx-translate/core';

@Component({
  selector: 'app-place-detail',
  templateUrl: './place-detail.page.html',
  styleUrls: ['./place-detail.page.scss']
})
export class PlaceDetailPage implements OnInit, OnDestroy {
  place: Place | any;
  isBookable = false;
  isLoading = false;
  private placeSub: Subscription | any;

  constructor(
    private navCtrl: NavController,
    private route: ActivatedRoute,
    private placesService: PlacesService,
    private modalCtrl: ModalController,
    private authService: AuthService,
    private alertCtrl: AlertController,
    private router: Router,
    private translate: TranslateService
  ) {}


  /** True when the logged-in user is the host who published this place. */
  isOwner = false;
  isAuthenticated = false;

  ngOnInit() {
    this.route.paramMap.subscribe(paramMap => {
      if (!paramMap.has('placeId')) {
        this.navCtrl.navigateBack('/places/tabs/discover');
        return;
      }
      this.isLoading = true;
      const placeId = paramMap.get('placeId') || '';
      let userId: string | null = null;

      // Anyone can see a place; booking needs an account.
      this.placeSub = this.authService.userId
        .pipe(
          take(1),
          switchMap(id => {
            userId = id;
            return this.placesService.getPlace(placeId);
          })
        )
        .subscribe({
          next: place => {
            this.place = place;
            this.isAuthenticated = !!userId;
            this.isOwner = !!userId && place.userId === userId;
            // A host cannot book his own place, and a place whose period ended cannot be booked.
            this.isBookable = !this.isOwner && new Date(place.availableTo) >= new Date();
            this.isLoading = false;
          },
          error: error => {
            console.error('Error fetching place:', error);
            this.isLoading = false;
            this.alertCtrl
              .create({
                header: this.translate.instant('auth.notice'),
                message: this.translate.instant('placeDetail.loadError'),
                buttons: [
                  {
                    text: this.translate.instant('auth.okay'),
                    handler: () => {
                      this.router.navigate(['/places/tabs/discover']);
                    }
                  }
                ]
              })
              .then(alertEl => alertEl.present());
          }
        });
    });
  }

  get pricePeriodKey(): string {
    return this.place?.rentalType === 'long_term' ? 'offers.perMonth' : 'offers.perNight';
  }

  onBookPlace() {
    if (!this.isAuthenticated) {
      this.router.navigateByUrl('/auth');
      return;
    }
    if (!this.isBookable) {
      return;
    }
    this.modalCtrl
      .create({
        component: CreateBookingComponent,
        componentProps: { selectedPlace: this.place, selectedMode: 'select' }
      })
      .then(modalEl => modalEl.present());
  }

  onShowFullMap(){
    this.modalCtrl.create({component: MapModalComponent, componentProps:{
      center:{lat: this.place.location.lat, lng: this.place.location.lng},
      selectable: false,
      closeButtonText: this.translate.instant('common.close'),
      title: this.place.location.address

    }}).then(modalEl => {
      modalEl.present();
    });
  }

  ngOnDestroy() {
    if (this.placeSub) {
      this.placeSub.unsubscribe();
    }
  }
}


