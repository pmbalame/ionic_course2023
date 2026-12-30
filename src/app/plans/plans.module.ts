import { NgModule } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { RouterModule, Routes } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';

import { SaasModule } from '../shared/saas/saas.module';
import { PlansPage } from './plans.page';
import { RewardedAdComponent } from './rewarded-ad/rewarded-ad.component';

const routes: Routes = [{ path: '', component: PlansPage }];

@NgModule({
  imports: [CommonModule, FormsModule, IonicModule, TranslateModule, SaasModule, RouterModule.forChild(routes)],
  declarations: [PlansPage, RewardedAdComponent]
})
export class PlansPageModule {}
