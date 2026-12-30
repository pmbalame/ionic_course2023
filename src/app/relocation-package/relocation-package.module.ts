import { NgModule } from '@angular/core';
import { SaasModule } from '../shared/saas/saas.module';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';
import { ShareModule } from '../shared/shared.module';

import { RelocationPackagePageRoutingModule } from './relocation-package-routing.module';
import { RelocationPackagePage } from './relocation-package.page';

@NgModule({
  imports: [
    SaasModule,
    CommonModule,
    FormsModule,
    IonicModule,
    TranslateModule,
    ShareModule,
    RelocationPackagePageRoutingModule
  ],
  declarations: [RelocationPackagePage]
})
export class RelocationPackagePageModule {}