import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, OnDestroy } from '@angular/core';
import { environment } from '../../environments/environment';
import { BehaviorSubject, firstValueFrom, from, of } from 'rxjs';
import { map, tap, switchMap, catchError, filter, take } from 'rxjs/operators';
import { Preferences } from '@capacitor/preferences';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  FacebookAuthProvider,
  TwitterAuthProvider,
  OAuthProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  ConfirmationResult,
  UserCredential
} from 'firebase/auth';
import { User } from './user.model';
import { NetworkStatusService } from '../shared/offline/network-status.service';
import { OfflineDataService } from '../shared/offline/offline-data.service';
import { FIREBASE_CONFIG, RTDB_BASE } from '../shared/config';

export interface AuthResponseData {
  kind: string;
  idToken: string;
  email: string;
  refreshToken: string;
  localId: string;
  expiresIn: string;
  registered?: boolean;
}

export interface AuthErrorResponse {
  error: {
    error: {
      message: string;
    };
  };
}

export interface UserProfile {
  fullName?: string;
  email?: string;
  profileType?: string;
  ageRange?: string;
  birthday?: string;
  gender?: string;
  nationality?: string;
  idNumber?: string;
  occupation?: string;
  phone?: string;
  emergencyPhone?: string;
  country?: string;
  city?: string;
  paymentMethod?: string;
  paymentAccount?: string;
  paymentName?: string;
  [key: string]: any;
}

interface NormalizedSocialUser {
  uid: string;
  email: string;
  displayName: string;
  idToken: string;
  phone?: string;
}

interface StoredAuthData {
  userId: string;
  token: string;
  tokenExpirationDate: string;   // when the raw Firebase ID token expires (~1hr from issue)
  sessionExpirationDate: string; // when the APP should force a real logout (7 days from login)
  email: string;
  refreshToken?: string;         // only present for email/password logins
  authMethod: 'password' | 'google' | 'facebook' | 'twitter' | 'apple' | 'phone';
}

// How long the user stays logged into the app without re-entering credentials.
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// Refresh the ID token a few minutes before it actually expires, not at the last second.
const TOKEN_REFRESH_MARGIN_MS = 5 * 60 * 1000; // 5 min

@Injectable({
  providedIn: 'root'
})
export class AuthService implements OnDestroy {
  private _user = new BehaviorSubject<User | null>(null);
  private _userProfile = new BehaviorSubject<UserProfile | null>(null);
  private refreshTimer: any;
  /** Why the last Google/phone sign-in failed (Firebase or Google error code), for the message on screen. */
  lastSignInError = '';
  // Phone sign-in in progress: the native verification id or the web confirmation.
  private phoneVerificationId = '';
  private phoneConfirmation: ConfirmationResult | null = null;
  private recaptcha: RecaptchaVerifier | null = null;
  private currentAuthMethod: StoredAuthData['authMethod'] | null = null;

  // True once autoLogin() has finished its restoration attempt (success or
  // fail) at app startup. Guards that depend on knowing "are we logged in
  // or not" (like adminGuard) should wait for this before checking auth
  // state, otherwise a guard evaluated on a fresh page load can race ahead
  // of session restoration and incorrectly conclude "not logged in".
  private _authReady = new BehaviorSubject<boolean>(false);
  get authReady$() {
    return this._authReady.asObservable();
  }

  get userIsAuthenticated() {
    return this._user.asObservable().pipe(map(user => !!user?.token));
  }

  get userId() {
    return this._user.asObservable().pipe(map(user => user?.id || null));
  }

  get token() {
    return this._user.asObservable().pipe(map(user => user?.token || null));
  }

  get userProfile() {
    return this._userProfile.asObservable();
  }

  constructor(
    private http: HttpClient,
    private network: NetworkStatusService,
    private offlineData: OfflineDataService
  ) {}

