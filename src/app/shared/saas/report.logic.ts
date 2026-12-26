/**
 * Pure calculations of the entity report (no Angular), so the numbers can be tested.
 */

export interface ReportPlace {
  id: string;
  title: string;
  price: number;
  rentalType?: string;
}

export interface ReportBooking {
  id: string;
  placeId: string;
  placeTitle?: string;
  userId: string;
  firstName?: string;
  lastName?: string;
  guestNumber?: number;
  bookedFrom: string;
  bookedTo: string;
  createdAt?: string;
  paymentStatus?: string;
  discountPercent?: number;
}

export interface ReportRating {
  placeId: string;
  stars: number;
  comment?: string;
  userName?: string;
  createdAt: string;
}

export interface ReportRaffle {
  title: string;
  status: string;
  createdAt: string;
  drawnAt?: string;
  discountPercent: number;
  winners?: { name: string }[];
}

export interface BookingRow {
  id: string;
  placeId: string;
  date: string;
  place: string;
  client: string;
  from: string;
  to: string;
  nights: number;
  guests: number;
  status: string;
  amount: number;
}

export interface PlaceRow {
  id: string;
  title: string;
  bookings: number;
  nights: number;
  revenue: number;
  ratingAvg: number;
  ratingCount: number;
}

export interface ReportKpis {
  offers: number;
  bookings: number;
  paidBookings: number;
  unpaidBookings: number;
  nights: number;
  guests: number;
  uniqueClients: number;
  returningClients: number;
  /** Amount of the paid bookings in MT (after discounts). */
  revenuePaid: number;
  /** Amount of the bookings not paid yet. */
  revenuePending: number;
  ratingAvg: number;
  ratingCount: number;
  raffles: number;
  prizesGiven: number;
  /** Nights booked / nights offered in the period, in percent. */
  occupancy: number;
}

export interface EntityReport {
  from: string;
  to: string;
  kpis: ReportKpis;
  places: PlaceRow[];
  bookings: BookingRow[];
  ratings: ReportRating[];
  raffles: ReportRaffle[];
  /** stars 1..5 */
  ratingDistribution: number[];
}

const DAY = 86400000;

/** Nights between two dates (min 1). */
export function nightsBetween(from: string, to: string): number {
  const a = new Date(from).getTime();
  const b = new Date(to).getTime();
  return isNaN(a) || isNaN(b) || b <= a ? 0 : Math.max(1, Math.round((b - a) / DAY));
}

/** A booking belongs to the period when it was made in it (createdAt, else check-in date). */
function inPeriod(date: string | undefined, from: number, to: number): boolean {
  const t = new Date(date || '').getTime();
  return !isNaN(t) && t >= from && t <= to;
}

/** Rounds to 2 decimals. */
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Builds the entity report for a period (pure, testable). */
export function buildReport(
  input: { places: ReportPlace[]; bookings: ReportBooking[]; ratings: ReportRating[]; raffles: ReportRaffle[] },
  fromIso: string,
  toIso: string
): EntityReport {
  const from = new Date(fromIso + 'T00:00:00Z').getTime();
  const to = new Date(toIso + 'T23:59:59Z').getTime();
  const placeById = new Map(input.places.map(p => [p.id, p]));

  const bookings = input.bookings.filter(b => inPeriod(b.createdAt || b.bookedFrom, from, to));
  const ratings = input.ratings.filter(r => inPeriod(r.createdAt, from, to));
  const raffles = input.raffles.filter(r => inPeriod(r.createdAt, from, to));

  const rows: BookingRow[] = bookings
    .map(b => {
      const nights = nightsBetween(b.bookedFrom, b.bookedTo);
      const price = Number(placeById.get(b.placeId)?.price) || 0;
      const amount = round2(price * nights * (100 - (Number(b.discountPercent) || 0)) / 100);
      return {
        id: b.id,
        placeId: b.placeId,
        date: b.createdAt || b.bookedFrom,
        place: b.placeTitle || placeById.get(b.placeId)?.title || '—',
        client: `${b.firstName || ''} ${b.lastName || ''}`.trim(),
        from: b.bookedFrom,
        to: b.bookedTo,
        nights,
        guests: Number(b.guestNumber) || 0,
        status: b.paymentStatus || 'unpaid',
        amount
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  const placeRows: PlaceRow[] = input.places.map(p => {
    const mine = rows.filter(r => r.placeId === p.id);
    const pr = ratings.filter(r => r.placeId === p.id);
    const sum = pr.reduce((s, r) => s + r.stars, 0);
    return {
      id: p.id,
      title: p.title,
      bookings: mine.length,
      nights: mine.reduce((s, r) => s + r.nights, 0),
      revenue: round2(mine.filter(r => r.status === 'paid').reduce((s, r) => s + r.amount, 0)),
      ratingAvg: pr.length ? Math.round((sum / pr.length) * 10) / 10 : 0,
      ratingCount: pr.length
    };
  });
  placeRows.sort((a, b) => b.bookings - a.bookings || a.title.localeCompare(b.title));

  const perClient = new Map<string, number>();
  bookings.forEach(b => perClient.set(b.userId, (perClient.get(b.userId) || 0) + 1));

  const distribution = [0, 0, 0, 0, 0];
  ratings.forEach(r => {
    const s = Math.round(r.stars);
    if (s >= 1 && s <= 5) {
      distribution[s - 1]++;
    }
  });
  const ratingCount = distribution.reduce((a, b) => a + b, 0);
  const ratingSum = distribution.reduce((s, c, i) => s + c * (i + 1), 0);

  const periodDays = Math.max(1, Math.round((to - from) / DAY));
  const offeredNights = input.places.length * periodDays;
  const nights = rows.reduce((s, r) => s + r.nights, 0);

  const kpis: ReportKpis = {
    offers: input.places.length,
    bookings: rows.length,
    paidBookings: rows.filter(r => r.status === 'paid').length,
    unpaidBookings: rows.filter(r => r.status !== 'paid').length,
    nights,
    guests: rows.reduce((s, r) => s + r.guests, 0),
    uniqueClients: perClient.size,
    returningClients: [...perClient.values()].filter(n => n > 1).length,
    revenuePaid: round2(rows.filter(r => r.status === 'paid').reduce((s, r) => s + r.amount, 0)),
    revenuePending: round2(rows.filter(r => r.status !== 'paid').reduce((s, r) => s + r.amount, 0)),
    ratingAvg: ratingCount ? Math.round((ratingSum / ratingCount) * 10) / 10 : 0,
    ratingCount,
    raffles: raffles.length,
    prizesGiven: raffles.reduce((s, r) => s + (r.winners ? r.winners.length : 0), 0),
    occupancy: offeredNights ? Math.min(100, Math.round((nights / offeredNights) * 1000) / 10) : 0
  };

  return {
    from: fromIso,
    to: toIso,
    kpis,
    places: placeRows,
    bookings: rows,
    ratings: [...ratings].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    raffles,
    ratingDistribution: distribution
  };
}

/** Rows as CSV (Excel opens it), separated by ';' as usual in Portuguese locales. */
export function toCsv(rows: BookingRow[]): string {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ['Data', 'Alojamento', 'Cliente', 'Entrada', 'Saida', 'Noites', 'Hospedes', 'Estado', 'Valor (MT)'];
  const lines = rows.map(r =>
    [r.date.slice(0, 10), r.place, r.client, r.from.slice(0, 10), r.to.slice(0, 10), r.nights, r.guests, r.status, r.amount.toFixed(2)]
      .map(esc)
      .join(';')
  );
  return '﻿' + [head.join(';'), ...lines].join('\r\n');
}
