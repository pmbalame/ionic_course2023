import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { distinctUntilChanged, take } from 'rxjs/operators';

import { AuthService } from '../../auth/auth.service';
import { RTDB_BASE } from '../offline/rtdb-utils';
import { cleanDomain, currencyOf, domainKey, Entity, slugify, STAYPLUS_THEME } from './entity.model';
import { TERMS_VERSION } from './governance';

type EntityData = Omit<Entity, 'id'>;

/** One offer of the entity, as shown in the Prices tab. */
export interface OfferPrice {
  id: string;
  title: string;
  price: number;
  currency: string;
  imageUrl?: string;
}

/** Builds the "auth=" query part; reads of public nodes also work without a login. */
export function authQuery(token: string | null | undefined, prefix = '?'): string {
  return token ? `${prefix}auth=${token}` : '';
}

/**
 * Entities (tenants) of Stay+. A host account owns one entity: its brand (name, logo,
 * theme, contacts). Its offers, bookings, raffles and reports hang from the entity id.
 */
@Injectable({ providedIn: 'root' })
export class EntityService {
  private _myEntity = new BehaviorSubject<Entity | null>(null);
  private loadedFor: string | null = null;
  private cache = new Map<string, Entity | null>();

  constructor(private http: HttpClient, private auth: AuthService) {
    // Reload the entity of the logged-in host whenever the user changes.
    this.auth.userId.pipe(distinctUntilChanged()).subscribe(uid => {
      if (!uid) {
        this.loadedFor = null;
        this._myEntity.next(null);
        return;
      }
      this.loadMyEntity().catch(() => undefined);
    });
  }

  /** The entity of the logged-in host (null when he has none yet). */
  get myEntity$() {
    return this._myEntity.asObservable();
  }

  /** Current value of myEntity$. */
  get myEntity(): Entity | null {
    return this._myEntity.value;
  }

  /** Auth token of the logged-in user. */
  private async token(): Promise<string | null> {
    return firstValueFrom(this.auth.token.pipe(take(1)));
  }

  /** Uid of the logged-in user. */
  private async uid(): Promise<string | null> {
    return firstValueFrom(this.auth.userId.pipe(take(1)));
  }

  /** {id: data} -> [{...data, id}]. */
  private toList(data: Record<string, EntityData> | null): Entity[] {
    return data ? Object.keys(data).map(id => ({ ...data[id], id })) : [];
  }

  /** Loads the entity of the logged-in host (cached; force = reload). */
  async loadMyEntity(force = false): Promise<Entity | null> {
    const uid = await this.uid();
    if (!uid) {
      return null;
    }
    if (!force && this.loadedFor === uid) {
      return this._myEntity.value;
    }
    const token = await this.token();
    const data = await firstValueFrom(
      this.http.get<Record<string, EntityData> | null>(
        `${RTDB_BASE}/entities.json?orderBy="ownerUid"&equalTo="${uid}"${authQuery(token, '&')}`
      )
    ).catch(() => null);
    const entity = this.toList(data)[0] || null;
    this.loadedFor = uid;
    this._myEntity.next(entity);
    if (entity) {
      this.cache.set(entity.id, entity);
    }
    return entity;
  }

  /** One entity by id (cached). */
  async getEntity(id: string): Promise<Entity | null> {
    if (!id) {
      return null;
    }
    if (this.cache.has(id)) {
      return this.cache.get(id) || null;
    }
    const token = await this.token();
    const data = await firstValueFrom(
      this.http.get<EntityData | null>(`${RTDB_BASE}/entities/${id}.json${authQuery(token)}`)
    ).catch(() => null);
    const entity = data ? { ...data, id } : null;
    this.cache.set(id, entity);
    return entity;
  }

