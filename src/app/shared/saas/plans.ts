/**
 * Stay+ plans. One place for every limit and privilege, so the app, the Cloud Functions
 * and the reports all speak the same language.
 *
 * Two kinds of subscriber:
 *  - an ENTITY (a hotel, guest house, service provider... that publishes offers);
 *  - a CLIENT (a person who books).
 * Each one is 'free' or 'premium'. The plan is stored in subscriptions/{id}
 * (id = entityId or user uid) and only an administrator or the server can write it.
 */

export type PlanId = 'free' | 'premium';
export type SubscriberKind = 'entity' | 'client';

export interface EntityPlan {
  /** Published offers at the same time. null = unlimited. */
  maxOffers: number | null;
  /** Bookings the entity can receive per calendar year. null = unlimited. */
  maxBookingsPerYear: number | null;
  /** Raffles (promotional draws) the entity can run per calendar year. null = unlimited. */
  maxRafflesPerYear: number | null;
  /** Free entities choose one of the preset themes; premium ones choose any colour. */
  customColors: boolean;
  /** Own web address (e.g. reservas.hotel.com). */
  customDomain: boolean;
  /** Shown first in Discover, with a "Destaque" badge. */
  featured: boolean;
  /** Ads are shown on the entity's pages. */
  showsAds: boolean;
  /** Signed PDF reports with every detail (free: summary only). */
  fullReports: boolean;
  /** Monthly price in MT (informative; the payment is made through PaySuite). */
  priceMonthly: number;
}

export interface ClientPlan {
  /** Bookings per calendar year. null = unlimited. */
  maxBookingsPerYear: number | null;
  showsAds: boolean;
  /** Entries in each raffle he takes part in (more entries = more chances). */
  raffleEntries: number;
  /** Extra discount on every booking, in percent (on top of any raffle prize). */
  bookingDiscountPercent: number;
  /** Badge next to the name, seen by hosts in chat and bookings. */
  badge: boolean;
  priceMonthly: number;
}

export const ENTITY_PLANS: Record<PlanId, EntityPlan> = {
  free: {
    maxOffers: 3,
    maxBookingsPerYear: 60,
    maxRafflesPerYear: 1,
    customColors: false,
    customDomain: false,
    featured: false,
    showsAds: true,
    fullReports: false,
    priceMonthly: 0
  },
  premium: {
    maxOffers: null,
    maxBookingsPerYear: null,
    maxRafflesPerYear: null,
    customColors: true,
    customDomain: true,
    featured: true,
    showsAds: false,
    fullReports: true,
    priceMonthly: 1500
  }
};

export const CLIENT_PLANS: Record<PlanId, ClientPlan> = {
  free: {
    maxBookingsPerYear: 6,
    showsAds: true,
    raffleEntries: 1,
    bookingDiscountPercent: 0,
    badge: false,
    priceMonthly: 0
  },
  premium: {
    maxBookingsPerYear: null,
    showsAds: false,
    raffleEntries: 2,
    bookingDiscountPercent: 5,
    badge: true,
    priceMonthly: 250
  }
};

/** What is stored in subscriptions/{id}. */
export interface Subscription {
  plan: PlanId;
  /** ISO date; after it the subscriber is back on 'free'. Empty = no end. */
  until?: string;
  kind?: SubscriberKind;
  updatedAt?: string;
}

/** The plan in force today ('free' when there is none or it expired). */
export function activePlan(sub: Subscription | null | undefined, now: Date = new Date()): PlanId {
  if (!sub || sub.plan !== 'premium') {
    return 'free';
  }
  if (sub.until && new Date(sub.until).getTime() < now.getTime()) {
    return 'free';
  }
  return 'premium';
}

export interface LimitCheck {
  allowed: boolean;
  used: number;
  /** null = unlimited */
  limit: number | null;
  /** How many are left (null = unlimited). */
  remaining: number | null;
}

/** Is one more allowed? (limit null = unlimited). */
export function checkLimit(used: number, limit: number | null): LimitCheck {
  if (limit === null) {
    return { allowed: true, used, limit, remaining: null };
  }
  const remaining = Math.max(0, limit - used);
  return { allowed: used < limit, used, limit, remaining };
}

/** Start of the calendar year of `now`, used for the yearly limits. */
export function startOfYear(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
}

/** Counts the items created in the current calendar year. */
export function countThisYear<T>(items: T[], dateOf: (item: T) => string | Date | undefined, now: Date = new Date()): number {
  const from = startOfYear(now).getTime();
  const to = new Date(Date.UTC(now.getUTCFullYear() + 1, 0, 1)).getTime();
  return items.filter(i => {
    const d = dateOf(i);
    const t = d ? new Date(d).getTime() : NaN;
    return !isNaN(t) && t >= from && t < to;
  }).length;
}
