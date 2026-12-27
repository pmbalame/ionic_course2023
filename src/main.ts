import { enableProdMode } from '@angular/core';
import { platformBrowserDynamic } from '@angular/platform-browser-dynamic';
import '@ionic/pwa-elements';
import { initializeApp } from 'firebase/app';
import { Capacitor } from '@capacitor/core';
import { AppModule } from './app/app.module';
import { environment } from './environments/environment';
import { FIREBASE_CONFIG } from './app/shared/config';
import { REDIRECT_TO_SITE_DOMAIN, SITE_DOMAIN } from './app/shared/brand';

if (environment.production) {
  enableProdMode();
}

// Stay+ runs only on https://stayplus.com: the Firebase addresses and www. send visitors there,
// keeping the page they asked for. (Sign-in pages under /__/auth are Firebase's and not affected.)
const host = window.location.hostname;
const projectId = environment.firebase.projectId;
const goToSite = environment.production && REDIRECT_TO_SITE_DOMAIN && !Capacitor.isNativePlatform()
  && [`${projectId}.web.app`, `${projectId}.firebaseapp.com`, `www.${SITE_DOMAIN}`].includes(host);

if (goToSite) {
  const { pathname, search, hash } = window.location;
  window.location.replace(`https://${SITE_DOMAIN}${pathname}${search}${hash}`);
} else {
  // Start Firebase before Angular (needed by Google/Facebook/Twitter sign-in).
  initializeApp(FIREBASE_CONFIG);

  platformBrowserDynamic().bootstrapModule(AppModule)
    .catch(err => console.error(err));
}

// Web only (not the Android/iOS apps): the service worker lets the site open without internet.
if (environment.production && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(e => console.warn('[SW]', e)));
}
