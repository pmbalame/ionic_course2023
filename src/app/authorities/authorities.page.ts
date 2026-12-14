import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../auth/auth.service';
import { take, switchMap } from 'rxjs/operators';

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

  readonly DB = 'https://ioniccourse2023-default-rtdb.firebaseio.com';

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

  getSampleData(): AuthorityPlace[] {
    return [
      { id: 'a1', name: 'Policia de Turismo Maputo', type: 'police', city: 'Maputo',
        address: 'Av. Samora Machel, Maputo', phone: '+258 21 325031',
        emergencyPhone: '119', services: ['Ocorrencias', 'Turistas', 'Relatorios'],
        openingHours: '24 horas', languages: ['Portugues', 'Ingles'] },
      { id: 'a2', name: 'Embaixada de Portugal', type: 'embassy', city: 'Maputo',
        address: 'Av. Julius Nyerere 720, Maputo', phone: '+258 21 490316',
        country: 'Portugal', services: ['Vistos', 'Consulado', 'Passaportes'],
        openingHours: '08h-13h (Seg-Sex)', languages: ['Portugues'] },
      { id: 'a3', name: 'Embaixada dos EUA', type: 'embassy', city: 'Maputo',
        address: 'Av. Kenneth Kaunda 193, Maputo', phone: '+258 21 492797',
        country: 'USA', services: ['Vistos', 'Consulado', 'Cidadaos Americanos'],
        openingHours: '07h30-16h30 (Seg-Sex)', languages: ['Ingles', 'Portugues'] },
      { id: 'a4', name: 'Embaixada do Brasil', type: 'embassy', city: 'Maputo',
        address: 'Av. Kenneth Kaunda 296, Maputo', phone: '+258 21 494904',
        country: 'Brasil', services: ['Consulado', 'Passaportes'],
        openingHours: '09h-12h (Seg-Sex)', languages: ['Portugues'] },
      { id: 'a5', name: 'SENAMI Maputo', type: 'immigration', city: 'Maputo',
        address: 'Av. Ho Chi Min, Maputo', phone: '+258 21 325051',
        services: ['Autorizacoes de Residencia', 'Vistos', 'DIRE'],
        openingHours: '07h30-15h30 (Seg-Sex)' },
      { id: 'a6', name: 'Conselho Municipal de Maputo', type: 'municipal', city: 'Maputo',
        address: 'Praca da Municipalidade, Maputo', phone: '+258 21 352500',
        services: ['Licencas', 'Urbanismo', 'Reclamacoes'], openingHours: '07h30-15h30' },
      { id: 'a7', name: 'Policia da Republica - Beira', type: 'police', city: 'Beira',
        address: 'Av. Poder Popular, Beira', phone: '+258 23 312222',
        emergencyPhone: '119', openingHours: '24 horas' },
      { id: 'a8', name: 'Cartorio Notarial Maputo', type: 'notary', city: 'Maputo',
        address: 'Av. 25 de Setembro, Maputo', phone: '+258 21 320780',
        services: ['Escrituras', 'Autenticacao', 'Registo Civil'],
        openingHours: '07h30-15h00' },
    ];
  }
}