/**
 * Kinds of account and what each one may publish.
 *
 *  guest        looks for places and services and books them (everyone can do this)
 *  host         lodging: offers, rooms and beds, occupancy, entity (hotel, lodge, house)
 *  organizer    events                      -> events/{id}
 *  employer     job offers                  -> jobListings/{id}
 *  provider     local services (taxi...)    -> localServices/{category}/{id}
 *  health       hospital, clinic, pharmacy  -> healthcare/{id}
 *  school       school, university, course  -> education/{id}
 *  faith        church, mosque...           -> faith/{id}
 *  institution  authorities and heritage    -> authorities/{id}, historic/{id}
 *
 * Every account can still book. The database rules (scripts/build-rules.py, PROFILE_NODES)
 * use the same table: an item can only be written by its owner with the right profile, or an admin.
 */
export type ProfileType = 'guest' | 'host' | 'organizer' | 'employer' | 'provider' | 'health' | 'school' | 'faith' | 'institution';

export type ContentNode = 'events' | 'jobListings' | 'localServices' | 'healthcare' | 'education' | 'faith' | 'authorities' | 'historic';

export interface ProfileTypeInfo {
  id: ProfileType;
  icon: string;
  /** What this kind of account publishes (empty: nothing / offers for host). */
  publishes: ContentNode[];
}

export const PROFILE_TYPES: ProfileTypeInfo[] = [
  { id: 'guest', icon: 'person-outline', publishes: [] },
  { id: 'host', icon: 'bed-outline', publishes: [] },
  { id: 'organizer', icon: 'calendar-outline', publishes: ['events'] },
  { id: 'employer', icon: 'briefcase-outline', publishes: ['jobListings'] },
  { id: 'provider', icon: 'construct-outline', publishes: ['localServices'] },
  { id: 'health', icon: 'medkit-outline', publishes: ['healthcare'] },
  { id: 'school', icon: 'school-outline', publishes: ['education'] },
  { id: 'faith', icon: 'heart-outline', publishes: ['faith'] },
  { id: 'institution', icon: 'shield-outline', publishes: ['authorities', 'historic'] }
];

export const PROFILE_IDS = PROFILE_TYPES.map(p => p.id);

/** Profile info; unknown or empty -> guest. */
export function profileInfo(id: string | null | undefined): ProfileTypeInfo {
  return PROFILE_TYPES.find(p => p.id === id) || PROFILE_TYPES[0];
}

/* ------------------------------------------------------------------ */
/* What a published item looks like, per database node.                */
/* The public pages (events, jobs, healthcare...) read these fields.    */
/* ------------------------------------------------------------------ */

export type FieldKind = 'text' | 'textarea' | 'number' | 'date' | 'select' | 'toggle' | 'list' | 'tel' | 'url';

export interface FieldDef {
  key: string;
  kind: FieldKind;
  required?: boolean;
  /** For select: stored values (labels: i18n publish.opt.<value>). */
  options?: string[];
}

export interface ContentSchema {
  node: ContentNode;
  icon: string;
  /** Public page that shows these items. */
  route: string;
  /** Field shown as the item's name in lists. */
  nameKey: 'title' | 'name';
  /** localServices is stored under a category: localServices/{category}/{id}. */
  nestedBy?: string;
  fields: FieldDef[];
}

const CITY: FieldDef = { key: 'city', kind: 'text', required: true };
const ADDRESS: FieldDef = { key: 'address', kind: 'text', required: true };
const PHONE: FieldDef = { key: 'phone', kind: 'tel' };
const HOURS: FieldDef = { key: 'openingHours', kind: 'text' };
const IMAGE: FieldDef = { key: 'imageUrl', kind: 'url' };

