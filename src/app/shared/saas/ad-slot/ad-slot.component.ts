import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';

import { Ad, AdPlacement, AdsService } from '../ads.service';
import { EntityService } from '../entity.service';
import { PlanService } from '../plan.service';

/**
 * One advert. Hidden when:
 *  - the person is premium (client premium, or host of a premium entity);
 *  - the page belongs to a premium entity (entityId given and featured);
 *  - there is no active ad for this placement.
 */
@Component({
  selector: 'app-ad-slot',
  template: `
    <a class="ad" *ngIf="ad" [href]="ad.linkUrl || null" target="_blank" rel="noopener sponsored">
      <span class="ad__label">{{ 'ads.label' | translate }}<ng-container *ngIf="ad.advertiser"> · {{ ad.advertiser }}</ng-container></span>
      <img *ngIf="ad.imageUrl" [src]="ad.imageUrl" alt="" />
      <div class="ad__text">
        <strong>{{ ad.title }}</strong>
        <span *ngIf="ad.text">{{ ad.text }}</span>
      </div>
    </a>
  `,
  styles: [`
    .ad { display: flex; gap: 10px; align-items: center; position: relative; margin: 10px 12px; padding: 18px 12px 10px;
      border-radius: 12px; border: 1px dashed var(--ion-color-medium); text-decoration: none; color: var(--ion-text-color);
      background: var(--ion-color-light); }
    .ad__label { position: absolute; top: 3px; left: 10px; font-size: 10px; text-transform: uppercase; letter-spacing: .04em;
      color: var(--ion-color-medium); }
    .ad img { width: 64px; height: 64px; object-fit: cover; border-radius: 8px; flex-shrink: 0; }
    .ad__text { display: flex; flex-direction: column; font-size: 13px; gap: 2px; }
    .ad__text strong { font-size: 14px; }
  `]
})
export class AdSlotComponent implements OnInit, OnDestroy {
  @Input() placement: AdPlacement = 'all';
  /** Entity whose page this is: premium entities get pages without ads. */
  @Input() entityId = '';

  ad: Ad | null = null;
  private sub = new Subscription();

  constructor(private ads: AdsService, private plans: PlanService, private entities: EntityService) {}

  /** Picks an ad unless the user/entity is Premium. */
  ngOnInit() {
    this.sub.add(
      this.plans.showAds$.subscribe(async show => {
        if (!show) {
          this.ad = null;
          return;
        }
        if (this.entityId && (await this.entities.featuredEntityIds()).has(this.entityId)) {
          this.ad = null;
          return;
        }
        this.ad = await this.ads.pick(this.placement);
      })
    );
  }

  /** Stops listening to the plan. */
  ngOnDestroy() {
    this.sub.unsubscribe();
  }
}
