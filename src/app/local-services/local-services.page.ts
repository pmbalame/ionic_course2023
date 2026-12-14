import { Component, OnInit } from '@angular/core';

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

  categories: ServiceCategory[] = [
    {
      id: 'taxi',
      label: 'Taxi & Rides',
      icon: 'car-outline',
      color: '#f39c12',
      services: [
        {
          id: 't1', name: 'Bolt Mozambique', city: 'Maputo',
          description: 'Safe and affordable rides across Maputo. Book via app.',
          website: 'https://bolt.eu', hours: '24/7',
          price: 'From 50 MT'
        },
        {
          id: 't2', name: 'inDriver Maputo', city: 'Maputo',
          description: 'Negotiate your ride price directly with drivers.',
          website: 'https://indriver.com', hours: '24/7',
          price: 'Negotiable'
        },
        {
          id: 't3', name: 'Radio Taxi Maputo', city: 'Maputo',
          description: 'Traditional radio taxi service across Maputo city.',
          phone: '+258 21 490120', whatsapp: '+258 84 490120',
          hours: '06h-22h', price: 'From 100 MT'
        },
        {
          id: 't4', name: 'Taxi Beira', city: 'Beira',
          description: 'Reliable taxi service in Beira city center.',
          phone: '+258 23 312000', hours: '06h-22h',
          price: 'From 80 MT'
        },
        {
          id: 't5', name: 'Chapas Express', city: 'Nampula',
          description: 'Shared transport and private hire in Nampula.',
          phone: '+258 26 218500', hours: '05h-21h',
          price: 'From 30 MT'
        }
      ]
    },
    {
      id: 'car_rental',
      label: 'Car Rental',
      icon: 'key-outline',
      color: '#3880ff',
      services: [
        {
          id: 'cr1', name: 'Avis Mozambique', city: 'Maputo',
          description: 'International car rental with wide fleet. Airport pickup available.',
          phone: '+258 21 465428', website: 'https://www.avis.co.mz',
          hours: 'Mon-Sat 08h-18h', price: 'From 2500 MT/day'
        },
        {
          id: 'cr2', name: 'Europcar Mozambique', city: 'Maputo',
          description: 'Premium car rental service. Delivery to your location.',
          phone: '+258 21 491646', website: 'https://www.europcar.co.mz',
          hours: 'Mon-Fri 08h-17h', price: 'From 3000 MT/day'
        },
        {
          id: 'cr3', name: 'MozCar Rentals', city: 'Maputo',
          description: 'Local car rental with competitive prices and 4x4 options.',
          phone: '+258 84 312 4567', whatsapp: '+258 84 312 4567',
          hours: 'Mon-Sun 07h-19h', price: 'From 1800 MT/day'
        },
        {
          id: 'cr4', name: 'Beira Car Hire', city: 'Beira',
          description: 'Car hire services in Beira with driver option available.',
          phone: '+258 23 323456', whatsapp: '+258 82 323456',
          hours: 'Mon-Sat 08h-17h', price: 'From 2000 MT/day'
        }
      ]
    },
    {
      id: 'delivery',
      label: 'Delivery',
      icon: 'bicycle-outline',
      color: '#2dd36f',
      services: [
        {
          id: 'd1', name: 'Glovo Mozambique', city: 'Maputo',
          description: 'Food and grocery delivery from top restaurants and shops.',
          website: 'https://glovoapp.com', hours: '08h-23h',
          price: 'From 50 MT delivery fee'
        },
        {
          id: 'd2', name: 'Sodexo Delivery', city: 'Maputo',
          description: 'Corporate and home meal delivery service.',
          phone: '+258 21 486000', website: 'https://www.sodexo.co.mz',
          hours: 'Mon-Fri 11h-14h', price: 'From 150 MT'
        },
        {
          id: 'd3', name: 'MozDelivery', city: 'Maputo',
          description: 'Package and document delivery across Maputo.',
          phone: '+258 84 567 8901', whatsapp: '+258 84 567 8901',
          hours: 'Mon-Sat 08h-18h', price: 'From 200 MT'
        },
        {
          id: 'd4', name: 'Speed Courier', city: 'Beira',
          description: 'Same day package delivery in Beira.',
          phone: '+258 23 456789', whatsapp: '+258 82 456789',
          hours: 'Mon-Sat 07h-17h', price: 'From 150 MT'
        },
        {
          id: 'd5', name: 'DHL Mozambique', city: 'Maputo',
          description: 'International and domestic courier services.',
          phone: '+258 21 485000', website: 'https://www.dhl.com/mz',
          hours: 'Mon-Fri 08h-17h', price: 'Varies by weight'
        }
      ]
    },
    {
      id: 'cleaning',
      label: 'Cleaning',
      icon: 'sparkles-outline',
      color: '#eb445a',
      services: [
        {
          id: 'cl1', name: 'CleanHome Maputo', city: 'Maputo',
          description: 'Professional home and office cleaning services.',
          phone: '+258 84 234 5678', whatsapp: '+258 84 234 5678',
          hours: 'Mon-Sat 07h-17h', price: 'From 1500 MT/session'
        },
        {
          id: 'cl2', name: 'MozClean Pro', city: 'Maputo',
          description: 'Deep cleaning, laundry and ironing services.',
          phone: '+258 82 345 6789', whatsapp: '+258 82 345 6789',
          hours: 'Mon-Sun 06h-18h', price: 'From 1000 MT'
        },
        {
          id: 'cl3', name: 'SparkleClean', city: 'Beira',
          description: 'Residential and commercial cleaning in Beira.',
          phone: '+258 23 234567', whatsapp: '+258 82 234567',
          hours: 'Mon-Sat 07h-16h', price: 'From 1200 MT'
        }
      ]
    },
    {
      id: 'security',
      label: 'Security',
      icon: 'shield-checkmark-outline',
      color: '#92949c',
      services: [
        {
          id: 's1', name: 'G4S Mozambique', city: 'Maputo',
          description: 'Professional security services for homes and businesses.',
          phone: '+258 21 481900', website: 'https://www.g4s.com/mz',
          hours: '24/7', price: 'From 3000 MT/month'
        },
        {
          id: 's2', name: 'Securitas Mozambique', city: 'Maputo',
          description: 'Armed and unarmed security guards, alarm systems.',
          phone: '+258 21 302500', website: 'https://www.securitas.com',
          hours: '24/7', price: 'From 2500 MT/month'
        },
        {
          id: 's3', name: 'MozGuard', city: 'Maputo',
          description: 'Local security company with competitive rates.',
          phone: '+258 84 678 9012', whatsapp: '+258 84 678 9012',
          hours: '24/7', price: 'From 2000 MT/month'
        },
        {
          id: 's4', name: 'SafeGuard Beira', city: 'Beira',
          description: 'Security services for residential and commercial in Beira.',
          phone: '+258 23 567890', hours: '24/7',
          price: 'From 2200 MT/month'
        }
      ]
    }
  ];

  ngOnInit() {
    this.applyFilter();
  }

  onCategoryChange() {
    this.applyFilter();
  }

  applyFilter() {
    if (this.selectedCategory === 'all') {
      this.visibleCategories = [...this.categories];
    } else {
      this.visibleCategories = this.categories.filter(c => c.id === this.selectedCategory);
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