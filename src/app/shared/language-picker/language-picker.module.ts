import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';

import { LanguagePickerComponent } from './language-picker.component';

@NgModule({
  imports: [
    CommonModule,
    IonicModule,
    TranslateModule
  ],
  declarations: [LanguagePickerComponent],
  exports: [LanguagePickerComponent]
})
export class LanguagePickerModule {}