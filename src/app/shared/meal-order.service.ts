import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { take } from 'rxjs/operators';
import { AuthService } from '../auth/auth.service';
import { RTDB_BASE } from './offline/rtdb-utils';
import { dietSummary, DietSummary } from './saas/diet';
export interface MenuItem {
  id: string; name: string; source: 'hotel' | 'restaurant';
  price: number; kcal: number; sodium: number; sugar: number;
  gi: string; city: string; safe?: boolean;
  flags: { diabetic?: boolean; glutenFree?: boolean; lowSodium?: boolean; renal?: boolean; vegetarian?: boolean; halal?: boolean; };
  /** Short description: ingredients, how it is cooked (helps people with a diet). */
  notes?: string;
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
  /**
   * Host: saves the whole menu of an offer (menuItems/{placeId}) and its public diet summary
   * on the offer (offered-places/{placeId}/diets), used by Discover's "my diet" filter.
   */
  async saveMenu(placeId: string, items: MenuItem[]): Promise<DietSummary> {
    const token = await this.token();
    if (!token) { throw new Error('not-authenticated'); }
    const map: Record<string, Omit<MenuItem, 'id' | 'safe'>> = {};
    items.forEach((item, i) => {
      const { id, safe, ...data } = item;
      const key = id && !id.startsWith('new-') ? id : `d${Date.now().toString(36)}${i}`;
      map[key] = {
        ...data,
        name: (data.name || '').trim().slice(0, 80),
        notes: (data.notes || '').trim().slice(0, 200),
        price: Math.max(0, Number(data.price) || 0),
        kcal: Math.max(0, Number(data.kcal) || 0),
        sodium: Math.max(0, Number(data.sodium) || 0),
        sugar: Math.max(0, Number(data.sugar) || 0)
      };
    });
    await firstValueFrom(this.http.put(`${RTDB_BASE}/menuItems/${placeId}.json?auth=${token}`, map));
    const diets = dietSummary(Object.values(map));
    await firstValueFrom(this.http.patch(`${RTDB_BASE}/offered-places/${placeId}.json?auth=${token}`, { diets }));
    return diets;
  }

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
