import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';

interface AdminNavItem {
  label: string;
  icon: string;
  route: string;
}

/**
 * Shared shell for every /admin/* page: one header, one side nav,
 * consistent Stay+ branding. Child admin pages (dashboard, listings,
 * users) render inside <router-outlet> and should NOT declare their
 * own <ion-header> anymore — this component owns it.
 *
 * Wire it up in admin-routing.module.ts as the parent route:
 *
 *   const routes: Routes = [
 *     {
 *       path: '',
 *       component: AdminLayoutComponent,
 *       canActivate: [adminGuard],
 *       children: [
 *         { path: 'dashboard', loadChildren: () => import('./dashboard/dashboard.module')... },
 *         { path: 'listings',  loadChildren: () => import('./listings/listings.module')... },
 *         { path: 'users',     loadChildren: () => import('./users/users.module')... },
 *         { path: '', redirectTo: 'dashboard', pathMatch: 'full' }
 *       ]
 *     }
 *   ];
 */
@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [CommonModule, RouterModule, IonicModule],
  templateUrl: './admin-layout.component.html',
  styleUrls: ['./admin-layout.component.scss']
})
export class AdminLayoutComponent {
  navItems: AdminNavItem[] = [
    { label: 'Dashboard', icon: 'grid-outline', route: '/admin/dashboard' },
    { label: 'Listings', icon: 'home-outline', route: '/admin/listings' },
    { label: 'Users', icon: 'people-outline', route: '/admin/users' }
  ];
}
