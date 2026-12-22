import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, combineLatest, firstValueFrom, Observable } from 'rxjs';
import { distinctUntilChanged, map, take } from 'rxjs/operators';

import { AuthService } from '../../auth/auth.service';
import { RTDB_BASE } from '../offline/rtdb-utils';
import { EntityService, authQuery } from './entity.service';
import {
  activePlan,
  CLIENT_PLANS,
  ClientPlan,
  checkLimit,
  countThisYear,
  ENTITY_PLANS,
  EntityPlan,
  LimitCheck,
  PlanId,
  SubscriberKind,
  Subscription
} from './plans';

interface Dated {
  createdAt?: string;
  bookedFrom?: string;
  entityId?: string;
  userId?: string;
}

/**
 * Plans and limits of Stay+ (free / premium) for clients and entities.
 *
 * The plan comes from subscriptions/{uid or entityId}. The database rules let only the
 * administrators (and the Cloud Functions) write that node, so nobody can make himself
 * premium from the app. Limits are checked here before booking or publishing.
 */
@Injectable({ providedIn: 'root' })
export class PlanService {
  private _clientPlan = new BehaviorSubject<PlanId>('free');
  private _entityPlan = new BehaviorSubject<PlanId>('free');

  constructor(private http: HttpClient, private auth: AuthService, private entities: EntityService) {
    this.auth.userId.pipe(distinctUntilChanged()).subscribe(uid => {
      if (!uid) {
        this._clientPlan.next('free');
        return;
      }
      this.getSubscription(uid).then(sub => this._clientPlan.next(activePlan(sub)));
    });
    this.entities.myEntity$.pipe(map(e => e?.id || null), distinctUntilChanged()).subscribe(id => {
      if (!id) {
        this._entityPlan.next('free');
        return;
      }
      this.getSubscription(id).then(sub => this._entityPlan.next(activePlan(sub)));
    });
  }

  /** Plan of the logged-in person as a client. */
  get clientPlan$(): Observable<PlanId> {
    return this._clientPlan.asObservable();
  }

  /** Plan of the entity of the logged-in host. */
  get entityPlan$(): Observable<PlanId> {
    return this._entityPlan.asObservable();
  }

  /** Limits of the current client plan. */
  get clientPlan(): ClientPlan {
    return CLIENT_PLANS[this._clientPlan.value];
  }

  /** Limits of the current entity plan. */
  get entityPlan(): EntityPlan {
    return ENTITY_PLANS[this._entityPlan.value];
  }

  /** True when the client is Premium. */
  get isClientPremium(): boolean {
    return this._clientPlan.value === 'premium';
  }

  /** True when the host's entity is Premium. */
  get isEntityPremium(): boolean {
    return this._entityPlan.value === 'premium';
  }

  /** Ads are hidden when the person is premium, or when he is a host of a premium entity. */
  get showAds$(): Observable<boolean> {
    return combineLatest([this._clientPlan, this._entityPlan]).pipe(
      map(([c, e]) => c !== 'premium' && e !== 'premium'),
      distinctUntilChanged()
    );
  }

  /** Auth token of the logged-in user. */
  private async token(): Promise<string | null> {
    return firstValueFrom(this.auth.token.pipe(take(1)));
  }

  /** subscriptions/{id}, or null. */
  async getSubscription(id: string): Promise<Subscription | null> {
    if (!id) {
      return null;
    }
    const token = await this.token();
    return firstValueFrom(
      this.http.get<Subscription | null>(`${RTDB_BASE}/subscriptions/${id}.json${authQuery(token)}`)
    ).catch(() => null);
  }

  /** "free" or "premium" for a client uid or entity id. */
  async planOf(id: string): Promise<PlanId> {
    return activePlan(await this.getSubscription(id));
  }

