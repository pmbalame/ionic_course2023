import { Injectable } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { BehaviorSubject, of } from "rxjs";
import { take, map, tap, switchMap } from "rxjs/operators";

import { Place } from "./place.model";
import { AuthService } from "../auth/auth.service";
import { PlaceLocation } from "./location.model";
import { FUNCTIONS_BASE, RTDB_BASE } from '../shared/config';

interface PlaceData {
  availableFrom: string;
  availableTo: string;
  description: string;
  imageUrl: string;
  price: number;
  title: string;
  userId: string;
  location: PlaceLocation;
  rentalType: string;
  entityId?: string;
  currency?: string;
  rooms?: number;
  beds?: number;
  smsCode?: string;
  roomType?: string;
  bedType?: string;
  diets?: Record<string, number>;
}

@Injectable({
  providedIn: "root"
})
export class PlacesService {
  private _places = new BehaviorSubject<Place[]>([]);

  get places() {
    return this._places.asObservable();
  }

  constructor(private authService: AuthService, private http: HttpClient) {}

  fetchPlaces() {
    return this.http.get<{ [key: string]: PlaceData }>(
      `${RTDB_BASE}/offered-places.json`
    ).pipe(
      map(resData => {
        const places = [];
        for (const key in resData) {
          if (Object.hasOwnProperty.call(resData, key)) {
            places.push(new Place(
              key,
              resData[key].title,
              resData[key].description,
              resData[key].imageUrl,
              resData[key].price,
              new Date(resData[key].availableFrom),
              new Date(resData[key].availableTo),
              resData[key].userId,
              resData[key].location,
              ((resData[key].rentalType || "short_stay") as "short_stay" | "long_term") as "short_stay" | "long_term",
              resData[key].entityId || "",
              resData[key].currency || "MZN",
              Number(resData[key].rooms) || 0,
              Number(resData[key].beds) || 0,
              resData[key].smsCode || "",
              resData[key].roomType || "",
              resData[key].bedType || "",
              resData[key].diets || {}
            ));
          }
        }
        return places;
      }),
      tap(places => {
        this._places.next(places);
      })
    );
  }

  getPlace(id: string) {
    return this.http.get<PlaceData>(
      `${RTDB_BASE}/offered-places/${id}.json`
    ).pipe(
      map(placeData => {
        if (!placeData) throw new Error("No place data found!");
        return new Place(
          id,
          placeData.title,
          placeData.description,
          placeData.imageUrl,
          placeData.price,
          new Date(placeData.availableFrom),
          new Date(placeData.availableTo),
          placeData.userId,
          placeData.location,
          (placeData.rentalType || "short_stay") as "short_stay" | "long_term",
          placeData.entityId || "",
          placeData.currency || "MZN",
          Number(placeData.rooms) || 0,
          Number(placeData.beds) || 0,
          placeData.smsCode || "",
          placeData.roomType || "",
          placeData.bedType || "",
          placeData.diets || {}
        );
      })
    );
  }

  uploadImage(image: File) {
    const uploadData = new FormData();
    uploadData.append("image", image);
    return this.authService.token.pipe(
      take(1),
      switchMap(token => {
        return this.http.post<{imageUrl: string, imagePath: string}>(
          `${FUNCTIONS_BASE}/storeImage`,
          uploadData, {headers: {Authorization: "Bearer " + token}}
        );
      })
    );
  }

  addPlace(
    title: string,
    description: string,
    price: number,
    dateFrom: Date,
    dateTo: Date,
    location: PlaceLocation,
    imageUrl: string,
    rentalType: string = "short_stay",
    entityId: string = "",
    currency: string = "MZN",
    rooms = 0,
    beds = 0,
    roomType = "",
    bedType = ""
  ) {
    let generatedId: string;
    let fetchedUserId: string;
    let newPlace: Place;
    return this.authService.userId.pipe(
      take(1),
      switchMap(userId => {
        fetchedUserId = userId!;
        return this.authService.token;
      }),
      take(1),
      switchMap(token => {
        if (!fetchedUserId) {
          throw new Error("No user found!");
        }
        newPlace = new Place(
          Math.random().toString(),
          title,
          description,
          imageUrl,
          price,
          dateFrom,
          dateTo,
          fetchedUserId,
          location,
          rentalType as "short_stay" | "long_term",
          entityId,
          currency,
          rooms,
          beds,
          "",
          roomType,
          bedType
        );
        return this.http.post<{ name: string }>(
          `${RTDB_BASE}/offered-places.json?auth=${token}`,
          { ...newPlace, id: null }
        );
      }),
      switchMap(resData => {
        generatedId = resData.name;
        return this.places;
      }),
      take(1),
      tap(places => {
        newPlace.id = generatedId;
        this._places.next(places.concat(newPlace));
      })
    );
  }

  updatePlace(placeId: string, title: string, description: string, price?: number, rooms?: number, beds?: number, roomType?: string, bedType?: string) {
    let updatedPlaces: Place[];
    let fetchedToken: string;
    return this.authService.token.pipe(
      take(1),
      switchMap(token => {
        fetchedToken = token!;
        return this.places;
      }),
      take(1),
      switchMap(places => {
        if (!places || places.length <= 0) {
          return this.fetchPlaces();
        } else {
          return of(places);
        }
      }),
      switchMap(places => {
        const updatedPlaceIndex = places.findIndex(pl => pl.id === placeId);
        if (updatedPlaceIndex < 0) {
          throw new Error('Place not found');
        }
        updatedPlaces = [...places];
        const oldPlace = updatedPlaces[updatedPlaceIndex];
        updatedPlaces[updatedPlaceIndex] = new Place(
          oldPlace.id,
          title,
          description,
          oldPlace.imageUrl,
          price !== undefined && price > 0 ? price : oldPlace.price,
          oldPlace.availableFrom,
          oldPlace.availableTo,
          oldPlace.userId,
          oldPlace.location,
          oldPlace.rentalType,
          oldPlace.entityId,
          oldPlace.currency,
          rooms !== undefined ? rooms : oldPlace.rooms,
          beds !== undefined ? beds : oldPlace.beds,
          oldPlace.smsCode,
          roomType !== undefined ? roomType : oldPlace.roomType,
          bedType !== undefined ? bedType : oldPlace.bedType,
          oldPlace.diets
        );
        return this.http.put(
          `${RTDB_BASE}/offered-places/${placeId}.json?auth=${fetchedToken}`,
          { ...updatedPlaces[updatedPlaceIndex], id: null }
        );
      }),
      tap(() => {
        this._places.next(updatedPlaces);
      })
    );
  }
}



