import { Component, OnDestroy, OnInit } from '@angular/core';
import { IonItemSliding } from '@ionic/angular';
import { Router } from '@angular/router';
import { combineLatest, Subscription } from 'rxjs';

import { PlacesService } from '../places.service';
import { Place } from '../place.model';
import { AuthService } from '../../auth/auth.service';

@Component({
  selector: 'app-offers',
  templateUrl: './offers.page.html',
  styleUrls: ['./offers.page.scss'],
})
export class OffersPage implements OnInit, OnDestroy {
  /** Only the places/services published by the logged-in host. */
  offers: Place[] = [];
  isLoading = false;
  private placesSub = new Subscription();

  constructor(
    private placesService: PlacesService,
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit() {
    this.placesSub = combineLatest([this.placesService.places, this.authService.userId]).subscribe(
      ([places, userId]) => {
        this.offers = userId ? places.filter(p => p.userId === userId) : [];
      }
    );
  }

  ionViewWillEnter() {
    this.isLoading = true;
    this.placesService.fetchPlaces().subscribe({
      next: () => (this.isLoading = false),
      error: () => (this.isLoading = false)
    });
  }

  onEdit(offerId: string, slidingItem: IonItemSliding) {
    slidingItem.close();
    this.router.navigate(['/', 'places', 'tabs', 'offers', 'edit', offerId]);
  }

  ngOnDestroy() {
    this.placesSub.unsubscribe();
  }
}
