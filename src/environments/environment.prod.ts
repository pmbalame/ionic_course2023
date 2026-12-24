export const environment = {
  production: true,
  googleMapsAPIKey:'AIzaSyDVoS7GjmajjuDZdEpjen3446_zxeRrsmE',
  // White-label build for ONE entity: put its short name (slug) here; '' = whole Stay+ marketplace.
  tenantSlug: '',
  // Firebase project for this build. PRODUCTION project ID: "stayplus" (database: stayplus-default-rtdb).
  // Paste here its config (Firebase console > Project settings > Your apps > Web app).
  // Until then it uses the test project (ioniccourse2023).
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
