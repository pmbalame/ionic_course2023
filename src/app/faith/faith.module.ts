import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { RouterModule, Routes } from '@angular/router';
import { FaithPage } from './faith.page';
import { TranslateModule } from '@ngx-translate/core';

const routes: Routes = [{ path: '', component: FaithPage }];

@NgModule({
  imports: [CommonModule, IonicModule, RouterModule.forChild(routes), TranslateModule],
  declarations: [FaithPage]
})
export class FaithPageModule {}
