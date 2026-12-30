import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { filter, take } from 'rxjs/operators';

import { AuthService } from '../../auth/auth.service';
import { FUNCTIONS_BASE } from '../config';
import { RTDB_BASE } from '../offline/rtdb-utils';
import { IntegrationConfig } from './integration.logic';

export * from './integration.logic';

/** Address of the integration API (Power BI, Primavera, scripts). */
export const API_BASE = `${FUNCTIONS_BASE}/api/v1`;

/**
 * Integrations of a Premium entity: API key, Primavera and DHIS2 settings.
 * The DHIS2 password goes to entitySecrets/{id} (the rules let nobody read it; only the server uses it).
 */
@Injectable({ providedIn: 'root' })
export class IntegrationService {
  constructor(private http: HttpClient, private auth: AuthService) {}

  private token(): Promise<string> {
    return firstValueFrom(this.auth.token.pipe(filter((t): t is string => !!t), take(1)));
  }

  private async bearer(): Promise<HttpHeaders> {
    return new HttpHeaders({ Authorization: `Bearer ${await this.token()}` });
  }

  /** Current settings. */
  async load(entityId: string): Promise<IntegrationConfig> {
    const token = await this.token();
    const res = await firstValueFrom(this.http.get<IntegrationConfig | null>(`${RTDB_BASE}/entityIntegrations/${entityId}.json?auth=${token}`)).catch(() => null);
    return res || {};
  }

  /** Saves one part of the settings (primavera or dhis2). */
  async save(entityId: string, part: 'primavera' | 'dhis2', value: object): Promise<void> {
    const token = await this.token();
    await firstValueFrom(this.http.patch(`${RTDB_BASE}/entityIntegrations/${entityId}/${part}.json?auth=${token}`, value));
  }

  /** Saves the DHIS2 username and password (write only). */
  async saveDhis2Login(entityId: string, username: string, password: string): Promise<void> {
    const token = await this.token();
    await firstValueFrom(this.http.put(`${RTDB_BASE}/entitySecrets/${entityId}/dhis2.json?auth=${token}`, { username, password }));
    await this.save(entityId, 'dhis2', { hasCredentials: true });
  }

  /** New API key (the old one stops working). Shown once. */
  async createKey(): Promise<string> {
    const res = await firstValueFrom(this.http.post<{ key: string }>(`${FUNCTIONS_BASE}/createApiKey`, {}, { headers: await this.bearer() }));
    return res.key;
  }

  /** GET on the API as the logged-in owner (JSON). */
  async get<T>(path: string, params: Record<string, string> = {}): Promise<T> {
    return firstValueFrom(this.http.get<T>(`${API_BASE}${path}`, { params, headers: await this.bearer() }));
  }

  /** Sends one month to DHIS2. */
  async pushDhis2(period: string): Promise<{ sent: number; imported: number; updated: number; ignored: number }> {
    return firstValueFrom(this.http.post<{ sent: number; imported: number; updated: number; ignored: number }>(`${API_BASE}/dhis2/push`, {}, { params: { period }, headers: await this.bearer() }));
  }

  /** Downloads a CSV from the API (Primavera, bookings...). */
  async download(path: string, params: Record<string, string>, fileName: string): Promise<void> {
    const blob = await firstValueFrom(this.http.get(`${API_BASE}${path}`, { params, headers: await this.bearer(), responseType: 'blob' }));
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}
