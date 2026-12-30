import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { take } from 'rxjs/operators';

import { AuthService } from '../../auth/auth.service';
import { RTDB_BASE } from '../offline/rtdb-utils';
import { PlanId, SubscriberKind, Subscription } from './plans';
import { GovernanceService } from './governance.service';

/** premiumRequests/{id} */
export interface PremiumRequest {
  id: string;
  kind: SubscriberKind;
  subjectId: string;
  requestedBy: string;
  note?: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
}

/**
 * Administration of the SaaS layer: plans of clients and entities and the premium requests.
 * Only administrators can write subscriptions/ and featuredEntities/ (database rules).
 */
@Injectable({ providedIn: 'root' })
export class SaasAdminService {
  constructor(private http: HttpClient, private auth: AuthService, private governance: GovernanceService) {}

  /** Auth token (throws when logged out). */
  private async token(): Promise<string> {
    const t = await firstValueFrom(this.auth.token.pipe(take(1)));
    if (!t) {
      throw new Error('not-authenticated');
    }
    return t;
  }

  /** All plans by subscriber id. */
  async subscriptions(): Promise<Record<string, Subscription>> {
    const token = await this.token();
    return (
      (await firstValueFrom(this.http.get<Record<string, Subscription> | null>(`${RTDB_BASE}/subscriptions.json?auth=${token}`)).catch(
        () => null
      )) || {}
    );
  }

  /**
   * Sets the plan of a client (uid) or an entity (entityId).
   * Premium entities are also listed in featuredEntities/ (public), to be shown first.
   */
  async setPlan(kind: SubscriberKind, id: string, plan: PlanId, until: string): Promise<void> {
    const token = await this.token();
    const now = new Date().toISOString();
    const sub: Subscription = { plan, kind, until: plan === 'premium' ? until : '', updatedAt: now };
    await firstValueFrom(this.http.put(`${RTDB_BASE}/subscriptions/${id}.json?auth=${token}`, sub));
    if (kind === 'entity') {
      if (plan === 'premium') {
        await firstValueFrom(this.http.put(`${RTDB_BASE}/featuredEntities/${id}.json?auth=${token}`, JSON.stringify(until || '')));
      } else {
        await firstValueFrom(this.http.delete(`${RTDB_BASE}/featuredEntities/${id}.json?auth=${token}`));
      }
    }
    await this.governance.log('plan.set', `${kind}:${id}`, plan === 'premium' ? `premium até ${until}` : plan);
  }

  /** Premium requests, newest first. */
  async requests(): Promise<PremiumRequest[]> {
    const token = await this.token();
    const data = await firstValueFrom(
      this.http.get<Record<string, Omit<PremiumRequest, 'id'>> | null>(`${RTDB_BASE}/premiumRequests.json?auth=${token}`)
    ).catch(() => null);
    const list = data ? Object.keys(data).map(id => ({ ...data[id], id })) : [];
    return list.sort((a, b) => (a.status === 'pending' ? -1 : 1) - (b.status === 'pending' ? -1 : 1) || b.createdAt.localeCompare(a.createdAt));
  }

  /** Approves (sets Premium until a date) or rejects a request. */
  async resolve(req: PremiumRequest, approve: boolean, until: string): Promise<void> {
    const token = await this.token();
    const uid = (await firstValueFrom(this.auth.userId.pipe(take(1)))) || '';
    if (approve) {
      await this.setPlan(req.kind, req.subjectId, 'premium', until);
    }
    await firstValueFrom(
      this.http.patch(`${RTDB_BASE}/premiumRequests/${req.id}.json?auth=${token}`, {
        status: approve ? 'approved' : 'rejected',
        resolvedAt: new Date().toISOString(),
        resolvedBy: uid
      })
    );
    await this.governance.log(approve ? 'premium.approved' : 'premium.rejected', `${req.kind}:${req.subjectId}`, req.note || '');
  }
}
