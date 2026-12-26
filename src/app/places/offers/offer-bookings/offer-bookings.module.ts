import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';

import { OfferBookingsPageRoutingModule } from './offer-bookings-routing.module';
import { OfferBookingsPage } from './offer-bookings.page';
import { SaasModule } from '../../../shared/saas/saas.module';

@NgModule({
  imports: [CommonModule, FormsModule, IonicModule, TranslateModule, SaasModule, OfferBookingsPageRoutingModule],
  declarations: [OfferBookingsPage]
})
export class OfferBookingsPageModule {}
