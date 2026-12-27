/** Who makes Stay+: one place for the product and company names. */
export const PRODUCT_NAME = 'Stay+';
export const COMPANY_NAME = 'PM - Digital Solutions';
/** Production Firebase project (and its database: stayplus-afba1-default-rtdb). */
export const PRODUCTION_PROJECT = 'stayplus-afba1';

/**
 * The one public address of Stay+ (production). The Firebase addresses
 * (<project>.web.app / .firebaseapp.com) and www.<domain> send visitors here.
 * Connect it first: Firebase console -> Hosting -> Add custom domain
 * (docs/PRODUCAO-FIREBASE.md, "Domínio stayplus.com"). Same value in functions/index.js.
 */
export const SITE_DOMAIN = 'stayplus.com';
/**
 * Turn on (true) only when https://stayplus.com already opens the site with a
 * valid certificate. Until then the Firebase addresses keep working.
 */
export const REDIRECT_TO_SITE_DOMAIN = false;
