/**
 * Booking + meals for people with a chronic disease (the key idea of Stay+).
 *
 * The host marks each dish of an offer's menu (menuItems/{placeId}) with the diets it suits.
 * A short public summary is kept on the offer (offered-places/{id}/diets):
 *   { "diabetic+lowSodium": 3, "vegetarian": 2, "none": 4 }
 * = how many dishes have exactly that set of diets. From it the app knows, without
 * reading every menu, how many dishes suit a person who needs several diets at once
 * (e.g. diabetes AND hypertension -> dishes marked diabetic AND lowSodium).
 * The client's health profile never leaves the phone; only the diet needs are sent
 * with a booking (booking.dietNeeds), so the kitchen can prepare the meals.
 */

export const DIET_FLAGS = ['diabetic', 'lowSodium', 'glutenFree', 'renal', 'vegetarian', 'halal'] as const;
export type DietFlag = (typeof DIET_FLAGS)[number];

/** Icon and the conditions it serves (labels: diet.flag.<id>, diet.for.<id>). */
export const DIET_INFO: Record<DietFlag, { icon: string; emoji: string }> = {
  diabetic: { icon: 'water-outline', emoji: '🩸' },
  lowSodium: { icon: 'heart-outline', emoji: '❤️' },
  glutenFree: { icon: 'leaf-outline', emoji: '🌾' },
  renal: { icon: 'fitness-outline', emoji: '🫘' },
  vegetarian: { icon: 'nutrition-outline', emoji: '🥦' },
  halal: { icon: 'moon-outline', emoji: '☪️' }
};

export type DietSummary = Record<string, number>;

/** Diets a dish suits, from its flags. */
export function flagsOf(item: { flags?: Partial<Record<string, boolean>> } | null | undefined): DietFlag[] {
  const f = (item && item.flags) || {};
  return DIET_FLAGS.filter(k => !!f[k]);
}

/** ["lowSodium","diabetic"] -> "diabetic+lowSodium"; [] -> "none" (a database key cannot be empty). */
export function comboKey(flags: readonly string[]): string {
  const known = DIET_FLAGS.filter(f => flags.includes(f));
  return known.length ? known.join('+') : 'none';
}

/** The public summary of a menu. */
export function dietSummary(items: { flags?: Partial<Record<string, boolean>> }[]): DietSummary {
  const out: DietSummary = {};
  for (const item of items || []) {
    const key = comboKey(flagsOf(item));
    out[key] = (out[key] || 0) + 1;
  }
  return out;
}

/** How many dishes suit ALL these needs at once. */
export function dishesFor(summary: DietSummary | null | undefined, needs: readonly string[]): number {
  let n = 0;
  for (const [key, count] of Object.entries(summary || {})) {
    const flags = key === 'none' ? [] : key.split('+');
    if (needs.every(x => flags.includes(x))) {
      n += Number(count) || 0;
    }
  }
  return n;
}

/** Total dishes on the menu. */
export function totalDishes(summary: DietSummary | null | undefined): number {
  return dishesFor(summary, []);
}

/** Diets with at least one dish (to show as badges on the offer). */
export function dietsOffered(summary: DietSummary | null | undefined): DietFlag[] {
  return DIET_FLAGS.filter(f => dishesFor(summary, [f]) > 0);
}

/**
 * Is the person's diet covered? Needs dishes that suit all their needs together:
 * at least MIN_DISHES so a stay has some choice (one dish for every meal is not enough).
 */
export const MIN_DISHES = 2;
export interface Coverage {
  /** No needs: everything is fine. */
  none: boolean;
  ok: boolean;
  /** Dishes suiting all needs at once. */
  dishes: number;
  /** Needs with no dish at all (to tell the person what is missing). */
  missing: DietFlag[];
}
export function coverage(summary: DietSummary | null | undefined, needs: readonly string[]): Coverage {
  const list = DIET_FLAGS.filter(f => needs.includes(f));
  if (!list.length) {
    return { none: true, ok: true, dishes: totalDishes(summary), missing: [] };
  }
  const dishes = dishesFor(summary, list);
  return { none: false, ok: dishes >= MIN_DISHES, dishes, missing: list.filter(f => dishesFor(summary, [f]) === 0) };
}

/**
 * Diet needs from the health profile (stays on the phone):
 * diabetes -> diabetic, hypertension/heart/low salt -> lowSodium, coeliac/gluten -> glutenFree,
 * kidney disease -> renal, vegetarian/vegan -> vegetarian, halal -> halal.
 */
export function needsFromProfile(p: { conditions?: string[]; allergies?: string[]; dietary?: string[] } | null | undefined): DietFlag[] {
  if (!p) {
    return [];
  }
  const c = p.conditions || [], a = p.allergies || [], d = p.dietary || [];
  const out = new Set<DietFlag>();
  if (c.includes('diabetes1') || c.includes('diabetes2') || d.includes('lowGI')) out.add('diabetic');
  if (c.includes('hypertension') || c.includes('cardiac') || d.includes('lowSodium')) out.add('lowSodium');
  if (c.includes('celiac') || a.includes('gluten')) out.add('glutenFree');
  if (c.includes('renal')) out.add('renal');
  if (d.includes('vegetarian') || d.includes('vegan')) out.add('vegetarian');
  if (d.includes('halal')) out.add('halal');
  return DIET_FLAGS.filter(f => out.has(f));
}
