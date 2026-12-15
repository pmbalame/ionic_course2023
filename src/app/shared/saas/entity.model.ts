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
