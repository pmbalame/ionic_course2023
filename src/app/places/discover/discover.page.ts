import { Component, OnInit, OnDestroy } from '@angular/core';
import { MenuController } from '@ionic/angular';
import { Router } from '@angular/router';
import { goToLogin } from '../../auth/login-redirect';
import { SegmentChangeEventDetail } from '@ionic/core';
import { Subscription, Observable } from 'rxjs';
import { take } from 'rxjs/operators';

import { PlacesService } from '../places.service';
import { Place } from '../place.model';
import { AuthService, UserProfile } from '../../auth/auth.service';
import { TranslateService } from '@ngx-translate/core';
import { BrandingService } from '../../shared/saas/branding.service';
import { EntityService } from '../../shared/saas/entity.service';
import { Entity, whatsappLink } from '../../shared/saas/entity.model';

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
    private translate: TranslateService,
    private branding: BrandingService,
    private entities: EntityService,
    private router: Router
  ) {}

  /** Entity the app is dedicated to (tenant link / white-label), if any. */
  tenant: Entity | null = null;
  /** Premium entities, shown first with a "Featured" badge. */
  featured = new Set<string>();

  get tenantWhatsapp(): string {
    return this.tenant?.whatsapp ? whatsappLink(this.tenant.whatsapp, this.tenant.name) : '';
  }

  isFeatured(place: Place): boolean {
    return !!place.entityId && this.featured.has(place.entityId);
  }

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
    this.placesSub.add(this.branding.tenant$.subscribe(t => {
      this.tenant = t;
      this.applyFilter();
    }));
    this.entities.featuredEntityIds().then(ids => {
      this.featured = ids;
      this.applyFilter();
    });
  }

  /** Guest portal: browsing without an account (shows the guest card). */
  isGuest = false;

  login() {
    goToLogin(this.router);
  }

  ionViewWillEnter() {
    this.authService.userIsAuthenticated.pipe(take(1)).subscribe(isAuth => this.isGuest = !isAuth);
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
      // Tenant mode: only this entity's offers.
      if (this.tenant) {
        const id = this.tenant.id;
        this.relevantPlaces = this.relevantPlaces.filter(p => p.entityId === id);
      }
      // Short stay / long term
      if (this.rentalFilter !== 'all') {
        this.relevantPlaces = this.relevantPlaces.filter(p => p.rentalType === this.rentalFilter);
      }
      // Featured (premium) entities first; the rest keep their order.
      this.relevantPlaces = [
        ...this.relevantPlaces.filter(p => this.isFeatured(p)),
        ...this.relevantPlaces.filter(p => !this.isFeatured(p))
      ];
      this.listedLoadedPlaces = this.relevantPlaces.slice(1);
    });
  }

  ngOnDestroy() {
    if (this.placesSub) {
      this.placesSub.unsubscribe();
    }
  }
}
