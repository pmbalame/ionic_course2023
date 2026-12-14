import { Injectable, signal } from '@angular/core';
import {
  Firestore, doc, getDoc, setDoc, updateDoc
} from '@angular/fire/firestore';
import { Auth } from '@angular/fire/auth';

export interface HealthProfile {
  conditions: string[];
  allergies: string[];
  dietary: string[];
  mobility: string;
  emergencyContact: {
    name: string;
    phone: string;
    relation: string;
  };
  bloodType: string;
  medications: string[];
  notes: string;
  updatedAt?: Date;
}

export const CONDITION_OPTIONS = [
  { value: 'diabetes2',    label: 'Diabetes Tipo 2',     icon: '🩸' },
  { value: 'diabetes1',    label: 'Diabetes Tipo 1',     icon: '🩸' },
  { value: 'hypertension', label: 'Hipertensão',         icon: '❤️' },
  { value: 'celiac',       label: 'Doença Celíaca',      icon: '🌾' },
  { value: 'cardiac',      label: 'Cardiopatia',         icon: '🫀' },
  { value: 'renal',        label: 'Insuficiência Renal', icon: '🫘' },
  { value: 'asthma',       label: 'Asma',                icon: '🫁' },
  { value: 'epilepsy',     label: 'Epilepsia',           icon: '⚡' },
];

export const ALLERGY_OPTIONS = [
  { value: 'nuts',      label: 'Frutos Secos',   icon: '🥜' },
  { value: 'shellfish', label: 'Marisco',         icon: '🦐' },
  { value: 'gluten',    label: 'Glúten',          icon: '🌾' },
  { value: 'lactose',   label: 'Lactose',         icon: '🥛' },
  { value: 'eggs',      label: 'Ovos',            icon: '🥚' },
  { value: 'soy',       label: 'Soja',            icon: '🫘' },
  { value: 'fish',      label: 'Peixe',           icon: '🐟' },
  { value: 'penicillin','label': 'Penicilina',    icon: '💊' },
];

export const DIETARY_OPTIONS = [
  { value: 'vegetarian', label: 'Vegetariano',  icon: '🥗' },
  { value: 'vegan',      label: 'Vegano',       icon: '🌱' },
  { value: 'halal',      label: 'Halal',        icon: '☪️' },
  { value: 'lowSodium',  label: 'Baixo sódio',  icon: '🧂' },
  { value: 'lowGI',      label: 'Baixo índice glicémico', icon: '📊' },
  { value: 'lowFat',     label: 'Baixo teor de gordura',  icon: '🫒' },
];

export const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Desconhecido'];

export const MOBILITY_OPTIONS = [
  { value: 'full',        label: 'Mobilidade completa' },
  { value: 'limited',     label: 'Mobilidade limitada' },
  { value: 'wheelchair',  label: 'Cadeira de rodas' },
  { value: 'walker',      label: 'Andarilho / muletas' },
];

// Convert health profile to meal filter flags for Firestore queries
export function profileToFlags(profile: HealthProfile): Record<string, boolean> {
  const flags: Record<string, boolean> = {};
  if (profile.conditions.includes('diabetes2') || profile.conditions.includes('diabetes1')) {
    flags['diabetic'] = true;
  }
  if (profile.conditions.includes('hypertension')) {
    flags['lowSodium'] = true;
  }
  if (profile.allergies.includes('gluten') || profile.conditions.includes('celiac')) {
    flags['glutenFree'] = true;
  }
  if (profile.dietary.includes('vegetarian') || profile.dietary.includes('vegan')) {
    flags['vegetarian'] = true;
  }
  if (profile.dietary.includes('halal')) {
    flags['halal'] = true;
  }
  if (profile.dietary.includes('lowSodium')) {
    flags['lowSodium'] = true;
  }
  return flags;
}

@Injectable({ providedIn: 'root' })
export class HealthService {

  profile = signal<HealthProfile | null>(null);
  isLoading = signal<boolean>(false);

  readonly defaultProfile: HealthProfile = {
    conditions: [],
    allergies: [],
    dietary: [],
    mobility: 'full',
    emergencyContact: { name: '', phone: '', relation: '' },
    bloodType: 'Desconhecido',
    medications: [],
    notes: ''
  };

  constructor(private fs: Firestore, private auth: Auth) {}

  async loadProfile(): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    if (!uid) return;

    this.isLoading.set(true);
    try {
      const ref = doc(this.fs, `users/${uid}/healthProfile`);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        this.profile.set(snap.data() as HealthProfile);
      } else {
        this.profile.set({ ...this.defaultProfile });
      }
    } catch (err) {
      console.error('HealthService: failed to load profile', err);
    } finally {
      this.isLoading.set(false);
    }
  }

  async saveProfile(data: HealthProfile): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    if (!uid) throw new Error('User not authenticated');

    const ref = doc(this.fs, `users/${uid}/healthProfile`);
    const payload = { ...data, updatedAt: new Date() };
    await setDoc(ref, payload, { merge: true });
    this.profile.set(payload);
  }

  async updateField(field: keyof HealthProfile, value: any): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    if (!uid) return;
    const ref = doc(this.fs, `users/${uid}/healthProfile`);
    await updateDoc(ref, { [field]: value, updatedAt: new Date() });
    this.profile.update(p => p ? { ...p, [field]: value } : p);
  }

  hasProfile(): boolean {
    const p = this.profile();
    return !!p && (
      p.conditions.length > 0 ||
      p.allergies.length > 0 ||
      p.dietary.length > 0
    );
  }

  getActiveFlags(): Record<string, boolean> {
    const p = this.profile();
    return p ? profileToFlags(p) : {};
  }
}
