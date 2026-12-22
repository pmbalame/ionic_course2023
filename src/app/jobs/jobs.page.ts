import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../auth/auth.service';
import { take, switchMap } from 'rxjs/operators';
import { RTDB_BASE } from '../shared/config';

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

  readonly DB = RTDB_BASE;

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

  /** No built-in sample data: the list comes only from the database (fresh app). */

  getSampleData(): JobListing[] {

    return [];

  }
}