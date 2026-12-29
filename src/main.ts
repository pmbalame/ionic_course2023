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

// Stay+ runs only on https://stayinplus.com. The Firebase addresses and www. send visitors there,
// keeping the page they asked for, but ONLY once stayinplus.com really serves this site: the app
// first reads https://stayinplus.com/stayplus-site.json (a marker only this site publishes).
// Until the domain is connected nothing happens, so the Firebase addresses keep working.
// (Sign-in pages under /__/auth are Firebase's own and never redirected.)
const SITE_OK_KEY = 'stayplus-site-verified';
const RECHECK_MS = 7 * 24 * 3600 * 1000;
const host = window.location.hostname;
const projectId = environment.firebase.projectId;
const mayMove = environment.production && REDIRECT_TO_SITE_DOMAIN && !Capacitor.isNativePlatform()
  && [`${projectId}.web.app`, `${projectId}.firebaseapp.com`, `www.${SITE_DOMAIN}`].includes(host);

function moveToSite(): void {
  const { pathname, search, hash } = window.location;
  window.location.replace(`https://${SITE_DOMAIN}${pathname}${search}${hash}`);
}

/** True when https://<SITE_DOMAIN> answers with this site's marker. */
async function siteIsLive(): Promise<boolean> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 4000);
  try {
    const r = await fetch(`https://${SITE_DOMAIN}/stayplus-site.json`, { cache: 'no-store', signal: stop.signal });
    return r.ok && (await r.json())?.app === 'stayplus';
  } catch {
    return false; // not connected yet, no certificate, offline...
  } finally {
    clearTimeout(timer);
  }
}

const verifiedAt = Number(localStorage.getItem(SITE_OK_KEY) || 0);
if (mayMove && Date.now() - verifiedAt < RECHECK_MS) {
  moveToSite(); // checked recently: go straight away
} else {
  // Start Firebase before Angular (needed by Google/Facebook/Twitter sign-in).
  initializeApp(FIREBASE_CONFIG);

  platformBrowserDynamic().bootstrapModule(AppModule)
    .catch(err => console.error(err));

  if (mayMove) {
    siteIsLive().then(live => {
      if (live) {
        localStorage.setItem(SITE_OK_KEY, String(Date.now()));
        moveToSite();
      }
    });
  }
}

// Web only (not the Android/iOS apps): the service worker lets the site open without internet.
if (environment.production && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(e => console.warn('[SW]', e)));
}
