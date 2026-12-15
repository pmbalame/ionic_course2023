import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { take } from 'rxjs/operators';
import { AuthService } from '../auth/auth.service';
import { RTDB_BASE } from './offline/rtdb-utils';
export interface MenuItem {
  id: string; name: string; source: 'hotel' | 'restaurant';
  price: number; kcal: number; sodium: number; sugar: number;
  gi: string; city: string; safe?: boolean;
  flags: { diabetic?: boolean; glutenFree?: boolean; lowSodium?: boolean; vegetarian?: boolean; halal?: boolean; };
}
export interface MealSlot {
  date: string; slot: 'breakfast' | 'lunch' | 'dinner';
  menuItemId: string; menuItemName: string;
  source: 'hotel' | 'restaurant'; price: number; healthFlags: string[];
}
@Injectable({ providedIn: 'root' })
export class MealOrderService {
  constructor(private http: HttpClient, private auth: AuthService) {}

  private async token(): Promise<string | null> {
    return firstValueFrom(this.auth.token.pipe(take(1)));
  }

  isItemSafe(item: MenuItem, flags: Record<string, boolean>): boolean {
    for (const key of Object.keys(flags)) {
      if (flags[key] && !(item.flags as Record<string, boolean | undefined>)[key]) { return false; }
    }
    return true;
  }
  /** The menu of a place, as its host published it in menuItems/{placeId}. No built-in menu. */
  async getMenuForPlace(placeId: string): Promise<MenuItem[]> {
    if (!placeId) { return []; }
    const token = await this.token();
    const data = await firstValueFrom(
      this.http.get<Record<string, MenuItem> | null>(`${RTDB_BASE}/menuItems/${placeId}.json?auth=${token}`)
    ).catch(() => null);
    return data ? Object.keys(data).map(id => ({ ...data[id], id })) : [];
  }

  /** The booking this meal plan belongs to (bookings/{id}). */
  async getBooking(bookingId: string): Promise<Record<string, unknown> | null> {
    if (!bookingId) { return null; }
    const token = await this.token();
    return firstValueFrom(
      this.http.get<Record<string, unknown> | null>(`${RTDB_BASE}/bookings/${bookingId}.json?auth=${token}`)
    ).catch(() => null);
  }
  async confirmOrders(selections: MealSlot[], reservationId: string, guestName: string, placeId: string): Promise<void> {
    const token = await this.token();
    const createdAt = new Date().toISOString();
    for (const sel of selections) {
      await firstValueFrom(this.http.post(`${RTDB_BASE}/mealOrders.json?auth=${token}`, {
        ...sel, reservationId, guestName, placeId, status: 'pending', createdAt
      }));
    }
  }
  buildDayGrid(checkIn: Date, checkOut: Date): string[] {
    const days: string[] = [];
    const cur = new Date(checkIn);
    while (cur < checkOut) { days.push(cur.toISOString().split('T')[0]); cur.setDate(cur.getDate() + 1); }
    return days;
  }
  calculateTotal(selections: MealSlot[]): number {
    return selections.reduce((s, sel) => s + sel.price, 0);
  }
}
