import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { LoadingController, ToastController } from '@ionic/angular';
import {
  HealthService, HealthProfile,
  CONDITION_OPTIONS, ALLERGY_OPTIONS,
  DIETARY_OPTIONS, BLOOD_TYPES, MOBILITY_OPTIONS
} from '../shared/health.service';

@Component({
  selector: 'app-health-profile',
  templateUrl: './health-profile.page.html',
  styleUrls: ['./health-profile.page.scss']
})
export class HealthProfilePage implements OnInit {

  form!: FormGroup;
  conditionOptions = CONDITION_OPTIONS;
  allergyOptions   = ALLERGY_OPTIONS;
  dietaryOptions   = DIETARY_OPTIONS;
  bloodTypes       = BLOOD_TYPES;
  mobilityOptions  = MOBILITY_OPTIONS;

  selectedConditions: string[] = [];
  selectedAllergies:  string[] = [];
  selectedDietary:    string[] = [];

  constructor(
    private fb: FormBuilder,
    private healthService: HealthService,
    private loadingCtrl: LoadingController,
    private toastCtrl: ToastController,
    private router: Router
  ) {}

  ngOnInit() {
    this.form = this.fb.group({
      mobility:          ['full'],
      bloodType:         ['Desconhecido'],
      medications:       [''],
      notes:             [''],
      emergencyName:     ['', Validators.required],
      emergencyPhone:    ['', Validators.required],
      emergencyRelation: ['']
    });
    this.loadExisting();
  }

  async loadExisting() {
    await this.healthService.loadProfile();
    const p = this.healthService.profile();
    if (p) {
      this.selectedConditions = [...p.conditions];
      this.selectedAllergies  = [...p.allergies];
      this.selectedDietary    = [...p.dietary];
      this.form.patchValue({
        mobility: p.mobility, bloodType: p.bloodType,
        medications: p.medications?.join(', ') || '',
        notes: p.notes || '',
        emergencyName: p.emergencyContact?.name || '',
        emergencyPhone: p.emergencyContact?.phone || '',
        emergencyRelation: p.emergencyContact?.relation || ''
      });
    }
  }

  toggleCondition(v: string) { this.toggle(this.selectedConditions, v); }
  toggleAllergy(v: string)   { this.toggle(this.selectedAllergies, v); }
  toggleDietary(v: string)   { this.toggle(this.selectedDietary, v); }
  private toggle(arr: string[], v: string) {
    const i = arr.indexOf(v); i >= 0 ? arr.splice(i,1) : arr.push(v);
  }

  isConditionSelected(v: string) { return this.selectedConditions.includes(v); }
  isAllergySelected(v: string)   { return this.selectedAllergies.includes(v); }
  isDietarySelected(v: string)   { return this.selectedDietary.includes(v); }

  async save() {
    const loading = await this.loadingCtrl.create({ message: 'A guardar perfil...' });
    await loading.present();
    try {
      const v = this.form.value;
      const profile: HealthProfile = {
        conditions: this.selectedConditions,
        allergies:  this.selectedAllergies,
        dietary:    this.selectedDietary,
        mobility:   v.mobility,
        bloodType:  v.bloodType,
        medications: v.medications ? v.medications.split(',').map((m: string) => m.trim()).filter(Boolean) : [],
        notes: v.notes || '',
        emergencyContact: { name: v.emergencyName, phone: v.emergencyPhone, relation: v.emergencyRelation }
      };
      await this.healthService.saveProfile(profile);
      await loading.dismiss();
      const toast = await this.toastCtrl.create({ message: 'Perfil guardado com sucesso', duration: 2000, color: 'success' });
      await toast.present();
      this.router.navigate(['/places/tabs/discover']);
    } catch (err) {
      await loading.dismiss();
      const toast = await this.toastCtrl.create({ message: 'Erro ao guardar. Tente novamente.', duration: 3000, color: 'danger' });
      await toast.present();
    }
  }
}
