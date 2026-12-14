import { Component, OnInit, OnDestroy } from '@angular/core';
import { MenuController } from '@ionic/angular';
import { SegmentChangeEventDetail } from '@ionic/core';
import { Subscription, Observable } from 'rxjs';
import { take } from 'rxjs/operators';

import { PlacesService } from '../places.service';
import { Place } from '../place.model';
import { AuthService, UserProfile } from '../../auth/auth.service';
import { TranslateService } from '@ngx-translate/core';

@Component({
  selector: 'app-discover',
  templateUrl: './discover.page.html',
  styleUrls: ['./discover.page.scss']
})
export class DiscoverPage implements OnInit, OnDestroy {
  loadedPlaces: Place[] = [];
  listedLoadedPlaces: Place[] = [];
  relevantPlaces: Place[] = [];
  filter = 'all';
  rentalFilter = 'all';

  // Assigned in ngOnInit (not as a field initializer) so authService is
  // guaranteed to be set by the constructor first.
  userProfile$!: Observable<UserProfile | null>;

  onRentalFilterChange(event: any) {
    this.rentalFilter = event.detail.value;
    this.applyFilter();
  }
  isLoading = false;
  today: string = new Date().toISOString();
  checkInDate: Date | null = null;
  checkOutDate: Date | null = null;
  private placesSub = new Subscription();

  constructor(
    private placesService: PlacesService,
    private menuCtrl: MenuController,
    private authService: AuthService,
    private translate: TranslateService
  ) {}

  /** Calendar language = app language. */
  get lang(): string {
    return this.translate.currentLang || 'pt';
  }

  ngOnInit() {
    this.userProfile$ = this.authService.userProfile;


    this.placesSub = this.placesService.places.subscribe(places => {
      this.loadedPlaces = places;
      this.applyFilter();
    });
  }

  ionViewWillEnter() {
    this.isLoading = true;
    this.authService.userId.pipe(take(1)).subscribe(userId => {
      this.placesService.fetchPlaces().subscribe(
        () => { this.isLoading = false; },
        () => { this.isLoading = false; }
      );
    });
  }

  onOpenMenu() {
    this.menuCtrl.toggle();
  }

  onCheckInChange(event: any) {
    this.checkInDate = new Date(event.detail.value);
    // Reset checkout if it's before new check-in
    if (this.checkOutDate && this.checkOutDate <= this.checkInDate) {
      this.checkOutDate = null;
    }
    this.applyFilter();
  }

  onCheckOutChange(event: any) {
    this.checkOutDate = new Date(event.detail.value);
    this.applyFilter();
  }

  onFilterUpdate(event: CustomEvent<SegmentChangeEventDetail>) {
    this.filter = event.detail.value as string;
    // Reset dates when switching filters
    if (this.filter === 'all') {
      this.checkInDate = null;
      this.checkOutDate = null;
    }
    this.applyFilter();
  }

  private applyFilter() {
    this.authService.userId.pipe(take(1)).subscribe(userId => {
      if (this.filter === 'all') {
        this.relevantPlaces = [...this.loadedPlaces];
      } else {
        // Filter: not owned by current user
        let bookable = this.loadedPlaces.filter(place => place.userId !== userId);

        // Filter by dates if both are selected
        if (this.checkInDate && this.checkOutDate) {
          bookable = bookable.filter(place => {
            const availFrom = new Date(place.availableFrom);
            const availTo = new Date(place.availableTo);
            return availFrom <= this.checkInDate! && availTo >= this.checkOutDate!;
          });
        } else {
          // No dates selected â€” show nothing until dates are picked
          bookable = [];
        }

        this.relevantPlaces = bookable;
      }
      this.listedLoadedPlaces = this.relevantPlaces.slice(1);
    });
  }

  ngOnDestroy() {
    if (this.placesSub) {
      this.placesSub.unsubscribe();
    }
  }
}
