import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { RelocationPackagePage } from './relocation-package.page';

const routes: Routes = [
  {
    path: '',
    component: RelocationPackagePage
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class RelocationPackagePageRoutingModule {}
