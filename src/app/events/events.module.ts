import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { EventsPageRoutingModule } from './events-routing.module';

import { EventsPage } from './events.page';
import { TranslateModule } from '@ngx-translate/core';

import { SaasModule } from '../shared/saas/saas.module';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule, SaasModule,
    EventsPageRoutingModule,TranslateModule
  ],
  declarations: [EventsPage]
})
export class EventsPageModule {}
