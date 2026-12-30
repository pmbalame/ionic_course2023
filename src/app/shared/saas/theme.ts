/**
 * THEMES of Stay+ (pure functions, no Angular).
 *
 * A theme is saved in entities/{id}/theme. Only `preset`, `primary` and `secondary` are required;
 * everything else is optional and falls back to the preset (or to the default, Tropical beach).
 * themeVars() turns a theme into the CSS variables the whole app reads (see src/global.scss).
 */

export type ThemeMode = 'light' | 'dark';
export type ThemeFont = 'modern' | 'classic' | 'rounded' | 'clean';
export type ThemeCorners = 'soft' | 'round' | 'square';

export interface EntityTheme {
  /** A THEME_PRESETS id, or 'custom' (own colours, Premium). */
  preset: string;
  /** Buttons, links, selected tab. */
  primary: string;
  /** Second colour: chips, badges, highlights. */
  secondary: string;
  /** Small touches: stripe under the header, tags. */
  accent?: string;
  /** Header bar. */
  toolbar?: string;
  /** Page background. */
  background?: string;
  mode?: ThemeMode;
  font?: ThemeFont;
  corners?: ThemeCorners;
}

/** A theme with every field filled in. */
export type FullTheme = Required<EntityTheme>;

export interface ThemePreset extends FullTheme {
  label: string;
}

/** Shortcut to write the presets below. */
const preset = (id: string, label: string, primary: string, secondary: string, accent: string,
  toolbar: string, background: string, mode: ThemeMode = 'light'): ThemePreset =>
  ({ preset: id, label, primary, secondary, accent, toolbar, background, mode, font: 'modern', corners: 'soft' });

/** Ready-made themes every entity (free plan too) can choose. The first one is the default. */
export const THEME_PRESETS: ThemePreset[] = [
  // Tropical tourism: turquoise lagoon, hibiscus coral, mango sun, deep ocean, warm sand
  preset('tropical', 'Praia tropical', '#0A9396', '#F25F5C', '#FFB703', '#023E58', '#FFF7EA'),
  preset('lagoon', 'Lagoa', '#0E7C86', '#2BB3A3', '#F7D08A', '#0B4F5C', '#EEF8F6'),
  preset('capulana', 'Capulana', '#C4531E', '#E8A020', '#0D3D30', '#1A1814', '#F5F0E8'),
  preset('savanna', 'Savana', '#9C5A1E', '#6B8E23', '#E1A95F', '#4E3B24', '#F6EFE2'),
  preset('ocean', 'Oceano', '#1C6EA4', '#33A1C9', '#8ED1FC', '#0B3C5D', '#EEF5FA'),
  preset('forest', 'Floresta', '#2E7D32', '#8D6E63', '#C5E1A5', '#1B4D20', '#F1F5EE'),
  preset('sunset', 'Pôr do sol', '#C2410C', '#F59E0B', '#FDE68A', '#7C2D12', '#FFF5EC'),
  preset('royal', 'Real', '#5E35B1', '#C2185B', '#FFB300', '#311B92', '#F5F2FA'),
  preset('lavender', 'Lavanda', '#7E57C2', '#26A69A', '#F48FB1', '#4A3B78', '#F7F4FB'),
  preset('rose', 'Rosa', '#BE185D', '#F472B6', '#FBCFE8', '#831843', '#FDF2F7'),
  preset('coffee', 'Café', '#6D4C41', '#A1887F', '#D7A86E', '#3E2723', '#F7F1EC'),
  preset('graphite', 'Grafite', '#37474F', '#00897B', '#4DD0E1', '#263238', '#F2F4F5'),
  preset('night', 'Noite', '#2EC4B6', '#FF9F1C', '#FFBF69', '#0B132B', '#111827', 'dark'),
  preset('reef', 'Recife à noite', '#4CC9F0', '#F72585', '#FFD166', '#0A1931', '#0F1C2E', 'dark')
];

/** A preset without its label (what gets saved). */
export function presetTheme(p: ThemePreset): FullTheme {
  const { preset: id, primary, secondary, accent, toolbar, background, mode, font, corners } = p;
  return { preset: id, primary, secondary, accent, toolbar, background, mode, font, corners };
}

/** The default theme (Tropical beach). Used by Stay+ itself and by entities that chose nothing. */
export const STAYPLUS_THEME: FullTheme = presetTheme(THEME_PRESETS[0]);

