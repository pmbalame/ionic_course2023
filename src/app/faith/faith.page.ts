import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../auth/auth.service';
import { take, switchMap } from 'rxjs/operators';
import { RTDB_BASE } from '../shared/config';

export interface FaithPlace {
  id: string;
  name: string;
  type: 'catholic' | 'mosque' | 'protestant' | 'community' | 'orthodox' | 'multifaith';
  city: string;
  address: string;
  phone?: string;
  schedule?: string;
  languages?: string[];
  imageUrl?: string;
}

@Component({
  selector: 'app-faith',
  templateUrl: './faith.page.html',
  styleUrls: ['./faith.page.scss']
})
export class FaithPage implements OnInit {

  places: FaithPlace[] = [];
  filtered: FaithPlace[] = [];
  isLoading = true;
  selectedType = 'all';

  readonly DB = RTDB_BASE;

  readonly types = [
    { value: 'all',        labelKey: 'faith.filterAll',        icon: 'heart-outline',   emoji: '🙏' },
    { value: 'catholic',   labelKey: 'faith.filterCatholic',   icon: 'add-outline',     emoji: '✝️' },
    { value: 'mosque',     labelKey: 'faith.filterMosque',     icon: 'moon-outline',    emoji: '☪️' },
    { value: 'protestant', labelKey: 'faith.filterProtestant', icon: 'star-outline',    emoji: '⛪' },
    { value: 'community',  labelKey: 'faith.filterCommunity',  icon: 'people-outline',  emoji: '🤝' },
  ];

  constructor(private http: HttpClient, private authService: AuthService) {}

  ngOnInit() { this.loadPlaces(); }

  loadPlaces() {
    this.isLoading = true;
    this.authService.token.pipe(
      take(1),
      switchMap(token => this.http.get<any>(`${this.DB}/faith.json?auth=${token}`))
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

  getTypeEmoji(type: string): string {
    const map: any = { catholic: '✝️', mosque: '☪️', protestant: '⛪', community: '🤝', orthodox: '☦️', multifaith: '🕊️' };
    return map[type] || '🙏';
  }

  getTypeColor(type: string): string {
    const map: any = { catholic: 'primary', mosque: 'success', protestant: 'warning', community: 'secondary' };
    return map[type] || 'medium';
  }

  /** No built-in sample data: the list comes only from the database (fresh app). */

  getSampleData(): FaithPlace[] {

    return [];

  }
}