export const CONTENT_SCHEMAS: Record<ContentNode, ContentSchema> = {
  events: {
    node: 'events', icon: 'calendar-outline', route: '/events', nameKey: 'title',
    fields: [
      { key: 'title', kind: 'text', required: true },
      { key: 'category', kind: 'select', required: true, options: ['cultural', 'business', 'food', 'music', 'sport'] },
      { key: 'date', kind: 'date', required: true },
      CITY,
      { key: 'location', kind: 'text' },
      { key: 'description', kind: 'textarea' },
      { key: 'isFree', kind: 'toggle' },
      { key: 'price', kind: 'number' },
      IMAGE
    ]
  },
  jobListings: {
    node: 'jobListings', icon: 'briefcase-outline', route: '/jobs', nameKey: 'title',
    fields: [
      { key: 'title', kind: 'text', required: true },
      { key: 'employer', kind: 'text', required: true },
      { key: 'type', kind: 'select', required: true, options: ['formal', 'internship', 'freelance', 'agricultural', 'entrepreneurship'] },
      { key: 'sector', kind: 'text' },
      CITY,
      { key: 'salary', kind: 'text' },
      { key: 'deadline', kind: 'date' },
      { key: 'contact', kind: 'text', required: true },
      { key: 'description', kind: 'textarea' }
    ]
  },
  localServices: {
    node: 'localServices', icon: 'construct-outline', route: '/local-services', nameKey: 'name', nestedBy: 'category',
    fields: [
      { key: 'category', kind: 'select', required: true, options: ['taxi', 'car_rental', 'delivery', 'cleaning', 'security'] },
      { key: 'name', kind: 'text', required: true },
      CITY,
      { key: 'description', kind: 'textarea' },
      PHONE,
      { key: 'whatsapp', kind: 'tel' },
      { key: 'website', kind: 'url' },
      { key: 'price', kind: 'text' },
      { key: 'hours', kind: 'text' }
    ]
  },
  healthcare: {
    node: 'healthcare', icon: 'medkit-outline', route: '/healthcare', nameKey: 'name',
    fields: [
      { key: 'name', kind: 'text', required: true },
      { key: 'type', kind: 'select', required: true, options: ['hospital', 'clinic', 'pharmacy', 'healthpost', 'dental', 'lab'] },
      CITY, ADDRESS,
      { key: 'phone', kind: 'tel', required: true },
      { key: 'emergencyPhone', kind: 'tel' },
      { key: 'open24h', kind: 'toggle' },
      { key: 'emergency', kind: 'toggle' },
      { key: 'specialisms', kind: 'list' },
      HOURS
    ]
  },
  education: {
    node: 'education', icon: 'school-outline', route: '/education', nameKey: 'name',
    fields: [
      { key: 'name', kind: 'text', required: true },
      { key: 'type', kind: 'select', required: true, options: ['university', 'secondary', 'primary', 'vocational', 'language', 'library'] },
      CITY, ADDRESS,
      { key: 'phone', kind: 'tel', required: true },
      { key: 'website', kind: 'url' },
      { key: 'courses', kind: 'list' },
      HOURS, IMAGE
    ]
  },
  faith: {
    node: 'faith', icon: 'heart-outline', route: '/faith', nameKey: 'name',
    fields: [
      { key: 'name', kind: 'text', required: true },
      { key: 'type', kind: 'select', required: true, options: ['catholic', 'mosque', 'protestant', 'community', 'orthodox', 'multifaith'] },
      CITY, ADDRESS, PHONE,
      { key: 'schedule', kind: 'text' },
      { key: 'languages', kind: 'list' },
      IMAGE
    ]
  },
  authorities: {
    node: 'authorities', icon: 'shield-outline', route: '/authorities', nameKey: 'name',
    fields: [
      { key: 'name', kind: 'text', required: true },
      { key: 'type', kind: 'select', required: true, options: ['police', 'embassy', 'administration', 'immigration', 'municipal', 'notary'] },
      CITY, ADDRESS,
      { key: 'phone', kind: 'tel', required: true },
      { key: 'emergencyPhone', kind: 'tel' },
      { key: 'services', kind: 'list' },
      { key: 'languages', kind: 'list' },
      HOURS
    ]
  },
  historic: {
    node: 'historic', icon: 'business-outline', route: '/historic', nameKey: 'name',
    fields: [
      { key: 'name', kind: 'text', required: true },
      { key: 'type', kind: 'select', required: true, options: ['monument', 'museum', 'fort', 'colonial', 'heritage', 'natural', 'archaeology'] },
      CITY, ADDRESS,
      { key: 'description', kind: 'textarea', required: true },
      { key: 'period', kind: 'text' },
      HOURS,
      { key: 'entryFee', kind: 'text' },
      PHONE, IMAGE,
      { key: 'unesco', kind: 'toggle' }
    ]
  }
};

/**
 * The item as saved: only the schema's fields, trimmed and typed, plus the owner.
 * Returns the name of the first missing required field instead, if any.
 */
export function cleanItem(schema: ContentSchema, form: Record<string, any>, ownerUid: string): Record<string, any> | string {
  const out: Record<string, any> = {};
  for (const f of schema.fields) {
    const v = form[f.key];
    if (f.kind === 'toggle') {
      out[f.key] = !!v;
      continue;
    }
    if (f.kind === 'number') {
      const n = Number(v);
      if (v !== '' && v != null && isFinite(n) && n >= 0) {
        out[f.key] = n;
      }
    } else if (f.kind === 'list') {
      const list = (Array.isArray(v) ? v : String(v || '').split(','))
        .map((s: string) => String(s).trim()).filter(Boolean).slice(0, 20);
      if (list.length) {
        out[f.key] = list;
      }
    } else {
      const s = String(v ?? '').trim().slice(0, f.kind === 'textarea' ? 1000 : 200);
      if (s && (f.kind !== 'select' || (f.options || []).includes(s))) {
        out[f.key] = s;
      }
    }
    if (f.required && out[f.key] === undefined) {
      return f.key;
    }
  }
  out['ownerUid'] = ownerUid;
  return out;
}
