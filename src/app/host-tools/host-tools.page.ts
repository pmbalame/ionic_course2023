import { Component } from '@angular/core';

import { Entity } from '../shared/saas/entity.model';
import { EntityService } from '../shared/saas/entity.service';
import { ChatService } from '../shared/saas/chat.service';
import { PlanService } from '../shared/saas/plan.service';
import { LimitCheck, PlanId } from '../shared/saas/plans';

/** Web panel of a host: shortcuts to everything his entity needs. */
@Component({
  selector: 'app-host-tools',
  templateUrl: './host-tools.page.html',
  styleUrls: ['./host-tools.page.scss']
})
export class HostToolsPage {
  entity: Entity | null = null;
  plan: PlanId = 'free';
  offers: LimitCheck | null = null;
  bookings: LimitCheck | null = null;
  unread = 0;

  readonly tiles = [
    { icon: 'storefront-outline', key: 'entity.title', link: '/entity' },
    { icon: 'home-outline', key: 'places.tabMyOffers', link: '/places/tabs/offers' },
    { icon: 'add-circle-outline', key: 'hostTools.newOffer', link: '/places/tabs/offers/new' },
    { icon: 'chatbubbles-outline', key: 'chat.title', link: '/chats' },
    { icon: 'gift-outline', key: 'raffles.menu', link: '/raffles' },
    { icon: 'stats-chart-outline', key: 'reports.title', link: '/reports' },
    { icon: 'star-outline', key: 'plans.title', link: '/plans' }
  ];

  constructor(private entities: EntityService, private plans: PlanService, private chats: ChatService) {
    this.chats.unread$.subscribe(n => (this.unread = n));
  }

  async ionViewWillEnter() {
    this.entity = await this.entities.loadMyEntity();
    this.chats.refreshUnread();
    if (this.entity) {
      this.plan = await this.plans.planOf(this.entity.id);
      [this.offers, this.bookings] = await Promise.all([
        this.plans.checkEntityOffers(this.entity.id),
        this.plans.checkEntityBookings(this.entity.id)
      ]);
    }
  }
}