  /**
   * Call this once on app startup (see app.component.ts). Tries, in order:
   *   1. A live native/web Firebase Auth session (covers Google/Facebook/X/Apple
   *      logins, since those SDKs already persist their own session across app
   *      kills/restarts independently of our own Preferences bookkeeping).
   *   2. Our own stored email/password session in Preferences, honoring the
   *      7-day sessionExpirationDate rather than the raw 1hr token expiry.
   */
  autoLogin() {
    return this.tryRestoreSocialSession().pipe(
      switchMap(restored => {
        if (restored) return of(true);
        return this.tryRestoreStoredSession();
      }),
      // A failed restore means "signed out", not "wait forever".
      catchError(() => of(false)),
      tap(() => this._authReady.next(true))
    );
  }

  private tryRestoreSocialSession() {
    if (Capacitor.isNativePlatform()) {
      return from(FirebaseAuthentication.getCurrentUser()).pipe(
        switchMap(result => {
          const user = result?.user;
          if (!user) return of(false);
          return from(FirebaseAuthentication.getIdToken()).pipe(
            switchMap(tokenResult => this.hydrateFromSocialUser(user.uid, user.email || '', tokenResult.token, 'google')),
            map(() => true)
          );
        }),
        catchError(() => of(false))
      );
    }

    this.ensureFirebaseApp();
    const currentUser = getAuth().currentUser;
    if (!currentUser) return of(false);

    return from(currentUser.getIdToken()).pipe(
      switchMap(idToken => this.hydrateFromSocialUser(currentUser.uid, currentUser.email || '', idToken, 'google')),
      map(() => true),
      catchError(() => of(false))
    );
  }

  private hydrateFromSocialUser(uid: string, email: string, idToken: string, method: StoredAuthData['authMethod']) {
    // Social sessions rely on the native/web SDK's own long-lived persistence,
    // so we still set a 7-day app-level boundary for consistency, but the
    // underlying SDK will keep giving us fresh tokens well beyond that if the
    // user keeps using the app (refreshed on every foreground/app-resume).
    const tokenExpirationTime = new Date(Date.now() + 60 * 60 * 1000);
    const sessionExpirationTime = new Date(Date.now() + SESSION_DURATION_MS);
    const appUser = new User(uid, email, idToken, tokenExpirationTime);

    this.currentAuthMethod = method;
    this._user.next(appUser);
    this.storeAuthData({
      userId: uid,
      token: idToken,
      tokenExpirationDate: tokenExpirationTime.toISOString(),
      sessionExpirationDate: sessionExpirationTime.toISOString(),
      email,
      authMethod: method
    });
    this.scheduleTokenRefresh(tokenExpirationTime, sessionExpirationTime);

    return this.fetchUserProfile(uid, idToken);
  }

  private tryRestoreStoredSession() {
    return from(Preferences.get({ key: 'authData' })).pipe(
      switchMap(storedData => {
        if (!storedData || !storedData.value) return of(false);

        const parsed = JSON.parse(storedData.value) as StoredAuthData;
        const sessionExpiration = new Date(parsed.sessionExpirationDate);

        // 7-day app-level boundary reached: force a real login.
        if (sessionExpiration <= new Date()) {
          Preferences.remove({ key: 'authData' });
          return of(false);
        }

        this.currentAuthMethod = parsed.authMethod;
        const tokenExpiration = new Date(parsed.tokenExpirationDate);
        const appUser = new User(parsed.userId, parsed.email, parsed.token, tokenExpiration);

        // Optimistically restore the UI immediately, even if the cached ID
        // token itself has gone stale (likely, if the app was closed a while)
        // — then refresh it silently right away.
        this._user.next(appUser);
        this.scheduleTokenRefresh(tokenExpiration, sessionExpiration);

        const profileFetch = this.fetchUserProfile(parsed.userId, parsed.token);

        if (tokenExpiration <= new Date() && parsed.refreshToken) {
          return this.refreshEmailPasswordToken(parsed.refreshToken, sessionExpiration).pipe(
            switchMap(() => profileFetch),
            map(() => true)
          );
        }

        return profileFetch.pipe(map(() => true));
      }),
      catchError(() => of(false))
    );
  }

