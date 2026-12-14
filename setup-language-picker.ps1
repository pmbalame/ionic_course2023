<#
  setup-language-picker.ps1
  Run this from your project root (C:\dev\own\ionic_course2023).

  What it does:
    1. Creates src/app/shared/language-picker/ with the new component + module
    2. Patches auth.page.ts, auth.page.html, and auth.module.ts to wire it in

  Safety: for the 3 existing files, it only replaces an EXACT match of the
  known old block. If your file has since changed and no longer matches,
  it will warn you and skip that file instead of guessing.
#>

$ErrorActionPreference = 'Stop'

$root = Get-Location
Write-Host "Running in: $root" -ForegroundColor Cyan

# ---------------------------------------------------------------------------
# 1. Create the new component folder + files
# ---------------------------------------------------------------------------

$pickerDir = "src/app/shared/language-picker"
New-Item -ItemType Directory -Force -Path $pickerDir | Out-Null
Write-Host "Created/confirmed folder: $pickerDir" -ForegroundColor Green

# --- language-picker.component.ts ------------------------------------------
$componentTs = @'
import { Component, Input, OnInit } from '@angular/core';
import { ModalController } from '@ionic/angular';

export interface LanguageOption {
  code: string;
  name: string;
  flagClass: string;
}

interface LanguageGroup {
  letter: string;
  items: LanguageOption[];
}

@Component({
  selector: 'app-language-picker',
  templateUrl: './language-picker.component.html',
})
export class LanguagePickerComponent implements OnInit {
  @Input() languages: LanguageOption[] = [];
  @Input() currentCode: string = '';
  @Input() suggestedCodes: string[] = [];

  searchTerm: string = '';
  groupedLanguages: LanguageGroup[] = [];
  suggestedLanguages: LanguageOption[] = [];

  constructor(private modalCtrl: ModalController) {}

  ngOnInit() {
    this.suggestedLanguages = this.languages.filter(l => this.suggestedCodes.includes(l.code));
    this.groupLanguages(this.languages);
  }

  onSearchChange(event: any) {
    this.searchTerm = event.target.value?.toLowerCase() ?? '';
    const filtered = this.searchTerm
      ? this.languages.filter(l => l.name.toLowerCase().includes(this.searchTerm))
      : this.languages;
    this.groupLanguages(filtered);
  }

  private groupLanguages(list: LanguageOption[]) {
    const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name));
    const map = new Map<string, LanguageOption[]>();
    for (const lang of sorted) {
      const letter = lang.name.charAt(0).toUpperCase();
      if (!map.has(letter)) {
        map.set(letter, []);
      }
      map.get(letter)!.push(lang);
    }
    this.groupedLanguages = Array.from(map.entries()).map(([letter, items]) => ({ letter, items }));
  }

  selectLanguage(lang: LanguageOption) {
    this.modalCtrl.dismiss(lang, 'select');
  }

  dismiss() {
    this.modalCtrl.dismiss(null, 'cancel');
  }
}
'@
Set-Content -Path "$pickerDir/language-picker.component.ts" -Value $componentTs -NoNewline -Encoding UTF8
Write-Host "Wrote language-picker.component.ts" -ForegroundColor Green

# --- language-picker.component.html -----------------------------------------
$componentHtml = @'
<ion-header>
  <ion-toolbar>
    <ion-title>{{ 'auth.selectLanguage' | translate }}</ion-title>
    <ion-buttons slot="end">
      <ion-button (click)="dismiss()">{{ 'common.close' | translate }}</ion-button>
    </ion-buttons>
  </ion-toolbar>
  <ion-toolbar>
    <ion-searchbar
      [debounce]="150"
      [placeholder]="'auth.searchLanguage' | translate"
      (ionInput)="onSearchChange($event)"
      autocomplete="off">
    </ion-searchbar>
  </ion-toolbar>
</ion-header>

<ion-content>
  <ion-list *ngIf="!searchTerm">
    <ion-item-divider>
      <ion-label>{{ 'auth.suggested' | translate }}</ion-label>
    </ion-item-divider>
    <ion-item button detail *ngFor="let lang of suggestedLanguages" (click)="selectLanguage(lang)">
      <span class="flag-icon" [ngClass]="lang.flagClass" slot="start"></span>
      <ion-label>{{ lang.name }}</ion-label>
      <ion-icon *ngIf="lang.code === currentCode" name="checkmark" slot="end" color="primary"></ion-icon>
    </ion-item>
  </ion-list>

  <ion-list>
    <ng-container *ngFor="let group of groupedLanguages">
      <ion-item-divider>
        <ion-label>{{ group.letter }}</ion-label>
      </ion-item-divider>
      <ion-item button detail *ngFor="let lang of group.items" (click)="selectLanguage(lang)">
        <span class="flag-icon" [ngClass]="lang.flagClass" slot="start"></span>
        <ion-label>{{ lang.name }}</ion-label>
        <ion-icon *ngIf="lang.code === currentCode" name="checkmark" slot="end" color="primary"></ion-icon>
      </ion-item>
    </ng-container>

    <ion-item *ngIf="groupedLanguages.length === 0" lines="none">
      <ion-label color="medium">{{ 'auth.noLanguagesFound' | translate }}</ion-label>
    </ion-item>
  </ion-list>
