import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { RouterModule, Routes } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { HistoricPage } from './historic.page';

const routes: Routes = [{ path: '', component: HistoricPage }];

@NgModule({
  imports: [CommonModule, IonicModule, RouterModule.forChild(routes), TranslateModule],
  declarations: [HistoricPage]
})
export class HistoricPageModule {}