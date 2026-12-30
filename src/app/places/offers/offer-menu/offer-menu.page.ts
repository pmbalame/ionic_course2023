import { Component, NgModule, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { AlertController, IonicModule, NavController, ToastController } from '@ionic/angular';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { PlacesService } from '../../places.service';
import { Place } from '../../place.model';
import { MealOrderService, MenuItem } from '../../../shared/meal-order.service';
import { DIET_FLAGS, DIET_INFO, DietFlag, dietsOffered, dietSummary, dishesFor, MIN_DISHES } from '../../../shared/saas/diet';

/**
 * Host: the menu of an offer, each dish marked with the diets it suits.
 * Saving also updates the offer's public diet summary, which lets people with a chronic
 * disease find (and book) places where their diet is covered.
 */
@Component({
  selector: 'app-offer-menu',
  templateUrl: './offer-menu.page.html',
  styleUrls: ['./offer-menu.page.scss']
})
export class OfferMenuPage implements OnInit {
  place: Place | null = null;
  items: MenuItem[] = [];
  isLoading = true;
  isSaving = false;
  dirty = false;
  flags = DIET_FLAGS;
  info = DIET_INFO;
  minDishes = MIN_DISHES;

  constructor(
    private route: ActivatedRoute,
    private placesService: PlacesService,
    private meals: MealOrderService,
    private translate: TranslateService,
    private toastCtrl: ToastController,
    private alertCtrl: AlertController,
    private navCtrl: NavController
  ) {}

  async ngOnInit() {
    const id = this.route.snapshot.paramMap.get('placeId') || '';
    try {
      this.place = await firstValueFrom(this.placesService.getPlace(id));
      this.items = await this.meals.getMenuForPlace(id);
    } catch {
      this.place = null;
    }
    this.isLoading = false;
  }

  /** Dishes per diet, as the guests will see it (before saving too). */
  get rows(): { flag: DietFlag; dishes: number }[] {
    const summary = dietSummary(this.items);
    return DIET_FLAGS.map(flag => ({ flag, dishes: dishesFor(summary, [flag]) }));
  }

  get offered(): DietFlag[] {
    return dietsOffered(dietSummary(this.items));
  }

  add() {
    this.items = [...this.items, {
      id: `new-${Date.now()}`, name: '', source: 'hotel', price: 0, kcal: 0, sodium: 0, sugar: 0, gi: '', city: '', notes: '', flags: {}
    }];
    this.dirty = true;
  }

  toggle(item: MenuItem, flag: DietFlag) {
    const f = item.flags as Record<string, boolean | undefined>;
    f[flag] = !f[flag];
    this.dirty = true;
  }

  has(item: MenuItem, flag: DietFlag): boolean {
    return !!(item.flags as Record<string, boolean | undefined>)[flag];
  }

  async remove(item: MenuItem) {
    const t = (k: string) => this.translate.instant(k) as string;
    const ask = await this.alertCtrl.create({
      header: t('dishMenu.removeTitle'), message: item.name || '',
      buttons: [{ text: t('common.cancel'), role: 'cancel' }, { text: t('dishMenu.remove'), role: 'confirm' }]
    });
    await ask.present();
    if ((await ask.onDidDismiss()).role === 'confirm') {
      this.items = this.items.filter(i => i !== item);
      this.dirty = true;
    }
  }

  async save() {
    if (!this.place || this.isSaving) {
      return;
    }
    if (this.items.some(i => (i.name || '').trim().length < 2)) {
      this.toast('dishMenu.nameMissing', 'warning');
      return;
    }
    this.isSaving = true;
    try {
      const diets = await this.meals.saveMenu(this.place.id, this.items);
      this.place.diets = diets;
      this.items = await this.meals.getMenuForPlace(this.place.id);
      this.dirty = false;
      this.toast('dishMenu.saved', 'success');
    } catch {
      this.toast('dishMenu.saveError', 'danger');
    } finally {
      this.isSaving = false;
    }
  }

  back() {
    this.navCtrl.navigateBack(this.place ? ['/places/tabs/offers/occupancy', this.place.id] : '/places/tabs/offers');
  }

  private async toast(key: string, color: string) {
    const t = await this.toastCtrl.create({ message: this.translate.instant(key), duration: 2500, color });
    await t.present();
  }
}

@NgModule({
  imports: [CommonModule, FormsModule, IonicModule, TranslateModule, RouterModule.forChild([{ path: '', component: OfferMenuPage }])],
  declarations: [OfferMenuPage]
})
export class OfferMenuPageModule {}
