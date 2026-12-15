import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../auth/auth.service';
import { take, switchMap } from 'rxjs/operators';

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

  readonly DB = 'https://ioniccourse2023-default-rtdb.firebaseio.com';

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

  getSampleData(): HistoricPlace[] {
    return [
      { id: 'h1', name: 'Ilha de Mocambique', type: 'heritage', city: 'Ilha de Mocambique',
        address: 'Ilha de Mocambique, Provincia de Nampula',
        description: 'Antiga capital da Africa Oriental Portuguesa. Patrimonio Mundial da UNESCO desde 1991. Arquitectura suaheli e portuguesa unica no mundo.',
        period: 'Sec. XVI-XIX', openingHours: 'Acesso permanente',
        entryFee: 'Gratuito', unesco: true,
        imageUrl: 'https://images.unsplash.com/photo-1547036967-23d11aacaee0?w=800' },
      { id: 'h2', name: 'Forte de Sao Sebastiao', type: 'fort', city: 'Ilha de Mocambique',
        address: 'Ponta Norte, Ilha de Mocambique',
        description: 'O maior forte da Africa subsaariana, construido pelos Portugueses em 1558. Serviu de defesa contra os Otomanos e Holandes.',
        period: '1558', openingHours: 'Ter-Dom 08h-17h',
        entryFee: '100 MT', imageUrl: 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=800' },
      { id: 'h3', name: 'Museu Nacional de Arte', type: 'museum', city: 'Maputo',
        address: 'Av. Ho Chi Min, Maputo', phone: '+258 21 322445',
        description: 'O maior museu de arte de Mocambique. Coleccao permanente de pinturas, escultura e arte contemporanea mocambicana.',
        openingHours: 'Ter-Dom 09h-17h', entryFee: '50 MT',
        imageUrl: 'https://images.unsplash.com/photo-1544967082-d9d25d867d66?w=800' },
      { id: 'h4', name: 'Museu de Historia Natural', type: 'museum', city: 'Maputo',
        address: 'Praca Travessa Bautista, Maputo', phone: '+258 21 491145',
        description: 'Fundado em 1913 pelo rei D. Carlos. Arquitectura manuelina. Coleccoes de zoologia, geologia e etnologia mocambicana.',
        period: '1913', openingHours: 'Ter-Dom 09h-17h', entryFee: '30 MT',
        imageUrl: 'https://images.unsplash.com/photo-1518998053901-5348d3961a04?w=800' },
      { id: 'h5', name: 'Estacao de Caminhos de Ferro de Maputo', type: 'colonial', city: 'Maputo',
        address: 'Praca dos Trabalhadores, Maputo',
        description: 'Inaugurada em 1916 com cupula desenhada pelo atelié de Gustave Eiffel. Um dos mais belos edificios coloniais de Africa.',
        period: '1916', openingHours: 'Exterior: permanente | Interior: Seg-Sex 08h-17h',
        imageUrl: 'https://images.unsplash.com/photo-1534430480872-3498386e7856?w=800' },
      { id: 'h6', name: 'Catedral de Maputo', type: 'monument', city: 'Maputo',
        address: 'Praca da Independencia, Maputo', phone: '+258 21 320281',
        description: 'Construida em 1944 na Praca da Independencia. Um dos mais importantes marcos arquitectonicos de Maputo.',
        period: '1944', openingHours: 'Lun-Dom 06h-18h',
        imageUrl: 'https://images.unsplash.com/photo-1548625361-58a9d86b2e2d?w=800' },
      { id: 'h7', name: 'Reserva Nacional de Gorongosa', type: 'natural', city: 'Gorongosa',
        address: 'Parque Nacional da Gorongosa, Sofala',
        description: 'Um dos maiores parques nacionais de Africa. Recuperado apos a guerra civil. Elefantes, leoes, hipopotamos e mais de 500 especies de aves.',
        openingHours: 'Diariamente 06h-18h', entryFee: 'USD 40/dia',
        imageUrl: 'https://images.unsplash.com/photo-1516426122078-c23e76319801?w=800' },
      { id: 'h8', name: 'Arquipelago de Bazaruto', type: 'natural', city: 'Vilankulo',
        address: 'Arquipelago de Bazaruto, Inhambane',
        description: 'Parque Nacional Maritimo com dugongos, tartarugas marinhas e corais intocados. Considerado o mais belo arquipelago do Oceano Indico.',
        openingHours: 'Acesso por barco de Vilankulo', entryFee: 'USD 20/entrada',
        imageUrl: 'https://images.unsplash.com/photo-1503756234508-e32369269dde?w=800' },
      { id: 'h9', name: 'Ruinas de Sofala', type: 'archaeology', city: 'Beira',
        address: 'Beira, Provincia de Sofala',
        description: 'Antiga capital do Imperio de Mwenemutapa. Centro de comercio de ouro e marfim entre os Arabes e o interior de Africa desde o sec. X.',
        period: 'Sec. X-XVII',
        imageUrl: 'https://images.unsplash.com/photo-1547036967-23d11aacaee0?w=800' },
      { id: 'h10', name: 'Casa de Ferro', type: 'colonial', city: 'Maputo',
        address: 'Av. 24 de Julho, Maputo',
        description: 'Construida em 1892 com pecas de ferro fundido importadas da Belgica. Originalmente desenhada por Gustave Eiffel para servir de residencia do Governador.',
        period: '1892', openingHours: 'Exterior: sempre visivel',
        imageUrl: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800' },
      { id: 'h11', name: 'Praia do Tofo e Recife', type: 'natural', city: 'Inhambane',
        address: 'Praia do Tofo, Inhambane',
        description: 'Capital mundial do mergulho com tubarao-baleia. Recife de coral com a maior concentracao de manta raias do mundo. Declarado zona de proteccao marinha.',
        openingHours: 'Mergulho: diariamente 07h-17h',
        imageUrl: 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=800' },
    ];
  }
}