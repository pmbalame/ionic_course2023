import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { RouterModule, Routes } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';

import { AdminEntitiesPage } from './admin-entities.page';
import { AdminPremiumPage } from './admin-premium.page';
import { AdminAdsPage } from './admin-ads.page';
import { AdminGovernancePage } from './admin-governance.page';

const routes: Routes = [
  { path: 'entities', component: AdminEntitiesPage },
  { path: 'premium', component: AdminPremiumPage },
  { path: 'ads', component: AdminAdsPage },
  { path: 'governance', component: AdminGovernancePage }
];

@NgModule({
  imports: [CommonModule, FormsModule, IonicModule, TranslateModule, RouterModule.forChild(routes)],
  declarations: [AdminEntitiesPage, AdminPremiumPage, AdminAdsPage, AdminGovernancePage]
})
export class AdminSaasModule {}
