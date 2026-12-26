import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { HostToolsPageRoutingModule } from './host-tools-routing.module';

import { HostToolsPage } from './host-tools.page';

import { TranslateModule } from '@ngx-translate/core';
import { SaasModule } from '../shared/saas/saas.module';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    TranslateModule,
    SaasModule,
    HostToolsPageRoutingModule
  ],
  declarations: [HostToolsPage]
})
export class HostToolsPageModule {}
