import { environment } from '../../environments/environment';

/** Firebase web config of this build (test or production, see src/environments). */
export const FIREBASE_CONFIG = environment.firebase;

/** Realtime Database address, e.g. https://<project>-default-rtdb.firebaseio.com */
export const RTDB_BASE = environment.firebase.databaseURL.replace(/\/$/, '');

/** Same, without https:// (used to recognise database requests). */
export const RTDB_HOST = RTDB_BASE.replace(/^https?:\/\//, '');

/** Cloud Functions address, e.g. https://us-central1-<project>.cloudfunctions.net */
export const FUNCTIONS_BASE = `https://${environment.functionsRegion}-${environment.firebase.projectId}.cloudfunctions.net`;
