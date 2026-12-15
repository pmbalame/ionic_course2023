# create-web-only-files.ps1
#
# Auto-generates all the files needed for the Profile page, Admin/
# WebOnly guards, and the shared CountryPicker component. Run this
# from your project root:
#
#   C:\dev\own\ionic_course2023> .\create-web-only-files.ps1
#
# If PowerShell blocks it from running:
#   Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
#   then re-run this script.

Write-Host "Creating directories..." -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path "src/app/profile" | Out-Null
New-Item -ItemType Directory -Force -Path "src/app/shared/admin" | Out-Null
New-Item -ItemType Directory -Force -Path "src/app/shared/country-picker" | Out-Null
New-Item -ItemType Directory -Force -Path "src/app/shared/platform" | Out-Null

Write-Host "Writing files..." -ForegroundColor Cyan

Write-Host "  src/app/shared/platform/platform.service.ts"
Set-Content -Path "src/app/shared/platform/platform.service.ts" -Encoding UTF8 -Value @'
import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';

/**
 * Central place to check whether the app is running as a native
 * Capacitor app (Android/iOS build) or in a browser (web - including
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
'@

Write-Host "  src/app/shared/platform/web-only.directive.ts"
Set-Content -Path "src/app/shared/platform/web-only.directive.ts" -Encoding UTF8 -Value @'
import { Directive, TemplateRef, ViewContainerRef, OnInit } from '@angular/core';
import { PlatformService } from './platform.service';

/**
 * Structural directive to show content only when running in a browser
 * (web-only features: Admin dashboard, Host tools, Reports/analytics,
 * Customer support). Hidden entirely in the native Android/iOS app build.
 *
 * Usage:
 *   <ion-item *appWebOnly routerLink="/admin">Admin Dashboard</ion-item>
 *
 * Note: this only hides the UI entry point. It does NOT stop someone
 * from navigating straight to a web-only route via a direct URL - pair
 * this with WebOnlyGuard on the actual route for real protection.
 */
@Directive({
  selector: '[appWebOnly]'
})
export class WebOnlyDirective implements OnInit {
  constructor(
    private templateRef: TemplateRef<any>,
    private viewContainer: ViewContainerRef,
    private platformService: PlatformService
  ) {}

  ngOnInit() {
    if (this.platformService.isWeb) {
      this.viewContainer.createEmbeddedView(this.templateRef);
    } else {
      this.viewContainer.clear();
    }
  }
}
'@

Write-Host "  src/app/shared/platform/web-only.guard.ts"
Set-Content -Path "src/app/shared/platform/web-only.guard.ts" -Encoding UTF8 -Value @'
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { PlatformService } from './platform.service';

/**
 * Route guard for web-only sections (Admin dashboard, Host tools,
 * Reports/analytics, Customer support). Blocks navigation if the app is
 * running as a native Android/iOS build, redirecting back to the
 * discover page instead.
 *
 * This is the real enforcement - WebOnlyDirective only hides UI entry
 * points (menu items, buttons), it doesn't stop someone from navigating
 * straight to a web-only route via a direct URL or deep link. Always
 * pair the two: directive to hide the link, guard to block the route.
 *
 * Usage in a routing module:
 *   {
 *     path: 'admin',
 *     canActivate: [webOnlyGuard],
 *     loadChildren: () => import('./admin/admin.module').then(m => m.AdminPageModule)
 *   }
 */
export const webOnlyGuard: CanActivateFn = (route, state) => {
  const platformService = inject(PlatformService);
  const router = inject(Router);

  if (platformService.isWeb) {
    return true;
  }
  return router.createUrlTree(['/places/tabs/discover']);
};
'@

Write-Host "  src/app/shared/admin/admin.service.ts"
Set-Content -Path "src/app/shared/admin/admin.service.ts" -Encoding UTF8 -Value @'
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, combineLatest } from 'rxjs';
import { map, switchMap, catchError, shareReplay } from 'rxjs/operators';
import { AuthService, UserProfile } from '../../auth/auth.service';

