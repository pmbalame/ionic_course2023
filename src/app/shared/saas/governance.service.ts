import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { take } from 'rxjs/operators';

import { AuthService } from '../../auth/auth.service';
import { RTDB_BASE } from '../config';
import { AuditEntry, Complaint, ComplaintReason, EntityStatus, EntityStatusId } from './governance';

const STATUS_CACHE = 'stayplus-entity-status';

/**
 * Platform governance: which entities are public (entityStatus), the clients' complaints,
 * the approval setting and the audit log. Reads of entityStatus are public; everything
 * else here is for the administrators (database rules).
 */
@Injectable({ providedIn: 'root' })
export class GovernanceService {
  private statusPromise: Promise<Record<string, EntityStatus> | null> | null = null;
  private statusAt = 0;

  constructor(private http: HttpClient, private auth: AuthService) {}

  private async token(): Promise<string | null> {
    return firstValueFrom(this.auth.token.pipe(take(1)));
  }

  private async adminToken(): Promise<string> {
    const t = await this.token();
    if (!t) {
      throw new Error('not-authenticated');
    }
    return t;
  }

  private async uid(): Promise<string> {
    const uid: string | null = await firstValueFrom(this.auth.userId.pipe(take(1)));
    return uid || '';
  }

  /**
   * Status of every entity (public). Kept for 2 minutes; when offline, the last copy saved
   * on the phone; null when there is none, or when no entity has a status yet
   * (callers then show everything).
   */
  statuses(force = false): Promise<Record<string, EntityStatus> | null> {
    if (force || !this.statusPromise || Date.now() - this.statusAt > 120000) {
      this.statusAt = Date.now();
      this.statusPromise = firstValueFrom(this.http.get<Record<string, EntityStatus> | null>(`${RTDB_BASE}/entityStatus.json`))
        .then(data => {
          const map = data || {};
          try {
            localStorage.setItem(STATUS_CACHE, JSON.stringify(map));
          } catch {
            /* storage full: fine */
          }
          // No status at all yet = governance not deployed on this database: show everything
          // (once the server or an admin writes the first status, approval applies).
          return Object.keys(map).length ? map : null;
        })
        .catch(() => {
          this.statusAt = 0;
          try {
            const saved = localStorage.getItem(STATUS_CACHE);
            const map = saved ? (JSON.parse(saved) as Record<string, EntityStatus>) : null;
            return map && Object.keys(map).length ? map : null;
          } catch {
            return null;
          }
        });
    }
    return this.statusPromise;
  }

  /** Status of one entity (public). */
  async statusOfEntity(entityId: string): Promise<EntityStatus | null> {
    if (!entityId) {
      return null;
    }
    return firstValueFrom(this.http.get<EntityStatus | null>(`${RTDB_BASE}/entityStatus/${entityId}.json`)).catch(() => null);
  }

  /* ---------------------------- administrators ---------------------------- */

  /** Approves, suspends or puts back in review; also sets the verified badge. Logged. */
  async setStatus(entityId: string, change: { status?: EntityStatusId; verified?: boolean; reason?: string; name?: string; city?: string }): Promise<void> {
    const token = await this.adminToken();
    const by = await this.uid();
    const patch: Partial<EntityStatus> = { updatedAt: new Date().toISOString(), updatedBy: by };
    for (const k of ['status', 'verified', 'reason', 'name', 'city'] as const) {
      if (change[k] !== undefined) {
        (patch as Record<string, unknown>)[k] = change[k];
      }
    }
    if (change.status && change.status !== 'suspended') {
      patch.reason = '';
    }
    await firstValueFrom(this.http.patch(`${RTDB_BASE}/entityStatus/${entityId}.json?auth=${token}`, patch));
    this.statusPromise = null;
    const what = change.status ? `entity.${change.status}` : change.verified !== undefined ? (change.verified ? 'entity.verified' : 'entity.unverified') : 'entity.updated';
    await this.log(what, `entity:${entityId}`, [change.name, change.reason].filter(Boolean).join(' — '));
  }

  /** Is approval of new entities required? (default yes) */
  async requireApproval(): Promise<boolean> {
    const v = await firstValueFrom(this.http.get<boolean | null>(`${RTDB_BASE}/governance/settings/requireApproval.json`)).catch(() => null);
    return v !== false;
  }

  async setRequireApproval(on: boolean): Promise<void> {
    const token = await this.adminToken();
    await firstValueFrom(this.http.put(`${RTDB_BASE}/governance/settings/requireApproval.json?auth=${token}`, on));
    await this.log(on ? 'settings.approvalOn' : 'settings.approvalOff', 'settings');
  }

  /** Complaints, open first, newest first. */
  async complaints(): Promise<Complaint[]> {
    const token = await this.adminToken();
    const data = await firstValueFrom(this.http.get<Record<string, Omit<Complaint, 'id'>> | null>(`${RTDB_BASE}/complaints.json?auth=${token}`)).catch(() => null);
    const list = Object.keys(data || {}).map(id => ({ ...data![id], id }));
    return list.sort((a, b) => (a.status === b.status ? b.createdAt.localeCompare(a.createdAt) : a.status === 'open' ? -1 : 1));
  }

  async resolveComplaint(c: Complaint, resolution: string): Promise<void> {
    const token = await this.adminToken();
    const by = await this.uid();
    await firstValueFrom(this.http.patch(`${RTDB_BASE}/complaints/${c.id}.json?auth=${token}`, {
      status: 'resolved', resolvedAt: new Date().toISOString(), resolvedBy: by, resolution: resolution.slice(0, 300)
    }));
    await this.log('complaint.resolved', `complaint:${c.id}`, `${c.placeTitle || c.placeId} — ${resolution}`.slice(0, 300));
  }

  /** Latest audit entries (newest first). */
  async auditLog(limit = 100): Promise<AuditEntry[]> {
    const token = await this.adminToken();
    const data = await firstValueFrom(
      this.http.get<Record<string, Omit<AuditEntry, 'id'>> | null>(`${RTDB_BASE}/auditLog.json?orderBy="at"&limitToLast=${limit}&auth=${token}`)
    ).catch(() => null);
    return Object.keys(data || {}).map(id => ({ ...data![id], id })).sort((a, b) => b.at.localeCompare(a.at));
  }

  /** Adds an audit entry (administrators only; never edited or deleted). Never throws. */
  async log(action: string, target = '', details = ''): Promise<void> {
    try {
      const token = await this.adminToken();
      const entry: Omit<AuditEntry, 'id'> = { at: new Date().toISOString(), by: await this.uid(), action, target, details: details.slice(0, 300) };
      await firstValueFrom(this.http.post(`${RTDB_BASE}/auditLog.json?auth=${token}`, entry));
    } catch {
      /* the action itself already happened */
    }
  }

  /* ------------------------------- clients ------------------------------- */

  /** A signed-in client flags an offer. */
  async report(place: { id: string; title: string; entityId?: string }, reason: ComplaintReason, text: string): Promise<void> {
    const token = await this.adminToken();
    const uid = await this.uid();
    const c: Omit<Complaint, 'id'> = {
      placeId: place.id, placeTitle: (place.title || '').slice(0, 120), entityId: place.entityId || '',
      uid, reason, text: (text || '').trim().slice(0, 500), status: 'open', createdAt: new Date().toISOString()
    };
    await firstValueFrom(this.http.post(`${RTDB_BASE}/complaints.json?auth=${token}`, c));
  }
}
