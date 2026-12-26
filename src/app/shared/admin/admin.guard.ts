import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { combineLatest } from 'rxjs';
import { filter, take, switchMap, map } from 'rxjs/operators';
import { AdminService } from './admin.service';
import { AuthService } from '../../auth/auth.service';
import { loginTree } from '../../auth/login-redirect';

/** Admin pages: signed out -> login page; signed in but not admin -> discover. */
export const adminGuard: CanActivateFn = (route, state) => {
  const adminService = inject(AdminService);
  const authService = inject(AuthService);
  const router = inject(Router);

  return authService.authReady$.pipe(
    filter(ready => ready),
    take(1),
    switchMap(() => combineLatest([authService.userIsAuthenticated, adminService.isCurrentUserAdmin$]).pipe(take(1))),
    map(([isAuth, isAdmin]) => {
      if (!isAuth) {
        return loginTree(router, state.url);
      }
      return isAdmin ? true : router.createUrlTree(['/places/tabs/discover']);
    })
  );
};
