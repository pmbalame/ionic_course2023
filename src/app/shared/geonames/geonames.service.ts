import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';

export interface GeoPlace {
  geonameId: number;
  name: string;
  countryCode?: string;
  fcode?: string;
}

@Injectable({ providedIn: 'root' })
export class GeonamesService {
  private readonly USERNAME = 'pmbalame';
  private readonly BASE = 'https://secure.geonames.org';

  constructor(private http: HttpClient) {}

  getCountries(): Observable<GeoPlace[]> {
    return this.http.get<any>(
      `${this.BASE}/countryInfoJSON?username=${this.USERNAME}`
    ).pipe(
      map((res: any) => (res.geonames || [])
        .map((c: any): GeoPlace => ({ geonameId: c.geonameId, name: c.countryName, countryCode: c.countryCode }))
        .sort((a: GeoPlace, b: GeoPlace) => a.name.localeCompare(b.name))
      )
    );
  }

  getChildren(geonameId: number): Observable<GeoPlace[]> {
    return this.http.get<any>(
      `${this.BASE}/childrenJSON?geonameId=${geonameId}&username=${this.USERNAME}`
    ).pipe(
      map((res: any) => (res.geonames || [])
        .map((p: any): GeoPlace => ({ geonameId: p.geonameId, name: p.name, fcode: p.fcode }))
        .sort((a: GeoPlace, b: GeoPlace) => a.name.localeCompare(b.name))
      )
    );
  }
  searchPlaces(query: string, countryCode?: string): Observable<GeoPlace[]> {
  let url = `${this.BASE}/searchJSON?name_startsWith=${encodeURIComponent(query)}&maxRows=10&username=${this.USERNAME}`;
  if (countryCode) {
    url += `&country=${countryCode}`;
  }
  return this.http.get<any>(url).pipe(
    map((res: any) => (res.geonames || [])
      .map((p: any): GeoPlace => ({ geonameId: p.geonameId, name: p.name, fcode: p.fcode, countryCode: p.countryCode }))
    )
  );
}
}
