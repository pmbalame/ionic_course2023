import { Injectable, NgZone, OnDestroy } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { distinctUntilChanged } from 'rxjs/operators';

/**
 * Knows whether the app can reach the server.
 *
 * navigator.onLine alone is not enough: a phone can be "connected" to Wi-Fi or
 * to the mobile network without any data getting through. So a request that
 * fails with a network error marks the server as unreachable until the next
 * request succeeds (or the device reports a new connection).
 */
@Injectable({ providedIn: 'root' })
export class NetworkStatusService implements OnDestroy {
  private deviceOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  private serverReachable = true;
  private _online = new BehaviorSubject<boolean>(this.deviceOnline);

  private onOnline = () => this.zone.run(() => {
    this.deviceOnline = true;
    this.serverReachable = true; // give the network a new chance
    this.emit();
  });

  private onOffline = () => this.zone.run(() => {
    this.deviceOnline = false;
    this.emit();
  });

  constructor(private zone: NgZone) {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.onOnline);
      window.addEventListener('offline', this.onOffline);
    }
  }

  /** Emits true when the server can (probably) be reached. */
  get online$(): Observable<boolean> {
    return this._online.asObservable().pipe(distinctUntilChanged());
  }

  get isOnline(): boolean {
    return this._online.value;
  }

  /** True when the device itself says it has a connection. */
  get deviceSaysOnline(): boolean {
    return this.deviceOnline;
  }

  /** A request reached the server. */
  markReachable() {
    if (!this.serverReachable) {
      this.serverReachable = true;
      this.emit();
    }
  }

  /** A request failed with a network error (status 0 or timeout). */
  markUnreachable() {
    if (this.serverReachable) {
      this.serverReachable = false;
      this.emit();
    }
  }

  private emit() {
    this._online.next(this.deviceOnline && this.serverReachable);
  }

  ngOnDestroy() {
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.onOnline);
      window.removeEventListener('offline', this.onOffline);
    }
  }
}
