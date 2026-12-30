import { NgModule } from '@angular/core';
import { SaasModule } from '../shared/saas/saas.module';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';

import { ProfilePageRoutingModule } from './profile-routing.module';
import { CountryPickerModule } from '../shared/country-picker/country-picker.module';

import { ProfilePage } from './profile.page';

@NgModule({
  imports: [
    SaasModule,
    CommonModule,
    FormsModule,
    IonicModule,
    TranslateModule,
    CountryPickerModule,
    ProfilePageRoutingModule
  ],
  declarations: [ProfilePage]
})
export class ProfilePageModule {}