# recreate-country-picker.ps1
#
# Cleans up any broken/nested country-picker folder state and recreates
# the 4 files directly with correct content and placement, sidestepping
# the CLI's nested-folder quirk entirely.
#
# Run from your project root:
#   .\recreate-country-picker.ps1

Write-Host "Cleaning up existing country-picker folder..." -ForegroundColor Cyan
Remove-Item -Recurse -Force "src\app\shared\country-picker" -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path "src\app\shared\country-picker" | Out-Null

Write-Host "Writing files..." -ForegroundColor Cyan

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
 * ProfilePageModule, it's declared once here and both feature modules
 * IMPORT this module instead of re-declaring the component themselves.
 */
@NgModule({
  declarations: [CountryPickerModalComponent],
  imports: [
    CommonModule,
    IonicModule
  ],
  exports: [CountryPickerModalComponent]
})
export class CountryPickerModule { }
'@

Write-Host ""
Write-Host "Done. All 4 files recreated cleanly." -ForegroundColor Green