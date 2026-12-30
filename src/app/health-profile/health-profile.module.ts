import { NgModule } from '@angular/core';
import { SaasModule } from '../shared/saas/saas.module';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { RouterModule, Routes } from '@angular/router';
import { HealthProfilePage } from './health-profile.page';
import { TranslateModule } from '@ngx-translate/core';

const routes: Routes = [
  { path: '', component: HealthProfilePage }
];

@NgModule({
  imports: [
    SaasModule,
    CommonModule,
    ReactiveFormsModule,
    IonicModule,
    RouterModule.forChild(routes),  TranslateModule
  ],
  declarations: [HealthProfilePage]
})
export class HealthProfilePageModule {}
