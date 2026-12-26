/**
 * Rooms and beds of an offer, and how many are free.
 * occupancy/{placeId}/{YYYY-MM-DD} = { rooms, guests } is kept by the server (no personal data).
 * Same rules as functions/capacity.js (a unit test compares them).
 */

/** Rooms and guests taken on one night. */
export interface NightUse { rooms?: number; guests?: number; }
export type Occupancy = Record<string, NightUse>;

/** Capacity of an offer. 0 or missing = not controlled. */
export interface Capacity { rooms?: number; beds?: number; }

const DAY = 86400000;
const MAX_NIGHTS = 366;

/** 'YYYY-MM-DD' of a date. Strings already in that form stay as they are. +12h absorbs time zones. */
export function dayKey(d: Date | string): string {
  if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
    return d;
  }
  const t = new Date(d).getTime();
  return isNaN(t) ? '' : new Date(t + DAY / 2).toISOString().slice(0, 10);
}

/** Nights of a stay: the day of arrival up to the day before leaving. */
export function nightsOf(from: Date | string, to: Date | string): string[] {
  const a = dayKey(from), b = dayKey(to);
  const out: string[] = [];
  if (!a || !b) {
    return out;
  }
  for (let t = Date.parse(a + 'T00:00:00Z'); out.length < MAX_NIGHTS; t += DAY) {
    const k = new Date(t).toISOString().slice(0, 10);
    if (k >= b) {
      break;
    }
    out.push(k);
  }
  return out.length ? out : [a];
}

/** Is capacity controlled for this offer? */
export function controlled(c: Capacity | null | undefined): boolean {
  return !!c && ((Number(c.rooms) || 0) > 0 || (Number(c.beds) || 0) > 0);
}

/** Fewest free rooms and beds over the nights (null = not controlled). */
export function freeFor(c: Capacity | null | undefined, occ: Occupancy | null | undefined, nights: string[]) {
  const rooms = Number(c && c.rooms) || 0, beds = Number(c && c.beds) || 0;
  let freeRooms = rooms, freeBeds = beds;
  for (const n of nights) {
    const u = (occ && occ[n]) || {};
    freeRooms = Math.min(freeRooms, rooms - (Number(u.rooms) || 0));
    freeBeds = Math.min(freeBeds, beds - (Number(u.guests) || 0));
  }
  return { rooms: rooms > 0 ? Math.max(0, freeRooms) : null, beds: beds > 0 ? Math.max(0, freeBeds) : null };
}

/** Do these rooms and guests fit on every night? */
export function fits(c: Capacity | null | undefined, occ: Occupancy | null | undefined, nights: string[], rooms: number, guests: number): boolean {
  const f = freeFor(c, occ, nights);
  return (f.rooms === null || rooms <= f.rooms) && (f.beds === null || guests <= f.beds);
}

/** Occupancy after adding (sign 1) or removing (sign -1) a booking. */
export function addUse(occ: Occupancy | null | undefined, nights: string[], rooms: number, guests: number, sign: 1 | -1 = 1): Occupancy {
  const out: Occupancy = { ...(occ || {}) };
  for (const n of nights) {
    const u = out[n] || {};
    const r = Math.max(0, (Number(u.rooms) || 0) + sign * rooms);
    const g = Math.max(0, (Number(u.guests) || 0) + sign * guests);
    if (r || g) { out[n] = { rooms: r, guests: g }; } else { delete out[n]; }
  }
  return out;
}

/** Old nights are not needed any more. */
export function dropBefore(occ: Occupancy, day: string): Occupancy {
  const out: Occupancy = {};
  Object.keys(occ || {}).forEach(k => { if (k >= day) { out[k] = occ[k]; } });
  return out;
}
