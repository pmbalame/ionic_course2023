import { Injectable } from '@angular/core';
import { BehaviorSubject, combineLatest, Observable } from 'rxjs';
import { distinctUntilChanged, map } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { Entity, EntityTheme, isHexColor, isStayplusHost, ServiceId, servicesMap, STAYPLUS_THEME } from './entity.model';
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

/* ---------------------------- colour helpers (pure) ---------------------------- */

/** "#ff8800" -> [255, 136, 0]. */
function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** [255, 136, 0] -> "#ff8800". */
function rgbToHex([r, g, b]: number[]): string {
  return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

/** Ionic's shade (12% black) and tint (10% white). */
export function shade(hex: string): string {
  return rgbToHex(hexToRgb(hex).map(v => v * 0.88));
}

/** Ionic tint: 10% lighter. */
export function tint(hex: string): string {
  return rgbToHex(hexToRgb(hex).map(v => v + (255 - v) * 0.1));
}

/** White text on dark colours, black text on light ones (WCAG relative luminance). */
export function contrastColor(hex: string): string {
  const [r, g, b] = hexToRgb(hex).map(v => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.4 ? '#000000' : '#ffffff';
}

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
 * Only the primary/secondary colours and the logo change. Layout, fonts, the other
 * colours and the "Powered by Stay+" mark always stay (root standards of Stay+).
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
    return `${window.location.origin}/places/tabs/discover?entity=${encodeURIComponent(slug)}`;
  }

  /** Sets Ionic's primary/secondary CSS variables. Anything invalid falls back to Stay+. */
  applyTheme(theme: EntityTheme, target: HTMLElement = document.documentElement): void {
    const primary = isHexColor(theme.primary) ? theme.primary : STAYPLUS_THEME.primary;
    const secondary = isHexColor(theme.secondary) ? theme.secondary : STAYPLUS_THEME.secondary;
    const isRoot = primary.toLowerCase() === STAYPLUS_THEME.primary.toLowerCase()
      && secondary.toLowerCase() === STAYPLUS_THEME.secondary.toLowerCase();
    for (const [name, color] of [['primary', primary], ['secondary', secondary]] as const) {
      const vars: Record<string, string> = {
        [`--ion-color-${name}`]: color,
        [`--ion-color-${name}-rgb`]: hexToRgb(color).join(','),
        [`--ion-color-${name}-contrast`]: contrastColor(color),
        [`--ion-color-${name}-contrast-rgb`]: hexToRgb(contrastColor(color)).join(','),
        [`--ion-color-${name}-shade`]: shade(color),
        [`--ion-color-${name}-tint`]: tint(color)
      };
      if (name === 'primary') {
        vars['--sp-accent'] = color; // hard-coded Stay+ accents in global.scss follow the entity
      }
      for (const key of Object.keys(vars)) {
        if (isRoot) {
          target.style.removeProperty(key); // back to src/theme/variables.scss
        } else {
          target.style.setProperty(key, vars[key]);
        }
      }
    }
  }
}