  /** Re-reads the plans (after an upgrade approved by the admin, for example). */
  async refresh(): Promise<void> {
    const uid = await firstValueFrom(this.auth.userId.pipe(take(1)));
    if (uid) {
      this._clientPlan.next(await this.planOf(uid));
    }
    const entity = this.entities.myEntity;
    if (entity) {
      this._entityPlan.next(await this.planOf(entity.id));
    }
  }

  private async query<T>(path: string, field: string, value: string): Promise<T[]> {
    const token = await this.token();
    const data = await firstValueFrom(
      this.http.get<Record<string, T> | null>(
        `${RTDB_BASE}/${path}.json?orderBy="${field}"&equalTo="${value}"${authQuery(token, '&')}`
      )
    ).catch(() => null);
    return data ? Object.values(data) : [];
  }

  /**
   * Bookings counted this year by the server (Cloud Function onBookingCreated):
   * clientUsage/{uid}/{year}/bookings or entityUsage/{entityId}/{year}/bookings. null = no counter.
   */
  private async usage(node: 'clientUsage' | 'entityUsage', id: string): Promise<number | null> {
    const year = new Date().getUTCFullYear();
    const token = await this.token();
    const n = await firstValueFrom(
      this.http.get<number | null>(`${RTDB_BASE}/${node}/${id}/${year}/bookings.json${authQuery(token)}`)
    ).catch(() => null);
    return typeof n === 'number' ? n : null;
  }

  /* ---------------------------- clients ---------------------------- */

  /** How many bookings this client made this year, against his plan's limit. */
  async checkClientBooking(uid: string): Promise<LimitCheck> {
    const plan = CLIENT_PLANS[await this.planOf(uid)];
    let used = await this.usage('clientUsage', uid);
    if (used === null) {
      const bookings = await this.query<Dated>('bookings', 'userId', uid);
      used = countThisYear(bookings, b => b.createdAt || b.bookedFrom);
    }
    return checkLimit(used, plan.maxBookingsPerYear);
  }

  /* ---------------------------- entities ---------------------------- */

  /** Offers used / allowed for the entity. */
  async checkEntityOffers(entityId: string): Promise<LimitCheck> {
    const plan = ENTITY_PLANS[await this.planOf(entityId)];
    const offers = await this.query<Dated>('offered-places', 'entityId', entityId);
    return checkLimit(offers.length, plan.maxOffers);
  }

  /** Bookings this year used / allowed for the entity. */
  async checkEntityBookings(entityId: string): Promise<LimitCheck> {
    const plan = ENTITY_PLANS[await this.planOf(entityId)];
    let used = await this.usage('entityUsage', entityId);
    if (used === null) {
      // Counter not there (Cloud Function not deployed yet): only the owner may count the bookings.
      const bookings = await this.query<Dated>('bookings', 'entityId', entityId);
      used = countThisYear(bookings, b => b.createdAt || b.bookedFrom);
    }
    return checkLimit(used, plan.maxBookingsPerYear);
  }

  /** Raffles this year used / allowed for the entity. */
  async checkEntityRaffles(entityId: string): Promise<LimitCheck> {
    const plan = ENTITY_PLANS[await this.planOf(entityId)];
    const raffles = await this.query<Dated>('raffles', 'entityId', entityId);
    const used = countThisYear(raffles, r => r.createdAt);
    return checkLimit(used, plan.maxRafflesPerYear);
  }

  /* ---------------------------- upgrade ---------------------------- */

  /**
   * Asks the administrators to move a client or an entity to premium.
   * Saved in premiumRequests/; the admin approves it (or the payment does it).
   */
  async requestPremium(kind: SubscriberKind, subjectId: string, note = ''): Promise<void> {
    const uid = await firstValueFrom(this.auth.userId.pipe(take(1)));
    const token = await this.token();
    if (!uid || !token) {
      throw new Error('not-authenticated');
    }
    await firstValueFrom(
      this.http.post(`${RTDB_BASE}/premiumRequests.json?auth=${token}`, {
        kind,
        subjectId,
        requestedBy: uid,
        note,
        status: 'pending',
        createdAt: new Date().toISOString()
      })
    );
  }
}
