import { Injectable, signal } from '@angular/core';

export interface HealthProfile {
  conditions: string[]; allergies: string[]; dietary: string[];
  mobility: string; bloodType: string; medications: string[]; notes: string;
  emergencyContact: { name: string; phone: string; relation: string; };
}
export const CONDITION_OPTIONS = [
  { value: 'diabetes2', labelKey: 'conditions.diabetes2', icon: '🩸' },
  { value: 'diabetes1', labelKey: 'conditions.diabetes1', icon: '💉' },
  { value: 'hypertension', labelKey: 'conditions.hypertension', icon: '❤️' },
  { value: 'celiac', labelKey: 'conditions.celiac', icon: '🌾' },
  { value: 'cardiac', labelKey: 'conditions.cardiac', icon: '🫀' },
  { value: 'renal', labelKey: 'conditions.renal', icon: '🫘' },
  { value: 'asthma', labelKey: 'conditions.asthma', icon: '🫁' },
  { value: 'epilepsy', labelKey: 'conditions.epilepsy', icon: '🧠' },
];
export const ALLERGY_OPTIONS = [
  { value: 'nuts', labelKey: 'allergies.nuts', icon: '🥜' },
  { value: 'shellfish', labelKey: 'allergies.shellfish', icon: '🦐' },
  { value: 'gluten', labelKey: 'allergies.gluten', icon: '🌾' },
  { value: 'lactose', labelKey: 'allergies.lactose', icon: '🥛' },
  { value: 'eggs', labelKey: 'allergies.eggs', icon: '🥚' },
  { value: 'soy', labelKey: 'allergies.soy', icon: '🫘' },
  { value: 'fish', labelKey: 'allergies.fish', icon: '🐟' },
  { value: 'penicillin', labelKey: 'allergies.penicillin', icon: '💊' },
];
export const DIETARY_OPTIONS = [
  { value: 'vegetarian', labelKey: 'dietary.vegetarian', icon: '🥦' },
  { value: 'vegan', labelKey: 'dietary.vegan', icon: '🌱' },
  { value: 'halal', labelKey: 'dietary.halal', icon: '☪️' },
  { value: 'lowSodium', labelKey: 'dietary.lowSodium', icon: '🧂' },
  { value: 'lowGI', labelKey: 'dietary.lowGI', icon: '🍚' },
  { value: 'lowFat', labelKey: 'dietary.lowFat', icon: '🥑' },
];
export const BLOOD_TYPES = ['A+','A-','B+','B-','AB+','AB-','O+','O-','Desconhecido'];
export const MOBILITY_OPTIONS = [
  { value: 'full', labelKey: 'health.mobilityFull' },
  { value: 'limited', labelKey: 'health.mobilityLimited' },
  { value: 'wheelchair', labelKey: 'health.mobilityWheelchair' },
  { value: 'walker', labelKey: 'health.mobilityWalker' },
];
export function profileToFlags(p: HealthProfile): Record<string, boolean> {
  const f: Record<string, boolean> = {};
  if (p.conditions.includes('diabetes2') || p.conditions.includes('diabetes1')) { f['diabetic'] = true; }
  if (p.conditions.includes('hypertension') || p.dietary.includes('lowSodium')) { f['lowSodium'] = true; }
  if (p.allergies.includes('gluten') || p.conditions.includes('celiac')) { f['glutenFree'] = true; }
  if (p.dietary.includes('vegetarian') || p.dietary.includes('vegan')) { f['vegetarian'] = true; }
  if (p.dietary.includes('halal')) { f['halal'] = true; }
  return f;
}
const DEFAULT: HealthProfile = {
  conditions: [], allergies: [], dietary: [], mobility: 'full',
  bloodType: 'Desconhecido', medications: [], notes: '',
  emergencyContact: { name: '', phone: '', relation: '' }
};
@Injectable({ providedIn: 'root' })
export class HealthService {
  profile = signal<HealthProfile | null>(null);
  isLoading = signal<boolean>(false);
  private KEY = 'sd_health_profile';
  async loadProfile(): Promise<void> {
    this.isLoading.set(true);
    try {
      const s = localStorage.getItem(this.KEY);
      this.profile.set(s ? JSON.parse(s) : { ...DEFAULT });
    } catch { this.profile.set({ ...DEFAULT }); }
    finally { this.isLoading.set(false); }
  }
  async saveProfile(data: HealthProfile): Promise<void> {
    localStorage.setItem(this.KEY, JSON.stringify(data));
    this.profile.set(data);
  }
  hasProfile(): boolean {
    const p = this.profile();
    if (!p) { return false; }
    return p.conditions.length > 0 || p.allergies.length > 0 || p.dietary.length > 0;
  }
  getActiveFlags(): Record<string, boolean> {
    const p = this.profile();
    return p ? profileToFlags(p) : {};
  }
}