  signup(email: string, password: string) {
    return this.http.post<AuthResponseData>(
      `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${environment.firebaseAPIKey}`,
      { email, password, returnSecureToken: true }
    ).pipe(tap(this.setUserData.bind(this)));
  }

  login(email: string, password: string) {
    return this.http.post<AuthResponseData>(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${environment.firebaseAPIKey}`,
      { email, password, returnSecureToken: true }
    ).pipe(
      tap(this.setUserData.bind(this)),
      switchMap((resData: AuthResponseData) =>
        this.fetchUserProfile(resData.localId, resData.idToken).pipe(
          map(() => resData)
        )
      )
    );
  }

  private ensureFirebaseApp() {
    if (getApps().length === 0) {
      initializeApp(FIREBASE_CONFIG);
      console.log('[AuthService] Firebase app initialized locally (fallback path).');
    }
  }

  signInWithGoogle() {
    this.lastSignInError = '';
    if (Capacitor.isNativePlatform()) {
      return from(FirebaseAuthentication.signInWithGoogle()).pipe(
        switchMap(result => this.handleNativeSocialResult(result, 'google')),
        catchError(err => {
          console.error('[AuthService] signInWithGoogle (native) failed:', err);
          this.lastSignInError = errorCode(err);
          return of(null);
        })
      );
    }
    return this.signInWithPopupWeb(new GoogleAuthProvider(), 'signInWithGoogle', 'google');
  }

  signInWithFacebook() {
    this.lastSignInError = '';
    if (Capacitor.isNativePlatform()) {
      return from(FirebaseAuthentication.signInWithFacebook()).pipe(
        switchMap(result => this.handleNativeSocialResult(result, 'facebook')),
        catchError(err => {
          console.error('[AuthService] signInWithFacebook (native) failed:', err);
          this.lastSignInError = errorCode(err);
          return of(null);
        })
      );
    }
    return this.signInWithPopupWeb(new FacebookAuthProvider(), 'signInWithFacebook', 'facebook');
  }

  signInWithApple() {
    this.lastSignInError = '';
    if (Capacitor.isNativePlatform()) {
      return from(FirebaseAuthentication.signInWithApple()).pipe(
        switchMap(result => this.handleNativeSocialResult(result, 'apple')),
        catchError(err => {
          console.error('[AuthService] signInWithApple (native) failed:', err);
          this.lastSignInError = errorCode(err);
          return of(null);
        })
      );
    }
    return this.signInWithPopupWeb(new OAuthProvider('apple.com'), 'signInWithApple', 'apple');
  }

  signInWithTwitter() {
    this.lastSignInError = '';
    if (Capacitor.isNativePlatform()) {
      return from(FirebaseAuthentication.signInWithTwitter()).pipe(
        switchMap(result => this.handleNativeSocialResult(result, 'twitter')),
        catchError(err => {
          console.error('[AuthService] signInWithTwitter (native) failed:', err);
          this.lastSignInError = errorCode(err);
          return of(null);
        })
      );
    }
    return this.signInWithPopupWeb(new TwitterAuthProvider(), 'signInWithTwitter', 'twitter');
  }

  private signInWithPopupWeb(
    provider: GoogleAuthProvider | FacebookAuthProvider | TwitterAuthProvider | OAuthProvider,
    callerName: string,
    method: StoredAuthData['authMethod']
  ) {
    this.ensureFirebaseApp();
    const auth = getAuth();

    return from(signInWithPopup(auth, provider)).pipe(
      switchMap((credential: UserCredential) => {
        return from(credential.user.getIdToken()).pipe(
          switchMap(idToken => {
            const normalized: NormalizedSocialUser = {
              uid: credential.user.uid,
              email: credential.user.email || '',
              displayName: credential.user.displayName || '',
              idToken
            };
            return this.finalizeSocialLogin(normalized, method);
          })
        );
      }),
      catchError(err => {
        console.error(`[AuthService] ${callerName} (web) failed:`, err);
        this.lastSignInError = errorCode(err);
        return of(null);
      })
    );
  }

  private handleNativeSocialResult(result: any, method: StoredAuthData['authMethod']) {
    // Facebook and X give an access token, not an id token, so only the user is
    // required here: the native Firebase session is already signed in and
    // getIdToken() below gives the Firebase token for every provider.
    const user = result?.user;
    if (!user) {
      return of(null);
    }

    return from(FirebaseAuthentication.getIdToken()).pipe(
      switchMap(tokenResult => {
        const normalized: NormalizedSocialUser = {
          uid: user.uid,
          email: user.email || '',
          displayName: user.displayName || '',
          idToken: tokenResult.token
        };
        return this.finalizeSocialLogin(normalized, method);
      })
    );
  }

  private finalizeSocialLogin(user: NormalizedSocialUser, method: StoredAuthData['authMethod']) {
    const tokenExpirationTime = new Date(Date.now() + 60 * 60 * 1000);
    const sessionExpirationTime = new Date(Date.now() + SESSION_DURATION_MS);
    const appUser = new User(user.uid, user.email, user.idToken, tokenExpirationTime);

    this.currentAuthMethod = method;
    this._user.next(appUser);
    this.storeAuthData({
      userId: user.uid,
      token: user.idToken,
      tokenExpirationDate: tokenExpirationTime.toISOString(),
      sessionExpirationDate: sessionExpirationTime.toISOString(),
      email: user.email,
      authMethod: method
    });
    this.scheduleTokenRefresh(tokenExpirationTime, sessionExpirationTime);

    return this.fetchUserProfile(user.uid, user.idToken).pipe(
      switchMap(profile => {
        if (profile) {
          return of(profile);
        }
        const seedProfile: UserProfile = {
          fullName: user.displayName,
          email: user.email
        };
        if (user.phone) seedProfile.phone = user.phone;
        return this.saveUserProfile(user.uid, user.idToken, seedProfile).pipe(
          map(() => seedProfile)
        );
      })
    );
  }

  // ---------------------------------------------------------------------------
  // Phone number sign-in (SMS code). Firebase creates the account on the first
  // sign-in, so the same flow is both "log in" and "sign up".
  //   1. startPhoneSignIn('+25884...') sends the SMS. On Android the code can be
  //      read automatically: then it resolves with the profile straight away.
  //   2. Otherwise the user types the code and confirmPhoneCode(code) finishes.
  // On the web Firebase asks for an invisible reCAPTCHA, drawn in the element
  // with the id given (it must exist on the page).
  // ---------------------------------------------------------------------------

  async startPhoneSignIn(phoneNumber: string, recaptchaElementId: string): Promise<UserProfile | 'code-sent'> {
    this.lastSignInError = '';
    if (Capacitor.isNativePlatform()) {
      await FirebaseAuthentication.removeAllListeners();
      return new Promise<UserProfile | 'code-sent'>((resolve, reject) => {
        FirebaseAuthentication.addListener('phoneCodeSent', e => {
          this.phoneVerificationId = e.verificationId;
          resolve('code-sent');
        });
        FirebaseAuthentication.addListener('phoneVerificationCompleted', () => {
          // Android read the SMS itself: the user is already signed in.
          this.finishNativePhone(phoneNumber).then(p => p ? resolve(p) : reject(new Error(this.lastSignInError)));
        });
        FirebaseAuthentication.addListener('phoneVerificationFailed', e => {
          this.lastSignInError = errorCode(e);
          reject(new Error(this.lastSignInError));
        });
        FirebaseAuthentication.signInWithPhoneNumber({ phoneNumber }).catch(err => {
          this.lastSignInError = errorCode(err);
          reject(err);
        });
      });
    }

    this.ensureFirebaseApp();
    const auth = getAuth();
    try {
      if (!this.recaptcha) {
        this.recaptcha = new RecaptchaVerifier(auth, recaptchaElementId, { size: 'invisible' });
      }
      this.phoneConfirmation = await signInWithPhoneNumber(auth, phoneNumber, this.recaptcha);
      return 'code-sent';
    } catch (err) {
      this.lastSignInError = errorCode(err);
      // A used or expired reCAPTCHA cannot be reused: start a fresh one next time.
      this.recaptcha?.clear();
      this.recaptcha = null;
      throw err;
    }
  }

  async confirmPhoneCode(code: string, phoneNumber: string): Promise<UserProfile | null> {
    this.lastSignInError = '';
    try {
      if (Capacitor.isNativePlatform()) {
        await FirebaseAuthentication.confirmVerificationCode({
          verificationId: this.phoneVerificationId,
          verificationCode: code
        });
        return await this.finishNativePhone(phoneNumber);
      }
      if (!this.phoneConfirmation) throw new Error('no-code-requested');
      const credential = await this.phoneConfirmation.confirm(code);
      const idToken = await credential.user.getIdToken();
      return await firstValueFrom(this.finalizeSocialLogin({
        uid: credential.user.uid,
        email: credential.user.email || '',
        displayName: credential.user.displayName || '',
        idToken,
        phone: credential.user.phoneNumber || phoneNumber
      }, 'phone'));
    } catch (err) {
      this.lastSignInError = this.lastSignInError || errorCode(err);
      return null;
    }
  }

  private async finishNativePhone(phoneNumber: string): Promise<UserProfile | null> {
    try {
      const { user } = await FirebaseAuthentication.getCurrentUser();
      const { token } = await FirebaseAuthentication.getIdToken();
      if (!user || !token) throw new Error('no-user');
      return await firstValueFrom(this.finalizeSocialLogin({
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || '',
        idToken: token,
        phone: user.phoneNumber || phoneNumber
      }, 'phone'));
    } catch (err) {
      this.lastSignInError = errorCode(err);
      return null;
    }
  }

  signOutSocial() {
    if (Capacitor.isNativePlatform()) {
      return from(FirebaseAuthentication.signOut()).pipe(
        catchError(err => {
          console.error('[AuthService] signOutSocial (native) failed:', err);
          return of(null);
        })
      );
    }
    return from(getAuth().signOut()).pipe(
      catchError(err => {
        console.error('[AuthService] signOutSocial (web) failed:', err);
        return of(null);
      })
    );
  }

  sendVerificationEmail(idToken: string) {
    return this.http.post(
      `https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${environment.firebaseAPIKey}`,
      { requestType: 'VERIFY_EMAIL', idToken }
    );
  }

  checkEmailVerified(idToken: string) {
    return this.http.post<any>(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${environment.firebaseAPIKey}`,
      { idToken }
    ).pipe(map((res: any) => res.users[0].emailVerified as boolean));
  }

