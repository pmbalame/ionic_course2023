import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { RouterModule, Routes } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';

import { SaasModule } from '../shared/saas/saas.module';
import { PlansPage } from './plans.page';

const routes: Routes = [{ path: '', component: PlansPage }];

@NgModule({
  imports: [CommonModule, IonicModule, TranslateModule, SaasModule, RouterModule.forChild(routes)],
  declarations: [PlansPage]
})
export class PlansPageModule {}
