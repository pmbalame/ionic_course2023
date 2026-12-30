import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, combineLatest, forkJoin, BehaviorSubject } from 'rxjs';
import { map, switchMap, catchError, shareReplay, filter, take } from 'rxjs/operators';
import { AuthService, UserProfile } from '../../auth/auth.service';
import { RTDB_BASE } from '../config';

export interface AdminUserListItem {
  uid: string;
  profile: UserProfile;
  role: 'admin' | null;
}

export interface AdminOffer {
  id: string;
  title?: string;
  price?: number;
  imageUrl?: string;
  userId?: string;
  availableFrom?: string;
  availableTo?: string;
}

export interface AdminBooking {
  id: string;
  placeTitle?: string;
  userId?: string;
  firstName?: string;
  lastName?: string;
  guestNumber?: number;
  bookedFrom?: string;
  bookedTo?: string;
}

/** The logged-in user as shown in the admin toolbar. */
export interface AdminSessionUser {
  uid: string;
  name: string;
  isAdmin: boolean;
  /** Small square picture stored as a data URL in users/{uid}/photoUrl ('' if none). */
  photoUrl?: string;
}

export interface AdminOverview {
  userCount: number;
  adminCount: number;
  offers: AdminOffer[];
  bookings: AdminBooking[];
}


/**
 * Handles role checking and user/role management for admins.
 *
 * SECURITY MODEL:
 * - Roles live at roles/{uid} in Realtime Database, completely separate
 *   from users/{uid} (the self-editable profile data).
 * - Users can NEVER write their own roles/{uid} entry — this is enforced
 *   by Firebase Security Rules on the server, not just hidden here in the
 *   client. See the rules snippet in database.rules.json for the actual
 *   enforcement; this service just calls the REST endpoints and relies on
 *   Firebase to reject unauthorized writes.
 * - The very first admin must be set manually via Firebase Console
 *   (Realtime Database -> add roles/<uid>: "admin"). After that, admins
 *   can promote others through promoteToAdmin() below.
 */
@Injectable({
  providedIn: 'root'
})
export class AdminService {
  /** Emits whenever the toolbar user (name, photo) should be re-read. */
  private sessionRefresh$ = new BehaviorSubject<void>(undefined);

  constructor(private http: HttpClient, private authService: AuthService) {}

  /**
   * Emits true if the currently logged-in user has the admin role.
   * Use this to conditionally show admin UI (menu entries, buttons, etc.)
   * — but remember this is a UI convenience only. The real enforcement
   * happens in Firebase Security Rules; never rely on this alone to
   * protect sensitive operations.
   */
  get isCurrentUserAdmin$(): Observable<boolean> {
    return combineLatest([this.authService.userId, this.authService.token]).pipe(
      // Signed out (or session expired): not an admin. Without this the
      // stream never emitted and the admin pages stayed blank.
      switchMap(([userId, token]) => !userId || !token ? of(false) :
        this.http.get<string | null>(
          `${RTDB_BASE}/roles/${userId}.json?auth=${token}`
        ).pipe(
          map(role => role === 'admin'),
          catchError(err => {
            console.error('[AdminService] Failed to check admin role:', err);
            return of(false);
          })
        )
      ),
      shareReplay(1)
    );
  }

  /**
   * Promotes a user to admin. Will only succeed if the CURRENT user is
   * already an admin — Firebase Security Rules reject this write
   * otherwise, regardless of what this client code tries to do.
   */
  promoteToAdmin(targetUid: string): Observable<any> {
    return this.authService.token.pipe(
      switchMap(token => {
        if (!token) {
          return of(null);
        }
        return this.http.put(
          `${RTDB_BASE}/roles/${targetUid}.json?auth=${token}`,
          'admin'
        ).pipe(
          catchError(err => {
            console.error('[AdminService] promoteToAdmin failed:', err);
            return of(null);
          })
        );
      })
    );
  }

  /**
   * Removes admin role from a user (sets roles/{uid} to null, which
   * deletes the node in Realtime Database).
   */
  demoteFromAdmin(targetUid: string): Observable<any> {
    return this.authService.token.pipe(
      switchMap(token => {
        if (!token) {
          return of(null);
        }
        return this.http.delete(
          `${RTDB_BASE}/roles/${targetUid}.json?auth=${token}`
        ).pipe(
          catchError(err => {
            console.error('[AdminService] demoteFromAdmin failed:', err);
            return of(null);
          })
        );
      })
    );
  }

  /**
   * Lists all users with their profile + current role. Requires the
   * current user to be an admin — the users/ root read is restricted to
   * admins (and each user reading their own record) by Security Rules.
   * Waits for a real token instead of emitting an empty list.
   */
  listAllUsers(): Observable<AdminUserListItem[]> {
    return this.authService.token.pipe(
      filter(token => !!token),
      switchMap(token => this.fetchUsers$(token as string))
    );
  }

  /**
   * Everything the Overview tab needs in one load: user/admin counts,
   * offers (offered-places) and bookings. Completes after one result.
   */
  getOverview$(): Observable<AdminOverview> {
    return this.authService.token.pipe(
      filter(token => !!token),
      take(1),
      switchMap(token =>
        forkJoin({
          users: this.fetchUsers$(token as string),
          offers: this.fetchOffers$(),
          bookings: this.fetchBookings$(token as string)
        })
      ),
      map(({ users, offers, bookings }) => ({
        userCount: users.length,
        adminCount: users.filter(u => u.role === 'admin').length,
        offers,
        bookings
      }))
    );
  }

