import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';

import { SaasModule } from '../shared/saas/saas.module';
import { ReportsPageRoutingModule } from './reports-routing.module';
import { ReportsPage } from './reports.page';

@NgModule({
  imports: [CommonModule, FormsModule, IonicModule, TranslateModule, SaasModule, ReportsPageRoutingModule],
  declarations: [ReportsPage]
})
export class ReportsPageModule {}
