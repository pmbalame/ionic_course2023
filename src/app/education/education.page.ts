import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../auth/auth.service';
import { take, switchMap } from 'rxjs/operators';
import { RTDB_BASE } from '../shared/config';

export interface EducationPlace {
  id: string;
  name: string;
  type: 'university' | 'secondary' | 'primary' | 'vocational' | 'language' | 'library';
  city: string;
  address: string;
  phone: string;
  website?: string;
  courses?: string[];
  openingHours?: string;
  imageUrl?: string;
}

@Component({
  selector: 'app-education',
  templateUrl: './education.page.html',
  styleUrls: ['./education.page.scss']
})
export class EducationPage implements OnInit {

  places: EducationPlace[] = [];
  filtered: EducationPlace[] = [];
  isLoading = true;
  selectedType = 'all';

  readonly DB = RTDB_BASE;

  readonly types = [
    { value: 'all',        labelKey: 'education.filterAll',        icon: 'school-outline' },
    { value: 'university', labelKey: 'education.filterUniversity', icon: 'business-outline' },
    { value: 'secondary',  labelKey: 'education.filterSecondary',  icon: 'library-outline' },
    { value: 'vocational', labelKey: 'education.filterVocational', icon: 'construct-outline' },
    { value: 'language',   labelKey: 'education.filterLanguage',   icon: 'language-outline' },
    { value: 'library',    labelKey: 'education.filterLibrary',    icon: 'book-outline' },
  ];

  constructor(private http: HttpClient, private authService: AuthService) {}

  ngOnInit() { this.loadPlaces(); }

  loadPlaces() {
    this.isLoading = true;
    this.authService.token.pipe(
      take(1),
      switchMap(token => this.http.get<any>(`${this.DB}/education.json?auth=${token}`))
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
  openWeb(url: string) { window.open(url, '_blank'); }

  getTypeColor(type: string): string {
    const map: any = { university: 'primary', secondary: 'secondary', vocational: 'warning', language: 'success', library: 'tertiary' };
    return map[type] || 'medium';
  }

  getTypeIcon(type: string): string {
    const map: any = { university: 'business-outline', secondary: 'library-outline', vocational: 'construct-outline', language: 'language-outline', library: 'book-outline' };
    return map[type] || 'school-outline';
  }

  /** No built-in sample data: the list comes only from the database (fresh app). */

  getSampleData(): EducationPlace[] {

    return [];

  }
}