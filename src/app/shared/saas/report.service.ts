import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { take } from 'rxjs/operators';

import { AuthService } from '../../auth/auth.service';
import { RTDB_BASE } from '../offline/rtdb-utils';
import { buildReport, EntityReport, ReportBooking, ReportPlace, ReportRaffle, ReportRating } from './report.logic';

/** A report that was signed and saved: signedReports/{entityId}/{id}. */
export interface SignedReport {
  id: string;
  entityId: string;
  entityName: string;
  from: string;
  to: string;
  kpis: EntityReport['kpis'];
  signerName: string;
  signerRole: string;
  /** PNG data URL of the drawn signature */
  signature: string;
  signedAt: string;
  signedBy: string;
  /** SHA-256 of the report content: printed as a verification code. */
  hash: string;
}

@Injectable({ providedIn: 'root' })
export class ReportService {
  constructor(private http: HttpClient, private auth: AuthService) {}

  /** Auth token (throws when logged out). */
  private async token(): Promise<string> {
    const t = await firstValueFrom(this.auth.token.pipe(take(1)));
    if (!t) {
      throw new Error('not-authenticated');
    }
    return t;
  }

  private async byEntity<T>(node: string, entityId: string, token: string): Promise<(T & { id: string })[]> {
    const data = await firstValueFrom(
      this.http.get<Record<string, T> | null>(`${RTDB_BASE}/${node}.json?orderBy="entityId"&equalTo="${entityId}"&auth=${token}`)
    ).catch(() => null);
    return data ? Object.keys(data).map(id => ({ ...data[id], id })) : [];
  }

  /** Loads the data and builds the report. */
  async build(entityId: string, from: string, to: string): Promise<EntityReport> {
    const token = await this.token();
    const [places, bookings, ratings, raffles] = await Promise.all([
      this.byEntity<ReportPlace>('offered-places', entityId, token),
      this.byEntity<ReportBooking>('bookings', entityId, token),
      this.byEntity<ReportRating>('ratings', entityId, token),
      this.byEntity<ReportRaffle>('raffles', entityId, token)
    ]);
    return buildReport({ places, bookings, ratings, raffles }, from, to);
  }

  /** SHA-256 hex of a text (signature code). */
  async sha256(text: string): Promise<string> {
    const bytes = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  /** Saves a signed report (cannot be changed later). */
  async saveSigned(r: Omit<SignedReport, 'id' | 'signedAt' | 'signedBy' | 'hash'>): Promise<SignedReport> {
    const token = await this.token();
    const uid = (await firstValueFrom(this.auth.userId.pipe(take(1)))) || '';
    const signedAt = new Date().toISOString();
    const hash = await this.sha256(JSON.stringify({ e: r.entityId, f: r.from, t: r.to, k: r.kpis, n: r.signerName, at: signedAt }));
    const body = { ...r, signedAt, signedBy: uid, hash };
    const res = await firstValueFrom(
      this.http.post<{ name: string }>(`${RTDB_BASE}/signedReports/${r.entityId}.json?auth=${token}`, body)
    );
    return { ...body, id: res.name };
  }

  /** Signed reports of an entity, newest first. */
  async listSigned(entityId: string): Promise<SignedReport[]> {
    const token = await this.token();
    const data = await firstValueFrom(
      this.http.get<Record<string, Omit<SignedReport, 'id'>> | null>(`${RTDB_BASE}/signedReports/${entityId}.json?auth=${token}`)
    ).catch(() => null);
    const list = data ? Object.keys(data).map(id => ({ ...data[id], id })) : [];
    return list.sort((a, b) => b.signedAt.localeCompare(a.signedAt));
  }
}