  /**
   * The currently logged-in user (uid, display name, admin flag, photo), or null
   * when logged out. The name and photo come from users/{uid} and the role from
   * roles/{uid} (a user may always read their own record in both places).
   * Re-reads everything when refreshCurrentUser() is called.
   */
  currentUser$(): Observable<AdminSessionUser | null> {
    return this.sessionRefresh$.pipe(
      switchMap(() => combineLatest([this.authService.userId, this.authService.token])),
      switchMap(([userId, token]) => {
        if (!userId || !token) {
          return of(null);
        }
        return forkJoin({
          profile: this.http
            .get<{ [key: string]: any } | null>(
              `${RTDB_BASE}/users/${userId}.json?auth=${token}`
            )
            .pipe(
              catchError(err => {
                console.error('[AdminService] profile read failed:', err);
                return of(null);
              })
            ),
          role: this.http
            .get<string | null>(`${RTDB_BASE}/roles/${userId}.json?auth=${token}`)
            .pipe(
              catchError(err => {
                console.error('[AdminService] role read failed:', err);
                return of(null);
              })
            )
        }).pipe(
          map(({ profile, role }) => ({
            uid: userId,
            name: this.displayName(profile),
            isAdmin: role === 'admin',
            photoUrl:
              profile && typeof profile['photoUrl'] === 'string' ? profile['photoUrl'] : ''
          }))
        );
      })
    );
  }

  /** Makes currentUser$() read the profile again (e.g. after a new photo is saved). */
  refreshCurrentUser() {
    this.sessionRefresh$.next();
  }

  /**
   * Saves the profile picture (a small data URL) into users/{uid}/photoUrl.
   * PATCH only touches that one field, so the rest of the profile is untouched.
   * Emits true on success, false on failure.
   */
  saveProfilePhoto$(uid: string, dataUrl: string): Observable<boolean> {
    return this.authService.token.pipe(
      filter(token => !!token),
      take(1),
      switchMap(token =>
        this.http
          .patch(`${RTDB_BASE}/users/${uid}.json?auth=${token}`, { photoUrl: dataUrl })
          .pipe(
            map(() => true),
            catchError(err => {
              console.error('[AdminService] saveProfilePhoto failed:', err);
              return of(false);
            })
          )
      )
    );
  }

  /** Picks a readable name from whatever the profile record contains. */
  private displayName(profile: { [key: string]: any } | null): string {
    if (!profile) {
      return 'Utilizador';
    }
    const full = `${profile['firstName'] || ''} ${profile['lastName'] || ''}`.trim();
    return (
      full ||
      profile['name'] ||
      profile['displayName'] ||
      profile['fullName'] ||
      profile['email'] ||
      'Utilizador'
    );
  }

  /** Shared fetch: users/ + roles/ merged into AdminUserListItem[]. */
  private fetchUsers$(token: string): Observable<AdminUserListItem[]> {
    const users$ = this.http.get<{ [uid: string]: UserProfile } | null>(
      `${RTDB_BASE}/users.json?auth=${token}`
    );

    // Roles are optional here: if this read fails, users still load
    // (just with no admin badges) instead of the whole list coming back empty.
    const roles$ = this.http
      .get<{ [uid: string]: 'admin' } | null>(
        `${RTDB_BASE}/roles.json?auth=${token}`
      )
      .pipe(
        catchError(err => {
          console.warn('[AdminService] roles read failed, continuing without roles', err);
          return of(null);
        })
      );

    return combineLatest([users$, roles$]).pipe(
      map(([users, roles]) => {
        if (!users) {
          return [] as AdminUserListItem[];
        }
        return Object.keys(users).map(uid => ({
          uid,
          profile: users[uid],
          role: roles && roles[uid] === 'admin' ? ('admin' as const) : null
        }));
      }),
      catchError(err => {
        console.error('[AdminService] fetchUsers failed:', err);
        return of([] as AdminUserListItem[]);
      })
    );
  }

  /** offered-places is publicly readable per the rules, so no token needed. */
  private fetchOffers$(): Observable<AdminOffer[]> {
    return this.http
      .get<{ [id: string]: Omit<AdminOffer, 'id'> } | null>(
        `${RTDB_BASE}/offered-places.json`
      )
      .pipe(
        map(res => (res ? Object.keys(res).map(id => ({ id, ...res[id] })) : [])),
        catchError(err => {
          console.error('[AdminService] fetchOffers failed:', err);
          return of([] as AdminOffer[]);
        })
      );
  }

  private fetchBookings$(token: string): Observable<AdminBooking[]> {
    return this.http
      .get<{ [id: string]: Omit<AdminBooking, 'id'> } | null>(
        `${RTDB_BASE}/bookings.json?auth=${token}`
      )
      .pipe(
        map(res => (res ? Object.keys(res).map(id => ({ id, ...res[id] })) : [])),
        catchError(err => {
          console.error('[AdminService] fetchBookings failed:', err);
          return of([] as AdminBooking[]);
        })
      );
  }
}