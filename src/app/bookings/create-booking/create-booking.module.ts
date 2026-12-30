import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { ReactiveFormsModule } from '@angular/forms';
import { CreateBookingComponent } from './create-booking.component';
import { TranslateModule } from '@ngx-translate/core';
import { SaasModule } from '../../shared/saas/saas.module';



@NgModule({
  declarations: [ CreateBookingComponent],
  imports: [
    SaasModule,
    CommonModule,
    CreateBookingModule,
    IonicModule,
    ReactiveFormsModule, TranslateModule
  ]
})
export class CreateBookingModule { }
