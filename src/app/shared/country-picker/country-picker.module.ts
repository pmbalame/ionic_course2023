import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { CountryPickerModalComponent } from './country-picker.component';

/**
 * A non-standalone Angular component can only be declared in ONE NgModule.
 * Since CountryPickerModalComponent is used by both AuthPageModule and
 * ProfilePageModule, it's declared once here and both feature modules
 * IMPORT this module instead of re-declaring the component themselves.
 */
@NgModule({
  declarations: [CountryPickerModalComponent],
  imports: [
    CommonModule,
    IonicModule
  ],
  exports: [CountryPickerModalComponent]
})
export class CountryPickerModule { }