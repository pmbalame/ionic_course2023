import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { RouterModule, Routes } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';

import { SaasModule } from '../shared/saas/saas.module';
import { RafflesPage } from './raffles.page';

const routes: Routes = [{ path: '', component: RafflesPage }];

@NgModule({
  imports: [CommonModule, FormsModule, IonicModule, TranslateModule, SaasModule, RouterModule.forChild(routes)],
  declarations: [RafflesPage]
})
export class RafflesPageModule {}
