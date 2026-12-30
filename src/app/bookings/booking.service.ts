import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { take, tap, switchMap, map, catchError } from 'rxjs/operators';

import { Booking } from './booking.model';
import { AuthService } from '../auth/auth.service';
import { RTDB_BASE } from '../shared/config';


interface BookingData {
  bookedFrom: string;
  bookedTo: string;
  firstName: string;
  guestNumber: number;
  lastName: string;
  placeId: string;
  placeImage: string;
  placeTitle: string;
  userId: string;
  paymentStatus?: string;
  manualMethod?: string;
  includeMeals?: boolean;
  includeEvents?: boolean;
  includeHistoricTours?: boolean;
  guestsMen?: number;
  guestsWomen?: number;
  guestsChildren?: number;
  entityId?: string;
  discountPercent?: number;
  blocked?: string;
  currency?: string;
}

/** How many of the guests are men, women and children. */
export interface GuestMix {
  men: number;
  women: number;
  children: number;
}

/** The optional extras the guest ticks in the booking form. */
export interface BookingExtras {
  includeMeals: boolean;
  includeEvents: boolean;
  includeHistoricTours: boolean;
}

/** Extra data saved with a booking (SaaS). */
export interface BookingMeta {
  /** Entity that owns the booked place. */
  entityId?: string;
  /** Discount in percent (premium client and/or raffle prize). */
  discountPercent?: number;
  /** promotions/{promoId} used, if any. */
  promoId?: string;
  /** Currency of the booked place. */
  currency?: string;
  /** Rooms asked for (0 when the place does not count rooms). */
  rooms?: number;
  /** Diet needs shared with the kitchen (diet.ts flags, never the health profile itself). */
  dietNeeds?: string[];
}

@Injectable({ providedIn: 'root' })
export class BookingService {
  private _bookings = new BehaviorSubject<Booking[]>([]);

  get bookings() {
    return this._bookings.asObservable();
  }

  constructor(private authService: AuthService, private http: HttpClient) {}

  /** Saves a booking under bookings/ and emits the booking that was created. */
  addBooking(
    placeId: string,
    placeTitle: string,
    placeImage: string,
    firstName: string,
    lastName: string,
    guestNumber: number,
    dateFrom: Date,
    dateTo: Date,
    extras?: BookingExtras,
    guests?: GuestMix,
    meta: BookingMeta = {}
  ): Observable<Booking> {
    let generatedId: string;
    let newBooking: Booking;
    let fetchedUserId: string;
    return this.authService.userId.pipe(
      take(1),
      switchMap(userId => {
        if (!userId) {
          throw new Error('No user id found!');
        }
        fetchedUserId = userId;
        return this.authService.token;
      }),
      take(1),
      switchMap(token => {
        newBooking = new Booking(
          Math.random().toString(),
          placeId,
          fetchedUserId,
          placeTitle,
          placeImage,
          firstName,
          lastName,
          guestNumber,
          dateFrom,
          dateTo,
          'unpaid',
          !!(extras && extras.includeMeals),
          !!(extras && extras.includeEvents),
          !!(extras && extras.includeHistoricTours),
          guests ? guests.men : 0,
          guests ? guests.women : 0,
          guests ? guests.children : 0
        );
        return this.http.post<{ name: string }>(
          `${RTDB_BASE}/bookings.json?auth=${token}`,
          {
            ...newBooking,
            id: null,
            entityId: meta.entityId || '',
            createdAt: new Date().toISOString(),
            // promotion won in a raffle / premium discount (checked again by the payment function)
            discountPercent: meta.discountPercent || 0,
            promoId: meta.promoId || '',
            currency: meta.currency || 'MZN',
            rooms: meta.rooms || 0,
            dietNeeds: meta.dietNeeds && meta.dietNeeds.length ? meta.dietNeeds : null,
            channel: 'app'
          }
        );
      }),
      switchMap(resData => {
        generatedId = resData.name;
        return this.bookings;
      }),
      take(1),
      tap(bookings => {
        newBooking.id = generatedId;
        this._bookings.next(bookings.concat(newBooking));
      }),
      map(() => newBooking)
    );
  }

  /**
   * The guest's ID / passport number is personal data, so it is NOT stored in bookings/
   * (every logged-in user can read that node). It goes to bookingGuests/{bookingId},
   * which only the booking's owner and the admins can read.
   * Best effort: if it fails, the booking itself is still valid.
   */
  saveGuestId$(bookingId: string, idNumber: string): Observable<boolean> {
    if (!idNumber) {
      return of(true);
    }
    return this.authService.token.pipe(
      take(1),
      switchMap(token =>
        this.http.put(`${RTDB_BASE}/bookingGuests/${bookingId}.json?auth=${token}`, { idNumber })
      ),
      map(() => true),
      catchError(err => {
        console.error('[BookingService] guest id was not saved:', err);
        return of(false);
      })
    );
  }

  cancelBooking(bookingId: string) {
    return this.authService.token.pipe(
      take(1),
      switchMap(token =>
        // Only THIS booking. (The old code deleted bookings.json: every booking of every user.)
        this.http.delete(`${RTDB_BASE}/bookings/${bookingId}.json?auth=${token}`)
      ),
      switchMap(() => {
        return this.bookings;
      }),
      take(1),
      tap(bookings => {
        this._bookings.next(bookings.filter(b => b.id !== bookingId));
      })
    );
  }

  fetchBookings() {
    let fetchedUserId: string;
    return this.authService.userId.pipe(
      switchMap(userId => {
        if (!userId) {
          throw new Error('User not found!');
        }
        fetchedUserId = userId;
        return this.authService.token;
      }),
      take(1),
      switchMap(token => {
        return this.http.get<{ [key: string]: BookingData }>(
          `${RTDB_BASE}/bookings.json?orderBy="userId"&equalTo="${fetchedUserId}"&auth=${token}`
        );
      }),
      map(bookingData => {
        const bookings = [];
        for (const key in bookingData) {
          if (Object.prototype.hasOwnProperty.call(bookingData, key)) {
            bookings.push(
              new Booking(
                key,
                bookingData[key].placeId,
                bookingData[key].userId,
                bookingData[key].placeTitle,
                bookingData[key].placeImage,
                bookingData[key].firstName,
                bookingData[key].lastName,
                bookingData[key].guestNumber,
                new Date(bookingData[key].bookedFrom),
                new Date(bookingData[key].bookedTo),
                bookingData[key].paymentStatus || 'unpaid',
                !!bookingData[key].includeMeals,
                !!bookingData[key].includeEvents,
                !!bookingData[key].includeHistoricTours,
                Number(bookingData[key].guestsMen) || 0,
                Number(bookingData[key].guestsWomen) || 0,
                Number(bookingData[key].guestsChildren) || 0,
                bookingData[key].entityId || '',
                Number(bookingData[key].discountPercent) || 0,
                bookingData[key].blocked || '',
                bookingData[key].currency || 'MZN',
                bookingData[key].manualMethod || ''
              )
            );
          }
        }
        return bookings;
      }),
      tap(bookings => {
        this._bookings.next(bookings);
      })
    );
  }
}