  saveUserProfile(userId: string, token: string, profileData: any) {
    return this.http.put(
      `${RTDB_BASE}/users/${userId}.json?auth=${token}`,
      profileData
    ).pipe(
      tap(() => this._userProfile.next(profileData)),
      catchError(err => {
        console.error('[AuthService] saveUserProfile failed:', err);
        return of(null);
      })
    );
  }

  fetchUserProfile(userId: string, token: string) {
    return this.http.get<UserProfile>(
      `${RTDB_BASE}/users/${userId}.json?auth=${token}`
    ).pipe(
      tap((profile: UserProfile) => {
        console.log('[AuthService] fetchUserProfile result:', profile);
        this._userProfile.next(profile || null);
      }),
      catchError(err => {
        console.error('[AuthService] fetchUserProfile failed:', err);
        this._userProfile.next(null);
        return of(null);
      })
    );
  }

  /**
   * Deletes the signed-in account (Google Play requires it in the app).
   * The sign-in account goes first; the server (onAuthUserDeleted) then removes the profile and
   * private data and takes the user's entities off the public list. The profile is also removed
   * here, in case the server is not deployed yet. Returns an error code, or null when done:
   * 'CREDENTIAL_TOO_OLD_LOGIN_AGAIN' means the person must sign in again first.
   */
  async deleteAccount(): Promise<string | null> {
    const user = this._user.value;
    if (!user?.token) {
      return 'NOT_SIGNED_IN';
    }
    try {
      await new Promise((resolve, reject) => this.http.post(
        `https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${environment.firebaseAPIKey}`,
        { idToken: user.token }
      ).subscribe({ next: resolve, error: reject }));
    } catch (e: any) {
      return e?.error?.error?.message || (e?.status === 0 ? 'NETWORK' : 'UNKNOWN');
    }
    for (const node of ['users', 'paymentProofs']) {
      await new Promise(r => this.http.delete(`${RTDB_BASE}/${node}/${user.id}.json?auth=${user.token}`)
        .subscribe({ next: r, error: r }));
    }
    localStorage.removeItem('sd_health_profile'); // the health profile only ever lived on this device
    this.logout();
    return null;
  }

