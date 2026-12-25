import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';

import { PoweredByComponent } from './powered-by/powered-by.component';
import { PageHeroComponent } from './page-hero/page-hero.component';
import { PremiumGateComponent } from './premium-gate/premium-gate.component';
import { AdSlotComponent } from './ad-slot/ad-slot.component';
import { RatingStarsComponent } from './rating/rating-stars.component';
import { RateModalComponent } from './rating/rate-modal.component';
import { SignaturePadComponent } from './signature-pad/signature-pad.component';
import { MoneyPipe } from './money.pipe';
import { EntityLogoPipe } from './entity-logo.pipe';

/** Small shared pieces of the Stay+ SaaS layer (brand mark, logo, ads, ratings, money...). */
@NgModule({
  declarations: [PoweredByComponent, PageHeroComponent, PremiumGateComponent, AdSlotComponent, RatingStarsComponent, RateModalComponent, SignaturePadComponent, MoneyPipe, EntityLogoPipe],
  imports: [CommonModule, FormsModule, IonicModule, TranslateModule],
  exports: [PoweredByComponent, PageHeroComponent, PremiumGateComponent, AdSlotComponent, RatingStarsComponent, RateModalComponent, SignaturePadComponent, MoneyPipe, EntityLogoPipe]
})
export class SaasModule {}
