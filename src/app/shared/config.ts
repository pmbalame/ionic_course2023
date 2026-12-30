import { Capacitor } from '@capacitor/core';
import { environment } from '../../environments/environment';
import { SITE_DOMAIN } from './brand';

/** Firebase web config of this build (test or production, see src/environments). */
export const FIREBASE_CONFIG = environment.firebase;

/** Realtime Database address, e.g. https://<project>-default-rtdb.firebaseio.com */
export const RTDB_BASE = environment.firebase.databaseURL.replace(/\/$/, '');

/** Same, without https:// (used to recognise database requests). */
export const RTDB_HOST = RTDB_BASE.replace(/^https?:\/\//, '');

/** Cloud Functions address, e.g. https://us-central1-<project>.cloudfunctions.net */
export const FUNCTIONS_BASE = `https://${environment.functionsRegion}-${environment.firebase.projectId}.cloudfunctions.net`;

/** Public address of Stay+: https://stayinplus.com in production, this machine when testing. */
export const SITE_URL = environment.production ? `https://${SITE_DOMAIN}` : window.location.origin;

/** Start of links the app makes: the site being used on the web (it can be an entity's own
 *  domain), Stay+'s address in the Android/iOS apps (whose own origin is localhost). */
export const LINK_ORIGIN = Capacitor.isNativePlatform() ? SITE_URL : window.location.origin;
