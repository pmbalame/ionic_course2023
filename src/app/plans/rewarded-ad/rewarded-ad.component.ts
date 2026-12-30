import { Component, OnDestroy, OnInit } from '@angular/core';
import { ModalController } from '@ionic/angular';

import { Ad, AdsService } from '../../shared/saas/ads.service';
import { PlanService } from '../../shared/saas/plan.service';
import { AD_REWARD } from '../../shared/saas/plans';

/**
 * "Watch an ad, earn +1 booking": shows an ad for 15 s, then asks the server for the reward.
 * Closes with { granted, leftToday } or nothing (closed early / refused).
 */
@Component({
  selector: 'app-rewarded-ad',
  templateUrl: './rewarded-ad.component.html',
  styleUrls: ['./rewarded-ad.component.scss']
})
export class RewardedAdComponent implements OnInit, OnDestroy {
  ad: Ad | null = null;
  seconds = AD_REWARD.watchSeconds;
  total = AD_REWARD.watchSeconds;
  state: 'starting' | 'watching' | 'ready' | 'claiming' | 'error' = 'starting';
  error = '';
  private nonce = '';
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private modalCtrl: ModalController, private plans: PlanService, private ads: AdsService) {}

  /** Asks the server to start, then counts down. */
  async ngOnInit() {
    this.ads.pick('all').then(ad => (this.ad = ad)).catch(() => undefined);
    try {
      const res = await this.plans.adStart();
      this.nonce = res.nonce;
      this.total = this.seconds = res.watchSeconds;
      this.state = 'watching';
      this.timer = setInterval(() => {
        this.seconds--;
        if (this.seconds <= 0) {
          this.stop();
          this.state = 'ready';
        }
      }, 1000);
    } catch (err) {
      this.fail(err);
    }
  }

  /** Stops the countdown. */
  ngOnDestroy() {
    this.stop();
  }

  /** 0..1 for the progress bar. */
  get progress(): number {
    return 1 - this.seconds / this.total;
  }

  /** Opens the advertiser's link. */
  open() {
    if (this.ad?.linkUrl) {
      window.open(this.ad.linkUrl, '_blank', 'noopener');
    }
  }

  /** Gets the +1 booking. */
  async claim() {
    this.state = 'claiming';
    try {
      const res = await this.plans.adClaim(this.nonce);
      this.modalCtrl.dismiss({ granted: res.granted, leftToday: res.leftToday });
    } catch (err) {
      this.fail(err);
    }
  }

  /** Closes without a reward. */
  close() {
    this.modalCtrl.dismiss();
  }

  private fail(err: unknown) {
    this.stop();
    this.state = 'error';
    this.error = (err as { error?: { message?: string } })?.error?.message || '';
  }

  private stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
