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
