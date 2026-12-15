import { enableProdMode } from '@angular/core';
import { platformBrowserDynamic } from '@angular/platform-browser-dynamic';
import '@ionic/pwa-elements';
import { initializeApp } from 'firebase/app';
import { AppModule } from './app/app.module';
import { environment } from './environments/environment';

if (environment.production) {
  enableProdMode();
}

// Initializes the Firebase JS SDK. This must run before any Firebase Auth
// call â€” including the Google/Facebook/Twitter social sign-in wired into
// AuthService via @capacitor-firebase/authentication â€” or those calls fail
// with "No Firebase App '[DEFAULT]' has been created". Your existing
// REST-based email/password login (via HttpClient) doesn't need this, but
// it's harmless to have both running side by side.
const firebaseConfig = {
  apiKey: 'AIzaSyDkSCMjY14Tfku1haUwf_5ri9xYg9uCAZA',
  authDomain: 'ioniccourse2023.firebaseapp.com',
  databaseURL: 'https://ioniccourse2023-default-rtdb.firebaseio.com',
  projectId: 'ioniccourse2023',
  storageBucket: 'ioniccourse2023.appspot.com',
  messagingSenderId: '79264411761',
  appId: '1:79264411761:web:32ef4908bb359763d46bd0'
  // measurementId omitted â€” that's for Firebase Analytics, not used here.
};

const app = initializeApp(firebaseConfig);
// TEMPORARY DIAGNOSTIC LOG - remove once Google/Facebook/Twitter login is confirmed working.
console.log('[main.ts] Firebase app initialized:', app.name);

platformBrowserDynamic().bootstrapModule(AppModule)
  .catch(err => console.log(err));

