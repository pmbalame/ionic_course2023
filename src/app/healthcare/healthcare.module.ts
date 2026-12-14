import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { RouterModule, Routes } from '@angular/router';
import { HealthcarePage } from './healthcare.page';
import { TranslateModule } from '@ngx-translate/core';

const routes: Routes = [{ path: '', component: HealthcarePage }];

@NgModule({
  imports: [CommonModule, IonicModule, RouterModule.forChild(routes), TranslateModule],
  declarations: [HealthcarePage]
})
export class HealthcarePageModule {}
