import { Component, EventEmitter, Input, Output } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ActionSheetController, AlertController, ModalController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { Capacitor } from '@capacitor/core';
import { Geolocation, Position } from '@capacitor/geolocation';
import { firstValueFrom, timeout } from 'rxjs';

import { MapModalComponent } from '../../map-modal/map-modal.component';
import { environment } from '../../../../environments/environment';
import { PlaceLocation } from '../../../../app/places/location.model';

/**
 * "Where is it?": the user's current position (GPS) or a point chosen on the map.
 *
 * Auto-locate did not work on the phone because the app never asked for the
 * location permission (and the AndroidManifest did not declare it). Now it asks,
 * tries the precise GPS position and, if that takes too long, the approximate one.
 */
@Component({
  selector: 'app-location-picker',
  templateUrl: './location-picker.component.html',
  styleUrls: ['./location-picker.component.scss'],
})
export class LocationPickerComponent {
  @Output() locationPick = new EventEmitter<PlaceLocation>();
  @Input() showPreview = false;
  picked: PlaceLocation | null = null;
  mapImageFailed = false;
  isLoading = false;

  constructor(
    private modalCtrl: ModalController,
    private http: HttpClient,
    private actionSheetCtrl: ActionSheetController,
    private alertCtrl: AlertController,
    private translate: TranslateService
  ) {}

  private t(key: string): string {
    return this.translate.instant(key) as string;
  }

  onPickLocation() {
    this.actionSheetCtrl
      .create({
        header: this.t('picker.locationHeader'),
        buttons: [
          { text: this.t('picker.useMyLocation'), icon: 'locate-outline', handler: () => { this.locateUser(); } },
          { text: this.t('picker.pickOnMap'), icon: 'map-outline', handler: () => { this.openMap(); } },
          { text: this.t('common.cancel'), role: 'cancel' }
        ]
      })
      .then(el => el.present());
  }

  private async locateUser() {
    this.isLoading = true;
    try {
      if (Capacitor.isNativePlatform()) {
        let perm = await Geolocation.checkPermissions();
        if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
          perm = await Geolocation.requestPermissions({ permissions: ['location', 'coarseLocation'] });
        }
        if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
          this.isLoading = false;
          this.showAlert('picker.locationDeniedTitle', 'picker.locationDeniedMessage');
          return;
        }
      }
      const position = await this.currentPosition();
      await this.createPlace(position.coords.latitude, position.coords.longitude);
    } catch (error) {
      console.error('[LocationPicker] could not get the position:', error);
      this.isLoading = false;
      const text = String((error as { message?: string })?.message || error).toLowerCase();
      if (text.includes('denied') || text.includes('permission')) {
        this.showAlert('picker.locationDeniedTitle', 'picker.locationDeniedMessage');
      } else {
        this.showAlert('picker.locationErrorTitle', 'picker.locationErrorMessage');
      }
    }
  }

  /** Precise position first (GPS); if it takes too long, the approximate one (network). */
  private async currentPosition(): Promise<Position> {
    try {
      return await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
    } catch (error) {
      const text = String((error as { message?: string })?.message || error).toLowerCase();
      if (text.includes('denied') || text.includes('permission')) {
        throw error;
      }
      return Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 20000, maximumAge: 300000 });
    }
  }

  private showAlert(headerKey: string, messageKey: string) {
    this.alertCtrl
      .create({
        header: this.t(headerKey),
        message: this.t(messageKey),
        buttons: [
          { text: this.t('picker.pickOnMap'), handler: () => { this.openMap(); } },
          { text: this.t('auth.okay'), role: 'cancel' }
        ]
      })
      .then(el => el.present());
  }

  private openMap() {
    this.modalCtrl.create({ component: MapModalComponent }).then(modalEl => {
      modalEl.onDidDismiss().then(modalData => {
        if (!modalData.data) {
          return;
        }
        this.isLoading = true;
        this.createPlace(modalData.data.lat, modalData.data.lng);
      });
      modalEl.present();
    });
  }

  private async createPlace(lat: number, lng: number) {
    this.isLoading = true;
    const address = await this.getAddress(lat, lng);
    const location: PlaceLocation = {
      lat,
      lng,
      address,
      staticMapImageUrl: this.getMapImage(lat, lng, 15)
    };
    this.picked = location;
    this.mapImageFailed = false;
    this.isLoading = false;
    this.locationPick.emit(location);
  }

  /** The street address; without network (or if Google does not answer) the coordinates. */
  private async getAddress(lat: number, lng: number): Promise<string> {
    const fallback = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    try {
      const lang = this.translate.currentLang || 'pt';
      const res = await firstValueFrom(
        this.http
          .get<{ results?: { formatted_address?: string }[] }>(
            `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&language=${lang}&key=${environment.googleMapsAPIKey}`
          )
          .pipe(timeout(10000))
      );
      return res?.results?.[0]?.formatted_address || fallback;
    } catch {
      return fallback;
    }
  }

  private getMapImage(lat: number, lng: number, zoom: number) {
    return `https://maps.googleapis.com/maps/api/staticmap?center=${lat},${lng}&zoom=${zoom}&size=600x300&scale=2&maptype=roadmap&markers=color:red%7C${lat},${lng}&key=${environment.googleMapsAPIKey}`;
  }
}
