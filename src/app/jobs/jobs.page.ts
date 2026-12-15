import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../auth/auth.service';
import { take, switchMap } from 'rxjs/operators';

export interface JobListing {
  id: string;
  title: string;
  employer: string;
  city: string;
  type: 'formal' | 'internship' | 'freelance' | 'agricultural' | 'entrepreneurship';
  sector: string;
  salary?: string;
  deadline: string;
  contact: string;
  description: string;
  postedAt: string;
}

@Component({
  selector: 'app-jobs',
  templateUrl: './jobs.page.html',
  styleUrls: ['./jobs.page.scss']
})
export class JobsPage implements OnInit {

  jobs: JobListing[] = [];
  filtered: JobListing[] = [];
  isLoading = true;
  selectedType = 'all';

  readonly DB = 'https://ioniccourse2023-default-rtdb.firebaseio.com';

  readonly types = [
    { value: 'all',              labelKey: 'jobs.filterAll',              icon: 'briefcase-outline' },
    { value: 'formal',           labelKey: 'jobs.filterJob',              icon: 'business-outline' },
    { value: 'internship',       labelKey: 'jobs.filterInternship',       icon: 'school-outline' },
    { value: 'freelance',        labelKey: 'jobs.filterFreelance',        icon: 'laptop-outline' },
    { value: 'agricultural',     labelKey: 'jobs.filterAgricultural',     icon: 'leaf-outline' },
    { value: 'entrepreneurship', labelKey: 'jobs.filterEntrepreneurship', icon: 'bulb-outline' },
  ];

  constructor(private http: HttpClient, private authService: AuthService) {}

  ngOnInit() { this.loadJobs(); }

  loadJobs() {
    this.isLoading = true;
    this.authService.token.pipe(
      take(1),
      switchMap(token =>
        this.http.get<any>(`${this.DB}/jobListings.json?auth=${token}`)
      )
    ).subscribe(
      data => {
        this.jobs = data
          ? Object.keys(data).map(k => ({ id: k, ...data[k] }))
          : this.getSampleData();
        this.applyFilter();
        this.isLoading = false;
      },
      () => {
        this.jobs = this.getSampleData();
        this.applyFilter();
        this.isLoading = false;
      }
    );
  }

  applyFilter() {
    this.filtered = this.selectedType === 'all'
      ? [...this.jobs]
      : this.jobs.filter(j => j.type === this.selectedType);
  }

  onTypeChange(type: string) { this.selectedType = type; this.applyFilter(); }

  getTypeColor(type: string): string {
    const map: any = {
      formal: 'primary', internship: 'secondary', freelance: 'tertiary',
      agricultural: 'success', entrepreneurship: 'warning'
    };
    return map[type] || 'medium';
  }

  daysLeft(deadline: string): number {
    const d = new Date(deadline);
    const today = new Date();
    return Math.ceil((d.getTime() - today.getTime()) / 86400000);
  }

  call(c: string) { window.location.href = "tel:" + c; }

  getSampleData(): JobListing[] {
    return [
      { id: 'j1', title: 'Rececionista Hotel', employer: 'Polana Serena Hotel',
        city: 'Maputo', type: 'formal', sector: 'Hotelaria',
        salary: '15.000-20.000 MT', deadline: '2026-06-30',
        contact: '+258 21 491001', postedAt: '2026-05-01',
        description: 'Procuramos rececionista com experiencia em hotelaria, fluente em portugues e ingles.' },
      { id: 'j2', title: 'Estagio em Marketing Digital', employer: 'StartUp Maputo',
        city: 'Maputo', type: 'internship', sector: 'Tecnologia',
        deadline: '2026-06-15', contact: 'jobs@startupmaputo.mz', postedAt: '2026-05-03',
        description: 'Estagio de 6 meses em marketing digital para recentes licenciados.' },
      { id: 'j3', title: 'Programador Angular/Ionic', employer: 'TechMoz',
        city: 'Maputo', type: 'freelance', sector: 'IT',
        salary: 'A negociar', deadline: '2026-07-01',
        contact: 'hr@techmoz.co.mz', postedAt: '2026-05-02',
        description: 'Desenvolvimento de aplicacoes moveis com Ionic/Angular para clientes na regiao.' },
      { id: 'j4', title: 'Tecnico de Mergulho', employer: 'Tofo Dive Centre',
        city: 'Inhambane', type: 'formal', sector: 'Turismo',
        salary: '12.000-18.000 MT', deadline: '2026-06-20',
        contact: '+258 29 329000', postedAt: '2026-05-01',
        description: 'Instrutor de mergulho certificado PADI para escola de mergulho em Tofo.' },
      { id: 'j5', title: 'Agricultor Cooperativista', employer: 'Cooperativa Nacala Verde',
        city: 'Nacala', type: 'agricultural', sector: 'Agricultura',
        deadline: '2026-06-30', contact: '+258 26 526200', postedAt: '2026-04-28',
        description: 'Junta-te a nossa cooperativa agricola. Terreno disponivel e apoio tecnico incluido.' },
      { id: 'j6', title: 'Microcredito para Negocio', employer: 'FNI Mozambique',
        city: 'Maputo', type: 'entrepreneurship', sector: 'Financas',
        deadline: '2026-12-31', contact: '+258 21 302400', postedAt: '2026-05-01',
        description: 'Acesso a microcredito de 50.000-500.000 MT para pequenos negocios.' },
    ];
  }
}