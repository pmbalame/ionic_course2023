// ══════════════════════════════════════════════════════════════════════════════
// FILE: src/app/app-routing.module.ts
// ADD these routes inside your existing routes array
// ══════════════════════════════════════════════════════════════════════════════

// ADD AFTER your existing routes:
{
  path: 'health-profile',
  loadChildren: () =>
    import('./health-profile/health-profile.module')
      .then(m => m.HealthProfilePageModule),
  canActivate: [AuthGuard]   // reuse your existing AuthGuard
},
{
  path: 'meal-plan/:bookingId',
  loadChildren: () =>
    import('./meal-plan/meal-plan.module')
      .then(m => m.MealPlanPageModule),
  canActivate: [AuthGuard]
},


// ══════════════════════════════════════════════════════════════════════════════
// FILE: src/app/app.component.ts
// ADD LocationService.detect() and HealthService.loadProfile()
// on app init, AFTER auth state resolves
// ══════════════════════════════════════════════════════════════════════════════

// In your existing app.component.ts constructor or ngOnInit:
// 1. Import the services at the top:
import { LocationService } from './shared/location.service';
import { HealthService } from './shared/health.service';

// 2. Inject them in constructor:
constructor(
  // ... your existing services ...
  private locationService: LocationService,
  private healthService: HealthService
) {}

// 3. In initializeApp() or after auth resolves, add:
async initializeApp() {
  // Your existing init code...

  // ADD: detect GPS city and load health profile
  this.authService.userIsAuthenticated.subscribe(async isAuth => {
    if (isAuth) {
      // Run in parallel
      await Promise.all([
        this.locationService.detect(),
        this.healthService.loadProfile()
      ]);
    }
  });
}


// ══════════════════════════════════════════════════════════════════════════════
// FILE: src/app/bookings/bookings.service.ts
// ADD healthProfileSnapshot to each new booking
// ══════════════════════════════════════════════════════════════════════════════

// In your addBooking() method, before writing to Firestore:
import { HealthService } from '../shared/health.service';

// Inject HealthService, then in addBooking():
async addBooking(placeId: string, dateFrom: Date, dateTo: Date) {
  const uid = this.authService.userId;
  const healthProfile = this.healthService.profile();

  const newBooking = {
    placeId,
    userId: uid,
    bookedDate: new Date(),
    dateFrom,
    dateTo,
    // ADD THIS:
    healthProfileSnapshot: healthProfile || null,
    mealPlanConfirmed: false
  };

  const docRef = await addDoc(collection(this.firestore, 'bookings'), newBooking);

  // ADD: navigate to meal plan after booking
  this.router.navigate(['/meal-plan', docRef.id]);

  return docRef.id;
}


// ══════════════════════════════════════════════════════════════════════════════
// FILE: src/app/places/discover/discover.page.ts
// ADD GPS city filtering to your existing loadPlaces() call
// ══════════════════════════════════════════════════════════════════════════════

import { LocationService } from '../../shared/location.service';

// Inject LocationService, then in ionViewWillEnter() or ngOnInit():
ionViewWillEnter() {
  const city = this.locationService.currentCity();
  this.placesService.fetchPlaces(city);  // pass city to your existing service
}

// In your PlacesService.fetchPlaces(), add city filter:
fetchPlaces(city?: string) {
  let q = collection(this.firestore, 'places');
  if (city) {
    // Add: where('city', '==', city) to your query
  }
  // rest of your existing code...
}