export interface AdminUserListItem {
  uid: string;
  profile: UserProfile;
  role: 'admin' | null;
}

const RTDB_BASE = 'https://ioniccourse2023-default-rtdb.firebaseio.com';

/**
 * Handles role checking and user/role management for admins.
 *
 * SECURITY MODEL:
 * - Roles live at roles/{uid} in Realtime Database, completely separate
 *   from users/{uid} (the self-editable profile data).
 * - Users can NEVER write their own roles/{uid} entry - this is enforced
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
  constructor(private http: HttpClient, private authService: AuthService) {}

  /**
   * Emits true if the currently logged-in user has the admin role.
   * Use this to conditionally show admin UI (menu entries, buttons, etc.)
   * - but remember this is a UI convenience only. The real enforcement
   * happens in Firebase Security Rules; never rely on this alone to
   * protect sensitive operations.
   */
  get isCurrentUserAdmin$(): Observable<boolean> {
    return combineLatest([this.authService.userId, this.authService.token]).pipe(
      switchMap(([userId, token]) => {
        if (!userId || !token) {
          return of(false);
        }
        return this.http.get<string | null>(
          `${RTDB_BASE}/roles/${userId}.json?auth=${token}`
        ).pipe(
          map(role => role === 'admin'),
          catchError(err => {
            console.error('[AdminService] Failed to check admin role:', err);
            return of(false);
          })
        );
      }),
      shareReplay(1)
    );
  }

  /**
   * Promotes a user to admin. Will only succeed if the CURRENT user is
   * already an admin - Firebase Security Rules reject this write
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
   * current user to be an admin - the users/ root read is restricted to
   * admins (and each user reading their own record) by Security Rules.
   */
  listAllUsers(): Observable<AdminUserListItem[]> {
    return this.authService.token.pipe(
      switchMap(token => {
        if (!token) {
          return of([]);
        }
        const users$ = this.http.get<{ [uid: string]: UserProfile }>(
          `${RTDB_BASE}/users.json?auth=${token}`
        );
        const roles$ = this.http.get<{ [uid: string]: 'admin' }>(
          `${RTDB_BASE}/roles.json?auth=${token}`
        );

        return combineLatest([users$, roles$]).pipe(
          map(([users, roles]) => {
            if (!users) {
              return [];
            }
            return Object.keys(users).map(uid => ({
              uid,
              profile: users[uid],
              role: roles && roles[uid] === 'admin' ? 'admin' as const : null
            }));
          }),
          catchError(err => {
            console.error('[AdminService] listAllUsers failed:', err);
            return of([]);
          })
        );
      })
    );
  }
}
'@

Write-Host "  src/app/shared/admin/admin.guard.ts"
Set-Content -Path "src/app/shared/admin/admin.guard.ts" -Encoding UTF8 -Value @'
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs/operators';
import { AdminService } from './admin.service';

/**
 * Route guard for admin-only sections (Admin dashboard, Reports).
 * Checks AdminService.isCurrentUserAdmin$, which reads the protected
 * roles/{uid} path in Realtime Database (not user-editable - see
 * AdminService for the full security model). Redirects non-admins back
 * to the discover page.
 *
 * Usually paired with webOnlyGuard on the same route, since these
 * sections are also web-only:
 *   canActivate: [webOnlyGuard, adminGuard]
 */
export const adminGuard: CanActivateFn = (route, state) => {
  const adminService = inject(AdminService);
  const router = inject(Router);

  return adminService.isCurrentUserAdmin$.pipe(
    map(isAdmin => isAdmin ? true : router.createUrlTree(['/places/tabs/discover']))
  );
};
'@