/** Font choices: body text and titles. Loaded in src/global.scss. */
export const THEME_FONTS: Record<ThemeFont, { label: string; body: string; head: string }> = {
  modern: { label: 'Moderna', body: "'DM Sans', sans-serif", head: "'Playfair Display', serif" },
  classic: { label: 'Clássica', body: "Georgia, 'Times New Roman', serif", head: "Georgia, 'Times New Roman', serif" },
  rounded: { label: 'Arredondada', body: "'Nunito', sans-serif", head: "'Nunito', sans-serif" },
  clean: { label: 'Simples', body: "-apple-system, BlinkMacSystemFont, 'Roboto', 'Helvetica Neue', sans-serif", head: "-apple-system, BlinkMacSystemFont, 'Roboto', 'Helvetica Neue', sans-serif" }
};

/** Corner choices: [cards and buttons, small things]. */
export const THEME_CORNERS: Record<ThemeCorners, { label: string; radius: string; small: string }> = {
  soft: { label: 'Suaves', radius: '12px', small: '8px' },
  round: { label: 'Redondos', radius: '22px', small: '14px' },
  square: { label: 'Rectos', radius: '4px', small: '2px' }
};

/* ---------------------------- colour helpers ---------------------------- */

/** True for "#RRGGBB". */
export function isHexColor(value: string | undefined): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value || '');
}