  /** Entity with this short name, or null. */
  async getBySlug(slug: string): Promise<Entity | null> {
    const clean = slugify(slug);
    if (!clean) {
      return null;
    }
    const token = await this.token();
    const data = await firstValueFrom(
      this.http.get<Record<string, EntityData> | null>(
        `${RTDB_BASE}/entities.json?orderBy="slug"&equalTo="${clean}"${authQuery(token, '&')}`
      )
    ).catch(() => null);
    return this.toList(data)[0] || null;
  }

  /** All entities, by name (admin). */
  async listEntities(): Promise<Entity[]> {
    const token = await this.token();
    const data = await firstValueFrom(
      this.http.get<Record<string, EntityData> | null>(`${RTDB_BASE}/entities.json${authQuery(token)}`)
    ).catch(() => null);
    return this.toList(data).sort((a, b) => a.name.localeCompare(b.name));
  }

  /** True when no OTHER entity uses this slug. */
  async isSlugFree(slug: string, ownId?: string): Promise<boolean> {
    const found = await this.getBySlug(slug);
    return !found || found.id === ownId;
  }

  /**
   * Creates or updates the entity of the logged-in host.
   * Throws 'slug-taken' when the short name is in use by another entity, and
   * 'terms-not-accepted' when creating without values.termsAcceptedAt (terms of use ticked).
   */
  async saveMyEntity(values: Partial<Entity>): Promise<Entity> {
    const uid = await this.uid();
    const token = await this.token();
    if (!uid || !token) {
      throw new Error('not-authenticated');
    }
    const current = await this.loadMyEntity();
    const slug = slugify(values.slug || values.name || current?.name || '');
    if (!slug) {
      throw new Error('slug-empty');
    }
    if (!(await this.isSlugFree(slug, current?.id))) {
      throw new Error('slug-taken');
    }
    const now = new Date().toISOString();
    const data: EntityData = {
      ownerUid: uid,
      name: (values.name ?? current?.name ?? '').trim(),
      slug,
      description: (values.description ?? current?.description ?? '').trim(),
      logo: values.logo ?? current?.logo ?? '',
      theme: values.theme ?? current?.theme ?? { ...STAYPLUS_THEME },
      whatsapp: (values.whatsapp ?? current?.whatsapp ?? '').trim(),
      phone: (values.phone ?? current?.phone ?? '').trim(),
      email: (values.email ?? current?.email ?? '').trim(),
      city: (values.city ?? current?.city ?? '').trim(),
      address: (values.address ?? current?.address ?? '').trim(),
      currency: values.currency ?? currencyOf(current),
      services: values.services ?? current?.services ?? {},
      domains: current?.domains ?? [],
      payOptions: values.payOptions ?? current?.payOptions ?? {},
      ratingAvg: current?.ratingAvg ?? 0,
      ratingCount: current?.ratingCount ?? 0,
      // terms of use: accepted once, on creation (the database refuses a new entity without them)
      termsVersion: current ? current.termsVersion || '' : TERMS_VERSION,
      termsAcceptedAt: current ? current.termsAcceptedAt || '' : now,
      createdAt: current?.createdAt ?? now,
      updatedAt: now
    };
    if (!current && !values.termsAcceptedAt) {
      throw new Error('terms-not-accepted');
    }
    let id = current?.id;
    if (id) {
      await firstValueFrom(this.http.put(`${RTDB_BASE}/entities/${id}.json?auth=${token}`, data));
    } else {
      const res = await firstValueFrom(
        this.http.post<{ name: string }>(`${RTDB_BASE}/entities.json?auth=${token}`, data)
      );
      id = res.name;
    }
    const saved: Entity = { ...data, id };
    this.cache.set(id, saved);
    this._myEntity.next(saved);
    return saved;
  }

  /**
   * Premium entities shown first in Discover. featuredEntities/{entityId} = ISO end date,
   * written by the administrators when they approve a premium plan (public, read-only).
   */
  async featuredEntityIds(): Promise<Set<string>> {
    const data = await firstValueFrom(
      this.http.get<Record<string, string> | null>(`${RTDB_BASE}/featuredEntities.json`)
    ).catch(() => null);
    const now = Date.now();
    return new Set(Object.keys(data || {}).filter(id => !data![id] || new Date(data![id]).getTime() >= now));
  }

