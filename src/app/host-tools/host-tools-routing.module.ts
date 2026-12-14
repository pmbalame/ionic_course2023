import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { HostToolsPage } from './host-tools.page';

const routes: Routes = [
  {
    path: '',
    component: HostToolsPage
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class HostToolsPageRoutingModule {}