  logout() {
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    this._user.next(null);
    this._userProfile.next(null);
    this.currentAuthMethod = null;
    Preferences.remove({ key: 'authData' });
    // The saved copies of server data belong to this user: another person may use
    // the device next. (Changes not yet sent are kept and sent at this user's next login.)
    this.offlineData.clearCache();
    this.signOutSocial().subscribe();
  }

  ngOnDestroy() {
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
  }

  /**
   * Schedules a SILENT token refresh shortly before the raw Firebase ID
   * token expires (~1hr), rather than logging the user out. Only forces a
   * real logout once the 7-day app-level session boundary is reached.
   */
  private scheduleTokenRefresh(tokenExpiration: Date, sessionExpiration: Date) {
    if (this.refreshTimer) clearTimeout(this.refreshTimer);

    if (sessionExpiration <= new Date()) {
      this.logout();
      return;
    }

    const msUntilRefresh = Math.max(
      tokenExpiration.getTime() - Date.now() - TOKEN_REFRESH_MARGIN_MS,
      0
    );

    this.refreshTimer = setTimeout(() => {
      this.performSilentRefresh(sessionExpiration);
    }, msUntilRefresh);
  }

  private performSilentRefresh(sessionExpiration: Date) {
    if (sessionExpiration <= new Date()) {
      this.logout();
      return;
    }

    if (this.currentAuthMethod === 'password') {
      Preferences.get({ key: 'authData' }).then(stored => {
        if (!stored?.value) { this.logout(); return; }
        const parsed = JSON.parse(stored.value) as StoredAuthData;
        if (!parsed.refreshToken) { this.logout(); return; }
        this.refreshEmailPasswordToken(parsed.refreshToken, sessionExpiration).subscribe({
          error: err => this.handleRefreshFailure(err, sessionExpiration)
        });
      });
      return;
    }

    // Social: ask the native/web SDK for a fresh token (it manages its own
    // long-lived session internally, so this should succeed as long as the
    // user hasn't explicitly signed out of that provider elsewhere).
    const refresh$ = Capacitor.isNativePlatform()
      ? from(FirebaseAuthentication.getIdToken({ forceRefresh: true })).pipe(map(r => r.token))
      : from(getAuth().currentUser?.getIdToken(true) ?? Promise.reject('no current user'));

    refresh$.pipe(
      switchMap(newToken => {
        const currentUser = this._user.value;
        if (!currentUser) return of(null);

        const newTokenExpiration = new Date(Date.now() + 60 * 60 * 1000);
        const updatedUser = new User(currentUser.id, currentUser.email, newToken, newTokenExpiration);
        this._user.next(updatedUser);
        this.storeAuthData({
          userId: currentUser.id,
          token: newToken,
          tokenExpirationDate: newTokenExpiration.toISOString(),
          sessionExpirationDate: sessionExpiration.toISOString(),
          email: currentUser.email,
          authMethod: this.currentAuthMethod!
        });
        this.scheduleTokenRefresh(newTokenExpiration, sessionExpiration);
        return of(newToken);
      }),
      catchError(err => {
        console.error('[AuthService] Silent social token refresh failed:', err);
        this.handleRefreshFailure(err, sessionExpiration);
        return of(null);
      })
    ).subscribe();
  }

