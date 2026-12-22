/**
 * An ENTITY is a tenant of Stay+: a hotel, guest house, agency or service provider.
 * Stored in entities/{entityId}. The owner (a host account) edits it; the plan is NOT here
 * (it lives in subscriptions/{entityId}, written only by an admin or the server).
 */
export interface EntityTheme {
  /** One of THEME_PRESETS ids, or 'custom' (premium). */
  preset: string;
  primary: string;
  secondary: string;
}

export interface Entity {
  id: string;
  ownerUid: string;
  name: string;
  /** Short unique name used in links: https://app/.../?entity=<slug> */
  slug: string;
  description?: string;
  /** Small PNG/JPEG data URL (max ~256px), so it works offline too. */
  logo?: string;
  theme: EntityTheme;
  whatsapp?: string;
  phone?: string;
  email?: string;
  city?: string;
  address?: string;
  /** Currency of its prices (ISO 4217, e.g. MZN, USD, EUR). Missing = MZN. */
  currency?: string;
  /** Services its customers can use. A missing key means "on". */
  services?: Partial<Record<ServiceId, boolean>>;
  /** Own web addresses (Premium), e.g. ["reservas.hotelmar.com"]. */
  domains?: string[];
  /** Average of the ratings of its places (kept by the ratings service). */
  ratingAvg?: number;
  ratingCount?: number;
  createdAt: string;
  updatedAt?: string;
}

/** The Stay+ colours. They are the root standard and never change. */
export const STAYPLUS_THEME: EntityTheme = { preset: 'stayplus', primary: '#E87D3A', secondary: '#2E6B5E' };

/** Ready-made themes every entity (free too) can choose. */
export const THEME_PRESETS: { id: string; label: string; primary: string; secondary: string }[] = [
  { id: 'stayplus', label: 'Stay+', primary: '#E87D3A', secondary: '#2E6B5E' },
  { id: 'ocean', label: 'Oceano', primary: '#1C6EA4', secondary: '#33A1C9' },
  { id: 'forest', label: 'Floresta', primary: '#2E7D32', secondary: '#8D6E63' },
  { id: 'sunset', label: 'Pôr do sol', primary: '#D84315', secondary: '#F9A825' },
  { id: 'royal', label: 'Real', primary: '#5E35B1', secondary: '#C2185B' },
  { id: 'graphite', label: 'Grafite', primary: '#37474F', secondary: '#00897B' }
];

/** Lower-case, no accents, words joined by '-'. */
export function slugify(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

/** True for "#RRGGBB". */
export function isHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value || '');
}

/** WhatsApp click-to-chat link (wa.me) for a phone number, with an optional message. */
export function whatsappLink(phone: string, message = ''): string {
  let digits = (phone || '').replace(/\D/g, '');
  // Mozambican numbers written without the country code (84 123 4567)
  if (digits.length === 9 && /^[82]/.test(digits)) {
    digits = '258' + digits;
  }
  const text = message ? `?text=${encodeURIComponent(message)}` : '';
  return digits ? `https://wa.me/${digits}${text}` : '';
}

/* ------------------------------ services ------------------------------ */

/** Everything an entity can switch on or off for its customers. */
export type ServiceId =
  | 'chat' | 'whatsapp' | 'ratings' | 'raffles' | 'meals' | 'localServices'
  | 'events' | 'jobs' | 'healthcare' | 'education' | 'faith' | 'authorities' | 'historic';

/** Service list shown in the settings page (label = i18n key). */
export const SERVICES: { id: ServiceId; icon: string; group: 'business' | 'guide' }[] = [
  { id: 'chat', icon: 'chatbubbles-outline', group: 'business' },
  { id: 'whatsapp', icon: 'logo-whatsapp', group: 'business' },
  { id: 'ratings', icon: 'star-outline', group: 'business' },
  { id: 'raffles', icon: 'gift-outline', group: 'business' },
  { id: 'meals', icon: 'restaurant-outline', group: 'business' },
  { id: 'localServices', icon: 'construct-outline', group: 'guide' },
  { id: 'events', icon: 'calendar-outline', group: 'guide' },
  { id: 'jobs', icon: 'briefcase-outline', group: 'guide' },
  { id: 'healthcare', icon: 'medkit-outline', group: 'guide' },
  { id: 'education', icon: 'school-outline', group: 'guide' },
  { id: 'faith', icon: 'heart-outline', group: 'guide' },
  { id: 'authorities', icon: 'shield-outline', group: 'guide' },
  { id: 'historic', icon: 'library-outline', group: 'guide' }
];

/** Is this service on? No entity (plain Stay+) = everything on. */
export function serviceOn(entity: Pick<Entity, 'services'> | null | undefined, id: ServiceId): boolean {
  return !entity || !entity.services || entity.services[id] !== false;
}

/** On/off map of all services for an entity (all on for plain Stay+). */
export function servicesMap(entity: Pick<Entity, 'services'> | null | undefined): Record<ServiceId, boolean> {
  const map = {} as Record<ServiceId, boolean>;
  SERVICES.forEach(x => (map[x.id] = serviceOn(entity, x.id)));
  return map;
}

/* ------------------------------ currency ------------------------------ */

/** Currencies offered in the settings (any ISO code works in formatMoney). */
export const CURRENCIES = ['MZN', 'USD', 'EUR', 'ZAR', 'GBP', 'BRL', 'AOA', 'KES', 'TZS', 'NGN', 'CVE', 'XOF', 'INR', 'CNY', 'AED'];

/** Default currency (Stay+ started in Mozambique). */
export const DEFAULT_CURRENCY = 'MZN';

/** Currency of an entity or offer, MZN when not set. */
export function currencyOf(x: { currency?: string } | null | undefined): string {
  return (x && x.currency) || DEFAULT_CURRENCY;
}

/** 1500 + "MZN" -> "1 500 MT"; 20 + "USD" -> "US$20". */
export function formatMoney(amount: number, currency = DEFAULT_CURRENCY, locale = 'pt-PT'): string {
  const value = Number(amount) || 0;
  if (currency === 'MZN') {
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value) + ' MT';
  }
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 2 }).format(value);
  } catch {
    return `${value} ${currency}`;
  }
}

/* ------------------------------ domains ------------------------------ */

/** "https://Reservas.HotelMar.com/x" -> "reservas.hotelmar.com" ('' if invalid). */
export function cleanDomain(value: string): string {
  const host = (value || '').trim().toLowerCase().replace(/^https?:\/\//, '').split(/[/?#:]/)[0].replace(/\.$/, '');
  return /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host) ? host : '';
}

/** Database key for a domain (keys cannot contain '.'): "a.b.com" -> "a,b,com". */
export function domainKey(domain: string): string {
  return domain.replace(/\./g, ',');
}

/** Addresses that are Stay+ itself (never an entity domain). */
export function isStayplusHost(host: string, projectId: string): boolean {
  return host === 'localhost' || host === '127.0.0.1' || host.endsWith('.local')
    || host === `${projectId}.web.app` || host === `${projectId}.firebaseapp.com`;
}
