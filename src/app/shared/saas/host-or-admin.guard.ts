import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { combineLatest } from 'rxjs';
import { filter, map, switchMap, take } from 'rxjs/operators';

import { AuthService } from '../../auth/auth.service';
import { loginTree } from '../../auth/login-redirect';
import { AdminService } from '../admin/admin.service';
import { HostService } from '../host/host.service';

/** Reports: a host sees his own entity, an administrator any entity. */
export const hostOrAdminGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  const host = inject(HostService);
  const admin = inject(AdminService);
  const router = inject(Router);

  return auth.authReady$.pipe(
    filter(ready => ready),
    take(1),
    switchMap(() => combineLatest([auth.userIsAuthenticated, host.isHost$, admin.isCurrentUserAdmin$]).pipe(take(1))),
    map(([isAuth, isHost, isAdmin]) => {
      if (!isAuth) {
        return loginTree(router, state.url);
      }
      return isHost || isAdmin ? true : router.createUrlTree(['/places/tabs/discover']);
    })
  );
};