  /**
   * Without network the token cannot be renewed, but that is no reason to log
   * the user out: the app keeps working with the data saved on the device, and
   * the token is renewed as soon as the connection comes back. Only a real
   * refusal (revoked account, changed password...) logs the user out.
   */
  private handleRefreshFailure(err: unknown, sessionExpiration: Date) {
    if (!this.isNetworkFailure(err)) {
      this.logout();
      return;
    }
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    if (!this.network.deviceSaysOnline) {
      this.network.online$.pipe(filter(online => online), take(1)).subscribe(() => {
        if (this._user.value) this.performSilentRefresh(sessionExpiration);
      });
    } else {
      // "Connected" but nothing gets through: try again in a minute.
      this.refreshTimer = setTimeout(() => this.performSilentRefresh(sessionExpiration), 60 * 1000);
    }
  }

  private isNetworkFailure(err: unknown): boolean {
    if (!this.network.deviceSaysOnline) return true;
    if (err instanceof HttpErrorResponse) return err.status === 0;
    const e = err as { code?: string; message?: string } | null;
    const text = String((e && (e.code || e.message)) || err || '').toLowerCase();
    return text.includes('network') || text.includes('timeout') || text.includes('unavailable');
  }

  private refreshEmailPasswordToken(refreshToken: string, sessionExpiration: Date) {
    return this.http.post<any>(
      `https://securetoken.googleapis.com/v1/token?key=${environment.firebaseAPIKey}`,
      `grant_type=refresh_token&refresh_token=${refreshToken}`,
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    ).pipe(
      tap(res => {
        const newTokenExpiration = new Date(Date.now() + Number(res.expires_in) * 1000);
        const updatedUser = new User(res.user_id, this._user.value?.email || '', res.id_token, newTokenExpiration);
        this.currentAuthMethod = 'password';
        this._user.next(updatedUser);
        this.storeAuthData({
          userId: res.user_id,
          token: res.id_token,
          tokenExpirationDate: newTokenExpiration.toISOString(),
          sessionExpirationDate: sessionExpiration.toISOString(),
          email: this._user.value?.email || '',
          refreshToken: res.refresh_token,
          authMethod: 'password'
        });
        this.scheduleTokenRefresh(newTokenExpiration, sessionExpiration);
      })
    );
  }

