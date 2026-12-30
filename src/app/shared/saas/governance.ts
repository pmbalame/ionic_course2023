/**
 * Governance of the Stay+ platform (pure logic, no Angular: easy to test).
 *
 * entityStatus/{entityId}  public, written only by the administrators and the server:
 *   { status: 'pending' | 'approved' | 'suspended', verified, reason, name, city, updatedAt, updatedBy }
 *   The server marks every new entity 'pending' (or 'approved' when approval is off) and keeps
 *   name/city in step with the entity. Only APPROVED entities are shown and can be booked.
 * governance/settings      { requireApproval } (admin)
 * complaints/{id}          a client flags an offer; only the administrators read them.
 * auditLog/{id}            who did what, append-only (administrators and the server).
 */

export type EntityStatusId = 'pending' | 'approved' | 'suspended';

export interface EntityStatus {
  status: EntityStatusId;
  /** Checked business (documents seen by Stay+): shows the "Verified" badge. */
  verified?: boolean;
  /** Why it was suspended (shown to the owner). */
  reason?: string;
  name?: string;
  city?: string;
  updatedAt?: string;
  updatedBy?: string;
}

/** Version of the terms of use an entity accepts when it is created (docs/TERMOS.md). */
export const TERMS_VERSION = '2026-12';

/** Missing status = pending: nothing is public before an administrator (or the server) says so. */
export function statusOf(s: EntityStatus | null | undefined): EntityStatusId {
  return s && (s.status === 'approved' || s.status === 'suspended') ? s.status : 'pending';
}

/**
 * Can the public see (and book) offers of this entity?
 * Offers without an entity (from before Stay+ SaaS) belong to the platform: always public.
 * statuses = null means "could not be read" (offline, first run): show, the server still checks bookings.
 */
export function isPublicEntity(entityId: string | null | undefined, statuses: Record<string, EntityStatus> | null): boolean {
  if (!entityId || !statuses) {
    return true;
  }
  return statusOf(statuses[entityId]) === 'approved';
}

/** "Maputo ", "maputo", "MAPUTO" -> "maputo"; "Xai-Xai" -> "xai-xai" (no accents). */
export function cityKey(city: string | null | undefined): string {
  return (city || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/** Straight-line distance in km (haversine). */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Has usable coordinates (not 0,0)? */
export function hasCoords(loc: { lat?: number; lng?: number } | null | undefined): loc is { lat: number; lng: number } {
  return !!loc && Number.isFinite(Number(loc.lat)) && Number.isFinite(Number(loc.lng)) && !(Number(loc.lat) === 0 && Number(loc.lng) === 0);
}

/** 0.4 -> "400 m", 2.345 -> "2,3 km", 37 -> "37 km". */
export function formatKm(km: number): string {
  if (km < 1) {
    return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  }
  return km < 10 ? `${km.toFixed(1).replace('.', ',')} km` : `${Math.round(km)} km`;
}

/** Reasons a client can give when flagging an offer (i18n: complaints.reason.<id>). */
export const COMPLAINT_REASONS = ['fake', 'wrongInfo', 'price', 'unsafe', 'diet', 'other'] as const;
export type ComplaintReason = (typeof COMPLAINT_REASONS)[number];

export interface Complaint {
  id: string;
  placeId: string;
  placeTitle?: string;
  entityId?: string;
  uid: string;
  reason: ComplaintReason;
  text?: string;
  status: 'open' | 'resolved';
  createdAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  resolution?: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  /** uid of the administrator, or 'system' for the server. */
  by: string;
  action: string;
  /** What it is about, e.g. "entity:-Nabc" or "complaint:-Nxyz". */
  target?: string;
  details?: string;
}

/** Counts of entities per status (governance panel). */
export function countByStatus(ids: string[], statuses: Record<string, EntityStatus>) {
  const out = { pending: 0, approved: 0, suspended: 0, verified: 0 };
  for (const id of ids) {
    out[statusOf(statuses[id])]++;
    if (statuses[id]?.verified) {
      out.verified++;
    }
  }
  return out;
}
