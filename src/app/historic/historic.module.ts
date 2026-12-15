import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { RouterModule, Routes } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { HistoricPage } from './historic.page';

const routes: Routes = [{ path: '', component: HistoricPage }];

import { SaasModule } from '../shared/saas/saas.module';

@NgModule({
  imports: [CommonModule, IonicModule, SaasModule, RouterModule.forChild(routes), TranslateModule],
  declarations: [HistoricPage]
})
export class HistoricPageModule {}