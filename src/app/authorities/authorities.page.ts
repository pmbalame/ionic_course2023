import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../auth/auth.service';
import { take, switchMap } from 'rxjs/operators';
import { RTDB_BASE } from '../shared/config';

export interface AuthorityPlace {
  id: string;
  name: string;
  type: 'police' | 'embassy' | 'administration' | 'immigration' | 'municipal' | 'notary';
  city: string;
  address: string;
  phone: string;
  emergencyPhone?: string;
  country?: string;
  services?: string[];
  openingHours?: string;
  languages?: string[];
}

@Component({
  selector: 'app-authorities',
  templateUrl: './authorities.page.html',
  styleUrls: ['./authorities.page.scss']
})
export class AuthoritiesPage implements OnInit {

  places: AuthorityPlace[] = [];
  filtered: AuthorityPlace[] = [];
  isLoading = true;
  selectedType = 'all';
  sosMode = false;

  readonly DB = RTDB_BASE;

  readonly types = [
    { value: 'all',            labelKey: 'authorities.filterAll',            icon: 'grid-outline' },
    { value: 'police',         labelKey: 'authorities.filterPolice',         icon: 'shield-outline' },
    { value: 'embassy',        labelKey: 'authorities.filterEmbassy',        icon: 'flag-outline' },
    { value: 'administration', labelKey: 'authorities.filterAdministration', icon: 'business-outline' },
    { value: 'immigration',    labelKey: 'authorities.filterImmigration',    icon: 'people-outline' },
    { value: 'municipal',      labelKey: 'authorities.filterMunicipal',      icon: 'home-outline' },
  ];

  readonly emergencyNumbers = [
    { labelKey: 'authorities.police', number: '119', icon: 'shield-outline', color: '#1565C0' },
    { labelKey: 'authorities.inem', number: '1192', icon: 'pulse-outline', color: '#B71C1C' },
    { labelKey: 'authorities.firefighters', number: '198', icon: 'flame-outline', color: '#E65100' },
    { labelKey: 'authorities.womenLine', number: '1458', icon: 'heart-outline', color: '#880E4F' },
  ];

  constructor(private http: HttpClient, private authService: AuthService) {}

  ngOnInit() { this.loadPlaces(); }

  loadPlaces() {
    this.isLoading = true;
    this.authService.token.pipe(
      take(1),
      switchMap(token =>
        this.http.get<any>(`${this.DB}/authorities.json?auth=${token}`)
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
    this.filtered = this.selectedType === 'all'
      ? [...this.places]
      : this.places.filter(p => p.type === this.selectedType);
  }

  onTypeChange(type: string) { this.selectedType = type; this.applyFilter(); }
  toggleSOS() { this.sosMode = !this.sosMode; }
  call(number: string) { window.location.href = 'tel:' + number; }

  getTypeColor(type: string): string {
    const map: any = {
      police: 'primary', embassy: 'tertiary', administration: 'dark',
      immigration: 'secondary', municipal: 'warning', notary: 'medium'
    };
    return map[type] || 'medium';
  }

  getTypeIcon(type: string): string {
    const map: any = {
      police: 'shield-outline', embassy: 'flag-outline',
      administration: 'business-outline', immigration: 'people-outline',
      municipal: 'home-outline', notary: 'document-outline'
    };
    return map[type] || 'business-outline';
  }

  /** No built-in sample data: the list comes only from the database (fresh app). */

  getSampleData(): AuthorityPlace[] {

    return [];

  }
}