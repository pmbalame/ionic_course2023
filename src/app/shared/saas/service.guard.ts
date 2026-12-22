import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, Router } from '@angular/router';

import { BrandingService } from './branding.service';
import { ServiceId } from './entity.model';

/** Blocks a page whose service the current entity switched off. Route: data: { service: 'jobs' } */
export const serviceGuard: CanActivateFn = async (route: ActivatedRouteSnapshot) => {
  const branding = inject(BrandingService);
  const router = inject(Router);
  await branding.ready;
  const id = route.data['service'] as ServiceId | undefined;
  return !id || branding.serviceOn(id) ? true : router.parseUrl('/places/tabs/discover');
};
