import { LOCALE_ID, NgModule } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localePtMz from '@angular/common/locales/pt-MZ';
import { BrowserModule } from '@angular/platform-browser';
import { RouteReuseStrategy } from '@angular/router';
import { HttpClientModule, HttpClient, HTTP_INTERCEPTORS } from '@angular/common/http';
import { IonicModule, IonicRouteStrategy } from '@ionic/angular';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { TranslateHttpLoader } from '@ngx-translate/http-loader';
import { AppComponent } from './app.component';
import { SaasModule } from './shared/saas/saas.module';
import { AppRoutingModule } from './app-routing.module';
import { OfflineInterceptor } from './shared/offline/offline.interceptor';
import { OfflineIndicatorComponent } from './shared/offline/offline-indicator/offline-indicator.component';


// Numbers and dates formatted as in Mozambique (45 000,50 · 14/12/2026).
registerLocaleData(localePtMz);

export function HttpLoaderFactory(http: HttpClient) {
  return new TranslateHttpLoader(http, './assets/i18n/', '.json');
}

@NgModule({
  declarations: [AppComponent, OfflineIndicatorComponent],
  imports: [
    BrowserModule,
    HttpClientModule,
    IonicModule.forRoot({
      innerHTMLTemplatesEnabled: true
    }),
    AppRoutingModule,
    SaasModule,
    TranslateModule.forRoot({
      loader: {
        provide: TranslateLoader,
        useFactory: HttpLoaderFactory,
        deps: [HttpClient]
      },
      defaultLanguage: 'pt'
    })
  ],
  providers: [
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    { provide: LOCALE_ID, useValue: 'pt-MZ' },
    // Offline mode: Realtime Database answers are saved on the device and
    // changes made without network are queued (see shared/offline).
    { provide: HTTP_INTERCEPTORS, useClass: OfflineInterceptor, multi: true }
  ],
  bootstrap: [AppComponent],
})
export class AppModule {}
