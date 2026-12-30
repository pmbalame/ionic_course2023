// PRODUCTION settings (Firebase project "stayplus-afba1").
// Written by scripts/setup-prod.js; see docs/PRODUCAO-FIREBASE.md.
// Used by "ng build --configuration production" (web site and the store apps).
export const environment = {
  production: true,
  googleMapsAPIKey: 'AIzaSyDVoS7GjmajjuDZdEpjen3446_zxeRrsmE',
  // Empty = the shared Stay+ app. Put an entity slug here to build a dedicated app.
  tenantSlug: '',
  firebase: {
    apiKey: 'AIzaSyCb-Or8dYlduH-gbaaLso9FkDpIdoPOxHw',
    authDomain: 'stayplus-afba1.firebaseapp.com',
    databaseURL: 'https://stayplus-afba1-default-rtdb.firebaseio.com',
    projectId: 'stayplus-afba1',
    storageBucket: 'stayplus-afba1.firebasestorage.app',
    messagingSenderId: '829250959595',
    appId: '1:829250959595:web:0f90c532e5ae230e9c66ae'
  },
  functionsRegion: 'us-central1',
  // Key for the sign-in REST calls: the same web API key of this project.
  firebaseAPIKey: 'AIzaSyCb-Or8dYlduH-gbaaLso9FkDpIdoPOxHw'
};