</ion-content>
'@
Set-Content -Path "$pickerDir/language-picker.component.html" -Value $componentHtml -NoNewline -Encoding UTF8
Write-Host "Wrote language-picker.component.html" -ForegroundColor Green

# --- language-picker.module.ts ----------------------------------------------
$moduleTs = @'
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';

import { LanguagePickerComponent } from './language-picker.component';

@NgModule({
  imports: [
    CommonModule,
    IonicModule,
    TranslateModule
  ],
  declarations: [LanguagePickerComponent],
  exports: [LanguagePickerComponent]
})
export class LanguagePickerModule {}
'@
Set-Content -Path "$pickerDir/language-picker.module.ts" -Value $moduleTs -NoNewline -Encoding UTF8
Write-Host "Wrote language-picker.module.ts" -ForegroundColor Green

# ---------------------------------------------------------------------------
# Helper: safely replace an exact block in a file
# ---------------------------------------------------------------------------
function Patch-File {
    param(
        [string]$Path,
        [string]$Old,
        [string]$New,
        [string]$Label
    )

    if (-not (Test-Path $Path)) {
        Write-Host "SKIP: $Label -> file not found at $Path" -ForegroundColor Yellow
        return
    }

    $content = Get-Content -Raw -Path $Path

    if ($content.Contains($Old)) {
        $patched = $content.Replace($Old, $New)
        Set-Content -Path $Path -Value $patched -NoNewline -Encoding UTF8
        Write-Host "PATCHED: $Label" -ForegroundColor Green
    } else {
        Write-Host "SKIP: $Label -> exact match not found (file may have changed). Edit manually." -ForegroundColor Yellow
    }
}

# ---------------------------------------------------------------------------
# 2. Patch auth.page.ts
# ---------------------------------------------------------------------------

$authPageTsPath = "src/app/auth/auth.page.ts"

$oldImports = @'
import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { NgForm } from '@angular/forms';
import { TranslateService } from '@ngx-translate/core';
import { AuthResponseData, AuthService, AuthErrorResponse } from './auth.service';
'@
$newImports = @'
import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController, ModalController } from '@ionic/angular';
import { NgForm } from '@angular/forms';
import { TranslateService } from '@ngx-translate/core';
import { AuthResponseData, AuthService, AuthErrorResponse } from './auth.service';
import { LanguagePickerComponent, LanguageOption } from '../shared/language-picker/language-picker.component';
'@
Patch-File -Path $authPageTsPath -Old $oldImports -New $newImports -Label "auth.page.ts imports"

$oldLanguages = @'
  languages = [
    { code: 'pt', name: 'Portugu\u00EAs (PT)', flagClass: 'fi fi-pt' },
    { code: 'en', name: 'English', flagClass: 'fi fi-gb' }
  ];
'@
$newLanguages = @'
  languages: LanguageOption[] = [
    { code: 'pt', name: 'Portugu\u00EAs (PT)', flagClass: 'fi fi-pt' },
    { code: 'en', name: 'English', flagClass: 'fi fi-gb' },
    { code: 'es', name: 'Espa\u00F1ol', flagClass: 'fi fi-es' },
    { code: 'fr', name: 'Fran\u00E7ais', flagClass: 'fi fi-fr' },
    { code: 'de', name: 'Deutsch', flagClass: 'fi fi-de' },
    { code: 'it', name: 'Italiano', flagClass: 'fi fi-it' },
    { code: 'nl', name: 'Nederlands', flagClass: 'fi fi-nl' },
    { code: 'pl', name: 'Polski', flagClass: 'fi fi-pl' },
    { code: 'el', name: '\u0395\u03BB\u03BB\u03B7\u03BD\u03B9\u03BA\u03AC', flagClass: 'fi fi-gr' },
    { code: 'ru', name: '\u0420\u0443\u0441\u0441\u043A\u0438\u0439', flagClass: 'fi fi-ru' },
    { code: 'ar', name: '\u0627\u0644\u0639\u0631\u0628\u064A\u0629', flagClass: 'fi fi-sa' },
    { code: 'hi', name: '\u0939\u093F\u0928\u094D\u0926\u0940', flagClass: 'fi fi-in' },
    { code: 'id', name: 'Bahasa Indonesia', flagClass: 'fi fi-id' },
    { code: 'fil', name: 'Filipino', flagClass: 'fi fi-ph' },
    { code: 'zh-CN', name: '\u7B80\u4F53\u4E2D\u6587', flagClass: 'fi fi-cn' },
    { code: 'ja', name: '\u65E5\u672C\u8A9E', flagClass: 'fi fi-jp' },
    { code: 'ko', name: '\uD55C\uAD6D\uC5B4', flagClass: 'fi fi-kr' },
    { code: 'sw', name: 'Kiswahili', flagClass: 'fi fi-ke' },
    { code: 'am', name: '\u12A0\u121B\u122D\u129B', flagClass: 'fi fi-et' },
    { code: 'af', name: 'Afrikaans', flagClass: 'fi fi-za' }
  ];