  private setUserData(userData: AuthResponseData) {
    const tokenExpirationTime = new Date(Date.now() + +userData.expiresIn * 1000);
    const sessionExpirationTime = new Date(Date.now() + SESSION_DURATION_MS);
    const user = new User(userData.localId, userData.email, userData.idToken, tokenExpirationTime);

    this.currentAuthMethod = 'password';
    this._user.next(user);
    this.storeAuthData({
      userId: userData.localId,
      token: userData.idToken,
      tokenExpirationDate: tokenExpirationTime.toISOString(),
      sessionExpirationDate: sessionExpirationTime.toISOString(),
      email: userData.email,
      refreshToken: userData.refreshToken,
      authMethod: 'password'
    });
    this.scheduleTokenRefresh(tokenExpirationTime, sessionExpirationTime);
  }

  private storeAuthData(data: StoredAuthData) {
    Preferences.set({ key: 'authData', value: JSON.stringify(data) });
  }
}

/** A short code for a sign-in error: Firebase "auth/xxx", Google "10", or the message. */
function errorCode(err: unknown): string {
  const e = err as { code?: string | number; message?: string } | null;
  const raw = String((e && (e.code ?? e.message)) || err || 'unknown');
  return raw.replace(/^auth\//, '').slice(0, 80);
}
