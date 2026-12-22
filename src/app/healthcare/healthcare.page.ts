import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../auth/auth.service';
import { take, switchMap } from 'rxjs/operators';
import { RTDB_BASE } from '../shared/config';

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

  readonly DB = RTDB_BASE;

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

  /** No built-in sample data: the list comes only from the database (fresh app). */

  getSampleData(): HealthcarePlace[] {

    return [];

  }
}