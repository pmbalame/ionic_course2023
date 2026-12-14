import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Preferences } from '@capacitor/preferences';
import { LocationSelection } from '../shared/pickers/location-cascade-picker/location-cascade-picker.component';

export interface RelocationStep {
  id: string;
  title: string;
  description: string;
  details: string;
  icon: string;
  color: string;
  route: string;
  actionLabel: string;
  completed: boolean;
  expanded: boolean;
}

@Component({
  selector: 'app-relocation-package',
  templateUrl: './relocation-package.page.html',
  styleUrls: ['./relocation-package.page.scss']
})
export class RelocationPackagePage implements OnInit {

  selectedCity = '';

  steps: RelocationStep[] = [];
  tips: string[] = [];

  get completedSteps() { return this.steps.filter(s => s.completed).length; }
  get totalSteps() { return this.steps.length; }
  get progressPercent() {
    if (this.totalSteps === 0) return 0;
    return Math.round((this.completedSteps / this.totalSteps) * 100);
  }

  constructor(private router: Router) {}

  ngOnInit() {}

  onLocationSelected(selection: LocationSelection) {
    // Use the most specific level chosen (village > district > province > country)
    const place = selection.village || selection.district || selection.province || selection.country;
    this.selectedCity = place?.name || '';

    if (this.selectedCity) {
      this.onCityChange();
    } else {
      this.steps = [];
      this.tips = [];
    }
  }

  onCityChange() {
    this.initSteps();
    this.initTips();
    this.loadSavedProgress();
  }

  initSteps() {
    this.steps = [
      {
        id: 'accommodation',
        title: '🏠 Find Accommodation',
        description: 'Find a place to stay in ' + this.selectedCity,
        details: 'Browse available places to rent or book temporary accommodation while you settle in. Filter by price, location and amenities.',
        icon: 'home-outline',
        color: '#e07b39',
        route: '/places/tabs/discover',
        actionLabel: 'Browse Places',
        completed: false,
        expanded: false
      },
      {
        id: 'long_term_rental',
        title: '🏢 Long Term Rental',
        description: 'Find a house or apartment for long term stay',
        details: 'Browse houses and apartments for long term rental in ' + this.selectedCity + '. Perfect if you got a job and want to settle with your family.',
        icon: 'business-outline',
        color: '#8e44ad',
        route: '/places/tabs/discover',
        actionLabel: 'Browse Long Term',
        completed: false,
        expanded: false
      },
      {
        id: 'job',
        title: '💼 Find a Job',
        description: 'Explore job opportunities in ' + this.selectedCity,
        details: 'Search for formal employment, internships, freelance work, or entrepreneurship opportunities in your destination city.',
        icon: 'briefcase-outline',
        color: '#3880ff',
        route: '/jobs',
        actionLabel: 'View Jobs',
        completed: false,
        expanded: false
      },
      {
        id: 'education',
        title: '🏫 Schools for Kids',
        description: 'Find schools and educational institutions',
        details: 'Find primary schools, secondary schools, universities and vocational training centers near your new home.',
        icon: 'school-outline',
        color: '#2dd36f',
        route: '/education',
        actionLabel: 'Find Schools',
        completed: false,
        expanded: false
      },
      {
        id: 'healthcare',
        title: '🏥 Healthcare',
        description: 'Find hospitals and clinics nearby',
        details: 'Locate hospitals, clinics, pharmacies and health centers near your new home for you and your family.',
        icon: 'medical-outline',
        color: '#eb445a',
        route: '/healthcare',
        actionLabel: 'Find Healthcare',
        completed: false,
        expanded: false
      },
      {
        id: 'authorities',
        title: '🏛️ Register with Authorities',
        description: 'Handle documents and registration',
        details: 'Register your new address, update your ID documents, and handle any legal requirements for your relocation.',
        icon: 'shield-outline',
        color: '#92949c',
        route: '/authorities',
        actionLabel: 'View Authorities',
        completed: false,
        expanded: false
      },
      {
        id: 'faith',
        title: '⛪ Faith & Community',
        description: 'Connect with your community',
        details: 'Find churches, mosques, community centers and social groups to help you integrate into your new city.',
        icon: 'heart-outline',
        color: '#9b59b6',
        route: '/faith',
        actionLabel: 'Find Community',
        completed: false,
        expanded: false
      },
      {
        id: 'historic',
        title: '🏺 Explore the Culture',
        description: 'Discover local heritage and culture',
        details: 'Learn about the history and culture of ' + this.selectedCity + ' to better integrate into your new community.',
        icon: 'compass-outline',
        color: '#f39c12',
        route: '/historic',
        actionLabel: 'Explore Culture',
        completed: false,
        expanded: false
      },
      {
        id: 'health_profile',
        title: '❤️ Setup Health Profile',
        description: 'Record your medical information',
        details: 'Set up your health profile so healthcare providers in your new city can access your medical history quickly.',
        icon: 'heart-circle-outline',
        color: '#e74c3c',
        route: '/health-profile',
        actionLabel: 'Setup Profile',
        completed: false,
        expanded: false
      },
      {
        id: 'local_services',
        title: '🚗 Local Services',
        description: 'Transport, delivery and home services',
        details: 'Find taxi services, car rentals, food delivery, home cleaning and security services in ' + this.selectedCity + '.',
        icon: 'storefront-outline',
        color: '#16a085',
        route: '/local-services',
        actionLabel: 'View Services',
        completed: false,
        expanded: false
      }
    ];
  }

  initTips() {
    const cityTips: any = {
      'Maputo': [
        '🚕 Use apps like inDriver or Bolt for safe transport around the city.',
        '🏦 Open a bank account at BCI or Millennium BIM — both have branches citywide.',
        '🛒 Shoprite and Game are the main supermarkets for household essentials.',
        '📱 Get a Vodacom or Movitel SIM card for the best network coverage.'
      ],
      'Beira': [
        '🌊 Beira is a coastal city — factor in humidity when choosing accommodation.',
        '🚢 The port area has many employment opportunities.',
        '🏫 Beira has several good international schools for expat families.',
        '💊 Hospital Central da Beira is the main public health facility.'
      ],
      'Nampula': [
        '🛤️ Nampula is a major transport hub — good connections to the north.',
        '🏪 The central market is the best place for fresh produce.',
        '🏫 Universidade Lurio has a campus in Nampula.',
        '🌡️ The climate is hot and dry — stay hydrated!'
      ]
    };

    this.tips = cityTips[this.selectedCity] || [
      '📋 Make a list of all documents you need before you move.',
      '🏠 Consider temporary accommodation while you look for permanent housing.',
      '👥 Join local Facebook groups to connect with residents.',
      '💰 Budget for at least 3 months of expenses before your first paycheck.'
    ];
  }

  toggleStep(step: RelocationStep) {
    step.expanded = !step.expanded;
  }

  toggleComplete(step: RelocationStep) {
    step.completed = !step.completed;
    this.saveProgress();
  }

  navigateTo(route: string) {
    this.router.navigateByUrl(route);
  }

  async saveProgress() {
    const progress = this.steps.map(s => ({ id: s.id, completed: s.completed }));
    await Preferences.set({
      key: 'relocation_progress_' + this.selectedCity,
      value: JSON.stringify(progress)
    });
  }

  async loadSavedProgress() {
    if (!this.selectedCity) return;
    const saved = await Preferences.get({ key: 'relocation_progress_' + this.selectedCity });
    if (saved.value) {
      const progress = JSON.parse(saved.value);
      progress.forEach((p: any) => {
        const step = this.steps.find(s => s.id === p.id);
        if (step) step.completed = p.completed;
      });
    }
  }
}