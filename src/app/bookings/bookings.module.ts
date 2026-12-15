import { NgModule, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Routes, RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';


import { BookingsPage } from './bookings.page';
import { CreateBookingComponent } from './create-booking/create-booking.component';
import { TranslateModule } from '@ngx-translate/core';



const routes: Routes = [
  {
    path: '',
    component: BookingsPage
  }
];

import { SaasModule } from '../shared/saas/saas.module';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    RouterModule.forChild(routes), TranslateModule, SaasModule
  ],
  declarations: [BookingsPage,CreateBookingComponent]
})
export class BookingsPageModule {}
