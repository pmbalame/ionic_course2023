/**
 * Rooms and beds of an offer, and how many are free (server copy of
 * src/app/shared/saas/capacity.logic.ts; a unit test checks they agree).
 * occupancy/{placeId}/{YYYY-MM-DD} = { rooms, guests }.
 */
const DAY = 86400000;
const MAX_NIGHTS = 366;

/** 'YYYY-MM-DD' of a date (+12h absorbs time zones). */
function dayKey(d) {
  if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  const t = new Date(d).getTime();
  return isNaN(t) ? '' : new Date(t + DAY / 2).toISOString().slice(0, 10);
}

/** Nights of a stay: arrival day up to the day before leaving. */
function nightsOf(from, to) {
  const a = dayKey(from), b = dayKey(to);
  const out = [];
  if (!a || !b) return out;
  for (let t = Date.parse(a + 'T00:00:00Z'); out.length < MAX_NIGHTS; t += DAY) {
    const k = new Date(t).toISOString().slice(0, 10);
    if (k >= b) break;
    out.push(k);
  }
  return out.length ? out : [a];
}

/** Is capacity controlled for this offer? */
function controlled(c) {
  return !!c && ((Number(c.rooms) || 0) > 0 || (Number(c.beds) || 0) > 0);
}

/** Fewest free rooms and beds over the nights (null = not controlled). */
function freeFor(c, occ, nights) {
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
function fits(c, occ, nights, rooms, guests) {
  const f = freeFor(c, occ, nights);
  return (f.rooms === null || rooms <= f.rooms) && (f.beds === null || guests <= f.beds);
}

/** Occupancy after adding (sign 1) or removing (sign -1) a booking. */
function addUse(occ, nights, rooms, guests, sign = 1) {
  const out = { ...(occ || {}) };
  for (const n of nights) {
    const u = out[n] || {};
    const r = Math.max(0, (Number(u.rooms) || 0) + sign * rooms);
    const g = Math.max(0, (Number(u.guests) || 0) + sign * guests);
    if (r || g) out[n] = { rooms: r, guests: g }; else delete out[n];
  }
  return out;
}

/** Old nights are not needed any more. */
function dropBefore(occ, day) {
  const out = {};
  Object.keys(occ || {}).forEach(k => { if (k >= day) out[k] = occ[k]; });
  return out;
}

module.exports = { dayKey, nightsOf, controlled, freeFor, fits, addUse, dropBefore };