Write-Host "  src/app/profile/profile.page.ts"
Set-Content -Path "src/app/profile/profile.page.ts" -Encoding UTF8 -Value @'
import { Component, OnInit, OnDestroy } from '@angular/core';
import { ModalController, AlertController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { take } from 'rxjs/operators';
import { AuthService, UserProfile } from '../auth/auth.service';
import { GeonamesService, GeoPlace } from '../shared/geonames/geonames.service';
import { CountryPickerModalComponent, PickerItem } from '../shared/country-picker/country-picker.component';

@Component({
  selector: 'app-profile',
  templateUrl: './profile.page.html',
  styleUrls: ['./profile.page.scss']
})
export class ProfilePage implements OnInit, OnDestroy {
  profile: UserProfile = {};
  isLoading = true;
  isSaving = false;

  countries: GeoPlace[] = [];
  provinces: GeoPlace[] = [];
  isLoadingCountries = true;
  isLoadingProvinces = false;

  private userId: string | null = null;
  private token: string | null = null;
  private profileSub = new Subscription();

  constructor(
    private authService: AuthService,
    private geonamesService: GeonamesService,
    private modalCtrl: ModalController,
    private alertCtrl: AlertController,
    private translate: TranslateService
  ) {}

  ngOnInit() {
    this.geonamesService.getCountries().subscribe(list => {
      this.countries = list;
      this.isLoadingCountries = false;
      // If the saved profile already loaded before countries did, load
      // the matching provinces now that we can look the country up.
      if (this.profile.country) {
        this.loadProvincesForSavedCountry();
      }
    });

    this.authService.userId.pipe(take(1)).subscribe(uid => this.userId = uid);
    this.authService.token.pipe(take(1)).subscribe(t => this.token = t);

    this.profileSub = this.authService.userProfile.subscribe(profile => {
      this.profile = profile ? { ...profile } : {};
      this.isLoading = false;
      if (this.profile.country && this.countries.length) {
        this.loadProvincesForSavedCountry();
      }
    });
  }

  ngOnDestroy() {
    this.profileSub.unsubscribe();
  }

  private loadProvincesForSavedCountry() {
    const match = this.countries.find(c => c.name === this.profile.country);
    if (!match) {
      return;
    }
    this.isLoadingProvinces = true;
    this.geonamesService.getChildren(match.geonameId).subscribe(list => {
      this.provinces = list;
      this.isLoadingProvinces = false;
    });
  }

  async openNationalityPicker() {
    if (this.isLoadingCountries) {
      return;
    }
    const items: PickerItem[] = this.countries.map(c => ({ id: c.geonameId, name: c.name }));
    const modal = await this.modalCtrl.create({
      component: CountryPickerModalComponent,
      componentProps: { items, title: this.translate.instant('profile.selectNationality') }
    });
    modal.onDidDismiss().then(res => {
      if (res.role === 'selected' && res.data) {
        this.profile.nationality = (res.data as PickerItem).name;
      }
    });
    await modal.present();
  }

  async openCountryPicker() {
    if (this.isLoadingCountries) {
      return;
    }
    const items: PickerItem[] = this.countries.map(c => ({ id: c.geonameId, name: c.name }));
    const modal = await this.modalCtrl.create({
      component: CountryPickerModalComponent,
      componentProps: { items, title: this.translate.instant('profile.selectCountry') }
    });
    modal.onDidDismiss().then(res => {
      if (res.role === 'selected' && res.data) {
        const selected = res.data as PickerItem;
        this.profile.country = selected.name;
        this.profile.city = '';
        this.provinces = [];
        this.isLoadingProvinces = true;
        this.geonamesService.getChildren(selected.id).subscribe(list => {
          this.provinces = list;
          this.isLoadingProvinces = false;
        });
      }
    });
    await modal.present();
  }

  async openProvincePicker() {
    if (!this.profile.country || this.isLoadingProvinces || this.provinces.length === 0) {
      return;
    }
    const items: PickerItem[] = this.provinces.map(p => ({ id: p.geonameId, name: p.name }));
    const modal = await this.modalCtrl.create({
      component: CountryPickerModalComponent,
      componentProps: { items, title: this.translate.instant('profile.selectProvince') }
    });
    modal.onDidDismiss().then(res => {
      if (res.role === 'selected' && res.data) {
        this.profile.city = (res.data as PickerItem).name;
      }
    });
    await modal.present();
  }

  saveProfile() {
    if (!this.userId || !this.token) {
      return;
    }
    this.isSaving = true;
    this.authService.saveUserProfile(this.userId, this.token, this.profile).subscribe(() => {
      this.isSaving = false;
      this.showAlert(this.translate.instant('profile.savedMessage'));
    });
  }

  private showAlert(message: string) {
    this.alertCtrl.create({
      header: this.translate.instant('auth.notice'),
      message,
      buttons: [this.translate.instant('auth.okay')]
    }).then(a => a.present());
  }
}
'@

Write-Host "  src/app/profile/profile.page.html"
Set-Content -Path "src/app/profile/profile.page.html" -Encoding UTF8 -Value @'
<ion-header [translucent]="true">
  <ion-toolbar>
    <ion-buttons slot="start">
      <ion-back-button defaultHref="/places/tabs/discover"></ion-back-button>
    </ion-buttons>
    <ion-title>{{ 'profile.title' | translate }}</ion-title>
  </ion-toolbar>
</ion-header>

<ion-content [fullscreen]="true" padding>
  <ion-grid *ngIf="isLoading">
    <ion-row>
      <ion-col size="12" text-center>
        <ion-spinner color="primary"></ion-spinner>
      </ion-col>
    </ion-row>
  </ion-grid>

  <ion-grid *ngIf="!isLoading">
    <ion-row>
      <ion-col size-sm="6" offset-sm="3">

        <ion-list>
          <ion-list-header>{{ 'profile.basicSection' | translate }}</ion-list-header>

          <ion-item>
            <ion-label position="floating">{{ 'auth.fullName' | translate }}</ion-label>
            <ion-input type="text" [(ngModel)]="profile.fullName" name="fullName"></ion-input>
          </ion-item>

          <ion-item>
            <ion-label position="floating">{{ 'profile.birthday' | translate }}</ion-label>
            <ion-input type="date" [(ngModel)]="profile.birthday" name="birthday"></ion-input>
          </ion-item>

          <ion-item>
            <ion-label>{{ 'auth.gender' | translate }}</ion-label>
            <ion-select [(ngModel)]="profile.gender" name="gender" [placeholder]="'auth.selectGender' | translate">
              <ion-select-option value="male">{{ 'auth.male' | translate }}</ion-select-option>
              <ion-select-option value="female">{{ 'auth.female' | translate }}</ion-select-option>
              <ion-select-option value="other">{{ 'auth.otherGender' | translate }}</ion-select-option>
              <ion-select-option value="prefer_not">{{ 'auth.preferNotToSay' | translate }}</ion-select-option>
            </ion-select>
          </ion-item>

          <ion-item button detail [disabled]="isLoadingCountries" (click)="openNationalityPicker()">
            <ion-label>
              <h3>{{ 'auth.nationality' | translate }}</h3>
              <p>{{ profile.nationality || ('auth.selectNationality' | translate) }}</p>
            </ion-label>
            <ion-spinner *ngIf="isLoadingCountries" name="dots" slot="end"></ion-spinner>
          </ion-item>

          <ion-item>
            <ion-label position="floating">{{ 'auth.idNumber' | translate }}</ion-label>
            <ion-input type="text" [(ngModel)]="profile.idNumber" name="idNumber"></ion-input>
          </ion-item>

          <ion-item>
            <ion-label position="floating">{{ 'auth.occupation' | translate }}</ion-label>
            <ion-input type="text" [(ngModel)]="profile.occupation" name="occupation"></ion-input>
          </ion-item>
        </ion-list>

        <ion-list>
          <ion-list-header>{{ 'profile.contactSection' | translate }}</ion-list-header>

          <ion-item>
            <ion-label position="floating">{{ 'auth.phone' | translate }}</ion-label>
            <ion-input type="tel" [(ngModel)]="profile.phone" name="phone"></ion-input>
          </ion-item>

          <ion-item>
            <ion-label position="floating">{{ 'auth.emergencyPhone' | translate }}</ion-label>
            <ion-input type="tel" [(ngModel)]="profile.emergencyPhone" name="emergencyPhone"></ion-input>
          </ion-item>

          <ion-item button detail [disabled]="isLoadingCountries" (click)="openCountryPicker()">
            <ion-label>
              <h3>{{ 'auth.country' | translate }}</h3>
              <p>{{ profile.country || ('auth.selectCountry' | translate) }}</p>
            </ion-label>
            <ion-spinner *ngIf="isLoadingCountries" name="dots" slot="end"></ion-spinner>
          </ion-item>

          <ion-item button detail [disabled]="!profile.country || isLoadingProvinces || provinces.length === 0" (click)="openProvincePicker()">
            <ion-label>
              <h3>{{ 'auth.province' | translate }}</h3>
              <p>{{ profile.city || ('auth.selectProvince' | translate) }}</p>
            </ion-label>
            <ion-spinner *ngIf="isLoadingProvinces" name="dots" slot="end"></ion-spinner>
          </ion-item>
        </ion-list>

        <ion-list>
          <ion-list-header>{{ 'profile.paymentSection' | translate }}</ion-list-header>

          <ion-item>
            <ion-label>{{ 'auth.paymentMethod' | translate }}</ion-label>
            <ion-select [(ngModel)]="profile.paymentMethod" name="paymentMethod" [placeholder]="'auth.selectMethod' | translate">
              <ion-select-option value="mpesa">{{ 'auth.mpesa' | translate }}</ion-select-option>
              <ion-select-option value="visa">{{ 'auth.visa' | translate }}</ion-select-option>
              <ion-select-option value="mastercard">{{ 'auth.mastercard' | translate }}</ion-select-option>
              <ion-select-option value="bank">{{ 'auth.bankTransfer' | translate }}</ion-select-option>
            </ion-select>
          </ion-item>

          <ion-item>
            <ion-label position="floating">{{ 'auth.accountNumber' | translate }}</ion-label>
            <ion-input type="text" [(ngModel)]="profile.paymentAccount" name="paymentAccount"></ion-input>
          </ion-item>

          <ion-item>
            <ion-label position="floating">{{ 'auth.accountHolderName' | translate }}</ion-label>
            <ion-input type="text" [(ngModel)]="profile.paymentName" name="paymentName"></ion-input>
          </ion-item>
        </ion-list>

        <ion-button expand="block" color="primary" [disabled]="isSaving" (click)="saveProfile()">
          <ion-spinner *ngIf="isSaving" name="dots" slot="start"></ion-spinner>
          {{ 'profile.saveButton' | translate }}
        </ion-button>

      </ion-col>
    </ion-row>
  </ion-grid>
</ion-content>
'@

Write-Host "  src/app/profile/profile.page.scss"
Set-Content -Path "src/app/profile/profile.page.scss" -Encoding UTF8 -Value @'
ion-list-header {
  font-weight: 600;
  color: var(--ion-color-primary);
  margin-top: 12px;
}
'@

Write-Host "  src/app/profile/profile.module.ts"
Set-Content -Path "src/app/profile/profile.module.ts" -Encoding UTF8 -Value @'
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';

import { ProfilePageRoutingModule } from './profile-routing.module';
import { ProfilePage } from './profile.page';
import { CountryPickerModule } from '../shared/country-picker/country-picker.module';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    TranslateModule,
    ProfilePageRoutingModule,
    CountryPickerModule
  ],
  declarations: [ProfilePage]
})
export class ProfilePageModule {}
'@

