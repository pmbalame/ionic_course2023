import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { LocalServicesPage } from './local-services.page';

const routes: Routes = [
  {
    path: '',
    component: LocalServicesPage
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class LocalServicesPageRoutingModule {}
