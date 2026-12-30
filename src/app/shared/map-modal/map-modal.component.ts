import { AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  Renderer2,
  ViewChild,
  Input } from '@angular/core';
import { ModalController } from '@ionic/angular';

import { environment} from '../../../environments/environment';


@Component({
  selector: 'app-map-modal',
  templateUrl: './map-modal.component.html',
  styleUrls: ['./map-modal.component.scss'],
})
export class MapModalComponent  implements OnInit, AfterViewInit, OnDestroy{
  @ViewChild('map', {static: false}) mapElementRef: ElementRef | any;
  @Input() center = {lat:-14.45883, lng:40.67989};
  @Input() selectable = true;
  /** Empty = the translated default (Cancel / Choose on the map). */
  @Input() closeButtonText = '';
  @Input() title = '';
  @Input() place: any;
  clickListener: any;
  googleMaps: any;

  constructor(
    private modalCtrl: ModalController,
    private renderer: Renderer2) { }

  ngOnInit() {}

  ngAfterViewInit() {
    this.getGoogleMaps().then(googleMaps => {
      this.googleMaps=googleMaps;
      const mapEl = this.mapElementRef.nativeElement;
      const map = new googleMaps.Map(mapEl, {
        center: this.center,
        zoom: 16
      });

      this.googleMaps.event.addListenerOnce(map, 'idle',  () => {
        this.renderer.addClass(mapEl, 'visible');

      });
      if (this.selectable){
        this.clickListener = map.addListener('click', (event: any) => {
          const selectedCoords = {
            lat: event.latLng.lat(),
            lng: event.latLng.lng()
          };
          this.modalCtrl.dismiss(selectedCoords);
        });
      }else {
        const marker = new googleMaps.Marker({
          position: this.center,
          map: map,
          title: 'Picked Location'
        });
        marker.setMap(map);
      }


    }).catch(err =>{
      console.log(err);
    });


  }

  onCancel(){
    this.modalCtrl.dismiss();
  }

  ngOnDestroy() {
    if (this.clickListener){
      this.googleMaps.event.removeListener(this.clickListener);
    }
  }

  private getGoogleMaps(): Promise<any> {
    const win = window as any;
    const googleModule = win.google;
    if (googleModule && googleModule.maps){
      return Promise.resolve(googleModule.maps);
    }
    return new Promise((resolve, reject)=>{
      const script = document.createElement('script');
      script.src ='https://maps.googleapis.com/maps/api/js?key='+environment.googleMapsAPIKey;
      script.async = true;
      script.defer = true;
      document.body.appendChild(script);
      script.onload = () => {
        const loadedGoogleModule = win.google;
        if (loadedGoogleModule && loadedGoogleModule.maps){
          resolve(loadedGoogleModule.maps);
        }else{
          reject('Google Maps SDK not available.')
        }
      }
    });
  }
}
