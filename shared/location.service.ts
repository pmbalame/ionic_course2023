import { Injectable, signal } from '@angular/core';
import { Geolocation } from '@capacitor/geolocation';

export interface CityContext {
  city: string;
  country: string;
  latitude: number;
  longitude: number;
}

@Injectable({ providedIn: 'root' })
export class LocationService {

  // Reactive signal — inject in any component with locationService.currentCity()
  currentCity = signal<string>('Maputo');
  currentContext = signal<CityContext>({
    city: 'Maputo',
    country: 'Mozambique',
    latitude: -25.9692,
    longitude: 32.5732
  });

  isDetecting = signal<boolean>(false);

  // Mozambican cities we support — fallback if geocoding returns an unknown city
  private readonly supportedCities = [
    'Maputo', 'Beira', 'Nacala', 'Inhambane',
    'Vilankulo', 'Nampula', 'Tete', 'Quelimane',
    'Pemba', 'Chimoio', 'Lichinga'
  ];

  async detect(): Promise<void> {
    this.isDetecting.set(true);
    try {
      const perm = await Geolocation.requestPermissions();
      if (perm.location !== 'granted') {
        console.warn('LocationService: permission denied — using default city Maputo');
        this.isDetecting.set(false);
        return;
      }

      const pos = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 10000
      });

      const { latitude, longitude } = pos.coords;
      const context = await this.reverseGeocode(latitude, longitude);
      this.currentContext.set(context);
      this.currentCity.set(context.city);

    } catch (err) {
      console.warn('LocationService: GPS unavailable — keeping default', err);
    } finally {
      this.isDetecting.set(false);
    }
  }

  private async reverseGeocode(lat: number, lng: number): Promise<CityContext> {
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&accept-language=pt`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'StayDiscover/1.0 (mozambique.travel)' }
      });
      const data = await res.json();

      const city =
        data?.address?.city ||
        data?.address?.town ||
        data?.address?.village ||
        data?.address?.county ||
        'Maputo';

      const country = data?.address?.country || 'Mozambique';

      // Normalise city name to our supported list
      const matched = this.supportedCities.find(c =>
        city.toLowerCase().includes(c.toLowerCase()) ||
        c.toLowerCase().includes(city.toLowerCase())
      );

      return {
        city: matched || city,
        country,
        latitude: lat,
        longitude: lng
      };
    } catch (err) {
      console.warn('LocationService: reverse geocode failed', err);
      return { city: 'Maputo', country: 'Mozambique', latitude: lat, longitude: lng };
    }
  }

  // Manual city override — user taps a city from the list
  setCity(city: string): void {
    this.currentCity.set(city);
    this.currentContext.update(ctx => ({ ...ctx, city }));
  }
}
