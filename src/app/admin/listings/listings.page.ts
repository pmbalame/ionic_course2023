import { Component } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AlertController } from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { take } from 'rxjs/operators';

import { AuthService } from '../../auth/auth.service';
import { RTDB_BASE } from '../../shared/offline/rtdb-utils';
import { EntityService } from '../../shared/saas/entity.service';

interface OfferRow {
  id: string;
  title: string;
  price: number;
  imageUrl: string;
  entityId?: string;
  userId: string;
  availableFrom: string;
  availableTo: string;
}

/** Every published offer, from every entity: moderation (open or remove). */
@Component({
  selector: 'app-listings',
  templateUrl: './listings.page.html',
  styleUrls: ['./listings.page.scss']
})
export class ListingsPage {
  offers: OfferRow[] = [];
  entityNames: Record<string, string> = {};
  search = '';
  isLoading = true;

  constructor(
    private http: HttpClient,
    private auth: AuthService,
    private entities: EntityService,
    private alertCtrl: AlertController
  ) {}

  async ionViewWillEnter() {
    this.isLoading = true;
    const token = await firstValueFrom(this.auth.token.pipe(take(1)));
    const data = await firstValueFrom(
      this.http.get<Record<string, Omit<OfferRow, 'id'>> | null>(`${RTDB_BASE}/offered-places.json?auth=${token}`)
    ).catch(() => null);
    this.offers = data ? Object.keys(data).map(id => ({ ...data[id], id })) : [];
    for (const e of await this.entities.listEntities()) {
      this.entityNames[e.id] = e.name;
    }
    this.isLoading = false;
  }

  get filtered(): OfferRow[] {
    const q = this.search.trim().toLowerCase();
    return q
      ? this.offers.filter(o => `${o.title} ${this.entityNames[o.entityId || ''] || ''}`.toLowerCase().includes(q))
      : this.offers;
  }

  async remove(o: OfferRow) {
    const alert = await this.alertCtrl.create({
      header: 'Remover oferta?',
      message: `"${o.title}" deixa de aparecer na Stay+. As reservas existentes mantêm-se.`,
      buttons: [{ text: 'Cancelar', role: 'cancel' }, { text: 'Remover', role: 'confirm' }]
    });
    await alert.present();
    if ((await alert.onDidDismiss()).role !== 'confirm') {
      return;
    }
    const token = await firstValueFrom(this.auth.token.pipe(take(1)));
    await firstValueFrom(this.http.delete(`${RTDB_BASE}/offered-places/${o.id}.json?auth=${token}`));
    this.offers = this.offers.filter(x => x.id !== o.id);
  }
}
