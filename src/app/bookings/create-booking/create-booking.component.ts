import { Component, Input, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController, LoadingController, ModalController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { map, switchMap, take } from 'rxjs/operators';
import { Place } from '../../places/place.model';
import { BookingService } from '../booking.service';
import { PaysuiteService } from '../../shared/payments/paysuite.service';
import { AuthService } from '../../auth/auth.service';
import { PlanService } from '../../shared/saas/plan.service';
import { RateModalComponent } from '../../shared/saas/rating/rate-modal.component';
import { applyDiscount, Promotion, PromotionService, totalDiscount } from '../../shared/saas/promotion.service';
import { firstValueFrom } from 'rxjs';
import { EntityService } from '../../shared/saas/entity.service';
import { ServiceId, servicesMap } from '../../shared/saas/entity.model';
import { controlled, freeFor, nightsOf, Occupancy } from '../../shared/saas/capacity.logic';
import { OccupancyService } from '../../shared/saas/occupancy.service';
import { HealthService } from '../../shared/health.service';
import { coverage, Coverage, DIET_INFO, DietFlag, needsFromProfile } from '../../shared/saas/diet';

/** Used when a place has no "maxGuests" field (groups are welcome). */
const DEFAULT_MAX_GUESTS = 50;
/** Set to false to skip the "Pay now?" question after booking (before PaySuite is ready). */
const PAYMENTS_ENABLED = true;
const DAY_MS = 24 * 60 * 60 * 1000;

type GuestKind = 'men' | 'women' | 'children';

@Component({
  selector: 'app-create-booking',
  templateUrl: './create-booking.component.html',
  styleUrls: ['./create-booking.component.scss']
})
export class CreateBookingComponent implements OnInit {
  @Input() selectedPlace: Place | any;
  @Input() selectedMode: 'select' | 'random' = 'select';

  firstName = '';
  lastName = '';
  idNumber = '';

  /** How many guests of each kind. The total is guestNumber. */
  guests: { [K in GuestKind]: number } = { men: 0, women: 0, children: 0 };
  readonly guestKinds: { kind: GuestKind; label: string; icon: string }[] = [
    { kind: 'men', label: 'createBooking.guestsMen', icon: 'man-outline' },
    { kind: 'women', label: 'createBooking.guestsWomen', icon: 'woman-outline' },
    { kind: 'children', label: 'createBooking.guestsChildren', icon: 'happy-outline' }
  ];
  maxGuests = DEFAULT_MAX_GUESTS;

  /** Dates as 'YYYY-MM-DD'. */
  dateFrom = '';
  dateTo = '';
  /** Earliest / latest day the place can be booked ('' = no limit). */
  minDate = '';
  maxDate = '';

  // Optional add-ons
  includeMeals = true;
  includeEvents = true;
  includeHistoricTours = true;

  isSaving = false;

  constructor(
    private modalCtrl: ModalController,
    private alertCtrl: AlertController,
    private loadingCtrl: LoadingController,
    private translate: TranslateService,
    private bookingService: BookingService,
    private paysuite: PaysuiteService,
    private router: Router,
    private auth: AuthService,
    private plans: PlanService,
    private promotions: PromotionService,
    private entities: EntityService,
    private occupancy: OccupancyService,
    private health: HealthService
  ) {}

  /* ------------------------- booking + meals (diet) ------------------------- */

  /** The guest's diet needs (from the health profile on the phone). */
  needs: DietFlag[] = [];
  dietInfo = DIET_INFO;
  /** Send the diet needs (only the flags) to the kitchen with the booking. */
  shareDiet = true;
  get diet(): Coverage {
    return coverage(this.selectedPlace?.diets, this.needs);
  }

  private async loadDiet() {
    await this.health.loadProfile();
    this.needs = needsFromProfile(this.health.profile());
  }

  /* ---------------------------- rooms and beds ---------------------------- */

  /** Nights already taken (null = could not be read, e.g. offline). */
  occ: Occupancy | null = null;
  occLoaded = false;
  /** Rooms the guest wants (only when the place counts rooms). */
  rooms = 1;

  /** Does the host control rooms / beds for this place? */
  get hasCapacity(): boolean {
    return controlled(this.selectedPlace);
  }

  get countsRooms(): boolean {
    return (Number(this.selectedPlace && this.selectedPlace.rooms) || 0) > 0;
  }

  /** Free rooms and beds on every night of the chosen dates (null = not controlled). */
  get free(): { rooms: number | null; beds: number | null } {
    return freeFor(this.selectedPlace, this.occ, nightsOf(this.dateFrom, this.dateTo));
  }

  changeRooms(step: number) {
    const max = this.free.rooms ?? (Number(this.selectedPlace?.rooms) || 1);
    this.rooms = Math.min(Math.max(1, this.rooms + step), Math.max(1, max));
  }

  private async loadOccupancy() {
    if (this.hasCapacity && this.selectedPlace?.id) {
      this.occ = await this.occupancy.load(this.selectedPlace.id);
    }
    this.occLoaded = true;
  }

  /** Services of the provider (meals, events, ratings... can be switched off). */
  on: Record<ServiceId, boolean> = servicesMap(null);

  /** Discount of a premium client, in percent. */
  premiumPercent = 0;
  /** Promotion won in a raffle of this entity, if any. */
  promo: Promotion | null = null;

  get discountPercent(): number {
    return totalDiscount(this.premiumPercent, this.promo ? this.promo.discountPercent : 0);
  }

  get discountedTotal(): number {
    return applyDiscount(this.estimatedTotal, this.discountPercent);
  }

  /** Discounts (premium + raffle prize) and the provider's services. */
  private async loadDiscounts() {
    this.premiumPercent = this.plans.clientPlan.bookingDiscountPercent;
    const entityId = this.selectedPlace && this.selectedPlace.entityId;
    this.promo = entityId ? await this.promotions.bestFor(entityId).catch(() => null) : null;
    this.on = servicesMap(entityId ? await this.entities.getEntity(entityId).catch(() => null) : null);
    this.includeMeals = this.includeMeals && this.on.meals;
    this.includeEvents = this.includeEvents && this.on.events;
    this.includeHistoricTours = this.includeHistoricTours && this.on.historic;
  }

  ngOnInit() {
    this.loadDiscounts();
    this.loadDiet();
    this.loadOccupancy();
    const place = this.selectedPlace || {};
    const maxGuests = Number(place.maxGuests);
    this.maxGuests = maxGuests >= 1 ? Math.floor(maxGuests) : DEFAULT_MAX_GUESTS;

    const availableFrom = new Date(place.availableFrom);
    const availableTo = new Date(place.availableTo);

    // Never earlier than today, never earlier than the place is available
    const earliest = !isNaN(availableFrom.getTime()) && availableFrom.getTime() > Date.now()
      ? availableFrom
      : new Date();
    this.minDate = this.toIso(earliest);
    this.maxDate = isNaN(availableTo.getTime()) ? '' : this.toIso(availableTo);

    if (!this.available) {
      return;
    }

    let nights = 1;
    let start = this.minDate;
    if (this.selectedMode === 'random' && this.maxDate) {
      // "Surprise me": a random start and a stay of 1-6 nights, always inside the available days
      const room = Math.round((this.parse(this.maxDate)!.getTime() - this.parse(start)!.getTime()) / DAY_MS);
      start = this.addDays(start, Math.floor(Math.random() * Math.max(1, room)));
      const left = Math.max(1, Math.round((this.parse(this.maxDate)!.getTime() - this.parse(start)!.getTime()) / DAY_MS));
      nights = 1 + Math.floor(Math.random() * Math.min(6, left));
    }
    this.dateFrom = start;
    this.dateTo = this.addDays(start, nights);
    if (this.maxDate && this.dateTo > this.maxDate) {
      this.dateTo = this.maxDate;
    }
  }

  /* ---------------------------- dates ---------------------------- */

  /** Does the place have at least one night that can still be booked? */
  get available(): boolean {
    return !this.maxDate || this.minDate < this.maxDate;
  }

  /** The "to" date can never be before the day after "from". */
  get toMin(): string {
    return this.dateFrom ? this.addDays(this.dateFrom, 1) : this.minDate;
  }

  get nights(): number {
    const a = this.parse(this.dateFrom);
    const b = this.parse(this.dateTo);
    return a && b && b.getTime() > a.getTime() ? Math.round((b.getTime() - a.getTime()) / DAY_MS) : 0;
  }

  /** Price per night x nights (the server calculates the real amount again). */
  get estimatedTotal(): number {
    const price = Number(this.selectedPlace && this.selectedPlace.price);
    // per room when the host counts rooms (same rule as the server)
    return price > 0 ? price * this.nights * (this.countsRooms ? this.rooms : 1) : 0;
  }

  onFromChange(value: string) {
    this.dateFrom = value;
    if (!this.dateTo || this.dateTo <= this.dateFrom) {
      this.dateTo = this.addDays(this.dateFrom, 1);
    }
    if (this.maxDate && this.dateTo > this.maxDate) {
      this.dateTo = this.maxDate;
    }
  }

  onToChange(value: string) {
    this.dateTo = value;
  }

  /* ---------------------------- guests ---------------------------- */

  /** Total number of guests (men + women + children). */
  get guestNumber(): number {
    return this.guests.men + this.guests.women + this.guests.children;
  }

  /** Children cannot book on their own. */
  get adults(): number {
    return this.guests.men + this.guests.women;
  }

  /** Sets one kind of guest (typed or from the buttons); never below 0, never above the place's limit. */
  setGuests(kind: GuestKind, raw: unknown) {
    const n = Math.floor(Number(raw));
    const others = this.guestNumber - this.guests[kind];
    const room = Math.max(0, this.maxGuests - others);
    this.guests[kind] = isNaN(n) || n < 0 ? 0 : Math.min(n, room);
  }

  changeGuests(kind: GuestKind, step: number) {
    this.setGuests(kind, this.guests[kind] + step);
  }

  /** After typing, show the number that was really accepted (for example when it was too big). */
  onGuestsChange(kind: GuestKind, event: Event) {
    (event.target as HTMLInputElement).value = String(this.guests[kind]);
  }

  /* ---------------------------- validation ---------------------------- */

  /** Translation key explaining why the button is disabled, '' when the form is fine. */
  get blockReason(): string {
    if (!this.available) {
      return 'createBooking.notAvailable';
    }
    if (!this.firstName.trim() || !this.lastName.trim()) {
      return 'createBooking.hintName';
    }
    if (!this.idNumber.trim()) {
      return 'createBooking.hintId';
    }
    if (
      this.nights < 1 ||
      this.dateFrom < this.minDate ||
      (this.maxDate !== '' && this.dateTo > this.maxDate)
    ) {
      return 'createBooking.hintDates';
    }
    if (this.adults < 1) {
      return 'createBooking.hintAdult';
    }
    if (this.guestNumber > this.maxGuests) {
      return 'createBooking.hintGuests';
    }
    // Rooms and beds (only when they could be read; offline the server checks later)
    if (this.hasCapacity && this.occ) {
      const f = this.free;
      if ((f.rooms !== null && f.rooms < 1) || (f.beds !== null && f.beds < 1)) {
        return 'capacity.full';
      }
      if (f.rooms !== null && this.countsRooms && this.rooms > f.rooms) {
        return 'capacity.noRooms';
      }
      if (f.beds !== null && this.guestNumber > f.beds) {
        return 'capacity.noBeds';
      }
    }
    return '';
  }

  get canBook(): boolean {
    return this.blockReason === '';
  }

  /* ---------------------------- actions ---------------------------- */

  onCancel() {
    this.modalCtrl.dismiss(null, 'cancel');
  }

  async onBookPlace() {
    if (!this.canBook || this.isSaving) {
      return;
    }
    this.isSaving = true;
    const loading = await this.loadingCtrl.create({ message: this.translate.instant('createBooking.saving') });
    await loading.present();

    // Yearly limits of the free plans (client and entity).
    const entityId: string = (this.selectedPlace && this.selectedPlace.entityId) || '';
    const limitKey = await this.limitProblem(entityId);
    if (limitKey) {
      await loading.dismiss();
      this.isSaving = false;
      await this.showLimit(limitKey.key, limitKey.limit);
      return;
    }
    const promo = this.promo;

    this.bookingService
      .addBooking(
        this.selectedPlace.id,
        this.selectedPlace.title,
        this.selectedPlace.imageUrl,
        this.firstName.trim(),
        this.lastName.trim(),
        this.guestNumber,
        this.parse(this.dateFrom) as Date,
        this.parse(this.dateTo) as Date,
        {
          includeMeals: this.includeMeals,
          includeEvents: this.includeEvents,
          includeHistoricTours: this.includeHistoricTours
        },
        { ...this.guests },
        { entityId, discountPercent: this.discountPercent, promoId: promo ? promo.id : '', currency: this.selectedPlace.currency || 'MZN', rooms: this.countsRooms ? this.rooms : 0,
          dietNeeds: this.includeMeals && this.shareDiet ? this.needs : [] }
      )
      .pipe(
        // the ID / passport number is stored privately, outside bookings/
        switchMap(created =>
          this.bookingService.saveGuestId$(created.id, this.idNumber.trim()).pipe(map(() => created))
        )
      )
      .subscribe({
        next: created => {
          if (promo) {
            this.promotions.markUsed(promo.id, created.id).catch(() => undefined);
          }
          loading.dismiss();
          this.isSaving = false;
          this.afterBooked(created.id);
        },
        error: err => {
          console.error('[CreateBooking] could not save the booking', err);
          loading.dismiss();
          this.isSaving = false;
          this.showError();
        }
      });
  }

  /** "Booking saved. Pay now?"  Pay now -> PaySuite; later -> the bookings list. */
  private async afterBooked(bookingId: string) {
    let payNow = false;

    if (PAYMENTS_ENABLED) {
      const t = (key: string) => this.translate.instant(key) as string;
      const alert = await this.alertCtrl.create({
        header: t('createBooking.bookedTitle'),
        message: t('createBooking.bookedMessage'),
        backdropDismiss: false,
        buttons: [
          { text: t('createBooking.payLater'), role: 'cancel' },
          { text: t('createBooking.payNow'), role: 'confirm' }
        ]
      });
      await alert.present();
      const { role } = await alert.onDidDismiss();
      payNow = role === 'confirm';
    }

    // Not 'confirm': that role is what the place page may treat as "save this booking".
    await this.modalCtrl.dismiss({ bookingId }, 'booked');

    if (payNow) {
      this.paysuite.startPayment(bookingId, this.selectedPlace.currency || 'MZN', this.selectedPlace.entityId || '');
    } else {
      // Booking + meals: choose the dishes that fit the guest's diet right away.
      if (this.includeMeals && this.on.meals) {
        await this.router.navigateByUrl(`/meal-plan/${bookingId}`);
        return;
      }
      await this.router.navigateByUrl('/bookings');
      if (!this.on.ratings) {
        return;
      }
      // "How was it?" right after the request (it can also be done later from the bookings list).
      const rate = await this.modalCtrl.create({
        component: RateModalComponent,
        componentProps: {
          target: {
            bookingId,
            placeId: this.selectedPlace.id,
            placeTitle: this.selectedPlace.title,
            entityId: this.selectedPlace.entityId || ''
          }
        },
        breakpoints: [0, 0.75, 1],
        initialBreakpoint: 0.75
      });
      await rate.present();
    }
  }

  /** Which yearly limit (if any) stops this booking. Offline: checked later by the server. */
  private async limitProblem(entityId: string): Promise<{ key: string; limit: number } | null> {
    if (!navigator.onLine) {
      return null;
    }
    const uid = await firstValueFrom(this.auth.userId.pipe(take(1)));
    if (uid) {
      const mine = await this.plans.checkClientBooking(uid);
      if (!mine.allowed) {
        return { key: 'plans.limitClientBookings', limit: mine.limit || 0 };
      }
    }
    if (entityId) {
      const theirs = await this.plans.checkEntityBookings(entityId);
      if (!theirs.allowed) {
        return { key: 'plans.limitEntityBookings', limit: theirs.limit || 0 };
      }
    }
    return null;
  }

  private async showLimit(key: string, limit: number) {
    const t = (k: string, p?: object) => this.translate.instant(k, p) as string;
    const alert = await this.alertCtrl.create({
      header: t('plans.limitTitle'),
      message: t(key, { limit }),
      // The client's own limit: buy +3, watch an ad or go Premium. The host's limit: only the host can fix it.
      buttons: key === 'plans.limitClientBookings'
        ? [
            { text: t('common.close'), role: 'cancel' },
            {
              text: t('plans.seeOptions'),
              handler: () => {
                this.modalCtrl.dismiss(null, 'cancel');
                this.router.navigate(['/plans'], { queryParams: { reason: 'client-bookings' } });
              }
            }
          ]
        : [{ text: t('common.close'), role: 'cancel' }]
    });
    await alert.present();
  }

  private async showError() {
    const alert = await this.alertCtrl.create({
      header: this.translate.instant('createBooking.errorTitle'),
      message: this.translate.instant('createBooking.saveError'),
      buttons: [this.translate.instant('auth.okay')]
    });
    await alert.present();
  }

  /* ---------------------------- date helpers ---------------------------- */

  /** Dates are whole days in UTC, so "20 Oct" is the same day for everyone. */
  private parse(day: string): Date | null {
    if (!day) {
      return null;
    }
    const d = new Date(day + 'T00:00:00.000Z');
    return isNaN(d.getTime()) ? null : d;
  }

  private toIso(d: Date): string {
    return d.toISOString().slice(0, 10);
  }

  private addDays(day: string, days: number): string {
    const d = this.parse(day) || new Date();
    return this.toIso(new Date(d.getTime() + days * DAY_MS));
  }
}
