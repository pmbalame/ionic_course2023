import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { FormsModule } from '@angular/forms';
import { RouterModule, Routes } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { LocalServicesPage } from './local-services.page';

const routes: Routes = [{ path: '', component: LocalServicesPage }];

@NgModule({
  imports: [CommonModule, IonicModule, FormsModule, RouterModule.forChild(routes), TranslateModule],
  declarations: [LocalServicesPage]
})
export class LocalServicesPageModule {}