Write-Host "  src/app/profile/profile-routing.module.ts"
Set-Content -Path "src/app/profile/profile-routing.module.ts" -Encoding UTF8 -Value @'
import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';
import { ProfilePage } from './profile.page';

const routes: Routes = [
  {
    path: '',
    component: ProfilePage
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class ProfilePageRoutingModule {}
'@

Write-Host "  src/app/shared/country-picker/country-picker.component.ts"
Set-Content -Path "src/app/shared/country-picker/country-picker.component.ts" -Encoding UTF8 -Value @'
import { Component, Input, OnInit } from '@angular/core';
import { ModalController } from '@ionic/angular';

export interface PickerItem {
  id: any;
  name: string;
}

/**
 * Generic searchable list modal. Used for Nationality, Country, and
 * Province/State pickers on the signup form (and reusable anywhere else
 * a "search a long list, tap to select" UI is needed).
 *
 * Usage:
 *   const modal = await this.modalCtrl.create({
 *     component: CountryPickerModalComponent,
 *     componentProps: { items: [{ id, name }, ...], title: 'Select Country' }
 *   });
 *   modal.onDidDismiss().then(res => {
 *     if (res.role === 'selected') { ... res.data is the chosen PickerItem ... }
 *   });
 *   await modal.present();
 */
@Component({
  selector: 'app-country-picker-modal',
  templateUrl: './country-picker.component.html',
  styleUrls: ['./country-picker.component.scss']
})
export class CountryPickerModalComponent implements OnInit {
  @Input() items: PickerItem[] = [];
  @Input() title = 'Select';

  filteredItems: PickerItem[] = [];

  constructor(private modalCtrl: ModalController) {}

  ngOnInit() {
    this.filteredItems = this.items;
  }

  onSearchChange(event: CustomEvent) {
    const term = ((event.detail as any)?.value || '').toLowerCase().trim();
    this.filteredItems = term
      ? this.items.filter(item => item.name.toLowerCase().includes(term))
      : this.items;
  }

  selectItem(item: PickerItem) {
    this.modalCtrl.dismiss(item, 'selected');
  }

  dismiss() {
    this.modalCtrl.dismiss(null, 'cancel');
  }
}
'@

Write-Host "  src/app/shared/country-picker/country-picker.component.html"
Set-Content -Path "src/app/shared/country-picker/country-picker.component.html" -Encoding UTF8 -Value @'
<ion-header>
  <ion-toolbar>
    <ion-title>{{ title }}</ion-title>
    <ion-buttons slot="end">
      <ion-button (click)="dismiss()">Close</ion-button>
    </ion-buttons>
  </ion-toolbar>
  <ion-toolbar>
    <ion-searchbar
      [debounce]="150"
      placeholder="Search..."
      (ionInput)="onSearchChange($event)"
      autocomplete="off">
    </ion-searchbar>
  </ion-toolbar>
</ion-header>

<ion-content>
  <ion-list>
    <ion-item button detail *ngFor="let item of filteredItems" (click)="selectItem(item)">
      <ion-label>{{ item.name }}</ion-label>
    </ion-item>

    <ion-item *ngIf="filteredItems.length === 0" lines="none">
      <ion-label color="medium">No results found</ion-label>
    </ion-item>
  </ion-list>
</ion-content>
'@

Write-Host "  src/app/shared/country-picker/country-picker.component.scss"
Set-Content -Path "src/app/shared/country-picker/country-picker.component.scss" -Encoding UTF8 -Value @'
ion-searchbar {
  padding-bottom: 8px;
}
'@

Write-Host "  src/app/shared/country-picker/country-picker.module.ts"
Set-Content -Path "src/app/shared/country-picker/country-picker.module.ts" -Encoding UTF8 -Value @'
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { CountryPickerModalComponent } from './country-picker.component';

/**
 * A non-standalone Angular component can only be declared in ONE NgModule.
 * Since CountryPickerModalComponent is used by both AuthPageModule and
 * ProfilePageModule (and possibly more feature modules later), it's
 * declared once here and both feature modules IMPORT this module instead
 * of re-declaring the component themselves.
 */
@NgModule({
  imports: [CommonModule, IonicModule],
  declarations: [CountryPickerModalComponent],
  exports: [CountryPickerModalComponent]
})
export class CountryPickerModule {}
'@

Write-Host ""
Write-Host "Done. All 14 files created." -ForegroundColor Green
Write-Host "Next: run ionic serve and send me the output." -ForegroundColor Green