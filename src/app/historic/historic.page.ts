import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../auth/auth.service';
import { take, switchMap } from 'rxjs/operators';
import { RTDB_BASE } from '../shared/config';

export interface HistoricPlace {
  id: string;
  name: string;
  type: 'monument' | 'museum' | 'fort' | 'colonial' | 'heritage' | 'natural' | 'archaeology';
  city: string;
  address: string;
  description: string;
  period?: string;
  openingHours?: string;
  entryFee?: string;
  phone?: string;
  imageUrl?: string;
  unesco?: boolean;
}

@Component({
  selector: 'app-historic',
  templateUrl: './historic.page.html',
  styleUrls: ['./historic.page.scss']
})
export class HistoricPage implements OnInit {

  places: HistoricPlace[] = [];
  filtered: HistoricPlace[] = [];
  isLoading = true;
  selectedType = 'all';

  readonly DB = RTDB_BASE;

  readonly types = [
    { value: 'all',      labelKey: 'historic.filterAll',      icon: 'compass-outline' },
    { value: 'museum',   labelKey: 'historic.filterMuseum',   icon: 'business-outline' },
    { value: 'fort',     labelKey: 'historic.filterFort',     icon: 'shield-outline' },
    { value: 'monument', labelKey: 'historic.filterMonument', icon: 'flag-outline' },
    { value: 'colonial', labelKey: 'historic.filterColonial', icon: 'home-outline' },
    { value: 'heritage', labelKey: 'historic.filterHeritage', icon: 'globe-outline' },
    { value: 'natural',  labelKey: 'historic.filterNatural',  icon: 'leaf-outline' },
  ];

  constructor(private http: HttpClient, private authService: AuthService) {}

  ngOnInit() { this.loadPlaces(); }

  loadPlaces() {
    this.isLoading = true;
    this.authService.token.pipe(
      take(1),
      switchMap(token => this.http.get<any>(`${this.DB}/historic.json?auth=${token}`))
    ).subscribe(
      data => {
        this.places = data ? Object.keys(data).map(k => ({ id: k, ...data[k] })) : this.getSampleData();
        this.applyFilter();
        this.isLoading = false;
      },
      () => { this.places = this.getSampleData(); this.applyFilter(); this.isLoading = false; }
    );
  }

  applyFilter() {
    this.filtered = this.selectedType === 'all'
      ? [...this.places]
      : this.places.filter(p => p.type === this.selectedType);
  }

  onTypeChange(type: string) { this.selectedType = type; this.applyFilter(); }
  call(number: string) { window.location.href = 'tel:' + number; }

  getTypeColor(type: string): string {
    const map: any = { monument: 'warning', museum: 'primary', fort: 'danger', colonial: 'secondary', heritage: 'tertiary', natural: 'success' };
    return map[type] || 'medium';
  }

  getTypeIcon(type: string): string {
    const map: any = { monument: 'flag-outline', museum: 'business-outline', fort: 'shield-outline', colonial: 'home-outline', heritage: 'globe-outline', natural: 'leaf-outline', archaeology: 'search-outline' };
    return map[type] || 'compass-outline';
  }

  /** No built-in sample data: the list comes only from the database (fresh app). */

  getSampleData(): HistoricPlace[] {

    return [];

  }
}