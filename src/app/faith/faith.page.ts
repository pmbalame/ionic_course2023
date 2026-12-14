import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../auth/auth.service';
import { take, switchMap } from 'rxjs/operators';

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

  readonly DB = 'https://ioniccourse2023-default-rtdb.firebaseio.com';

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

  getSampleData(): FaithPlace[] {
    return [
      { id: 'f1', name: 'Catedral de Nossa Senhora de Fatima', type: 'catholic', city: 'Maputo',
        address: 'Av. Eduardo Mondlane, Maputo', phone: '+258 21 490107',
        schedule: 'Missa: Dom 07h, 09h, 11h, 18h30 | Seg-Sab 06h30',
        languages: ['Portugues'], imageUrl: 'https://images.unsplash.com/photo-1548625361-58a9d86b2e2d?w=800' },
      { id: 'f2', name: 'Igreja de Santo Antonio de Polana', type: 'catholic', city: 'Maputo',
        address: 'Av. Julius Nyerere, Polana, Maputo', phone: '+258 21 491234',
        schedule: 'Missa: Dom 08h, 10h, 18h | Sab 18h30',
        languages: ['Portugues', 'Ingles'] },
      { id: 'f3', name: 'Mesquita Central de Maputo', type: 'mosque', city: 'Maputo',
        address: 'Av. 24 de Julho, Maputo', phone: '+258 21 320555',
        schedule: 'Salah diaria. Jumua: Sex 13h00',
        languages: ['Portugues', 'Arabe'], imageUrl: 'https://images.unsplash.com/photo-1585503418537-88331351ad99?w=800' },
      { id: 'f4', name: 'Mesquita de Maxaquene', type: 'mosque', city: 'Maputo',
        address: 'Bairro Maxaquene, Maputo',
        schedule: 'Salah 5 vezes por dia. Jumua: Sex 12h30',
        languages: ['Portugues', 'Macua'] },
      { id: 'f5', name: 'Igreja Metodista Unida', type: 'protestant', city: 'Maputo',
        address: 'Av. Karl Marx, Maputo', phone: '+258 21 300678',
        schedule: 'Culto: Dom 08h e 10h30 | Estudo Biblico: Qua 18h',
        languages: ['Portugues', 'Ronga'] },
      { id: 'f6', name: 'Igreja Universal do Reino de Deus', type: 'protestant', city: 'Maputo',
        address: 'Av. Acordos de Lusaka, Maputo', phone: '+258 21 401234',
        schedule: 'Dom-Sex: 07h, 10h, 15h, 18h, 20h',
        languages: ['Portugues'] },
      { id: 'f7', name: 'Centro Comunitario Polana', type: 'community', city: 'Maputo',
        address: 'Rua das Flores, Polana, Maputo', phone: '+258 21 490999',
        schedule: 'Seg-Sex 08h-17h | Sab 09h-13h',
        languages: ['Portugues', 'Ingles'] },
      { id: 'f8', name: 'Catedral Nossa Senhora de Fatima Beira', type: 'catholic', city: 'Beira',
        address: 'Rua Major Serpa Pinto, Beira',
        schedule: 'Missa: Dom 07h, 09h, 17h',
        imageUrl: 'https://images.unsplash.com/photo-1510076857177-7470076d4098?w=800' },
      { id: 'f9', name: 'Mesquita de Nacala', type: 'mosque', city: 'Nacala',
        address: 'Centro de Nacala, Nacala',
        schedule: 'Salah diaria. Jumua: Sex 12h30',
        languages: ['Macua', 'Portugues'] },
    ];
  }
}