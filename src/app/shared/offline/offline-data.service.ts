import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, Subject } from 'rxjs';
import { map } from 'rxjs/operators';

import { OfflineStore } from './offline-store';
import {
  applyOp,
  cacheKey,
  CacheEntry,
  deepClone,
  newOpId,
  Json,
  PendingOp,
  RtdbTarget,
  WriteMethod
} from './rtdb-utils';

/** How long a cached answer may be shown without network (30 days). */
const CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Holds the data the app keeps on the device:
 *   - the cache of server answers (to show data without network)
 *   - the outbox of changes made without network (sent later by SyncService)
 *
 * This service never makes HTTP requests itself, so the HTTP interceptor can
 * use it without creating a dependency cycle.
 */
@Injectable({ providedIn: 'root' })
export class OfflineDataService {
  private store = new OfflineStore();
  private _ops = new BehaviorSubject<PendingOp[]>([]);
  private _kick = new Subject<void>();
  private _queued = new Subject<PendingOp>();

  /** Resolves once the outbox has been read from the device. */
  readonly ready: Promise<void>;

  constructor() {
    this.ready = this.store
      .all<PendingOp>('outbox')
      .then(ops => {
        this._ops.next(ops.sort((a, b) => a.id.localeCompare(b.id)));
      })
      .catch(err => console.warn('[OfflineData] could not read the outbox:', err));
  }

  /** Every queued change (pending and failed), oldest first. */
  get ops$(): Observable<PendingOp[]> {
    return this._ops.asObservable();
  }

  get ops(): PendingOp[] {
    return this._ops.value;
  }

  pendingFor$(uid: string | null): Observable<PendingOp[]> {
    return this.ops$.pipe(map(ops => ops.filter(o => o.status === 'pending' && o.uid === (uid || 'anon'))));
  }

  failedFor$(uid: string | null): Observable<PendingOp[]> {
    return this.ops$.pipe(map(ops => ops.filter(o => o.status === 'failed' && o.uid === (uid || 'anon'))));
  }

  pendingFor(uid: string | null): PendingOp[] {
    return this.ops.filter(o => o.status === 'pending' && o.uid === (uid || 'anon'));
  }

  /** True if a change made by this user under this path is still waiting to be sent. */
  isPathPending(uid: string | null, path: string): boolean {
    return this.pendingFor(uid).some(o => o.path === path || o.path.startsWith(path + '/'));
  }

  /** Asks SyncService to send the outbox now. */
  get kick$(): Observable<void> {
    return this._kick.asObservable();
  }

  /** Emits every time a change is saved on the device instead of sent. */
  get queued$(): Observable<PendingOp> {
    return this._queued.asObservable();
  }

  kick() {
    this._kick.next();
  }

  // ------------------------------------------------------------------ outbox

  async enqueue(uid: string, method: WriteMethod, path: string, body: Json, extraParams: Record<string, string>) {
    await this.ready;
    const op: PendingOp = {
      id: newOpId(),
      uid,
      method,
      path,
      extraParams,
      body: body === undefined ? null : deepClone(body),
      createdAt: Date.now(),
      attempts: 0,
      status: 'pending'
    };
    await this.store.set('outbox', op.id, op);
    this._ops.next([...this.ops, op]);
    this._queued.next(op);
    return op;
  }

  async remove(opId: string) {
    await this.store.delete('outbox', opId);
    this._ops.next(this.ops.filter(o => o.id !== opId));
  }

  async update(op: PendingOp) {
    await this.store.set('outbox', op.id, op);
    this._ops.next(this.ops.map(o => (o.id === op.id ? op : o)));
  }

  /** Puts the changes the server refused back in the queue. */
  async retryFailed(uid: string | null) {
    for (const op of this.ops.filter(o => o.status === 'failed' && o.uid === (uid || 'anon'))) {
      await this.update({ ...op, status: 'pending', attempts: 0, lastError: undefined });
    }
    this.kick();
  }

  /** Forgets the changes the server refused. */
  async discardFailed(uid: string | null) {
    for (const op of this.ops.filter(o => o.status === 'failed' && o.uid === (uid || 'anon'))) {
      await this.remove(op.id);
    }
  }

  // ------------------------------------------------------------------ cache

  /** The last answer saved for this request, with this user's pending changes on top. */
  async readCache(target: RtdbTarget): Promise<{ found: boolean; body: Json }> {
    await this.ready;
    const entry = await this.store.get<CacheEntry>('cache', cacheKey(target.uid, target.path, target.query));
    if (!entry || Date.now() - entry.savedAt > CACHE_MAX_AGE_MS) {
      // No saved answer, but the user's own pending changes can still be shown.
      const overlaid = this.overlay(target, null);
      return { found: overlaid.changed, body: overlaid.body };
    }
    return { found: true, body: this.overlay(target, entry.body).body };
  }

  async saveCache(target: RtdbTarget, body: Json) {
    const entry: CacheEntry = {
      key: cacheKey(target.uid, target.path, target.query),
      uid: target.uid,
      path: target.path,
      query: target.query,
      body,
      savedAt: Date.now()
    };
    await this.store.set('cache', entry.key, entry);
  }

  /** Applies the user's pending changes to an answer, so the screen shows them. */
  overlay(target: RtdbTarget, body: Json): { changed: boolean; body: Json } {
    let result = body;
    let changed = false;
    for (const op of this.pendingFor(target.uid)) {
      const r = applyOp(target.path, target.query, result, op);
      if (r.changed) {
        result = r.body;
        changed = true;
      }
    }
    return { changed, body: result };
  }

  /** A change reached the server: update every saved answer it affects. */
  async applyToCache(uid: string, op: { method: WriteMethod; path: string; body: Json }) {
    try {
      const entries = await this.store.all<CacheEntry>('cache');
      for (const entry of entries) {
        if (entry.uid !== uid && entry.uid !== 'anon') {
          continue;
        }
        const r = applyOp(entry.path, entry.query, entry.body, op);
        if (r.changed) {
          await this.store.set('cache', entry.key, { ...entry, body: r.body });
        }
      }
    } catch (err) {
      console.warn('[OfflineData] could not update the cache:', err);
    }
  }

  /** Removes the saved answers (on logout: another person may use the device). */
  async clearCache() {
    await this.store.clear('cache');
  }
}
