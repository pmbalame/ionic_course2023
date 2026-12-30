import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';

import { SaasModule } from '../shared/saas/saas.module';
import { MyListingsPage } from './my-listings.page';

@NgModule({
  imports: [CommonModule, FormsModule, IonicModule, TranslateModule, SaasModule, RouterModule.forChild([{ path: '', component: MyListingsPage }])],
  declarations: [MyListingsPage]
})
export class MyListingsPageModule {}
