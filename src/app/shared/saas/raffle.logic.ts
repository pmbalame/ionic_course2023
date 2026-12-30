/**
 * Pure rules of the raffles (no Angular), so they can be tested and audited.
 *
 * A raffle of an entity gives a promotional rate (discount) to clients drawn among its
 * ASSIDUOUS clients: those with at least `minBookings` bookings with the entity in the
 * last `periodMonths` months (only paid ones when `paidOnly`). Premium clients get more
 * entries (CLIENT_PLANS.premium.raffleEntries).
 */

export interface RaffleRule {
  minBookings: number;
  periodMonths: number;
  paidOnly: boolean;
}

export interface BookingLike {
  userId: string;
  firstName?: string;
  lastName?: string;
  bookedFrom?: string;
  createdAt?: string;
  paymentStatus?: string;
}

export interface Candidate {
  uid: string;
  name: string;
  bookings: number;
  entries: number;
}

export interface Winner {
  uid: string;
  name: string;
}

/** Date N months before now. */
export function monthsAgo(months: number, now: Date = new Date()): Date {
  const d = new Date(now.getTime());
  d.setUTCMonth(d.getUTCMonth() - months);
  return d;
}

/** Clients who qualify, with their number of bookings in the period. */
export function eligibleClients(
  bookings: BookingLike[],
  rule: RaffleRule,
  excludeUid = '',
  now: Date = new Date()
): Candidate[] {
  const from = monthsAgo(Math.max(1, rule.periodMonths), now).getTime();
  const to = now.getTime();
  const byUser = new Map<string, Candidate>();
  for (const b of bookings) {
    if (!b.userId || b.userId === excludeUid) {
      continue;
    }
    if (rule.paidOnly && b.paymentStatus !== 'paid') {
      continue;
    }
    const t = new Date(b.createdAt || b.bookedFrom || '').getTime();
    if (isNaN(t) || t < from || t > to) {
      continue;
    }
    const c = byUser.get(b.userId) || {
      uid: b.userId,
      name: `${b.firstName || ''} ${b.lastName || ''}`.trim(),
      bookings: 0,
      entries: 1
    };
    c.bookings++;
    byUser.set(b.userId, c);
  }
  return [...byUser.values()]
    .filter(c => c.bookings >= Math.max(1, rule.minBookings))
    .sort((a, b) => b.bookings - a.bookings || a.uid.localeCompare(b.uid));
}

/**
 * Draws `count` different winners; each candidate's chance is proportional to his entries.
 * `random` returns a number in [0, 1) (crypto-based in the app, seeded in the tests).
 */
export function weightedDraw(candidates: Candidate[], count: number, random: () => number): Winner[] {
  const pool = candidates.filter(c => c.entries > 0).map(c => ({ ...c }));
  const winners: Winner[] = [];
  while (winners.length < count && pool.length > 0) {
    const total = pool.reduce((s, c) => s + c.entries, 0);
    let r = random() * total;
    let index = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      r -= pool[i].entries;
      if (r < 0) {
        index = i;
        break;
      }
    }
    const [w] = pool.splice(index, 1);
    winners.push({ uid: w.uid, name: w.name });
  }
  return winners;
}

/** Uniform random number in [0, 1) from the browser's cryptographic generator. */
export function cryptoRandom(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] / 4294967296;
}
