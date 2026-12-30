import { Component, OnInit, OnDestroy } from '@angular/core';
import { MenuController } from '@ionic/angular';
import { Router } from '@angular/router';
import { goToLogin } from '../../auth/login-redirect';
import { SegmentChangeEventDetail } from '@ionic/core';
import { Subscription, Observable, firstValueFrom } from 'rxjs';
import { take } from 'rxjs/operators';

import { PlacesService } from '../places.service';
import { Place } from '../place.model';
import { AuthService, UserProfile } from '../../auth/auth.service';
import { TranslateService } from '@ngx-translate/core';
import { BrandingService } from '../../shared/saas/branding.service';
import { EntityService } from '../../shared/saas/entity.service';
import { Entity, whatsappLink } from '../../shared/saas/entity.model';
import { HttpClient } from '@angular/common/http';
import { ToastController } from '@ionic/angular';
import { Geolocation } from '@capacitor/geolocation';
import { RTDB_BASE } from '../../shared/config';
import { GovernanceService } from '../../shared/saas/governance.service';
import { cityKey, distanceKm, EntityStatus, formatKm, hasCoords, isPublicEntity } from '../../shared/saas/governance';
import { coverage, Coverage, DIET_INFO, DietFlag, dietsOffered, needsFromProfile } from '../../shared/saas/diet';
import { HealthService } from '../../shared/health.service';
import { dayKey, freeFor, nightsOf, Occupancy } from '../../shared/saas/capacity.logic';

