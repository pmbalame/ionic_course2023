import { Injectable, NgZone, OnDestroy } from '@angular/core';
import { HttpBackend, HttpClient, HttpErrorResponse } from '@angular/common/http';
import { App } from '@capacitor/app';
import { BehaviorSubject, combineLatest, firstValueFrom, interval, merge, Observable, Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged, filter, map, take, timeout } from 'rxjs/operators';

import { AuthService } from '../../auth/auth.service';
import { NetworkStatusService } from './network-status.service';
import { OfflineDataService } from './offline-data.service';
import { buildUrl, PendingOp } from './rtdb-utils';

/** Retry the outbox this often while changes are waiting. */
const RETRY_EVERY_MS = 30000;
/** Give up on a change the server keeps refusing after this many tries. */
const MAX_ATTEMPTS = 6;
const SEND_TIMEOUT_MS = 20000;

export interface SyncState {
  online: boolean;
  syncing: boolean;
  pending: number;
  failed: number;
}

/**
 * Sends the changes saved on the device (the outbox) to the server, in the
 * order they were made, as soon as there is network:
 *   - when the connection comes back
 *   - when the app comes back to the foreground
 *   - when the user logs in or the session token is renewed
 *   - every 30 seconds while something is waiting
 *
 * Each change is sent with the CURRENT session token (the one saved with the
 * change may have expired) and only for the user who made it.
 *
 * Conflicts: the last change sent wins (the Realtime Database rule), which is the
 * expected behaviour for this app (each user edits their own bookings/profile).
 * A change the server refuses (e.g. permission denied) is set aside as "failed"
 * and shown to the user, who can try again or discard it.
 */
/** A short text for the error, e.g. "Permission denied". */
function errorText(err: unknown, status: number): string {
  if (err instanceof HttpErrorResponse) {
    const body = err.error as { error?: string; message?: string } | null;
    return (body && (body.error || body.message)) || err.message || `HTTP ${status}`;
  }
  return err instanceof Error ? err.message : `HTTP ${status}`;
}

@Injectable({ providedIn: 'root' })
export class SyncService implements OnDestroy {
  /** Talks to the server directly, without going through the offline interceptor. */
  private raw: HttpClient;
  private running: Promise<void> | null = null;
  private started = false;
  private subs = new Subscription();
  private _syncing = new BehaviorSubject<boolean>(false);
  private _synced = new Subject<number>();
  private currentUid: string | null = null;
  private currentToken: string | null = null;

  constructor(
    backend: HttpBackend,
    private auth: AuthService,
    private data: OfflineDataService,
    private network: NetworkStatusService,
    private zone: NgZone
  ) {
    this.raw = new HttpClient(backend);
  }

  /** Emits how many changes were just sent to the server. */
  get synced$(): Observable<number> {
    return this._synced.asObservable();
  }

  /** Everything the offline indicator needs, for the current user. */
  get state$(): Observable<SyncState> {
    return combineLatest([this.network.online$, this._syncing, this.data.ops$, this.auth.userId]).pipe(
      map(([online, syncing, ops, uid]) => {
        const mine = ops.filter(o => o.uid === (uid || 'anon'));
        return {
          online,
          syncing,
          pending: mine.filter(o => o.status === 'pending').length,
          failed: mine.filter(o => o.status === 'failed').length
        };
      })
    );
  }

  /** Call once at app start (AppComponent). */
  start() {
    if (this.started) {
      return;
    }
    this.started = true;

    this.subs.add(
      combineLatest([this.auth.userId, this.auth.token]).subscribe(([uid, token]) => {
        this.currentUid = uid;
        this.currentToken = token;
      })
    );

    const triggers$ = merge(
      this.network.online$.pipe(filter(online => online)),
      this.data.kick$,
      // a new user or a renewed token: maybe the outbox can be sent now
      this.auth.token.pipe(distinctUntilChanged(), filter(t => !!t)),
      interval(RETRY_EVERY_MS).pipe(filter(() => this.data.ops.some(o => o.status === 'pending')))
    );

    this.subs.add(triggers$.pipe(debounceTime(500)).subscribe(() => this.flush()));

    App.addListener('resume', () => this.zone.run(() => this.flush())).catch(() => {
      /* not available on this platform: the browser "online" event is enough */
    });

    this.data.ready.then(() => this.flush());
  }

  /** Sends what is waiting. Resolves when done (or when it has to stop). */
  flush(): Promise<void> {
    if (!this.running) {
      this.running = this.doFlush().finally(() => {
        this.running = null;
        this._syncing.next(false);
      });
    }
    return this.running;
  }

  /** Sends what is waiting and tells whether everything of this user reached the server. */
  async flushAndCheck(): Promise<boolean> {
    await this.flush();
    return this.data.pendingFor(this.currentUid).length === 0;
  }

  private async doFlush() {
    await this.data.ready;
    if (!this.network.deviceSaysOnline) {
      return;
    }
    const uid = this.currentUid || 'anon';
    const ops = this.data.ops.filter(o => o.status === 'pending' && o.uid === uid);
    if (!ops.length) {
      return;
    }
    // A user's changes need that user's token.
    if (uid !== 'anon' && !this.currentToken) {
      return;
    }

    this._syncing.next(true);
    let sent = 0;

    for (const op of ops) {
      const result = await this.send(op);
      if (result === 'ok') {
        sent++;
        continue;
      }
      if (result === 'skip') {
        continue; // set aside as failed: go on with the next ones
      }
      break; // network down / token expired / server busy: try again later
    }

    if (sent > 0) {
      this._synced.next(sent);
    }
  }

  private async send(op: PendingOp): Promise<'ok' | 'skip' | 'stop'> {
    const token = op.uid === 'anon' ? null : this.currentToken;
    const url = buildUrl(op.path, op.extraParams, token);
    try {
      await firstValueFrom(
        this.raw
          .request(op.method, url, { body: op.method === 'DELETE' ? undefined : op.body })
          .pipe(timeout({ first: SEND_TIMEOUT_MS }), take(1))
      );
      this.network.markReachable();
      await this.data.applyToCache(op.uid, op);
      await this.data.remove(op.id);
      return 'ok';
    } catch (err: unknown) {
      const status = err instanceof HttpErrorResponse ? err.status : 0;
      if (status === 0) {
        this.network.markUnreachable();
        return 'stop';
      }
      this.network.markReachable();
      const attempts = op.attempts + 1;
      const message = errorText(err, status);

      // 401: the token expired. AuthService renews it and the new token triggers a new flush.
      // 429 / 5xx: the server is busy. Try again later.
      const temporary = status === 401 || status === 408 || status === 429 || status >= 500;
      if (temporary && attempts < MAX_ATTEMPTS) {
        await this.data.update({ ...op, attempts, lastError: String(message) });
        return 'stop';
      }

      console.error('[SyncService] the server refused a change saved offline:', op, err);
      await this.data.update({ ...op, attempts, status: 'failed', lastError: String(message) });
      return 'skip';
    }
  }

  retryFailed() {
    return this.data.retryFailed(this.currentUid);
  }

  discardFailed() {
    return this.data.discardFailed(this.currentUid);
  }

  ngOnDestroy() {
    this.subs.unsubscribe();
  }
}
