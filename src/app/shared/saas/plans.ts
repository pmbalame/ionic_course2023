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
    maxRafflesPerYear: 0,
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
  /** The free 90-day Premium every new account starts with. */
  trial?: boolean;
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

/* ------------------------- free forever, with ads ------------------------- */
/*
 * The free plan never ends: the core (search, places, bookings within the limits, health,
 * authorities, local services, meals) stays open, with ads. These services are Premium only.
 * 'any'    = unlocked when the person is Premium as a client OR his entity is Premium;
 * 'entity' = only for hosts whose entity is Premium.
 * A chat is also open when the other side (the client or the entity) is Premium.
 */
export type PremiumFeature = 'chat' | 'raffles' | 'reports' | 'events' | 'jobs' | 'education' | 'faith' | 'historic' | 'relocation';

export const PREMIUM_FEATURES: Record<PremiumFeature, { icon: string; kind: SubscriberKind | 'any' }> = {
  chat: { icon: 'chatbubbles', kind: 'any' },
  raffles: { icon: 'gift', kind: 'entity' },
  reports: { icon: 'document-text', kind: 'entity' },
  events: { icon: 'calendar', kind: 'any' },
  jobs: { icon: 'briefcase', kind: 'any' },
  education: { icon: 'school', kind: 'any' },
  faith: { icon: 'heart', kind: 'any' },
  historic: { icon: 'library', kind: 'any' },
  relocation: { icon: 'airplane', kind: 'any' }
};

/** Is a Premium-only service open for this person? */
export function featureUnlocked(feature: PremiumFeature, clientPremium: boolean, entityPremium: boolean): boolean {
  const kind = PREMIUM_FEATURES[feature].kind;
  return kind === 'entity' ? entityPremium : clientPremium || entityPremium;
}

/* ---------------------------- prices ---------------------------- */
/*
 * Keep in step with functions/pricing.js (the server charges ONLY those values).
 * A unit test compares both files.
 */

export type Period = 'weekly' | 'monthly' | 'yearly';
/** New clients and entities start with 90 days of Premium for free (same as functions/pricing.js). */
export const TRIAL_DAYS = 90;

export const PERIODS: Period[] = ['weekly', 'monthly', 'yearly'];

/** Days each Premium period lasts. */
export const PERIOD_DAYS: Record<Period, number> = { weekly: 7, monthly: 30, yearly: 365 };

/** Premium price per period (MT). */
export const PRICES: Record<SubscriberKind, Record<Period, number>> = {
  client: { weekly: 79, monthly: 250, yearly: 2400 },
  entity: { weekly: 450, monthly: 1500, yearly: 14400 }
};

export type TopUpId = 'client-bookings' | 'entity-bookings' | 'entity-offers';

/** Packs bought when a free limit runs out; they count until 31 December. */
export const TOP_UPS: Record<TopUpId, { kind: SubscriberKind; adds: 'bookings' | 'offers'; amount: number; price: number }> = {
  'client-bookings': { kind: 'client', adds: 'bookings', amount: 3, price: 60 },
  'entity-bookings': { kind: 'entity', adds: 'bookings', amount: 25, price: 300 },
  'entity-offers': { kind: 'entity', adds: 'offers', amount: 3, price: 200 }
};

/** Watch an ad: +1 booking for a free client, at most perDay a day. */
export const AD_REWARD = { kind: 'client' as SubscriberKind, adds: 'bookings' as const, amount: 1, perDay: 2, watchSeconds: 15 };

/** Saving of the yearly price against paying monthly for 12 months (percent, rounded). */
export function yearlySaving(kind: SubscriberKind): number {
  const p = PRICES[kind];
  return Math.round((1 - p.yearly / (p.monthly * 12)) * 100);
}

/** Price per week, to compare periods ("≈ 46 MT / semana"). */
export function perWeek(kind: SubscriberKind, period: Period): number {
  return Math.round((PRICES[kind][period] / PERIOD_DAYS[period]) * 7);
}
