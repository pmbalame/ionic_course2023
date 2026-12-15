import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../auth/auth.service';
import { take, switchMap } from 'rxjs/operators';

export interface HealthcarePlace {
  id: string;
  name: string;
  type: 'hospital' | 'clinic' | 'pharmacy' | 'healthpost' | 'dental' | 'lab';
  city: string;
  address: string;
  phone: string;
  emergencyPhone?: string;
  open24h: boolean;
  emergency: boolean;
  specialisms?: string[];
  openingHours?: string;
  distance?: number;
}

@Component({
  selector: 'app-healthcare',
  templateUrl: './healthcare.page.html',
  styleUrls: ['./healthcare.page.scss']
})
export class HealthcarePage implements OnInit {

  places: HealthcarePlace[] = [];
  filtered: HealthcarePlace[] = [];
  isLoading = true;
  selectedType = 'all';
  show24hOnly = false;

  readonly DB = 'https://ioniccourse2023-default-rtdb.firebaseio.com';

  readonly types = [
    { value: 'all',        labelKey: 'healthcare.filterAll',        icon: 'medical-outline' },
    { value: 'hospital',   labelKey: 'healthcare.filterHospital',   icon: 'business-outline' },
    { value: 'clinic',     labelKey: 'healthcare.filterClinic',     icon: 'bandage-outline' },
    { value: 'pharmacy',   labelKey: 'healthcare.filterPharmacy',   icon: 'flask-outline' },
    { value: 'healthpost', labelKey: 'healthcare.filterHealthpost', icon: 'heart-outline' },
    { value: 'lab',        labelKey: 'healthcare.filterLab',        icon: 'analytics-outline' },
  ];

  readonly emergencyNumbers = [
    { labelKey: 'healthcare.inem', number: '1192', icon: 'pulse-outline', color: 'danger' },
    { labelKey: 'healthcare.police', number: '119', icon: 'shield-outline', color: 'primary' },
    { labelKey: 'healthcare.firefighters', number: '198', icon: 'flame-outline', color: 'warning' },
  ];

  constructor(private http: HttpClient, private authService: AuthService) {}

  ngOnInit() { this.loadPlaces(); }

  loadPlaces() {
    this.isLoading = true;
    this.authService.token.pipe(
      take(1),
      switchMap(token =>
        this.http.get<any>(`${this.DB}/healthcare.json?auth=${token}`)
      )
    ).subscribe(
      data => {
        this.places = data
          ? Object.keys(data).map(k => ({ id: k, ...data[k] }))
          : this.getSampleData();
        this.applyFilter();
        this.isLoading = false;
      },
      () => {
        this.places = this.getSampleData();
        this.applyFilter();
        this.isLoading = false;
      }
    );
  }

  applyFilter() {
    let result = [...this.places];
    if (this.selectedType !== 'all') {
      result = result.filter(p => p.type === this.selectedType);
    }
    if (this.show24hOnly) {
      result = result.filter(p => p.open24h);
    }
    result.sort((a, b) => {
      if (a.open24h && !b.open24h) { return -1; }
      if (!a.open24h && b.open24h) { return 1; }
      if (a.emergency && !b.emergency) { return -1; }
      return 0;
    });
    this.filtered = result;
  }

  onTypeChange(type: string) {
    this.selectedType = type;
    this.applyFilter();
  }

  toggle24h() {
    this.show24hOnly = !this.show24hOnly;
    this.applyFilter();
  }

  call(number: string) {
    window.location.href = 'tel:' + number;
  }

  getTypeColor(type: string): string {
    const map: any = {
      hospital: 'danger', clinic: 'primary', pharmacy: 'success',
      healthpost: 'warning', dental: 'secondary', lab: 'tertiary'
    };
    return map[type] || 'medium';
  }

  getTypeIcon(type: string): string {
    const map: any = {
      hospital: 'business-outline', clinic: 'bandage-outline',
      pharmacy: 'flask-outline', healthpost: 'heart-outline',
      dental: 'happy-outline', lab: 'analytics-outline'
    };
    return map[type] || 'medical-outline';
  }

  getSampleData(): HealthcarePlace[] {
    return [
      { id: 'h1', name: 'Hospital Central de Maputo', type: 'hospital', city: 'Maputo',
        address: 'Av. Eduardo Mondlane, Maputo', phone: '+258 21 320011',
        emergencyPhone: '1192', open24h: true, emergency: true,
        specialisms: ['Urgencia', 'Cardiologia', 'Endocrinologia'] },
      { id: 'h2', name: 'Clinica 222', type: 'clinic', city: 'Maputo',
        address: 'Av. Julius Nyerere 222, Maputo', phone: '+258 21 493199',
        open24h: true, emergency: false, specialisms: ['Geral', 'Pediatria'] },
      { id: 'h3', name: 'Farmacia Girassol', type: 'pharmacy', city: 'Maputo',
        address: 'Av. 24 de Julho, Maputo', phone: '+258 21 300456',
        open24h: true, emergency: false },
      { id: 'h4', name: 'Farmacia Central', type: 'pharmacy', city: 'Maputo',
        address: 'Rua da Mesquita, Maputo', phone: '+258 21 300789',
        open24h: false, emergency: false, openingHours: '08h-20h' },
      { id: 'h5', name: 'Hospital de Beira', type: 'hospital', city: 'Beira',
        address: 'Rua Major Serpa Pinto, Beira', phone: '+258 23 312222',
        emergencyPhone: '1192', open24h: true, emergency: true },
      { id: 'h6', name: 'Clinica Nacala', type: 'clinic', city: 'Nacala',
        address: 'Av. do Porto, Nacala', phone: '+258 26 526100',
        open24h: false, emergency: false, openingHours: '07h-18h' },
      { id: 'h7', name: 'Laboratorio Synlab Maputo', type: 'lab', city: 'Maputo',
        address: 'Av. Kenneth Kaunda, Maputo', phone: '+258 21 484848',
        open24h: false, emergency: false, openingHours: '07h-17h' },
      { id: 'h8', name: 'Posto de Saude Mavalane', type: 'healthpost', city: 'Maputo',
        address: 'Bairro Mavalane, Maputo', phone: '+258 21 460123',
        open24h: false, emergency: false, openingHours: '07h-16h' },
    ];
  }
}