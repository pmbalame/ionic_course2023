import { Router, UrlTree } from '@angular/router';

/**
 * Guest portal: anyone can browse without an account. When a guest does
 * something that needs one (book, pay, chat, open bookings...), send them to
 * the login page with the page they were on, so they come back to it.
 */
export function loginTree(router: Router, returnUrl = router.url): UrlTree {
  const back = returnUrl && !returnUrl.startsWith('/auth') ? returnUrl : undefined;
  return router.createUrlTree(['/auth'], back ? { queryParams: { returnUrl: back } } : {});
}

export function goToLogin(router: Router, returnUrl = router.url): Promise<boolean> {
  return router.navigateByUrl(loginTree(router, returnUrl));
}
