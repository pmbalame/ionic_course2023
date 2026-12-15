import { Component, OnInit, OnDestroy } from '@angular/core';
import { Subscription } from 'rxjs';
import { Booking } from './booking.model';
import { BookingService } from './booking.service';
import { IonItemSliding, LoadingController} from '@ionic/angular';
import { PaysuiteService } from '../shared/payments/paysuite.service';

@Component({
  selector: 'app-bookings',
  templateUrl: './bookings.page.html',
  styleUrls: ['./bookings.page.scss'],
})
export class BookingsPage implements OnInit, OnDestroy {
  loadedBookings: Booking[] = [];
  isLoading = false;
  private bookingSub: Subscription = new Subscription;

  constructor(
    private bookingService: BookingService,
    private loadingCtrl: LoadingController,
    private paysuite: PaysuiteService
  ) {}

  ngOnInit() {
   this.bookingSub = this.bookingService.bookings.subscribe(bookings =>{
    this.loadedBookings = bookings;
   });
    console.log(this.loadedBookings);
  }
  ionViewWillEnter(){
    this.isLoading = true;
    this.bookingService.fetchBookings().subscribe(() => {
      this.isLoading = false;
    });
  }

  onCancelBooking(bookingId: string, slidingEl: IonItemSliding){
    slidingEl.close();
    this.loadingCtrl.create({message: 'Cancelling'}).then(loadingEl => {
      loadingEl.present();
      this.bookingService.cancelBooking(bookingId).subscribe(() => {
        loadingEl.dismiss();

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
  }

 }