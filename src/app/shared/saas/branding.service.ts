import { Injectable } from '@angular/core';
import { BehaviorSubject, combineLatest, Observable } from 'rxjs';
import { distinctUntilChanged, map } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { Entity, isStayplusHost, ServiceId, servicesMap } from './entity.model';
import { SITE_URL } from '../config';
import { EntityTheme, resolveTheme, STAYPLUS_THEME, themeVars } from './theme';
import { EntityService } from './entity.service';

export interface Brand {
  /** null = the plain Stay+ brand */
  entity: Entity | null;
  name: string;
  logo: string;
  /** True when the app runs dedicated to one entity (white-label / tenant link). */
  tenantMode: boolean;
}

const TENANT_KEY = 'sp_tenant';

// Colour helpers moved to theme.ts (re-exported for old imports).
export { contrastColor, shade, tint } from './theme';

/**
 * The brand shown in the app.
 *
 *  - TENANT MODE: the app is dedicated to one entity, found (in this order) from:
 *      1. environment.tenantSlug  (a white-label build for that entity),
 *      2. the web address        (the entity's own domain, entityDomains index),
 *      3. a link ?entity=<slug>  (remembered on the device).
 *    Discover then shows only that entity's offers, and only its services.
 *  - Otherwise, a host sees the brand of his own entity; everybody else sees Stay+.
 *
 * The entity's theme (colours, light/dark, font, corners) and logo change the look;
 * the layout and the "Powered by Stay+" mark always stay. Default theme: Tropical beach.
 */
@Injectable({ providedIn: 'root' })
export class BrandingService {
  private _tenant = new BehaviorSubject<Entity | null>(null);
  private tenantSlug: string | null = null;
  private byDomain = false;
  private readyResolve: () => void = () => undefined;

  /** Resolves when the tenant is known (route guards wait for it). */
  readonly ready = new Promise<void>(r => (this.readyResolve = r));

  constructor(private entities: EntityService) {}

  /** Call once at start-up. */
  async init(): Promise<void> {
    try {
      await this.findTenant();
    } finally {
      this.readyResolve();
    }
    this.brand$.subscribe(brand => this.applyTheme(brand.entity?.theme || STAYPLUS_THEME));
  }

  /** Finds the entity the app is dedicated to (see the class comment). */
  private async findTenant(): Promise<void> {
    const envSlug = (environment as { tenantSlug?: string }).tenantSlug || '';
    const host = window.location.hostname;
    if (!envSlug && !isStayplusHost(host, environment.firebase.projectId)) {
      const tenant = await this.entities.getByDomain(host);
      if (tenant) {
        this.byDomain = true;
        this._tenant.next(tenant);
        return;
      }
    }
    const fromUrl = new URLSearchParams(window.location.search).get('entity');
    if (fromUrl !== null) {
      if (fromUrl === '' || fromUrl === 'stayplus') {
        localStorage.removeItem(TENANT_KEY);
      } else {
        localStorage.setItem(TENANT_KEY, fromUrl);
      }
    }
    this.tenantSlug = envSlug || localStorage.getItem(TENANT_KEY);
    if (this.tenantSlug) {
      this._tenant.next(await this.entities.getBySlug(this.tenantSlug));
    }
  }

  /** On/off of every service for the current tenant (all on without tenant). */
  get services$(): Observable<Record<ServiceId, boolean>> {
    return this._tenant.pipe(map(servicesMap));
  }

  /** Is this service on for the current tenant? */
  serviceOn(id: ServiceId): boolean {
    return servicesMap(this._tenant.value)[id];
  }

  get tenant$(): Observable<Entity | null> {
    return this._tenant.asObservable();
  }

  /** The entity the app is dedicated to, if any. */
  get tenant(): Entity | null {
    return this._tenant.value;
  }

  /** True when the build or the domain fixed the tenant (it cannot be left). */
  get tenantLocked(): boolean {
    return this.byDomain || !!(environment as { tenantSlug?: string }).tenantSlug;
  }

  get brand$(): Observable<Brand> {
    return combineLatest([this._tenant, this.entities.myEntity$]).pipe(
      map(([tenant, own]) => {
        const entity = tenant || own;
        return {
          entity,
          name: entity?.name || 'Stay+',
          logo: entity?.logo || '',
          tenantMode: !!tenant
        };
      }),
      distinctUntilChanged(
        (a, b) => a.entity?.id === b.entity?.id && a.entity?.updatedAt === b.entity?.updatedAt && a.tenantMode === b.tenantMode
      )
    );
  }

  /** Leaves tenant mode (back to the whole Stay+ marketplace). */
  leaveTenant(): void {
    if (this.tenantLocked) {
      return;
    }
    localStorage.removeItem(TENANT_KEY);
    this.tenantSlug = null;
    this._tenant.next(null);
  }

  /** Link that opens the app dedicated to an entity. */
  tenantLink(slug: string): string {
    return `${SITE_URL}/places/tabs/discover?entity=${encodeURIComponent(slug)}`;
  }

  /** Applies a theme to the whole app (CSS variables). Anything invalid falls back to the default. */
  applyTheme(theme: Partial<EntityTheme> | null, target: HTMLElement = document.documentElement): void {
    const vars = themeVars(theme);
    for (const key of Object.keys(vars)) {
      target.style.setProperty(key, vars[key]);
    }
    target.classList.toggle('sp-dark', resolveTheme(theme).mode === 'dark');
  }
}
