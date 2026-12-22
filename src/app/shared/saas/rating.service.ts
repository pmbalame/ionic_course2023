import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { take } from 'rxjs/operators';

import { AuthService } from '../../auth/auth.service';
import { RTDB_BASE } from '../offline/rtdb-utils';
import { authQuery } from './entity.service';

/**
 * Rating of a service, one per booking: ratings/{bookingId}.
 * Asked right after the booking is made, and again from the bookings list.
 */
export interface Rating {
  id: string;
  bookingId: string;
  placeId: string;
  placeTitle?: string;
  entityId: string;
  uid: string;
  userName: string;
  /** 1 to 5 */
  stars: number;
  comment: string;
  createdAt: string;
}

export interface RatingSummary {
  average: number;
  count: number;
  /** count per star, index 0 = 1 star */
  distribution: number[];
}

/** Average and count of ratings. */
export function summarize(ratings: Pick<Rating, 'stars'>[]): RatingSummary {
  const distribution = [0, 0, 0, 0, 0];
  let sum = 0;
  let count = 0;
  for (const r of ratings) {
    const s = Math.round(Number(r.stars));
    if (s >= 1 && s <= 5) {
      distribution[s - 1]++;
      sum += s;
      count++;
    }
  }
  return { average: count ? Math.round((sum / count) * 10) / 10 : 0, count, distribution };
}

export interface RateTarget {
  bookingId: string;
  placeId: string;
  placeTitle?: string;
  entityId?: string;
}

@Injectable({ providedIn: 'root' })
export class RatingService {
  constructor(private http: HttpClient, private auth: AuthService) {}

  /** Auth token of the logged-in user. */
  private async token(): Promise<string | null> {
    return firstValueFrom(this.auth.token.pipe(take(1)));
  }

  /** Ratings where field = value. */
  private async query(field: string, value: string): Promise<Rating[]> {
    if (!value) {
      return [];
    }
    const token = await this.token();
    const data = await firstValueFrom(
      this.http.get<Record<string, Omit<Rating, 'id'>> | null>(
        `${RTDB_BASE}/ratings.json?orderBy="${field}"&equalTo="${value}"${authQuery(token, '&')}`
      )
    ).catch(() => null);
    const list = data ? Object.keys(data).map(id => ({ ...data[id], id })) : [];
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  /** Ratings of a place. */
  forPlace(placeId: string): Promise<Rating[]> {
    return this.query('placeId', placeId);
  }

  /** Ratings of an entity. */
  forEntity(entityId: string): Promise<Rating[]> {
    return this.query('entityId', entityId);
  }

  /** Ratings given by the logged-in client. */
  async mine(): Promise<Rating[]> {
    const uid = await firstValueFrom(this.auth.userId.pipe(take(1)));
    return uid ? this.query('uid', uid) : [];
  }

  /** Saves the rating of one booking. */
  async rate(target: RateTarget, stars: number, comment: string): Promise<void> {
    const uid = await firstValueFrom(this.auth.userId.pipe(take(1)));
    const token = await this.token();
    const profile = (await firstValueFrom(this.auth.userProfile.pipe(take(1)))) || {};
    if (!uid || !token) {
      throw new Error('not-authenticated');
    }
    const s = Math.round(stars);
    if (s < 1 || s > 5) {
      throw new Error('invalid-stars');
    }
    const p = profile as Record<string, unknown>;
    const userName = `${p['firstName'] || ''} ${String(p['lastName'] || '').charAt(0)}`.trim();
    const rating: Omit<Rating, 'id'> = {
      bookingId: target.bookingId,
      placeId: target.placeId,
      placeTitle: target.placeTitle || '',
      entityId: target.entityId || '',
      uid,
      userName,
      stars: s,
      comment: (comment || '').trim().slice(0, 500),
      createdAt: new Date().toISOString()
    };
    // Keyed by booking: one rating per booking (the rules refuse a second one).
    await firstValueFrom(this.http.put(`${RTDB_BASE}/ratings/${target.bookingId}.json?auth=${token}`, rating));
  }
}
