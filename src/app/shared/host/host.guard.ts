import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { filter, map, switchMap, take } from 'rxjs/operators';

import { AuthService } from '../../auth/auth.service';
import { HostService } from './host.service';
import { loginTree } from '../../auth/login-redirect';

/**
 * "My offers", "New offer" and "Edit offer" are for hosts only.
 * Not logged in -> login page. Guest -> Discover, with the option to become a host.
 */
export const hostGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  const host = inject(HostService);
  const router = inject(Router);

  return auth.authReady$.pipe(
    filter(ready => ready),
    take(1),
    switchMap(() => auth.userIsAuthenticated),
    take(1),
    switchMap(isAuth =>
      host.isHost$.pipe(
        take(1),
        map(isHost => {
          if (!isAuth) {
            return loginTree(router, state.url);
          }
          if (!isHost) {
            host.askToBecomeHost();
            return router.createUrlTree(['/places/tabs/discover']);
          }
          return true;
        })
      )
    )
  );
};
