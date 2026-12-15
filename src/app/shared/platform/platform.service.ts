import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';

/**
 * Central place to check whether the app is running as a native
 * Capacitor app (Android/iOS build) or in a browser (web — including
 * mobile browsers like phone Chrome/Safari, which still count as "web").
 *
 * Some functionality is web-only: Admin dashboard, Host tools, Reports/
 * analytics, and Customer support. These work in ANY browser but are
 * hidden/blocked in the native app build. Use this service (and the
 * matching WebOnlyDirective / WebOnlyGuard) to gate that functionality
 * consistently everywhere, rather than checking Capacitor.isNativePlatform()
 * ad-hoc in different components.
 */
@Injectable({
  providedIn: 'root'
})
export class PlatformService {
  /**
   * True if running as a native Android/iOS app (via Capacitor).
   * False for any browser, including mobile browsers.
   */
  get isNative(): boolean {
    return Capacitor.isNativePlatform();
  }

  /**
   * True for any browser (desktop or mobile), false for the native app.
   * This is the one to check for "web-only" features.
   */
  get isWeb(): boolean {
    return !this.isNative;
  }
}