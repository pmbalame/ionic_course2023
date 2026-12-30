/** Who makes Stay+: one place for the product and company names. */
export const PRODUCT_NAME = 'Stay+';
export const COMPANY_NAME = 'PM - Digital Solutions';
/** Production Firebase project (and its database: stayplus-afba1-default-rtdb). */
export const PRODUCTION_PROJECT = 'stayplus-afba1';

/**
 * The one public address of Stay+ (production). The Firebase addresses
 * (<project>.web.app / .firebaseapp.com) and www.<domain> send visitors here.
 * Connect it first: Firebase console -> Hosting -> Add custom domain
 * (docs/PRODUCAO-FIREBASE.md, "Domínio stayinplus.com"). Same value in functions/index.js.
 */
export const SITE_DOMAIN = 'stayinplus.com';
/**
 * true: send visitors to https://<SITE_DOMAIN> as soon as that domain serves this site
 * (the app checks it first, see src/main.ts), so it is safe to leave on before the
 * domain is connected. false: never redirect.
 */
export const REDIRECT_TO_SITE_DOMAIN = true;

/** Contact for privacy requests (privacy policy, account deletion without the app). */
export const PRIVACY_EMAIL = 'privacidade@stayinplus.com';
/** Version of the privacy policy shown at /privacy. */
export const PRIVACY_VERSION = '2026-12';

/**
 * Facebook and X (Twitter) sign-in buttons. Turn off (false) if those providers are not set
 * up in Firebase Authentication (each needs an app on its own developer site).
 */
export const SHOW_FACEBOOK_X_LOGIN = true;

/** Country code added to a phone number typed without one (Mozambique). */
export const DEFAULT_PHONE_PREFIX = '+258';
