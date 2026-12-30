import { NgModule } from '@angular/core';
import { SaasModule } from '../shared/saas/saas.module';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';


import { AuthPageRoutingModule } from './auth-routing.module';
import { TranslateModule } from '@ngx-translate/core';

import { AuthPage } from './auth.page';
import { LanguagePickerModule } from '../shared/language-picker/language-picker.module';


@NgModule({
  imports: [
    SaasModule,
    CommonModule,
    FormsModule,
    IonicModule,
    TranslateModule,
    AuthPageRoutingModule,
    LanguagePickerModule
  ],
  declarations: [AuthPage]
})
export class AuthPageModule {}