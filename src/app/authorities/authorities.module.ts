import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { RouterModule, Routes } from '@angular/router';
import { AuthoritiesPage } from './authorities.page';
import { TranslateModule } from '@ngx-translate/core';

const routes: Routes = [{ path: '', component: AuthoritiesPage }];

@NgModule({
  imports: [CommonModule, IonicModule, RouterModule.forChild(routes), TranslateModule],
  declarations: [AuthoritiesPage]
})
export class AuthoritiesPageModule {}
