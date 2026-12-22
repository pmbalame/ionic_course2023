import { enableProdMode } from '@angular/core';
import { platformBrowserDynamic } from '@angular/platform-browser-dynamic';
import '@ionic/pwa-elements';
import { initializeApp } from 'firebase/app';
import { AppModule } from './app/app.module';
import { environment } from './environments/environment';
import { FIREBASE_CONFIG } from './app/shared/config';

if (environment.production) {
  enableProdMode();
}

// Start Firebase before Angular (needed by Google/Facebook/Twitter sign-in).
initializeApp(FIREBASE_CONFIG);

platformBrowserDynamic().bootstrapModule(AppModule)
  .catch(err => console.error(err));
