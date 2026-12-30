/**
 * Company or institution behind an account that is not a private person.
 *
 * Every profile type except 'guest' (hotel/lodge, organizer, employer, service provider,
 * health, school, faith, institution) registers the organisation, its legal representative
 * and contacts. Stored privately in users/{uid}/organization: only the owner and Stay+ admins
 * read it (Admin -> Governance shows it next to the entity).
 */
export interface Organization {
  /** Company / institution name (e.g. "Thamole Lodge, Lda"). */
  name: string;
  /** Tax number (NUIT in Mozambique), optional. */
  nuit?: string;
  phone: string;
  email?: string;
  city?: string;
  address?: string;
  representative: {
    name: string;
    /** Position: director, manager, owner... */
    role: string;
    phone: string;
    email?: string;
  };
}

export function emptyOrganization(): Organization {
  return { name: '', nuit: '', phone: '', email: '', city: '', address: '', representative: { name: '', role: '', phone: '', email: '' } };
}

/** Private people book; everyone else publishes as an organisation. */
export function isOrganization(profileType: string | null | undefined): boolean {
  return !!profileType && profileType !== 'guest';
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9 ()-]{6,20}$/;

/**
 * Trimmed copy, or the i18n key of the first problem (missing or invalid field).
 * Required: name, phone, representative name, role and phone.
 */
export function cleanOrganization(o: Partial<Organization> | null | undefined): Organization | string {
  const s = (v: unknown, max = 200) => String(v ?? '').trim().slice(0, max);
  const r = o?.representative || ({} as Organization['representative']);
  const out: Organization = {
    name: s(o?.name),
    phone: s(o?.phone, 30),
    representative: { name: s(r.name), role: s(r.role, 100), phone: s(r.phone, 30) }
  };
  if (out.name.length < 2) { return 'org.err.name'; }
  if (!PHONE.test(out.phone)) { return 'org.err.phone'; }
  if (out.representative.name.length < 2) { return 'org.err.repName'; }
  if (out.representative.role.length < 2) { return 'org.err.repRole'; }
  if (!PHONE.test(out.representative.phone)) { return 'org.err.repPhone'; }
  const opt: [keyof Organization, number][] = [['nuit', 30], ['email', 120], ['city', 100], ['address', 200]];
  for (const [k, max] of opt) {
    const v = s(o?.[k], max);
    if (v) { (out as any)[k] = v; }
  }
  const repEmail = s(r.email, 120);
  if (repEmail) { out.representative.email = repEmail; }
  if ((out.email && !EMAIL.test(out.email)) || (repEmail && !EMAIL.test(repEmail))) { return 'org.err.email'; }
  if (out.nuit && !/^[0-9]{6,15}$/.test(out.nuit.replace(/\s/g, ''))) { return 'org.err.nuit'; }
  return out;
}
