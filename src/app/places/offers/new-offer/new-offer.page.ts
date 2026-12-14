/* eslint-disable @typescript-eslint/no-explicit-any */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import { Component, OnInit, ViewChild } from '@angular/core';
import { LoadingController, IonModal, AlertController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { FormGroup, FormControl, Validators } from '@angular/forms';
import { PlacesService } from '../../places.service';
import { Router } from '@angular/router';
import { PlaceLocation } from '../../location.model';
import { switchMap } from 'rxjs/operators';

function base64toBlob(base64Data: any, contentType: any) {
  contentType = contentType || '';
  const sliceSize = 1024;
  const byteCharacters = atob(base64Data);
  const bytesLength = byteCharacters.length;
  const slicesCount = Math.ceil(bytesLength / sliceSize);
  const byteArrays = new Array(slicesCount);

  for (let  sliceIndex = 0; sliceIndex < slicesCount; ++sliceIndex) {
    const begin = sliceIndex * sliceSize;
    const end = Math.min(begin + sliceSize, bytesLength);

    const bytes = new Array(end - begin);
    for (let offset = begin, i = 0; offset < end; ++i, ++offset) {
      bytes[i] = byteCharacters[offset].charCodeAt(0);
    }
    byteArrays[sliceIndex] = new Uint8Array(bytes);
  }
  return new Blob(byteArrays, { type: contentType });
}

@Component({
  selector: 'app-new-offer',
  templateUrl: './new-offer.page.html',
  styleUrls: ['./new-offer.page.scss'],
})  
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export class NewOfferPage implements OnInit {
  form: FormGroup | any;
  @ViewChild('modalFrom') modalFrom!: IonModal;
  @ViewChild('modalTo') modalTo!: IonModal;
  minDate: string = new Date().toISOString();
  minDateTo: string = new Date(new Date().setDate(new Date().getDate() + 7)).toISOString();
  startDate: string | any;
  endDate: string | any;
  date: Date = new Date();
  Date: Date = new Date();

  constructor(
    private placeService: PlacesService,
    private router: Router,
    private loadingCtrl: LoadingController,
    private alertCtrl: AlertController,
    private translate: TranslateService
  ) { }


  ngOnInit() {
    this.form = new FormGroup({
      title: new FormControl(null, {
        updateOn: 'blur',
        validators: [Validators.required]
      }),
      description: new FormControl(null, {
        updateOn: 'blur',
        validators: [Validators.required, Validators.maxLength(180)]
      }),
      price: new FormControl(null, {
        updateOn: 'blur',
        validators: [Validators.required, Validators.min(1)]
      }),
      dateFrom: new FormControl(new Date().toISOString(), { validators: [Validators.required] }),
      dateTo: new FormControl(null, { validators: [Validators.required] }),
      location: new FormControl(null, {validators:[Validators.required]}),
      rentalType: new FormControl('short_stay', { validators: [Validators.required] }),
      image: new FormControl(null)
    })
    ;
  }
  onLocationPicked(location: PlaceLocation){
    this.form.patchValue({location:location});
  }

 
  onImagePicked(imageData:string | File){
    let imageFile;
    if (typeof imageData === 'string') {
      // Manipular a string
      try{

        imageFile = base64toBlob(
          imageData.replace('data:image/jpeg;base64,', ''), 'image/jpeg');
      } catch (error){
        console.log(error);
        return;
      }
    } else {
      // Manipular o arquivo
      imageFile = imageData;
      console.log(imageData)
    }
    this.form.patchValue({ image: imageFile});
  }

  onCreateOffer(){
    console.log('Form valid:', this.form.valid);
    console.log('Image value:', this.form.get('image').value);
    Object.keys(this.form.controls).forEach(key => {
      const ctrl = this.form.controls[key];
      console.log(key, '- valid:', ctrl.valid, '- value:', ctrl.value, '- errors:', ctrl.errors);
    });
    if (!this.form.valid){
      return;
    }
    // The photo goes to the server first (Cloud Function): this needs a connection.
    if (!navigator.onLine) {
      this.showOfferError(true);
      return;
    }
    this.loadingCtrl
    .create({
      message: 'Creating place...'
    })
    .then(loadingEl =>{
      loadingEl.present();
      this.placeService
      .uploadImage(this.form.get('image').value)
      .pipe(
        switchMap(uploadRes  => {
        return this.placeService.addPlace(
          this.form.value.title,
          this.form.value.description,
          +this.form.value.price,
          new Date(this.form.value.dateFrom),
          new Date(this.form.value.dateTo),
          this.form.value.location,
          uploadRes.imageUrl,
          this.form.value.rentalType
          );
      })
    )
        .subscribe({
          next: () => {
            loadingEl.dismiss();
            this.form.reset();
            this.router.navigate(['/places/tabs/offers']);
          },
          error: err => {
            // Before, an error left the "Creating place..." spinner on screen forever.
            console.error('[NewOfferPage] could not create the offer:', err);
            loadingEl.dismiss();
            this.showOfferError(err && err.status === 0);
          }
        });
    });
  }

  private showOfferError(noConnection: boolean) {
    this.alertCtrl.create({
      header: this.translate.instant('auth.notice'),
      message: this.translate.instant(noConnection ? 'offline.offerNeedsConnection' : 'offline.genericError'),
      buttons: [this.translate.instant('auth.okay')]
    }).then(a => a.present());
  }

  onDateFromChange(event: any) {
    if (this.modalFrom) this.modalFrom.dismiss();
  const value = event.detail.value;
  this.form.patchValue({ dateFrom: value });
  this.form.get('dateFrom').markAsTouched();
  const newDateTo = new Date(value);
  newDateTo.setDate(newDateTo.getDate() + 7);
  this.minDateTo = newDateTo.toISOString();
  this.form.patchValue({ dateTo: newDateTo.toISOString() });
  }

  onDateToChange(event: any) {
    if (this.modalTo) this.modalTo.dismiss();
    const value = event.detail.value;
    this.form.patchValue({ dateTo: value });
    this.form.get('dateTo').markAsTouched();
  }
}

















