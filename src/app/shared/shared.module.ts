import { NgModule } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { IonicModule, Platform } from "@ionic/angular";
import { TranslateModule } from "@ngx-translate/core";

import { LocationPickerComponent } from "./pickers/location-picker/location-picker.component";
import { MapModalComponent } from "./map-modal/map-modal.component";
import { ImagePickerComponent } from "./pickers/image-picker/image-picker.component";
import { LiveStatusBarComponent } from "./live-status-bar/live-status-bar.component";
import { LocationCascadePickerComponent } from "./pickers/location-cascade-picker/location-cascade-picker.component";


@NgModule({
  declarations: [
    LocationPickerComponent,
    MapModalComponent,
    ImagePickerComponent,
    LiveStatusBarComponent,
    LocationCascadePickerComponent
  ],
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    TranslateModule
  ],
  exports: [
    LocationPickerComponent,
    MapModalComponent,
    ImagePickerComponent,
    LiveStatusBarComponent,
    LocationCascadePickerComponent
  ]
})
export class ShareModule {

}