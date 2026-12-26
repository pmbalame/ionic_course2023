import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { take } from 'rxjs/operators';

import { AuthService } from '../../auth/auth.service';
import { RTDB_BASE } from '../offline/rtdb-utils';
import { authQuery } from './entity.service';

/**
 * A promotional rate won in a raffle: promotions/{id}.
 * It belongs to one client, can be used once, on places of one entity, before validUntil.
 */
export interface Promotion {
  id: string;
  uid: string;
  entityId: string;
  entityName?: string;
  raffleId: string;
  raffleTitle?: string;
  discountPercent: number;
  validUntil: string;
  used: boolean;
  usedOnBooking?: string;
  createdAt: string;
}

/** Best usable promotion of a client for an entity (biggest discount, then the one ending first). */
export function bestPromotion(promos: Promotion[], entityId: string, now: Date = new Date()): Promotion | null {
  const usable = promos.filter(
    p => !p.used && p.entityId === entityId && new Date(p.validUntil).getTime() >= now.getTime() && p.discountPercent > 0
  );
  usable.sort((a, b) => b.discountPercent - a.discountPercent || a.validUntil.localeCompare(b.validUntil));
  return usable[0] || null;
}

/** Total discount: premium discount + promotion, never above 90%. */
export function totalDiscount(premiumPercent: number, promoPercent: number): number {
  return Math.min(90, Math.max(0, (premiumPercent || 0) + (promoPercent || 0)));
}

/** Amount after a discount in percent. */
export function applyDiscount(amount: number, percent: number): number {
  return Math.round(amount * (100 - percent)) / 100;
}

@Injectable({ providedIn: 'root' })
export class PromotionService {
  constructor(private http: HttpClient, private auth: AuthService) {}

  /** Auth token of the logged-in user. */
  private async token(): Promise<string | null> {
    return firstValueFrom(this.auth.token.pipe(take(1)));
  }

  /** Prizes won by the logged-in client. */
  async myPromotions(): Promise<Promotion[]> {
    const uid = await firstValueFrom(this.auth.userId.pipe(take(1)));
    if (!uid) {
      return [];
    }
    const token = await this.token();
    const data = await firstValueFrom(
      this.http.get<Record<string, Omit<Promotion, 'id'>> | null>(
        `${RTDB_BASE}/promotions.json?orderBy="uid"&equalTo="${uid}"${authQuery(token, '&')}`
      )
    ).catch(() => null);
    return data ? Object.keys(data).map(id => ({ ...data[id], id })) : [];
  }

  /** Best valid prize of the client for this entity, or null. */
  async bestFor(entityId: string): Promise<Promotion | null> {
    if (!entityId) {
      return null;
    }
    return bestPromotion(await this.myPromotions(), entityId);
  }

  /** Marks a promotion as used by a booking (once). */
  async markUsed(promoId: string, bookingId: string): Promise<void> {
    const token = await this.token();
    await firstValueFrom(
      this.http.patch(`${RTDB_BASE}/promotions/${promoId}.json?auth=${token}`, { used: true, usedOnBooking: bookingId })
    );
  }
}
