import { Injectable } from '@angular/core';
import {
  Firestore, collection, doc, writeBatch,
  query, where, orderBy, collectionData, getDocs
} from '@angular/fire/firestore';
import { Auth } from '@angular/fire/auth';
import { Observable } from 'rxjs';

export interface MenuItem {
  id: string;
  name: string;
  source: 'hotel' | 'restaurant';
  price: number;
  kcal: number;
  sodium: number;  // mg
  sugar: number;   // g
  gi: 'Low' | 'Medium' | 'High';
  flags: {
    diabetic?: boolean;
    glutenFree?: boolean;
    lowSodium?: boolean;
    vegetarian?: boolean;
    vegan?: boolean;
    halal?: boolean;
  };
  city: string;
  safe?: boolean; // computed client-side
}

export interface MealSlot {
  date: string;        // ISO date string YYYY-MM-DD
  slot: 'breakfast' | 'lunch' | 'dinner';
  menuItemId: string;
  menuItemName: string;
  source: 'hotel' | 'restaurant';
  price: number;
  healthFlags: string[];
}

export interface MealOrder {
  id?: string;
  reservationId: string;
  userId: string;
  guestName: string;
  roomNumber: string;
  hotelId: string;
  date: string;
  slot: 'breakfast' | 'lunch' | 'dinner';
  menuItemId: string;
  menuItemName: string;
  source: 'hotel' | 'restaurant';
  price: number;
  healthFlags: string[];
  status: 'pending' | 'sent' | 'confirmed' | 'delivered';
  createdAt: Date;
}

@Injectable({ providedIn: 'root' })
export class MealOrderService {

  constructor(private fs: Firestore, private auth: Auth) {}

  // Query menu items filtered by health flags and city
  getMenuItems(city: string, flags: Record<string, boolean>): Observable<MenuItem[]> {
    const ref = collection(this.fs, 'menuItems');
    const constraints: any[] = [where('city', '==', city)];

    // Add health flag filters
    Object.entries(flags).forEach(([flag, required]) => {
      if (required) {
        constraints.push(where(`flags.${flag}`, '==', true));
      }
    });

    const q = query(ref, ...constraints);
    return collectionData(q, { idField: 'id' }) as Observable<MenuItem[]>;
  }

  // Get all menu items for a city (unfiltered — client filters for display)
  getAllMenuItems(city: string): Observable<MenuItem[]> {
    const ref = collection(this.fs, 'menuItems');
    const q = query(ref, where('city', '==', city), orderBy('name'));
    return collectionData(q, { idField: 'id' }) as Observable<MenuItem[]>;
  }

  // Check if a menu item is safe for a given health profile
  isItemSafe(item: MenuItem, flags: Record<string, boolean>): boolean {
    for (const [flag, required] of Object.entries(flags)) {
      if (required && !(item.flags as any)[flag]) {
        return false;
      }
    }
    return true;
  }

  // Write all meal order selections as a Firestore batch
  async confirmOrders(
    selections: MealSlot[],
    reservationId: string,
    guestName: string,
    roomNumber: string,
    hotelId: string
  ): Promise<string[]> {
    const uid = this.auth.currentUser?.uid;
    if (!uid) throw new Error('User not authenticated');

    const batch = writeBatch(this.fs);
    const orderIds: string[] = [];

    selections.forEach(sel => {
      const ref = doc(collection(this.fs, 'mealOrders'));
      orderIds.push(ref.id);
      const order: MealOrder = {
        reservationId,
        userId: uid,
        guestName,
        roomNumber,
        hotelId,
        date: sel.date,
        slot: sel.slot,
        menuItemId: sel.menuItemId,
        menuItemName: sel.menuItemName,
        source: sel.source,
        price: sel.price,
        healthFlags: sel.healthFlags,
        status: 'pending',
        createdAt: new Date()
      };
      batch.set(ref, order);
    });

    await batch.commit();
    return orderIds;
  }

  // Get meal orders for a reservation
  getOrdersForReservation(reservationId: string): Observable<MealOrder[]> {
    const ref = collection(this.fs, 'mealOrders');
    const q = query(
      ref,
      where('reservationId', '==', reservationId),
      orderBy('date'),
      orderBy('slot')
    );
    return collectionData(q, { idField: 'id' }) as Observable<MealOrder[]>;
  }

  // Build day grid from check-in to check-out dates
  buildDayGrid(checkIn: Date, checkOut: Date): string[] {
    const days: string[] = [];
    const current = new Date(checkIn);
    while (current < checkOut) {
      days.push(current.toISOString().split('T')[0]);
      current.setDate(current.getDate() + 1);
    }
    return days;
  }

  // Calculate total cost of selections
  calculateTotal(selections: MealSlot[]): number {
    return selections.reduce((sum, s) => sum + s.price, 0);
  }
}
