import { Component, OnInit, OnDestroy } from '@angular/core';
import { combineLatest, Subscription } from 'rxjs';
import { Booking } from './booking.model';
import { BookingService } from './booking.service';
import { IonItemSliding, LoadingController} from '@ionic/angular';
import { PaysuiteService } from '../shared/payments/paysuite.service';
import { OfflineDataService } from '../shared/offline/offline-data.service';
import { AuthService } from '../auth/auth.service';
import { TranslateService } from '@ngx-translate/core';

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
    private translate: TranslateService
  ) {}

  ngOnInit() {
   this.bookingSub = this.bookingService.bookings.subscribe(bookings =>{
    this.loadedBookings = bookings;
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

  /** "Pay now": asks how to pay and sends the customer to the secure PaySuite page. */
  pay(bookingId: string) {
    this.paysuite.startPayment(bookingId);
  }

  ngOnDestroy(){
    if(this.bookingSub){
      this.bookingSub.unsubscribe();
    }
    this.pendingSub.unsubscribe();
  }

 }