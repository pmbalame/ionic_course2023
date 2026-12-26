import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RTDB_BASE } from '../shared/offline/rtdb-utils';

export interface Service {
  id: string;
  name: string;
  city: string;
  description: string;
  phone?: string;
  whatsapp?: string;
  website?: string;
  price?: string;
  hours?: string;
}

export interface ServiceCategory {
  id: string;
  label: string;
  icon: string;
  color: string;
  services: Service[];
}

@Component({
  selector: 'app-local-services',
  templateUrl: './local-services.page.html',
  styleUrls: ['./local-services.page.scss']
})
export class LocalServicesPage implements OnInit {

  selectedCategory = 'all';
  isLoading = false;
  visibleCategories: ServiceCategory[] = [];

  /** Categories only. The providers come from the database (localServices/<category>/<id>). */
  categories: ServiceCategory[] = [
    { id: 'taxi', label: 'Taxi & Rides', icon: 'car-outline', color: '#f39c12', services: [] },
    { id: 'car_rental', label: 'Car Rental', icon: 'key-outline', color: '#3880ff', services: [] },
    { id: 'delivery', label: 'Delivery', icon: 'bicycle-outline', color: '#2dd36f', services: [] },
    { id: 'cleaning', label: 'Cleaning', icon: 'sparkles-outline', color: '#eb445a', services: [] },
    { id: 'security', label: 'Security', icon: 'shield-checkmark-outline', color: '#92949c', services: [] }
  ];

  constructor(private http: HttpClient) {}

  ngOnInit() {
    this.isLoading = true;
    this.http.get<Record<string, Record<string, Service>> | null>(`${RTDB_BASE}/localServices.json`).subscribe({
      next: data => {
        for (const cat of this.categories) {
          const items = (data && data[cat.id]) || {};
          cat.services = Object.keys(items).map(id => ({ ...items[id], id }));
        }
        this.isLoading = false;
        this.applyFilter();
      },
      error: () => {
        this.isLoading = false;
        this.applyFilter();
      }
    });
  }

  onCategoryChange() {
    this.applyFilter();
  }

  applyFilter() {
    if (this.selectedCategory === 'all') {
      this.visibleCategories = this.categories.filter(c => c.services.length > 0);
    } else {
      this.visibleCategories = this.categories.filter(c => c.id === this.selectedCategory && c.services.length > 0);
    }
  }

  callService(phone: string) {
    window.location.href = 'tel:' + phone;
  }

  whatsapp(number: string) {
    window.open('https://wa.me/' + number.replace(/\D/g, ''), '_blank');
  }

  openWeb(url: string) {
    window.open(url, '_blank');
  }
}