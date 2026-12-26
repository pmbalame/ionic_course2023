import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { BehaviorSubject, combineLatest, firstValueFrom, Observable } from 'rxjs';
import { distinctUntilChanged, filter, map, take } from 'rxjs/operators';
import { FUNCTIONS_BASE } from '../config';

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
  Period,
  featureUnlocked,
  PlanId,
  PremiumFeature,
  SubscriberKind,
  Subscription,
  TopUpId
} from './plans';

/** Answer of the buyPlan function. */
export interface PurchaseResult {
  paid: boolean;
  reference: string;
  amount: number;
  /** New end of Premium (periods). */
  until?: string;
  /** Extras now available this year (packs). */
  extra?: number;
}

/** A license key as the admin list shows it. */
export interface LicenseRow {
  kind: SubscriberKind;
  days: number;
  note: string;
  last4: string;
  createdAt: string;
  usedAt: string | null;
  subjectId: string | null;
  revoked: boolean;
}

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
  /** False until the person's own plan has been read (so Premium users never see a lock flash). */
  private _loaded = new BehaviorSubject<boolean>(false);

  constructor(private http: HttpClient, private auth: AuthService, private entities: EntityService) {
    this.auth.userId.pipe(distinctUntilChanged()).subscribe(uid => {
      if (!uid) {
        this._clientPlan.next('free');
        this._loaded.next(true);
        return;
      }
      this._loaded.next(false);
      this.getSubscription(uid).then(sub => {
        this._clientPlan.next(activePlan(sub));
        this._loaded.next(true);
      });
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

  /**
   * Is a Premium-only service open? null while the plan is still loading.
   * See PREMIUM_FEATURES in plans.ts.
   */
  unlocked$(feature: PremiumFeature): Observable<boolean | null> {
    return combineLatest([this._loaded, this._clientPlan, this._entityPlan]).pipe(
      map(([loaded, c, e]) => (loaded ? featureUnlocked(feature, c === 'premium', e === 'premium') : null)),
      distinctUntilChanged()
    );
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

  /** Extras bought (packs) or earned (ads) this year: planExtras/{id}/{year}/{what}. */
  async extras(id: string, what: 'bookings' | 'offers'): Promise<number> {
    const year = new Date().getUTCFullYear();
    const token = await this.token();
    const n = await firstValueFrom(
      this.http.get<number | null>(`${RTDB_BASE}/planExtras/${id}/${year}/${what}.json${authQuery(token)}`)
    ).catch(() => null);
    return typeof n === 'number' ? n : 0;
  }

  /** Plan limit + extras (null stays unlimited). */
  private async limitWithExtras(base: number | null, id: string, what: 'bookings' | 'offers'): Promise<number | null> {
    return base === null ? null : base + (await this.extras(id, what));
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
    return checkLimit(used, await this.limitWithExtras(plan.maxBookingsPerYear, uid, 'bookings'));
  }

  /* ---------------------------- entities ---------------------------- */

  /** Offers used / allowed for the entity. */
  async checkEntityOffers(entityId: string): Promise<LimitCheck> {
    const plan = ENTITY_PLANS[await this.planOf(entityId)];
    const offers = await this.query<Dated>('offered-places', 'entityId', entityId);
    return checkLimit(offers.length, await this.limitWithExtras(plan.maxOffers, entityId, 'offers'));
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
    return checkLimit(used, await this.limitWithExtras(plan.maxBookingsPerYear, entityId, 'bookings'));
  }

  /** Raffles this year used / allowed for the entity. */
  async checkEntityRaffles(entityId: string): Promise<LimitCheck> {
    const plan = ENTITY_PLANS[await this.planOf(entityId)];
    const raffles = await this.query<Dated>('raffles', 'entityId', entityId);
    const used = countThisYear(raffles, r => r.createdAt);
    return checkLimit(used, plan.maxRafflesPerYear);
  }

  /* ---------------------------- upgrade ---------------------------- */

  /** POST to a Cloud Function with the login token. */
  private async callFunction<T>(name: string, body: object): Promise<T> {
    const token = await firstValueFrom(this.auth.token.pipe(filter(t => !!t), take(1)));
    return firstValueFrom(
      this.http.post<T>(`${FUNCTIONS_BASE}/${name}`, body, { headers: new HttpHeaders({ Authorization: `Bearer ${token}` }) })
    );
  }

  /**
   * Buys Premium for a period, or a pack, with M-Pesa / e-Mola (the customer confirms with the PIN).
   * The server decides the price. Refreshes the plan when it is paid.
   */
  async buy(kind: SubscriberKind, item: Period | TopUpId, method: 'mpesa' | 'emola', phone: string): Promise<PurchaseResult> {
    const res = await this.callFunction<PurchaseResult>('buyPlan', { kind, item, method, phone });
    if (res.paid) {
      await this.refresh();
    }
    return res;
  }

  /** Premium by license key (bought from a seller). Refreshes the plan when it worked. */
  async redeemLicense(key: string): Promise<{ kind: SubscriberKind; days: number; until: string }> {
    const res = await this.callFunction<{ kind: SubscriberKind; days: number; until: string }>('redeemLicense', { key });
    await this.refresh();
    return res;
  }

  /** Admin: create license keys, or list them (the list never has the keys, only the last 4 characters). */
  createLicenses(kind: SubscriberKind, days: number, count: number, note: string): Promise<{ keys: string[] }> {
    return this.callFunction('licenseAdmin', { action: 'create', kind, days, count, note });
  }

  listLicenses(): Promise<{ licenses: LicenseRow[] }> {
    return this.callFunction('licenseAdmin', { action: 'list' });
  }

  /** Rewarded ad, step 1: the server notes the start. */
  adStart(): Promise<{ nonce: string; watchSeconds: number; leftToday: number }> {
    return this.callFunction('adReward', { action: 'start' });
  }

  /** Rewarded ad, step 2: after watching, +1 booking. */
  adClaim(nonce: string): Promise<{ granted: number; extra: number; leftToday: number }> {
    return this.callFunction('adReward', { action: 'claim', nonce });
  }

  /** Is the running Premium the free 90-day trial? */
  async isTrial(id: string): Promise<boolean> {
    const sub = await this.getSubscription(id);
    return activePlan(sub) === 'premium' && !!sub?.trial;
  }

  /** End of the current Premium ('' = none or no end). */
  async premiumUntil(id: string): Promise<string> {
    const sub = await this.getSubscription(id);
    return activePlan(sub) === 'premium' ? sub?.until || '' : '';
  }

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