  /** Entity that owns a web address (entityDomains index), or null. */
  async getByDomain(host: string): Promise<Entity | null> {
    const domain = cleanDomain(host);
    if (!domain) {
      return null;
    }
    const id = await firstValueFrom(
      this.http.get<string | null>(`${RTDB_BASE}/entityDomains/${domainKey(domain)}.json`)
    ).catch(() => null);
    return id ? this.getEntity(id) : null;
  }

  /**
   * Saves the entity's own domains (Premium). Each domain is also kept in
   * entityDomains/{a,b,com} = entityId, so the app finds the entity from the address.
   * Throws 'domain-taken:<domain>' when another entity already uses one.
   */
  async saveDomains(list: string[]): Promise<Entity> {
    const token = await this.token();
    const entity = await this.loadMyEntity();
    if (!token || !entity) {
      throw new Error('not-authenticated');
    }
    const wanted = [...new Set(list.map(cleanDomain).filter(Boolean))];
    const before = entity.domains || [];
    for (const d of wanted.filter(x => !before.includes(x))) {
      const owner = await firstValueFrom(
        this.http.get<string | null>(`${RTDB_BASE}/entityDomains/${domainKey(d)}.json`)
      ).catch(() => null);
      if (owner && owner !== entity.id) {
        throw new Error('domain-taken:' + d);
      }
      await firstValueFrom(this.http.put(`${RTDB_BASE}/entityDomains/${domainKey(d)}.json?auth=${token}`, JSON.stringify(entity.id)));
    }
    for (const d of before.filter(x => !wanted.includes(x))) {
      await firstValueFrom(this.http.delete(`${RTDB_BASE}/entityDomains/${domainKey(d)}.json?auth=${token}`)).catch(() => undefined);
    }
    const updatedAt = new Date().toISOString();
    await firstValueFrom(this.http.patch(`${RTDB_BASE}/entities/${entity.id}.json?auth=${token}`, { domains: wanted, updatedAt }));
    const saved: Entity = { ...entity, domains: wanted, updatedAt };
    this.cache.set(saved.id, saved);
    this._myEntity.next(saved);
    return saved;
  }

  /** Offers of the logged-in host's entity, for the Prices tab. */
  async myOffers(): Promise<OfferPrice[]> {
    const entity = await this.loadMyEntity();
    if (!entity) {
      return [];
    }
    const data = await firstValueFrom(
      this.http.get<Record<string, { title: string; price: number; currency?: string; imageUrl?: string }> | null>(
        `${RTDB_BASE}/offered-places.json?orderBy="entityId"&equalTo="${entity.id}"`
      )
    ).catch(() => null);
    return Object.keys(data || {})
      .map(id => ({ id, title: data![id].title, price: Number(data![id].price) || 0, currency: currencyOf(data![id]), imageUrl: data![id].imageUrl }))
      .sort((a, b) => a.title.localeCompare(b.title));
  }

  /** Saves new prices and the currency on the entity's offers (only what changed). */
  async saveOfferPrices(offers: OfferPrice[], currency: string): Promise<number> {
    const token = await this.token();
    if (!token) {
      throw new Error('not-authenticated');
    }
    const current = await this.myOffers();
    let changed = 0;
    for (const o of offers) {
      const before = current.find(c => c.id === o.id);
      const price = Math.round(Number(o.price) * 100) / 100;
      if (!before || !(price > 0) || (before.price === price && before.currency === currency)) {
        continue;
      }
      await firstValueFrom(this.http.patch(`${RTDB_BASE}/offered-places/${o.id}.json?auth=${token}`, { price, currency }));
      changed++;
    }
    return changed;
  }

  /** Forgets a cached entity (e.g. after its rating changed). */
  invalidate(id: string): void {
    this.cache.delete(id);
  }
}
