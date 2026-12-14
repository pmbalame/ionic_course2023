import { Injectable } from '@angular/core';
import {
  HttpContextToken,
  HttpErrorResponse,
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest,
  HttpResponse
} from '@angular/common/http';
import { from, Observable, of, throwError, TimeoutError } from 'rxjs';
import { catchError, map, switchMap, tap, timeout } from 'rxjs/operators';

import { NetworkStatusService } from './network-status.service';
import { OfflineDataService } from './offline-data.service';
import { generatePushId, Json, parseRtdbUrl, RtdbTarget, WriteMethod } from './rtdb-utils';

/** Set to true on a request that must never be cached or queued. */
export const OFFLINE_BYPASS = new HttpContextToken<boolean>(() => false);

/** If a saved answer exists, wait at most this long for the server before showing it. */
const GET_TIMEOUT_WITH_CACHE_MS = 12000;
/** A change that gets no answer in this time is kept on the device and sent later. */
const WRITE_TIMEOUT_MS = 20000;

/**
 * Makes every Realtime Database request work without network, without changing
 * the services and pages that make them:
 *
 *  GET   -> asks the server and saves the answer on the device. Without network
 *           (or if the server takes too long) it answers with the saved copy.
 *           The user's changes that are still waiting are shown on top of it.
 *
 *  POST / PUT / PATCH / DELETE
 *        -> sent at once when there is network. Without network the change is
 *           saved in the outbox and the page receives the same answer the server
 *           would give, so the screen updates normally. SyncService sends it later.
 *           POST becomes PUT with an id made on the device, so a change sent
 *           twice (e.g. the connection dropped during the answer) is never duplicated.
 *
 * Requests to other servers (login, Cloud Functions, maps, weather) are not touched.
 */
@Injectable()
export class OfflineInterceptor implements HttpInterceptor {
  constructor(private data: OfflineDataService, private network: NetworkStatusService) {}

  intercept(req: HttpRequest<Json>, next: HttpHandler): Observable<HttpEvent<Json>> {
    if (req.context.get(OFFLINE_BYPASS)) {
      return next.handle(req);
    }
    const target = parseRtdbUrl(req.urlWithParams);
    if (!target) {
      return next.handle(req);
    }
    if (req.method === 'GET' && req.responseType === 'json') {
      return this.handleGet(req, next, target);
    }
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && this.isJsonBody(req.body)) {
      return this.handleWrite(req, next, target);
    }
    return next.handle(req);
  }

  // ------------------------------------------------------------------ reads

  private handleGet(req: HttpRequest<Json>, next: HttpHandler, target: RtdbTarget): Observable<HttpEvent<Json>> {
    return from(this.data.readCache(target)).pipe(
      switchMap(cached => {
        if (!this.network.deviceSaysOnline) {
          return this.answerFromCache(req, cached);
        }
        let request$ = next.handle(req);
        if (cached.found) {
          request$ = request$.pipe(timeout({ first: GET_TIMEOUT_WITH_CACHE_MS }));
        }
        return request$.pipe(
          tap(event => {
            if (event instanceof HttpResponse && event.ok) {
              this.network.markReachable();
              this.data.saveCache(target, event.body);
            }
          }),
          map(event => {
            if (event instanceof HttpResponse && this.data.pendingFor(target.uid).length) {
              const overlaid = this.data.overlay(target, event.body);
              return overlaid.changed ? event.clone({ body: overlaid.body }) : event;
            }
            return event;
          }),
          catchError(err => {
            if (this.isNetworkError(err)) {
              this.network.markUnreachable();
              return this.answerFromCache(req, cached, err);
            }
            return throwError(() => err);
          })
        );
      })
    );
  }

  private answerFromCache(
    req: HttpRequest<Json>,
    cached: { found: boolean; body: Json },
    originalError?: unknown
  ): Observable<HttpEvent<Json>> {
    if (cached.found) {
      return of(new HttpResponse({ status: 200, statusText: 'OK (offline cache)', url: req.url, body: cached.body }));
    }
    return throwError(() =>
      originalError instanceof HttpErrorResponse
        ? originalError
        : new HttpErrorResponse({ status: 0, statusText: 'Offline', url: req.url, error: { offline: true } })
    );
  }

  // ------------------------------------------------------------------ writes

  private handleWrite(req: HttpRequest<Json>, next: HttpHandler, target: RtdbTarget): Observable<HttpEvent<Json>> {
    // POST -> PUT at a new child with an id made here (same result, but safe to repeat).
    let method = req.method as WriteMethod | 'POST';
    let path = target.path;
    let pushId: string | null = null;
    if (method === 'POST') {
      pushId = generatePushId();
      path = `${target.path}/${pushId}`;
      method = 'PUT';
    }
    const op = { method: method as WriteMethod, path, body: req.method === 'DELETE' ? null : req.body };

    // What the server answers: {name} for POST, the data for PUT/PATCH, null for DELETE.
    const serverLikeBody = pushId ? { name: pushId } : op.method === 'DELETE' ? null : req.body;

    const queueIt = () =>
      from(this.data.enqueue(target.uid, op.method, op.path, op.body, target.extraParams)).pipe(
        map(() => {
          this.data.kick();
          return new HttpResponse({ status: 200, statusText: 'OK (queued offline)', url: req.url, body: serverLikeBody });
        })
      );

    return from(this.data.ready).pipe(
      switchMap(() => {
        // Without network, or with older changes still waiting (keep the order): queue it.
        if (!this.network.isOnline || this.data.pendingFor(target.uid).length > 0) {
          return queueIt();
        }

        const sendReq = pushId
          ? req.clone({ method: 'PUT', url: req.url.replace(/\.json(\?|$)/, `/${pushId}.json$1`) })
          : req;

        return next.handle(sendReq).pipe(
          timeout({ first: WRITE_TIMEOUT_MS }),
          tap(event => {
            if (event instanceof HttpResponse && event.ok) {
              this.network.markReachable();
              this.data.applyToCache(target.uid, op);
            }
          }),
          map(event => (event instanceof HttpResponse && pushId ? event.clone({ body: { name: pushId } }) : event)),
          catchError(err => {
            if (this.isNetworkError(err)) {
              this.network.markUnreachable();
              return queueIt();
            }
            return throwError(() => err);
          })
        );
      })
    );
  }

  // ------------------------------------------------------------------ helpers

  private isNetworkError(err: unknown): boolean {
    return err instanceof TimeoutError || (err instanceof HttpErrorResponse && err.status === 0);
  }

  private isJsonBody(body: unknown): boolean {
    if (body === null || body === undefined) {
      return true;
    }
    if (typeof FormData !== 'undefined' && body instanceof FormData) {
      return false;
    }
    if (typeof Blob !== 'undefined' && body instanceof Blob) {
      return false;
    }
    if (body instanceof ArrayBuffer || typeof body === 'string') {
      return false;
    }
    return true;
  }
}
