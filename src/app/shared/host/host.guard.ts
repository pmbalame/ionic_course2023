import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { filter, map, switchMap, take } from 'rxjs/operators';

import { AuthService } from '../../auth/auth.service';
import { HostService } from './host.service';

/**
 * "My offers", "New offer" and "Edit offer" are for hosts only.
 * Not logged in -> login page. Guest -> Discover, with the option to become a host.
 */
export const hostGuard: CanActivateFn = () => {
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
            return router.createUrlTree(['/auth']);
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
