// This file can be replaced during build by using the `fileReplacements` array.
// `ng build` replaces `environment.ts` with `environment.prod.ts`.
// The list of file replacements can be found in `angular.json`.

export const environment = {
  production: false,
  googleMapsAPIKey:'AIzaSyDkSCMjY14Tfku1haUwf_5ri9xYg9uCAZA',
  // White-label build for ONE entity: put its short name (slug) here; '' = whole Stay+ marketplace.
  tenantSlug: '',
  // Firebase project for this build. Test = ioniccourse2023.
  firebase: {
    apiKey: 'AIzaSyDkSCMjY14Tfku1haUwf_5ri9xYg9uCAZA',
    authDomain: 'ioniccourse2023.firebaseapp.com',
    databaseURL: 'https://ioniccourse2023-default-rtdb.firebaseio.com',
    projectId: 'ioniccourse2023',
    storageBucket: 'ioniccourse2023.appspot.com',
    messagingSenderId: '79264411761',
    appId: '1:79264411761:web:32ef4908bb359763d46bd0'
  },
  // Region of the Cloud Functions.
  functionsRegion: 'us-central1',
  // Key for the Auth REST calls (sign in, refresh token).
  firebaseAPIKey: 'AIzaSyD_CmAKJrA0jgwwXd1dnP-B7RCJeGxLWGs'
};

/*
 * For easier debugging in development mode, you can import the following file
 * to ignore zone related error stack frames such as `zone.run`, `zoneDelegate.invokeTask`.
 *
 * This import should be commented out in production mode because it will have a negative impact
 * on performance if an error is thrown.
 */
// import 'zone.js/plugins/zone-error';  // Included with Angular CLI.


