import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { PlatformService } from './platform.service';

/**
 * Route guard for web-only sections (Admin dashboard, Host tools,
 * Reports/analytics, Customer support). Blocks navigation if the app is
 * running as a native Android/iOS build, redirecting back to the
 * discover page instead.
 *
 * This is the real enforcement — WebOnlyDirective only hides UI entry
 * points (menu items, buttons), it doesn't stop someone from navigating
 * straight to a web-only route via a direct URL or deep link. Always
 * pair the two: directive to hide the link, guard to block the route.
 *
 * Usage in a routing module:
 *   {
 *     path: 'admin',
 *     canActivate: [webOnlyGuard],
 *     loadChildren: () => import('./admin/admin.module').then(m => m.AdminPageModule)
 *   }
 */
export const webOnlyGuard: CanActivateFn = (route, state) => {
  const platformService = inject(PlatformService);
  const router = inject(Router);

  if (platformService.isWeb) {
    return true;
  }
  return router.createUrlTree(['/places/tabs/discover']);
};