'@
Patch-File -Path $authPageTsPath -Old $oldLanguages -New $newLanguages -Label "auth.page.ts languages array"

$oldConstructor = @'
  constructor(
    private authService: AuthService,
    private router: Router,
    private alertCtrl: AlertController,
    private translate: TranslateService
  ) {}
'@
$newConstructor = @'
  constructor(
    private authService: AuthService,
    private router: Router,
    private alertCtrl: AlertController,
    private translate: TranslateService,
    private modalCtrl: ModalController
  ) {}

  async openLanguagePicker() {
    const modal = await this.modalCtrl.create({
      component: LanguagePickerComponent,
      componentProps: {
        languages: this.languages,
        currentCode: this.currentLanguage.code,
        suggestedCodes: ['pt', 'en']
      },
      breakpoints: [0, 0.75, 1],
      initialBreakpoint: 0.75
    });
    await modal.present();

    const { data, role } = await modal.onWillDismiss();
    if (role === 'select' && data) {
      this.selectLanguage(data.code);
    }
  }
'@
Patch-File -Path $authPageTsPath -Old $oldConstructor -New $newConstructor -Label "auth.page.ts constructor + openLanguagePicker()"

# ---------------------------------------------------------------------------
# 3. Patch auth.page.html
# ---------------------------------------------------------------------------

$authPageHtmlPath = "src/app/auth/auth.page.html"

$oldPopoverBlock = @'
  <div class="language-selector-row" *ngIf="isLogin">
    <ion-button id="language-trigger" fill="clear" size="small" color="medium">
      <span class="flag-icon" [ngClass]="currentLanguage.flagClass"></span>&nbsp;{{ currentLanguage.name }}
      <ion-icon slot="end" name="chevron-down"></ion-icon>
    </ion-button>

    <ion-popover trigger="language-trigger" triggerAction="click" [dismissOnSelect]="true" side="bottom" alignment="end">
      <ng-template>
        <ion-list>
          <ion-item button *ngFor="let lang of languages" (click)="selectLanguage(lang.code)">
            <span class="flag-icon" [ngClass]="lang.flagClass" slot="start"></span>
            <ion-label>{{ lang.name }}</ion-label>
          </ion-item>
        </ion-list>
      </ng-template>
    </ion-popover>
  </div>
'@
$newButtonBlock = @'
  <div class="language-selector-row" *ngIf="isLogin">
    <ion-button fill="clear" size="small" color="medium" (click)="openLanguagePicker()">
      <span class="flag-icon" [ngClass]="currentLanguage.flagClass"></span>&nbsp;{{ currentLanguage.name }}
      <ion-icon slot="end" name="chevron-down"></ion-icon>
    </ion-button>
  </div>
'@
Patch-File -Path $authPageHtmlPath -Old $oldPopoverBlock -New $newButtonBlock -Label "auth.page.html popover -> button"

# ---------------------------------------------------------------------------
# 4. Patch auth.module.ts
# ---------------------------------------------------------------------------

$authModulePath = "src/app/auth/auth.module.ts"

$oldModule = @'
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';


import { AuthPageRoutingModule } from './auth-routing.module';
import { TranslateModule } from '@ngx-translate/core';

import { AuthPage } from './auth.page';


@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    TranslateModule,
    AuthPageRoutingModule
  ],
  declarations: [AuthPage]
})
export class AuthPageModule {}
'@
$newModule = @'
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';


import { AuthPageRoutingModule } from './auth-routing.module';
import { TranslateModule } from '@ngx-translate/core';

import { AuthPage } from './auth.page';
import { LanguagePickerModule } from '../shared/language-picker/language-picker.module';


@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    TranslateModule,
    AuthPageRoutingModule,
    LanguagePickerModule
  ],
  declarations: [AuthPage]
})
export class AuthPageModule {}
'@
Patch-File -Path $authModulePath -Old $oldModule -New $newModule -Label "auth.module.ts"

Write-Host ""
Write-Host "Done. Review the SKIP warnings above (if any) and patch those files manually." -ForegroundColor Cyan
Write-Host "Then run: ionic serve  (or your usual build command) to test." -ForegroundColor Cyan
