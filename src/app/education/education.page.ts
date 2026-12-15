import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../auth/auth.service';
import { take, switchMap } from 'rxjs/operators';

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

  readonly DB = 'https://ioniccourse2023-default-rtdb.firebaseio.com';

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

  getSampleData(): EducationPlace[] {
    return [
      { id: 'e1', name: 'Universidade Eduardo Mondlane', type: 'university', city: 'Maputo',
        address: 'Av. Julius Nyerere 3453, Maputo', phone: '+258 21 493805',
        website: 'https://www.uem.mz', openingHours: 'Seg-Sex 07h30-17h',
        courses: ['Medicina', 'Direito', 'Engenharia', 'Letras', 'Economia'],
        imageUrl: 'https://images.unsplash.com/photo-1562774053-701939374585?w=800' },
      { id: 'e2', name: 'Universidade Pedagogica', type: 'university', city: 'Maputo',
        address: 'Av. de Mocambique, Maputo', phone: '+258 21 490842',
        website: 'https://www.up.ac.mz', openingHours: 'Seg-Sex 07h30-17h',
        courses: ['Educacao', 'Psicologia', 'Ciencias Naturais'],
        imageUrl: 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=800' },
      { id: 'e3', name: 'Instituto Superior de Ciencias e Tecnologia de Mocambique', type: 'university', city: 'Maputo',
        address: 'Av. Ahmed Sekou Toure, Maputo', phone: '+258 21 490000',
        courses: ['Informatica', 'Telecomunicacoes', 'Engenharia Civil'],
        openingHours: 'Seg-Sex 08h-17h',
        imageUrl: 'https://images.unsplash.com/photo-1541829070764-84a7d30dd3f3?w=800' },
      { id: 'e4', name: 'Instituto Industrial de Maputo', type: 'vocational', city: 'Maputo',
        address: 'Av. Paulo Samuel Kankhomba, Maputo', phone: '+258 21 423100',
        courses: ['Mecanica', 'Electronica', 'Construcao Civil', 'Informatica'],
        openingHours: 'Seg-Sex 07h-16h' },
      { id: 'e5', name: 'Centro de Linguas British Council', type: 'language', city: 'Maputo',
        address: 'Av. Julius Nyerere, Maputo', phone: '+258 21 356700',
        courses: ['Ingles', 'IELTS', 'Business English'],
        openingHours: 'Seg-Sab 08h-18h' },
      { id: 'e6', name: 'Biblioteca Nacional de Mocambique', type: 'library', city: 'Maputo',
        address: 'Av. 24 de Julho, Maputo', phone: '+258 21 322895',
        openingHours: 'Seg-Sex 08h-17h, Sab 09h-13h' },
      { id: 'e7', name: 'Universidade Lurio', type: 'university', city: 'Nampula',
        address: 'Campus Universitario, Nampula', phone: '+258 26 218700',
        courses: ['Medicina', 'Agronomia', 'Engenharia'],
        openingHours: 'Seg-Sex 07h30-17h',
        imageUrl: 'https://images.unsplash.com/photo-1498243691581-b145c3f54a5a?w=800' },
    ];
  }
}