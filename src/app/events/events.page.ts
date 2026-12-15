import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../auth/auth.service';
import { take, switchMap } from 'rxjs/operators';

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

  readonly DB = 'https://ioniccourse2023-default-rtdb.firebaseio.com';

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

  getSampleEvents(): AppEvent[] {
    return [
      { id: 'e1', title: 'Festival de Jazz de Maputo', category: 'music',
        description: 'O maior festival de jazz de Mocambique com artistas locais e internacionais.',
        date: '2026-05-15', location: 'Praca da Independencia, Maputo',
        city: 'Maputo', imageUrl: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=800',
        isFree: false, price: 15 },
      { id: 'e2', title: 'Festival Marrabenta', category: 'cultural',
        description: 'Celebracao da musica tradicional moçambicana com danca e gastronomia local.',
        date: '2026-05-20', location: 'Museu Nacional, Maputo',
        city: 'Maputo', imageUrl: 'https://images.unsplash.com/photo-1506157786151-b8491531f063?w=800',
        isFree: true },
      { id: 'e3', title: 'Forum de Investimento SADC', category: 'business',
        description: 'Encontro de investidores e empresarios da regiao austral de Africa.',
        date: '2026-05-22', location: 'Joaquim Chissano Conference Centre, Maputo',
        city: 'Maputo', imageUrl: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800',
        isFree: false, price: 50 },
      { id: 'e4', title: 'Noite de Peri-Peri e Marisco', category: 'food',
        description: 'Noite gastronomica com os melhores mariscos da Baia de Maputo.',
        date: '2026-05-17', location: 'Costa do Sol, Maputo',
        city: 'Maputo', imageUrl: 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=800',
        isFree: false, price: 25 },
      { id: 'e5', title: 'Expo Comercial de Nacala', category: 'business',
        description: 'Exposicao comercial com foco no desenvolvimento do porto de Nacala.',
        date: '2026-05-18', location: 'Porto de Nacala, Nacala',
        city: 'Nacala', imageUrl: 'https://images.unsplash.com/photo-1559136555-9303baea8ebd?w=800',
        isFree: true },
      { id: 'e6', title: 'Torneio de Futebol de Praia', category: 'sport',
        description: 'Torneio regional de futebol de praia na praia do Tofo.',
        date: '2026-05-24', location: 'Praia do Tofo, Inhambane',
        city: 'Inhambane', imageUrl: 'https://images.unsplash.com/photo-1529900748604-07564a03e7a6?w=800',
        isFree: true },
    ];
  }
}
