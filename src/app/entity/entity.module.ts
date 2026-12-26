import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { RouterModule, Routes } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';

import { SaasModule } from '../shared/saas/saas.module';
import { EntityPage } from './entity.page';
import { IntegrationsComponent } from './integrations/integrations.component';

const routes: Routes = [{ path: '', component: EntityPage }];

@NgModule({
  imports: [CommonModule, FormsModule, IonicModule, TranslateModule, SaasModule, RouterModule.forChild(routes)],
  declarations: [EntityPage, IntegrationsComponent]
})
export class EntityPageModule {}
