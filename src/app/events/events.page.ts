import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../auth/auth.service';
import { take, switchMap } from 'rxjs/operators';
import { RTDB_BASE } from '../shared/config';

export interface AppEvent {
  id: string;
  title: string;
  category: string;
  description: string;
  date: string;
  location: string;
  city: string;
  imageUrl: string;
  isFree: boolean;
  price?: number;
}

@Component({
  selector: 'app-events',
  templateUrl: './events.page.html',
  styleUrls: ['./events.page.scss']
})
export class EventsPage implements OnInit {
  events: AppEvent[] = [];
  filteredEvents: AppEvent[] = [];
  isLoading = true;
  selectedCategory = 'all';

  readonly categories = [
    { value: 'all',      label: 'Todos' },
    { value: 'cultural', label: 'Cultural' },
    { value: 'business', label: 'Negocios' },
    { value: 'food',     label: 'Gastronomia' },
    { value: 'music',    label: 'Musica' },
    { value: 'sport',    label: 'Desporto' },
  ];

  readonly DB = RTDB_BASE;

  constructor(
    private http: HttpClient,
    private authService: AuthService
  ) {}

  ngOnInit() {
    this.loadEvents();
  }

  loadEvents() {
    this.isLoading = true;
    this.authService.token.pipe(
      take(1),
      switchMap(token =>
        this.http.get<any>(this.DB + '/events.json?auth=' + token)
      )
    ).subscribe(
      data => {
        this.events = data
          ? Object.keys(data).map(k => ({ id: k, ...data[k] }))
          : this.getSampleEvents();
        this.applyFilter();
        this.isLoading = false;
      },
      () => {
        this.events = this.getSampleEvents();
        this.applyFilter();
        this.isLoading = false;
      }
    );
  }

  applyFilter() {
    this.filteredEvents = this.selectedCategory === 'all'
      ? [...this.events]
      : this.events.filter(e => e.category === this.selectedCategory);
  }

  onCategoryChange(cat: string) {
    this.selectedCategory = cat;
    this.applyFilter();
  }

  /** No built-in sample data: the list comes only from the database (fresh app). */

  getSampleEvents(): AppEvent[] {

    return [];

  }
}