/** "#ff8800" -> [255, 136, 0]. */
export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** [255, 136, 0] -> "#ff8800". */
export function rgbToHex([r, g, b]: number[]): string {
  return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

/** Mixes two colours: amount 0 = a, 1 = b. */
export function mix(a: string, b: string, amount: number): string {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return rgbToHex(x.map((v, i) => v + (y[i] - v) * amount));
}

/** Ionic shade: 12% darker. */
export function shade(hex: string): string {
  return mix(hex, '#000000', 0.12);
}

/** Ionic tint: 10% lighter. */
export function tint(hex: string): string {
  return mix(hex, '#ffffff', 0.1);
}

/** Brightness 0 (black) to 1 (white), WCAG formula. */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(v => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast between two colours (1 to 21). */
export function contrastRatio(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** White text on dark colours, black text on light ones. */
export function contrastColor(hex: string): string {
  return luminance(hex) > 0.4 ? '#000000' : '#ffffff';
}

/** Colours of messages: success (palm), warning (mango), danger (hibiscus). */
export const NOTICE = { success: '#1F8A70', warning: '#F4A261', danger: '#E63946' };

/* ---------------------------- theme -> CSS ---------------------------- */

/** Fills in every field of a saved theme. Unknown or broken values fall back to the default. */
export function resolveTheme(saved?: Partial<EntityTheme> | null): FullTheme {
  const t = saved || {};
  const known = THEME_PRESETS.find(p => p.preset === t.preset);
  let base: FullTheme;
  if (known) {
    base = presetTheme(known); // a preset always shows its own (latest) colours
  } else if (t.preset === 'custom' && isHexColor(t.primary)) {
    const primary = t.primary as string;
    const secondary = isHexColor(t.secondary) ? (t.secondary as string) : STAYPLUS_THEME.secondary;
    const mode: ThemeMode = t.mode === 'dark' ? 'dark' : 'light';
    base = {
      preset: 'custom', primary, secondary,
      accent: isHexColor(t.accent) ? (t.accent as string) : secondary,
      toolbar: isHexColor(t.toolbar) ? (t.toolbar as string) : mix(primary, '#000000', 0.35),
      background: isHexColor(t.background) ? (t.background as string) : mode === 'dark' ? '#111827' : mix(primary, '#ffffff', 0.94),
      mode, font: 'modern', corners: 'soft'
    };
  } else {
    base = { ...STAYPLUS_THEME };
  }
  return {
    ...base,
    mode: t.mode === 'dark' || t.mode === 'light' ? t.mode : base.mode,
    font: t.font && THEME_FONTS[t.font] ? t.font : base.font,
    corners: t.corners && THEME_CORNERS[t.corners] ? t.corners : base.corners
  };
}

/** The 6 Ionic variables of one named colour (primary, secondary...). */
function ionColor(name: string, hex: string): Record<string, string> {
  const contrast = contrastColor(hex);
  return {
    [`--ion-color-${name}`]: hex,
    [`--ion-color-${name}-rgb`]: hexToRgb(hex).join(','),
    [`--ion-color-${name}-contrast`]: contrast,
    [`--ion-color-${name}-contrast-rgb`]: hexToRgb(contrast).join(','),
    [`--ion-color-${name}-shade`]: shade(hex),
    [`--ion-color-${name}-tint`]: tint(hex)
  };
}

/** Every CSS variable of a theme. The --sp-* ones are used in src/global.scss and the pages. */
export function themeVars(saved?: Partial<EntityTheme> | null): Record<string, string> {
  const t = resolveTheme(saved);
  const dark = t.mode === 'dark';
  // A dark mode on a light background (or the reverse) would be unreadable: fix the background.
  const background = dark === (luminance(t.background) < 0.2) ? t.background : dark ? '#111827' : '#F7F7F5';
  const text = dark ? '#E8ECF1' : mix(t.toolbar, '#000000', 0.55);
  const card = dark ? mix(background, '#ffffff', 0.07) : '#ffffff';
  const font = THEME_FONTS[t.font];
  const corners = THEME_CORNERS[t.corners];
  const vars: Record<string, string> = {
    ...ionColor('primary', t.primary),
    ...ionColor('secondary', t.secondary),
    ...ionColor('tertiary', t.accent),
    ...ionColor('light', dark ? mix(background, '#ffffff', 0.14) : mix(background, '#000000', 0.04)),
    '--sp-accent': t.primary,
    '--sp-secondary': t.secondary,
    '--sp-highlight': t.accent,
    '--sp-highlight-text': contrastColor(t.accent),
    '--sp-toolbar': t.toolbar,
    '--sp-toolbar-text': contrastColor(t.toolbar),
    '--sp-bg': background,
    '--sp-card': card,
    '--sp-text': text,
    '--sp-muted': mix(text, background, 0.42),
    '--sp-border': dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)',
    // Thin line under the header: one colour (the highlight) fading softly at both ends
    '--sp-stripe': `linear-gradient(90deg, transparent, ${t.accent} 20%, ${t.accent} 80%, transparent)`,
    '--sp-font-body': font.body,
    '--sp-font-head': font.head,
    '--sp-radius': corners.radius,
    '--sp-radius-sm': corners.small,
    '--ion-font-family': font.body,
    '--ion-background-color': background,
    '--ion-background-color-rgb': hexToRgb(background).join(','),
    '--ion-text-color': text,
    '--ion-text-color-rgb': hexToRgb(text).join(','),
    '--ion-card-background': card,
    '--ion-item-background': card,
    '--ion-overlay-background-color': card,
    '--ion-toolbar-background': t.toolbar,
    '--ion-toolbar-color': contrastColor(t.toolbar),
    '--ion-tab-bar-background': card,
    '--ion-tab-bar-color': mix(text, background, 0.45),
    '--ion-tab-bar-color-selected': t.primary,
    '--ion-border-color': dark ? '#2B3544' : mix(background, '#000000', 0.1),
    '--ion-color-medium': mix(text, background, 0.4),
    '--ion-color-medium-shade': mix(text, background, 0.3)
  };
  // Ionic's grey steps (inputs, lists, alerts) go from the background to the text colour.
  // Header: gradient from the top-bar colour towards the main colour (text must read on both ends)
  const barText = contrastColor(t.toolbar);
  let amount = 0.6;
  while (amount > 0 && contrastRatio(barText, mix(t.toolbar, t.primary, amount)) < 4.5) {
    amount -= 0.05; // stop the gradient early when the text would get hard to read
  }
  const toolbarEnd = mix(t.toolbar, t.primary, Math.max(0, amount));
  Object.assign(vars, {
    '--sp-toolbar-2': toolbarEnd,
    '--sp-toolbar-bg': `linear-gradient(120deg, ${t.toolbar} 0%, ${toolbarEnd} 100%)`,
    '--sp-toolbar-text': barText,
    '--ion-toolbar-color': barText,
    // Notifications and alerts: palm green, mango, hibiscus (same in every theme, so meaning never changes)
    ...ionColor('success', NOTICE.success),
    ...ionColor('warning', NOTICE.warning),
    ...ionColor('danger', NOTICE.danger)
  });
  for (let step = 50; step <= 950; step += 50) {
    vars[`--ion-color-step-${step}`] = mix(background, text, step / 1000);
  }
  return vars;
}
