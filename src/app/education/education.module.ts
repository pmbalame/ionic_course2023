import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { RouterModule, Routes } from '@angular/router';
import { EducationPage } from './education.page';
import { TranslateModule } from '@ngx-translate/core';

const routes: Routes = [{ path: '', component: EducationPage }];

@NgModule({
  imports: [CommonModule, IonicModule, RouterModule.forChild(routes), TranslateModule],
  declarations: [EducationPage]
})
export class EducationPageModule {}
