import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { take } from 'rxjs/operators';

import { AuthService } from '../../auth/auth.service';
import { RTDB_BASE } from '../offline/rtdb-utils';

export type AdPlacement = 'all' | 'discover' | 'place' | 'bookings' | 'content';

/** An advert: ads/{id}. Created by the administrators (house ads, partners, sponsors). */
export interface Ad {
  id: string;
  title: string;
  text?: string;
  imageUrl?: string;
  /** Opened in the browser when tapped. */
  linkUrl?: string;
  placement: AdPlacement;
  active: boolean;
  startsAt?: string;
  endsAt?: string;
  /** Sponsor / advertiser name (shown small). */
  advertiser?: string;
  createdAt: string;
}

/** Ads that can be shown now in a placement. */
export function eligibleAds(ads: Ad[], placement: AdPlacement, now: Date = new Date()): Ad[] {
  const t = now.getTime();
  return ads.filter(
    a =>
      a.active &&
      (a.placement === 'all' || a.placement === placement) &&
      (!a.startsAt || new Date(a.startsAt).getTime() <= t) &&
      (!a.endsAt || new Date(a.endsAt).getTime() >= t)
  );
}

/**
 * Ads (monetisation). The source today is the ads/ node managed in the admin area.
 * A network such as Google AdSense (web) or AdMob (Android) can be plugged into
 * AdSlotComponent later, using the same rule: never shown to premium users.
 */
@Injectable({ providedIn: 'root' })
export class AdsService {
  private cache: { at: number; ads: Ad[] } | null = null;

  constructor(private http: HttpClient, private auth: AuthService) {}

  /** All ads (cached 5 min; force = reload). */
  async all(force = false): Promise<Ad[]> {
    if (!force && this.cache && Date.now() - this.cache.at < 5 * 60_000) {
      return this.cache.ads;
    }
    const data = await firstValueFrom(this.http.get<Record<string, Omit<Ad, 'id'>> | null>(`${RTDB_BASE}/ads.json`)).catch(
      () => null
    );
    const ads = data ? Object.keys(data).map(id => ({ ...data[id], id })) : [];
    this.cache = { at: Date.now(), ads };
    return ads;
  }

  /** One random ad for a place in the app, or null. */
  async pick(placement: AdPlacement): Promise<Ad | null> {
    const list = eligibleAds(await this.all(), placement);
    return list.length ? list[Math.floor(Math.random() * list.length)] : null;
  }

  /** Creates or updates an ad (admin). */
  async save(ad: Partial<Ad>): Promise<void> {
    const token = await firstValueFrom(this.auth.token.pipe(take(1)));
    const body = { ...ad, createdAt: ad.createdAt || new Date().toISOString() };
    const id = body.id;
    delete body.id;
    if (id) {
      await firstValueFrom(this.http.put(`${RTDB_BASE}/ads/${id}.json?auth=${token}`, body));
    } else {
      await firstValueFrom(this.http.post(`${RTDB_BASE}/ads.json?auth=${token}`, body));
    }
    this.cache = null;
  }

  /** Deletes an ad (admin). */
  async remove(id: string): Promise<void> {
    const token = await firstValueFrom(this.auth.token.pipe(take(1)));
    await firstValueFrom(this.http.delete(`${RTDB_BASE}/ads/${id}.json?auth=${token}`));
    this.cache = null;
  }
}
