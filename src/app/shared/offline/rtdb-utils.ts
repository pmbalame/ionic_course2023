/**
 * Helpers for the Firebase Realtime Database REST API, used by the offline layer:
 *   - understand an RTDB URL (path, query, auth token, user)
 *   - generate Firebase push ids on the device (so a record created offline
 *     already has its final id and sending it twice can never duplicate it)
 *   - apply a change (PUT / PATCH / DELETE) to a cached JSON tree
 */

/**
 * Any JSON value stored in the Realtime Database. The offline layer moves data
 * it does not know the shape of, so this is deliberately untyped.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Json = any;

// The database address comes from the build config (src/app/shared/config.ts).
import { RTDB_BASE, RTDB_HOST } from '../config';
export { RTDB_HOST, RTDB_BASE };

/** Query parameters that only change the answer's format or identity, not its content. */
const IGNORED_PARAMS = new Set(['auth', 'print', 'format', 'download']);

export interface RtdbTarget {
  /** Path without ".json", e.g. "/bookings/-Nabc". The root is "". */
  path: string;
  /** Query parameters that change the answer (orderBy, equalTo, limitToFirst...). */
  query: Record<string, string>;
  /** Other parameters to keep when the request is sent again (except auth). */
  extraParams: Record<string, string>;
  /** Who made the request ("anon" when there is no auth token). */
  uid: string;
}

export type WriteMethod = 'PUT' | 'PATCH' | 'DELETE';

export interface PendingOp {
  /** Sortable id: the order in which the changes were made. */
  id: string;
  uid: string;
  method: WriteMethod;
  path: string;
  extraParams: Record<string, string>;
  body: Json;
  createdAt: number;
  attempts: number;
  status: 'pending' | 'failed';
  lastError?: string;
}

export interface CacheEntry {
  key: string;
  uid: string;
  path: string;
  query: Record<string, string>;
  body: Json;
  savedAt: number;
}

/** Reads the user id from a Firebase ID token (a JWT) without checking it. */
export function uidFromToken(token: string | null | undefined): string {
  if (!token) {
    return 'anon';
  }
  try {
    const payload = token.split('.')[1];
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const data = JSON.parse(json);
    return data.user_id || data.sub || 'anon';
  } catch {
    return 'anon';
  }
}

/** Returns null when the URL is not a Realtime Database URL. */
export function parseRtdbUrl(url: string): RtdbTarget | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.host !== RTDB_HOST || !parsed.pathname.endsWith('.json')) {
    return null;
  }
  const path = normalizePath(decodeURIComponent(parsed.pathname.slice(0, -'.json'.length)));
  const query: Record<string, string> = {};
  const extraParams: Record<string, string> = {};
  let token: string | null = null;
  parsed.searchParams.forEach((value, key) => {
    if (key === 'auth') {
      token = value;
    } else if (IGNORED_PARAMS.has(key)) {
      extraParams[key] = value;
    } else {
      query[key] = value;
    }
  });
  return { path, query, extraParams, uid: uidFromToken(token) };
}

export function normalizePath(path: string): string {
  const segs = segments(path);
  return segs.length ? '/' + segs.join('/') : '';
}

export function segments(path: string): string[] {
  return path.split('/').filter(s => s.length > 0);
}

export function cacheKey(uid: string, path: string, query: Record<string, string>): string {
  const q = Object.keys(query)
    .sort()
    .map(k => `${k}=${query[k]}`)
    .join('&');
  return `${uid}|${path}?${q}`;
}

/** Builds the URL to send a queued change again, with a fresh token. */
export function buildUrl(path: string, extraParams: Record<string, string>, token: string | null): string {
  const params = new URLSearchParams(extraParams);
  if (token) {
    params.set('auth', token);
  }
  const qs = params.toString();
  return `${RTDB_BASE}${path || ''}.json${qs ? '?' + qs : ''}`;
}

// ---------------------------------------------------------------------------
// Push ids (same algorithm as the Firebase SDK: time ordered, 20 characters)
// ---------------------------------------------------------------------------

const PUSH_CHARS = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
let lastPushTime = 0;
const lastRandChars: number[] = [];

export function generatePushId(): string {
  let now = Date.now();
  const duplicateTime = now === lastPushTime;
  lastPushTime = now;

  const timeStampChars = new Array(8);
  for (let i = 7; i >= 0; i--) {
    timeStampChars[i] = PUSH_CHARS.charAt(now % 64);
    now = Math.floor(now / 64);
  }
  let id = timeStampChars.join('');

  if (!duplicateTime) {
    for (let i = 0; i < 12; i++) {
      lastRandChars[i] = Math.floor(Math.random() * 64);
    }
  } else {
    let i = 11;
    for (; i >= 0 && lastRandChars[i] === 63; i--) {
      lastRandChars[i] = 0;
    }
    lastRandChars[i]++;
  }
  for (let i = 0; i < 12; i++) {
    id += PUSH_CHARS.charAt(lastRandChars[i]);
  }
  return id;
}