/** An event of the area (events/), as much as Discover needs. */
interface AreaEvent { id: string; title: string; date: string; city: string; imageUrl?: string; }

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
    private router: Router,
    private governance: GovernanceService,
    private health: HealthService,
    private http: HttpClient,
    private toastCtrl: ToastController
  ) {}

  /* ------------------------- governance and area ------------------------- */

  /** Public status of the entities (null = not read yet / offline without a copy). */
  statuses: Record<string, EntityStatus> | null = null;
  /** Rooms and guests taken per offer and night (public). */
  occupancy: Record<string, Occupancy> = {};
  /** Where the person is ("Near me"). */
  here: { lat: number; lng: number } | null = null;
  nearMe = false;
  locating = false;
  /** Chosen city ('' = all). */
  city = '';
  /** Cities with offers, for the picker. */
  cities: { key: string; name: string; count: number }[] = [];
  /** Events of the chosen city (or the nearest offers' city). */
  areaEvents: AreaEvent[] = [];
  private allEvents: AreaEvent[] | null = null;

  /** "My diet": the person's diet needs (health profile on the phone) and the filter. */
  needs: DietFlag[] = [];
  dietOnly = false;
  dietInfo = DIET_INFO;

  /** City of an offer: the city of its entity. */
  cityOf(place: Place): string {
    return (place.entityId && this.statuses?.[place.entityId]?.city) || '';
  }

  isVerified(place: Place): boolean {
    return !!place.entityId && !!this.statuses?.[place.entityId]?.verified;
  }

  distanceOf(place: Place): string {
    return this.here && hasCoords(place.location) ? formatKm(distanceKm(this.here, place.location)) : '';
  }

  /** Free rooms tonight (or over the chosen dates); null = not counted. */
  freeRooms(place: Place): number | null {
    if (!(place.rooms > 0)) {
      return null;
    }
    const nights = this.checkInDate && this.checkOutDate ? nightsOf(this.checkInDate, this.checkOutDate) : [dayKey(new Date())];
    return freeFor(place, this.occupancy[place.id], nights).rooms;
  }

  dietOf(place: Place): Coverage {
    return coverage(place.diets, this.needs);
  }

  dietsOf(place: Place): DietFlag[] {
    return dietsOffered(place.diets);
  }

  async toggleNearMe() {
    if (this.nearMe) {
      this.nearMe = false;
      this.applyFilter();
      return;
    }
    this.locating = true;
    try {
      const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
      this.here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      this.nearMe = true;
      this.city = '';
    } catch {
      const t = await this.toastCtrl.create({ message: this.translate.instant('area.noLocation'), duration: 2500, color: 'warning' });
      await t.present();
    } finally {
      this.locating = false;
      this.applyFilter();
    }
  }

  onCityChange(value: string) {
    this.city = value || '';
    if (this.city) {
      this.nearMe = false;
    }
    this.applyFilter();
  }

  toggleDiet() {
    if (!this.needs.length) {
      this.router.navigateByUrl('/health-profile');
      return;
    }
    this.dietOnly = !this.dietOnly;
    this.applyFilter();
  }

  /** Status of the entities, occupancy and the diet needs (all public or on the phone). */
  private async loadArea() {
    await this.health.loadProfile();
    this.needs = needsFromProfile(this.health.profile());
    const [statuses, occ] = await Promise.all([
      this.governance.statuses(),
      firstValueFrom(this.http.get<Record<string, Occupancy> | null>(`${RTDB_BASE}/occupancy.json`)).catch(() => null)
    ]);
    this.statuses = statuses;
    this.occupancy = occ || {};
    this.applyFilter();
  }

  /** Upcoming events of a city (events/ is public). */
  private async eventsOf(city: string): Promise<AreaEvent[]> {
    if (!city) {
      return [];
    }
    if (!this.allEvents) {
      const data = await firstValueFrom(this.http.get<Record<string, Omit<AreaEvent, 'id'>> | null>(`${RTDB_BASE}/events.json`)).catch(() => null);
      this.allEvents = Object.keys(data || {}).map(id => ({ ...data![id], id }));
    }
    const today = new Date().toISOString().slice(0, 10);
    const key = cityKey(city);
    return this.allEvents
      .filter(e => cityKey(e.city) === key && (!e.date || String(e.date).slice(0, 10) >= today))
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .slice(0, 6);
  }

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
    this.loadArea();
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
    if (this.statuses) {
      this.loadArea(); // back from the health profile or after a while: fresh needs and statuses
    }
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
      // Governance: only approved entities are public (offers of the platform itself too).
      this.relevantPlaces = this.relevantPlaces.filter(p => isPublicEntity(p.entityId, this.statuses));
      // Over the chosen dates: hide offers with no free room left.
      if (this.filter === 'bookable' && this.checkInDate && this.checkOutDate) {
        this.relevantPlaces = this.relevantPlaces.filter(p => this.freeRooms(p) !== 0);
      }
      // Cities with offers (before the city filter, so the picker keeps every city).
      const counts = new Map<string, { name: string; count: number }>();
      for (const p of this.relevantPlaces) {
        const name = this.cityOf(p);
        if (name) {
          const k = cityKey(name);
          counts.set(k, { name: counts.get(k)?.name || name, count: (counts.get(k)?.count || 0) + 1 });
        }
      }
      this.cities = [...counts.entries()].map(([key, v]) => ({ key, ...v })).sort((a, b) => a.name.localeCompare(b.name));
      if (this.city) {
        this.relevantPlaces = this.relevantPlaces.filter(p => cityKey(this.cityOf(p)) === this.city);
      }
      // My diet: only offers whose menu covers all the person's needs together.
      if (this.dietOnly && this.needs.length) {
        this.relevantPlaces = this.relevantPlaces.filter(p => this.dietOf(p).ok);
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
      // Near me: nearest first (offers without a map position at the end).
      if (this.nearMe && this.here) {
        const here = this.here;
        const d = (p: Place) => (hasCoords(p.location) ? distanceKm(here, p.location) : Number.MAX_VALUE);
        this.relevantPlaces = [...this.relevantPlaces].sort((a, b) => d(a) - d(b));
      }
      this.listedLoadedPlaces = this.relevantPlaces.slice(1);
      // Events of the area: the chosen city, or the city of the nearest offer.
      const areaCity = this.city ? (this.cities.find(c => c.key === this.city)?.name || '') : this.nearMe && this.relevantPlaces[0] ? this.cityOf(this.relevantPlaces[0]) : '';
      this.eventsOf(areaCity).then(list => (this.areaEvents = list));
    });
  }

  ngOnDestroy() {
    if (this.placesSub) {
      this.placesSub.unsubscribe();
    }
  }
}
