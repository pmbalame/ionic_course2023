import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';

import { PoweredByComponent } from './powered-by/powered-by.component';
import { AdSlotComponent } from './ad-slot/ad-slot.component';
import { RatingStarsComponent } from './rating/rating-stars.component';
import { RateModalComponent } from './rating/rate-modal.component';
import { SignaturePadComponent } from './signature-pad/signature-pad.component';
import { MoneyPipe } from './money.pipe';

/** Small shared pieces of the Stay+ SaaS layer (brand mark, ads, ratings, money...). */
@NgModule({
  declarations: [PoweredByComponent, AdSlotComponent, RatingStarsComponent, RateModalComponent, SignaturePadComponent, MoneyPipe],
  imports: [CommonModule, FormsModule, IonicModule, TranslateModule],
  exports: [PoweredByComponent, AdSlotComponent, RatingStarsComponent, RateModalComponent, SignaturePadComponent, MoneyPipe]
})
export class SaasModule {}
