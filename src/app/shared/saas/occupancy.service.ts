import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { RTDB_BASE } from '../config';
import { Occupancy } from './capacity.logic';

/** Reads occupancy/{placeId}: rooms and guests taken per night (public, no personal data). */
@Injectable({ providedIn: 'root' })
export class OccupancyService {
  constructor(private http: HttpClient) {}

  /** null when it cannot be read (offline): the server still checks when the booking arrives. */
  async load(placeId: string): Promise<Occupancy | null> {
    try {
      const occ = await firstValueFrom(this.http.get<Occupancy | null>(`${RTDB_BASE}/occupancy/${placeId}.json`));
      return occ || {};
    } catch {
      return null;
    }
  }
}