/** A sortable, unique id for the outbox. */
let opCounter = 0;
export function newOpId(): string {
  opCounter = (opCounter + 1) % 1000000;
  return `${Date.now().toString().padStart(15, '0')}-${opCounter.toString().padStart(6, '0')}`;
}

// ---------------------------------------------------------------------------
// Applying a change to a cached JSON tree
// ---------------------------------------------------------------------------

export function deepClone<T>(value: T): T {
  return value === undefined ? value : JSON.parse(JSON.stringify(value));
}

function isObject(v: Json): boolean {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function getDeep(tree: Json, segs: string[]): Json {
  let node = tree;
  for (const s of segs) {
    if (node === null || typeof node !== 'object') {
      return null;
    }
    node = node[s];
  }
  return node === undefined ? null : node;
}

/** Sets a value inside a tree (null removes it, as in Firebase). Returns the new tree. */
function setDeep(tree: Json, segs: string[], value: Json): Json {
  if (segs.length === 0) {
    return value === undefined ? null : value;
  }
  const root = isObject(tree) ? tree : {};
  let node = root;
  for (let i = 0; i < segs.length - 1; i++) {
    if (!isObject(node[segs[i]])) {
      if (value === null) {
        return isObject(tree) ? tree : null; // nothing to delete
      }
      node[segs[i]] = {};
    }
    node = node[segs[i]];
  }
  const last = segs[segs.length - 1];
  if (value === null || value === undefined) {
    delete node[last];
  } else {
    node[last] = value;
  }
  return Object.keys(root).length ? root : null;
}

function applyPatch(current: Json, patch: Json): Json {
  let result = isObject(current) ? current : {};
  if (!isObject(patch)) {
    return result;
  }
  for (const key of Object.keys(patch)) {
    result = setDeep(result, segments(key), deepClone(patch[key])) || {};
  }
  return Object.keys(result).length ? result : null;
}

/** Firebase query: does this child belong to the filtered list? */
function matchesQuery(child: Json, key: string, query: Record<string, string>): boolean {
  if (!query['orderBy'] || query['equalTo'] === undefined) {
    return true;
  }
  let field: string;
  let expected: Json;
  try {
    field = JSON.parse(query['orderBy']);
    expected = JSON.parse(query['equalTo']);
  } catch {
    return true;
  }
  if (field === '$key') {
    return key === expected;
  }
  if (field === '$value') {
    return child === expected;
  }
  if (field.startsWith('$')) {
    return true;
  }
  return getDeep(child, segments(field)) === expected;
}

/**
 * Applies one change to the answer cached for (cachePath, query).
 * Returns { changed: false } when the change does not touch that answer.
 */
export function applyOp(
  cachePath: string,
  query: Record<string, string>,
  body: Json,
  op: { method: WriteMethod; path: string; body: Json }
): { changed: boolean; body: Json } {
  const cacheSegs = segments(cachePath);
  const opSegs = segments(op.path);

  const opInsideCache = cacheSegs.every((s, i) => opSegs[i] === s) && opSegs.length >= cacheSegs.length;
  const cacheInsideOp = opSegs.every((s, i) => cacheSegs[i] === s) && cacheSegs.length > opSegs.length;

  if (opInsideCache) {
    const rel = opSegs.slice(cacheSegs.length);
    let tree = deepClone(body);
    if (rel.length === 0) {
      if (op.method === 'PUT') {
        tree = deepClone(op.body);
      } else if (op.method === 'DELETE') {
        tree = null;
      } else {
        tree = applyPatch(tree, op.body);
      }
      return { changed: true, body: tree };
    }

    let newChild: Json;
    if (op.method === 'DELETE') {
      newChild = null;
    } else if (op.method === 'PUT') {
      newChild = deepClone(op.body);
    } else {
      newChild = applyPatch(getDeep(tree, rel), op.body);
    }

    // A filtered list (orderBy + equalTo): only keep children that match.
    if (rel.length === 1 && newChild !== null && !matchesQuery(newChild, rel[0], query)) {
      newChild = null;
    }
    tree = setDeep(tree, rel, newChild);
    return { changed: true, body: tree };
  }

  if (cacheInsideOp) {
    const rest = cacheSegs.slice(opSegs.length);
    if (op.method === 'DELETE') {
      return { changed: true, body: null };
    }
    if (op.method === 'PUT') {
      return { changed: true, body: deepClone(getDeep(op.body, rest)) };
    }
    // PATCH on an ancestor: each key may be a path ("a/b").
    let tree = deepClone(body);
    let changed = false;
    if (isObject(op.body)) {
      for (const key of Object.keys(op.body)) {
        const keySegs = segments(key);
        const n = Math.min(keySegs.length, rest.length);
        if (!keySegs.slice(0, n).every((s, i) => rest[i] === s)) {
          continue;
        }
        changed = true;
        if (keySegs.length <= rest.length) {
          tree = deepClone(getDeep(op.body[key], rest.slice(keySegs.length)));
        } else {
          tree = setDeep(tree, keySegs.slice(rest.length), deepClone(op.body[key]));
        }
      }
    }
    return { changed, body: tree };
  }

  return { changed: false, body };
}
