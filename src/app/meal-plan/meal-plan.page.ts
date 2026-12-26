import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { LoadingController, ToastController } from '@ionic/angular';
import { MealOrderService, MenuItem, MealSlot } from '../shared/meal-order.service';
import { HealthService } from '../shared/health.service';

interface DaySlot {
  date: string;
  label: string;
  slots: {
    slot: 'breakfast' | 'lunch' | 'dinner';
    slotLabel: string;
    selectedItem: MenuItem | null;
    items: MenuItem[];
  }[];
}

@Component({
  selector: 'app-meal-plan',
  templateUrl: './meal-plan.page.html',
  styleUrls: ['./meal-plan.page.scss']
})
export class MealPlanPage implements OnInit {

  bookingId!: string;
  booking: any = null;
  daySlots: DaySlot[] = [];
  allMenuItems: MenuItem[] = [];
  isLoading = true;
  activeSlotKey: string | null = null;

  readonly SLOT_LABELS = { breakfast: '🌅 Pequeno-Almoço', lunch: '☀️ Almoço', dinner: '🌙 Jantar' };
  readonly SLOT_ICONS  = { breakfast: '🌅', lunch: '☀️', dinner: '🌙' };

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    public mealService: MealOrderService,
    public healthService: HealthService,
    private loadingCtrl: LoadingController,
    private toastCtrl: ToastController
  ) {}

  async ngOnInit() {
    this.bookingId = this.route.snapshot.paramMap.get('bookingId') || '';
    await this.healthService.loadProfile();
    await this.loadMealData();
  }

  async loadMealData() {
    this.isLoading = true;
    const flags = this.healthService.getActiveFlags();
    const b = await this.mealService.getBooking(this.bookingId);
    if (!b) {
      this.booking = null;
      this.daySlots = [];
      this.isLoading = false;
      return;
    }
    this.booking = {
      id: this.bookingId,
      placeId: String(b['placeId'] || ''),
      hotelName: String(b['placeTitle'] || ''),
      guestName: `${b['firstName'] || ''} ${b['lastName'] || ''}`.trim(),
      checkIn: new Date(String(b['bookedFrom'])),
      checkOut: new Date(String(b['bookedTo']))
    };

    const days = this.mealService.buildDayGrid(this.booking.checkIn, this.booking.checkOut);
    const items = await this.mealService.getMenuForPlace(this.booking.placeId);
    this.allMenuItems = items.map(item => ({ ...item, safe: this.mealService.isItemSafe(item, flags) }));

    this.daySlots = days.map(date => ({
      date,
      label: this.formatDate(date),
      slots: (['breakfast', 'lunch', 'dinner'] as const).map(slot => ({
        slot, slotLabel: this.SLOT_LABELS[slot],
        selectedItem: null,
        items: this.allMenuItems
      }))
    }));
    this.isLoading = false;
  }

  toggleSlotPicker(key: string) {
    this.activeSlotKey = this.activeSlotKey === key ? null : key;
  }

  selectItem(date: string, slot: 'breakfast'|'lunch'|'dinner', item: MenuItem) {
    const day = this.daySlots.find(d => d.date === date);
    const s = day?.slots.find(s => s.slot === slot);
    if (s) s.selectedItem = s.selectedItem?.id === item.id ? null : item;
    this.activeSlotKey = null;
  }

  getSelections(): MealSlot[] {
    const flags = this.healthService.getActiveFlags();
    const healthFlags = Object.entries(flags).filter(([,v]) => v).map(([k]) => k);
    const selections: MealSlot[] = [];
    this.daySlots.forEach(day => {
      day.slots.forEach(s => {
        if (s.selectedItem) {
          selections.push({
            date: day.date, slot: s.slot,
            menuItemId: s.selectedItem.id, menuItemName: s.selectedItem.name,
            source: s.selectedItem.source, price: s.selectedItem.price, healthFlags
          });
        }
      });
    });
    return selections;
  }

  get totalSlots(): number  { return this.daySlots.reduce((s,d) => s + d.slots.length, 0); }
  get selectedCount(): number { return this.getSelections().length; }
  get totalCost(): number { return this.mealService.calculateTotal(this.getSelections()); }

  async confirm() {
    if (this.selectedCount === 0) return;
    const loading = await this.loadingCtrl.create({ message: 'A confirmar refeições...' });
    await loading.present();
    try {
      await this.mealService.confirmOrders(
        this.getSelections(), this.bookingId,
        this.booking.guestName, this.booking.placeId
      );
      await loading.dismiss();
      const toast = await this.toastCtrl.create({
        message: `${this.selectedCount} refeições confirmadas`, duration: 3000, color: 'success'
      });
      await toast.present();
      this.router.navigate(['/bookings']);
    } catch (err) {
      await loading.dismiss();
      const toast = await this.toastCtrl.create({ message: 'Erro. Tente novamente.', duration: 3000, color: 'danger' });
      await toast.present();
    }
  }

  private formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('pt-MZ', { weekday: 'short', day: '2-digit', month: 'short' });
  }

  slotKey(date: string, slot: string): string { return `${date}-${slot}`; }
}