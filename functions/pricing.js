'use strict';

/**
 * PRICES of Stay+ (meticais). The server charges ONLY these values: the app never sends a price.
 * Keep in step with src/app/shared/saas/plans.ts (PRICES, TOP_UPS, AD_REWARD); a unit test checks it.
 */

/** Days each Premium period lasts. */
const PERIOD_DAYS = { weekly: 7, monthly: 30, yearly: 365 };

/** Premium price per period, for a client (person) and an entity (business). */
const PRICES = {
  client: { weekly: 79, monthly: 250, yearly: 2400 },
  entity: { weekly: 450, monthly: 1500, yearly: 14400 }
};

/** Extra packs bought when a free limit runs out. They count until the end of the calendar year. */
const TOP_UPS = {
  'client-bookings': { kind: 'client', adds: 'bookings', amount: 3, price: 60 },
  'entity-bookings': { kind: 'entity', adds: 'bookings', amount: 25, price: 300 },
  'entity-offers': { kind: 'entity', adds: 'offers', amount: 3, price: 200 }
};

/** Watching an ad gives a free client +1 booking (at most perDay a day, after watchSeconds). */
const AD_REWARD = { kind: 'client', adds: 'bookings', amount: 1, perDay: 2, watchSeconds: 15 };

/** New clients and entities start with this many days of Premium for free, then go to the free plan. */
const TRIAL_DAYS = 90;

/** Free plan limits (the server enforces them). Keep in step with ENTITY_PLANS / CLIENT_PLANS. */
const FREE_LIMITS = {
  client: { bookings: 6 },
  entity: { bookings: 60, offers: 3 }
};

/** Price and effect of something to buy: a Premium period or a pack. null = unknown item. */
function itemFor(kind, item) {
  if (PRICES[kind] && PRICES[kind][item]) {
    return { type: 'premium', kind, item, price: PRICES[kind][item], days: PERIOD_DAYS[item] };
  }
  const pack = TOP_UPS[item];
  if (pack && pack.kind === kind) {
    return { type: 'topup', kind, item, price: pack.price, adds: pack.adds, count: pack.amount };
  }
  return null;
}

/** New end of Premium: adds the days after today, or after the current end if still running. */
function extendUntil(currentUntil, days, now) {
  const today = (now || new Date()).getTime();
  const end = currentUntil ? new Date(currentUntil).getTime() : 0;
  const start = end > today ? end : today;
  return new Date(start + days * 86400000).toISOString();
}

module.exports = { TRIAL_DAYS, PERIOD_DAYS, PRICES, TOP_UPS, AD_REWARD, FREE_LIMITS, itemFor, extendUntil };
