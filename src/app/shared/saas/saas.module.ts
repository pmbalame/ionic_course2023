import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';

import { PoweredByComponent } from './powered-by/powered-by.component';
import { AdSlotComponent } from './ad-slot/ad-slot.component';

/** Small shared pieces of the Stay+ SaaS layer (brand mark, ads, ratings...). */
@NgModule({
  declarations: [PoweredByComponent, AdSlotComponent],
  imports: [CommonModule, IonicModule, TranslateModule],
  exports: [PoweredByComponent, AdSlotComponent]
})
export class SaasModule {}
