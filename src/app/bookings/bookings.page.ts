import { Component, OnInit, OnDestroy } from '@angular/core';
import { combineLatest, Subscription } from 'rxjs';
import { Booking } from './booking.model';
import { BookingService } from './booking.service';
import { IonItemSliding, LoadingController, ModalController } from '@ionic/angular';
import { Router } from '@angular/router';
import { RatingService } from '../shared/saas/rating.service';
import { RateModalComponent } from '../shared/saas/rating/rate-modal.component';
import { EntityService } from '../shared/saas/entity.service';
import { ChatService } from '../shared/saas/chat.service';
import { PaysuiteService } from '../shared/payments/paysuite.service';
import { OfflineDataService } from '../shared/offline/offline-data.service';
import { AuthService } from '../auth/auth.service';
import { TranslateService } from '@ngx-translate/core';
import { Entity, ServiceId, serviceOn } from '../shared/saas/entity.model';

@Component({
  selector: 'app-bookings',
  templateUrl: './bookings.page.html',
  styleUrls: ['./bookings.page.scss'],
})
export class BookingsPage implements OnInit, OnDestroy {
  loadedBookings: Booking[] = [];
  isLoading = false;
  private bookingSub: Subscription = new Subscription;
  private pendingSub: Subscription = new Subscription;
  /** Bookings made or changed offline that have not reached the server yet. */
  pendingIds = new Set<string>();

  constructor(
    private bookingService: BookingService,
    private loadingCtrl: LoadingController,
    private paysuite: PaysuiteService,
    private offlineData: OfflineDataService,
    private authService: AuthService,
    private translate: TranslateService,
    private modalCtrl: ModalController,
    private ratingService: RatingService,
    private entities: EntityService,
    private chatService: ChatService,
    private router: Router
  ) {}

  /** entityId -> provider, to know which of its services are on. */
  providers: Record<string, Entity | null> = {};

  /** Is this service on for the provider of the booking? */
  allows(booking: Booking, id: ServiceId): boolean {
    return serviceOn(this.providers[booking.entityId], id);
  }

  /** Loads the providers of the listed bookings (cached by EntityService). */
  private async loadProviders(bookings: Booking[]) {
    for (const id of new Set(bookings.map(b => b.entityId).filter(Boolean))) {
      if (!(id in this.providers)) {
        this.providers[id] = await this.entities.getEntity(id).catch(() => null);
      }
    }
  }

  /** bookingId -> stars already given */
  rated: Record<string, number> = {};

  private async loadRatings() {
    const mine = await this.ratingService.mine().catch(() => []);
    this.rated = {};
    for (const r of mine) {
      this.rated[r.bookingId] = r.stars;
    }
  }

  async rate(booking: Booking) {
    const modal = await this.modalCtrl.create({
      component: RateModalComponent,
      componentProps: {
        target: { bookingId: booking.id, placeId: booking.placeId, placeTitle: booking.placeTitle, entityId: booking.entityId }
      },
      breakpoints: [0, 0.75, 1],
      initialBreakpoint: 0.75
    });
    await modal.present();
    const { data, role } = await modal.onDidDismiss();
    if (role === 'rated' && data) {
      this.rated = { ...this.rated, [booking.id]: data.stars };
    }
  }

  /** Internal chat with the provider of this booking. */
  async message(booking: Booking) {
    const entity = await this.entities.getEntity(booking.entityId);
    if (!entity) {
      return;
    }
    try {
      const name = `${booking.firstName} ${booking.lastName}`.trim();
      const chatId = await this.chatService.openWithEntity(entity, name, { id: booking.placeId, title: booking.placeTitle });
      this.router.navigate(['/chats', chatId]);
    } catch (err) {
      console.error('[Bookings] could not open the chat', err);
    }
  }

  ngOnInit() {
   this.bookingSub = this.bookingService.bookings.subscribe(bookings =>{
    this.loadedBookings = bookings;
    this.loadProviders(bookings);
   });
    this.pendingSub = combineLatest([this.authService.userId, this.offlineData.ops$]).subscribe(([uid]) => {
      this.pendingIds = new Set(
        this.offlineData
          .pendingFor(uid)
          .filter(op => op.path.startsWith('/bookings/'))
          .map(op => op.path.split('/')[2])
      );
    });
  }
  ionViewWillEnter(){
    this.isLoading = true;
    this.loadRatings();
    this.bookingService.fetchBookings().subscribe({
      next: () => {
        this.isLoading = false;
      },
      // e.g. no connection and nothing saved on the device yet: don't spin forever
      error: () => {
        this.isLoading = false;
      }
    });
  }

  onCancelBooking(bookingId: string, slidingEl: IonItemSliding){
    slidingEl.close();
    this.loadingCtrl.create({ message: this.translate.instant('bookings.cancelling') }).then(loadingEl => {
      loadingEl.present();
      this.bookingService.cancelBooking(bookingId).subscribe({
        next: () => loadingEl.dismiss(),
        error: () => loadingEl.dismiss()
      });
    });
    // cancel booking with id offerID


  }

  /** "Pay now": M-Pesa / e-Mola prompt on the phone, or the secure PaySuite page. */
  async pay(bookingId: string) {
    const booking = this.loadedBookings.find(b => b.id === bookingId);
    const paid = await this.paysuite.startPayment(bookingId, booking ? booking.currency : 'MZN', booking ? booking.entityId : '');
    if (paid) {
      this.bookingService.fetchBookings().subscribe({ error: () => undefined });
    }
  }

  ngOnDestroy(){
    if(this.bookingSub){
      this.bookingSub.unsubscribe();
    }
    this.pendingSub.unsubscribe();
  }

 }