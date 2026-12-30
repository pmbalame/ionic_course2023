import { NgModule } from '@angular/core';
import { PreloadAllModules, RouterModule, Routes } from '@angular/router';
import { AuthGuard } from './auth/auth.guard';
import { webOnlyGuard } from './shared/platform/web-only.guard';
import { adminGuard } from './shared/admin/admin.guard';
import { hostGuard } from './shared/host/host.guard';
import { hostOrAdminGuard } from './shared/saas/host-or-admin.guard';
import { serviceGuard } from './shared/saas/service.guard';

const routes: Routes = [

  { path: '', redirectTo: 'places', pathMatch: 'full' },
  { path: 'auth', loadChildren: () => import('./auth/auth.module').then(m => m.AuthPageModule) },
  {
    path: 'places',
    loadChildren: () => import('./places/places.module').then( m => m.PlacesPageModule),
  },
  {
    path: 'bookings',
    loadChildren: () => import('./bookings/bookings.module').then( m => m.BookingsPageModule),
    canLoad: [AuthGuard]
  },
  {
    path: 'profile',
    loadChildren: () => import('./profile/profile.module').then( m => m.ProfilePageModule),
    canLoad: [AuthGuard]
  },
  // ---- Stay+ SaaS ----
  {
    path: 'entity',
    loadChildren: () => import('./entity/entity.module').then(m => m.EntityPageModule),
    canLoad: [AuthGuard],
    canActivate: [hostGuard]
  },
  {
    path: 'chats',
    loadChildren: () => import('./chat/chat.module').then(m => m.ChatPageModule),
    canLoad: [AuthGuard],
    canActivate: [serviceGuard],
    data: { service: 'chat' }
  },
  {
    path: 'raffles',
    loadChildren: () => import('./raffles/raffles.module').then(m => m.RafflesPageModule),
    canLoad: [AuthGuard],
    canActivate: [serviceGuard],
    data: { service: 'raffles' }
  },
  { path: 'terms', loadChildren: () => import('./terms/terms.page').then(m => m.TermsPageModule) },
  { path: 'privacy', loadChildren: () => import('./terms/privacy.page').then(m => m.PrivacyPageModule) },
  { path: 'plans', loadChildren: () => import('./plans/plans.module').then(m => m.PlansPageModule) },
  {
    path: 'meal-plan',
    loadChildren: () => import('./meal-plan/meal-plan.module').then( m => m.MealPlanPageModule),
    canActivate: [serviceGuard],
    data: { service: 'meals' }
  },
  {
    path: 'events',
    loadChildren: () => import('./events/events.module').then( m => m.EventsPageModule),
    canActivate: [serviceGuard],
    data: { service: 'events' }
  },

  { path: 'health-profile', loadChildren: () => import('./health-profile/health-profile.module').then(m => m.HealthProfilePageModule) },
  { path: 'meal-plan/:bookingId', loadChildren: () => import('./meal-plan/meal-plan.module').then(m => m.MealPlanPageModule), canActivate: [serviceGuard], data: { service: 'meals' } },
  { path: 'healthcare', loadChildren: () => import('./healthcare/healthcare.module').then(m => m.HealthcarePageModule), canActivate: [serviceGuard], data: { service: 'healthcare' } },
  { path: 'authorities', loadChildren: () => import('./authorities/authorities.module').then(m => m.AuthoritiesPageModule), canActivate: [serviceGuard], data: { service: 'authorities' } },
  { path: 'jobs', loadChildren: () => import('./jobs/jobs.module').then(m => m.JobsPageModule), canActivate: [serviceGuard], data: { service: 'jobs' } },
  { path: 'education', loadChildren: () => import('./education/education.module').then(m => m.EducationPageModule), canActivate: [serviceGuard], data: { service: 'education' } },
  { path: 'faith', loadChildren: () => import('./faith/faith.module').then(m => m.FaithPageModule), canActivate: [serviceGuard], data: { service: 'faith' } },
  { path: 'historic', loadChildren: () => import('./historic/historic.module').then(m => m.HistoricPageModule), canActivate: [serviceGuard], data: { service: 'historic' } },
  {
    path: 'relocation-package',
    loadChildren: () => import('./relocation-package/relocation-package.module').then( m => m.RelocationPackagePageModule)
  },
  {
    path: 'local-services',
    loadChildren: () => import('./local-services/local-services.module').then( m => m.LocalServicesPageModule),
    canActivate: [serviceGuard],
    data: { service: 'localServices' }
  },

  // ---------------------------------------------------------------------
  // WEB-ONLY SECTIONS
  // WebOnlyGuard blocks these entirely on native Android/iOS builds
  // (redirects to /places/tabs/discover instead). AdminGuard additionally
  // requires the admin role (see shared/admin/admin.guard.ts) — applied
  // to Admin dashboard and Reports, since those expose all-user/all-listing
  // data. Host tools and Support are web-only but not admin-only (any
  // logged-in host/user can reach them, once you add the matching UI-level
  // check for profileType === 'host' where relevant).
  // ---------------------------------------------------------------------
  {
    path: 'admin',
    loadChildren: () => import('./admin/admin.module').then( m => m.AdminPageModule),
    canActivate: [webOnlyGuard, adminGuard]
  },
  {
    // what organizers, employers, providers, health units, schools... publish
    path: 'my-listings',
    loadChildren: () => import('./my-listings/my-listings.module').then(m => m.MyListingsPageModule),
    canLoad: [AuthGuard]
  },
  {
    path: 'host-tools',
    loadChildren: () => import('./host-tools/host-tools.module').then( m => m.HostToolsPageModule),
    canActivate: [webOnlyGuard, hostGuard],
    canLoad: [AuthGuard]
  },
  {
    path: 'reports',
    loadChildren: () => import('./reports/reports.module').then( m => m.ReportsPageModule),
    canActivate: [webOnlyGuard, hostOrAdminGuard]
  },
  {
    path: 'support',
    loadChildren: () => import('./support/support.module').then( m => m.SupportPageModule),
    canActivate: [webOnlyGuard],
    canLoad: [AuthGuard]
  },
  {
    path: 'contact',
    loadChildren: () => import('./contact/contact.module').then( m => m.ContactPageModule)
  },



];

@NgModule({
  imports: [
    RouterModule.forRoot(routes, { preloadingStrategy: PreloadAllModules })
  ],
  exports: [RouterModule]
})
export class AppRoutingModule { }