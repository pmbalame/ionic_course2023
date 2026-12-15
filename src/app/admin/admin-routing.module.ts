import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

import { AdminPage } from './admin.page';

const routes: Routes = [
  {
    path: '',
    component: AdminPage,
    children: [
      {
        path: 'overview',
        loadChildren: () =>
          import('./overview/overview.module').then(
            m => m.OverviewPageModule
          )
      },
      {
        path: 'dashboard',
        loadChildren: () =>
          import('./dashboard/dashboard.module').then(
            m => m.DashboardPageModule
          )
      },
      {
        path: 'users',
        loadChildren: () =>
          import('./users/users.module').then(
            m => m.UsersPageModule
          )
      },
      {
        path: 'listings',
        loadChildren: () =>
          import('./listings/listings.module').then(
            m => m.ListingsPageModule
          )
      },
      {
        // Stay+ SaaS: entities and plans, premium requests, adverts
        path: 'saas',
        loadChildren: () => import('./saas/admin-saas.module').then(m => m.AdminSaasModule)
      },
      {
        path: '',
        redirectTo: 'dashboard',
        pathMatch: 'full'
      }
    ]
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class AdminPageRoutingModule {}