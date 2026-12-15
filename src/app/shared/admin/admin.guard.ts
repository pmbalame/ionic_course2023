import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { filter, take, switchMap, map } from 'rxjs/operators';
import { AdminService } from './admin.service';
import { AuthService } from '../../auth/auth.service';

export const adminGuard: CanActivateFn = (route, state) => {
  const adminService = inject(AdminService);
  const authService = inject(AuthService);
  const router = inject(Router);

  return authService.authReady$.pipe(
  filter(ready => ready),
  take(1),
  switchMap(() => adminService.isCurrentUserAdmin$),
  take(1),
  map(isAdmin => {
    console.log('[adminGuard] isAdmin resolved as:', isAdmin);
    return isAdmin ? true : router.createUrlTree(['/places/tabs/discover']);
  })
);
};