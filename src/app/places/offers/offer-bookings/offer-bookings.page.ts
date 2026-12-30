import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { AlertController, NavController, ToastController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { AuthService } from '../../../auth/auth.service';
import { DIET_INFO, dietsOffered, dishesFor } from '../../../shared/saas/diet';
import { RTDB_BASE } from '../../../shared/config';
import { PaysuiteService } from '../../../shared/payments/paysuite.service';

import { Place } from '../../place.model';
import { PlacesService } from '../../places.service';
import { OccupancyService } from '../../../shared/saas/occupancy.service';
import { controlled, dayKey, Occupancy } from '../../../shared/saas/capacity.logic';

/** One night in the strip: what is taken and what is free. */
interface NightRow { day: string; date: Date; rooms: number; guests: number; freeRooms: number | null; freeBeds: number | null; pct: number; }

/** A booking paid outside the app that the host still has to confirm. */
/** Upcoming guest whose booking carries diet needs (booking + meals). */
interface DietGuest { id: string; name: string; from: string; to: string; guests: number; needs: string[]; }
interface AwaitingRow { id: string; name: string; from: string; to: string; guests: number; method: string; }

/** Host view of one offer: rooms and beds, taken and free, for the next nights. */
@Component({
  selector: 'app-offer-bookings',
  templateUrl: './offer-bookings.page.html',
  styleUrls: ['./offer-bookings.page.scss'],
})
export class OfferBookingsPage implements OnInit {
  place: Place | null = null;
  nights: NightRow[] = [];
  /** null = could not read (offline). */
  occ: Occupancy | null = null;
  isLoading = true;
  /** Paid outside the app (cash, own M-Pesa, bank): waiting for the host's "received". */
  awaiting: AwaitingRow[] = [];
  readonly days = 14;

  constructor(
    private route: ActivatedRoute,
    private navCtrl: NavController,
    private placesService: PlacesService,
    private occupancy: OccupancyService,
    private http: HttpClient,
    private auth: AuthService,
    private paysuite: PaysuiteService,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController,
    private translate: TranslateService
  ) {}

  get hasCapacity(): boolean {
    return controlled(this.place);
  }

  /** Upcoming guests with diet needs, so the kitchen can plan. */
  dietGuests: DietGuest[] = [];
  dietEmoji = (f: string) => (DIET_INFO as Record<string, { emoji: string }>)[f]?.emoji || '';
  get dietSummaryRows() {
    return dietsOffered(this.place?.diets).map(f => ({ flag: f, dishes: dishesFor(this.place?.diets, [f]) }));
  }

  get tonight(): NightRow | null {
    return this.nights[0] || null;
  }

  async ngOnInit() {
    const id = this.route.snapshot.paramMap.get('placeId');
    if (!id) {
      this.navCtrl.navigateBack('/places/tabs/offers');
      return;
    }
    try {
      this.place = await firstValueFrom(this.placesService.getPlace(id));
      this.occ = await this.occupancy.load(id);
      this.nights = this.buildNights();
      await this.loadAwaiting();
    } catch {
      this.place = null;
    }
    this.isLoading = false;
  }

  /** Bookings of this offer marked "I paid" by the customer (read through the entity, as the rules allow). */
  async loadAwaiting() {
    const entityId = this.place?.entityId;
    if (!entityId) {
      return;
    }
    try {
      const token = await firstValueFrom(this.auth.token);
      const q = `orderBy="entityId"&equalTo=${encodeURIComponent(JSON.stringify(entityId))}`;
      const all = await firstValueFrom(this.http.get<Record<string, any> | null>(`${RTDB_BASE}/bookings.json?auth=${token}&${q}`));
      const today = new Date().toISOString().slice(0, 10);
      this.dietGuests = Object.entries(all || {})
        .filter(([, b]) => b && b.placeId === this.place!.id && Array.isArray(b.dietNeeds) && b.dietNeeds.length && String(b.bookedTo).slice(0, 10) >= today)
        .map(([id, b]) => ({ id, name: `${b.firstName || ''} ${b.lastName || ''}`.trim(), from: b.bookedFrom, to: b.bookedTo, guests: Number(b.guestNumber) || 1, needs: b.dietNeeds }))
        .sort((a, b) => String(a.from).localeCompare(String(b.from)));
      this.awaiting = Object.entries(all || {})
        .filter(([, b]) => b && b.placeId === this.place!.id && b.paymentStatus === 'awaiting')
        .map(([id, b]) => ({
          id, name: `${b.firstName || ''} ${b.lastName || ''}`.trim(), from: b.bookedFrom, to: b.bookedTo,
          guests: Number(b.guestNumber) || 1, method: b.manualMethod || 'other'
        }));
    } catch {
      this.awaiting = []; // offline: nothing to confirm now
    }
  }

  /** "Received" (or "not received") -> the server marks the booking paid (or back to unpaid). */
  async confirm(row: AwaitingRow, reject = false) {
    const t = (k: string, p?: object) => this.translate.instant(k, p) as string;
    const ask = await this.alertCtrl.create({
      header: t(reject ? 'payOpt.rejectTitle' : 'payOpt.confirmTitle'),
      message: t(reject ? 'payOpt.rejectMessage' : 'payOpt.confirmMessage', { name: row.name, method: t('payOpt.' + row.method) }),
      buttons: [{ text: t('common.cancel'), role: 'cancel' }, { text: t(reject ? 'payOpt.notReceived' : 'payOpt.received'), role: 'confirm' }]
    });
    await ask.present();
    if ((await ask.onDidDismiss()).role !== 'confirm') {
      return;
    }
    try {
      await this.paysuite.confirmManual(row.id, reject);
      this.awaiting = this.awaiting.filter(a => a.id !== row.id);
      (await this.toastCtrl.create({ message: t(reject ? 'payOpt.rejected' : 'payOpt.confirmed'), duration: 2500, color: 'success' })).present();
    } catch (err) {
      (await this.toastCtrl.create({ message: this.paysuite.errorMessage(err), duration: 3500, color: 'danger' })).present();
    }
  }

  /** Next 14 nights from today. */
  private buildNights(): NightRow[] {
    const rooms = this.place?.rooms || 0, beds = this.place?.beds || 0;
    const out: NightRow[] = [];
    for (let i = 0; i < this.days; i++) {
      const date = new Date(Date.now() + i * 86400000);
      const day = dayKey(date);
      const u = (this.occ && this.occ[day]) || {};
      const r = Number(u.rooms) || 0, g = Number(u.guests) || 0;
      const pct = rooms ? r / rooms : beds ? g / beds : 0;
      out.push({
        day, date, rooms: r, guests: g,
        freeRooms: rooms ? Math.max(0, rooms - r) : null,
        freeBeds: beds ? Math.max(0, beds - g) : null,
        pct: Math.min(100, Math.round(pct * 100))
      });
    }
    return out;
  }
}
