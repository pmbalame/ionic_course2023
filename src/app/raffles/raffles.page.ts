import { Component, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController, LoadingController, ToastController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';

import { HostService } from '../shared/host/host.service';
import { Entity } from '../shared/saas/entity.model';
import { EntityService } from '../shared/saas/entity.service';
import { PlanService } from '../shared/saas/plan.service';
import { LimitCheck } from '../shared/saas/plans';
import { Promotion, PromotionService } from '../shared/saas/promotion.service';
import { Candidate } from '../shared/saas/raffle.logic';
import { NewRaffle, Raffle, RaffleService } from '../shared/saas/raffle.service';

/**
 * Clients: the prizes (promotional rates) they won.
 * Hosts: also create raffles for their assiduous clients and draw them.
 */
@Component({
  selector: 'app-raffles',
  templateUrl: './raffles.page.html',
  styleUrls: ['./raffles.page.scss']
})
export class RafflesPage implements OnDestroy {
  segment: 'prizes' | 'manage' = 'prizes';
  isHost = false;
  entity: Entity | null = null;
  isLoading = true;

  promotions: Promotion[] = [];
  raffles: Raffle[] = [];
  limit: LimitCheck | null = null;
  /** raffleId -> candidates (shown after "Check participants") */
  candidates: Record<string, Candidate[]> = {};

  showForm = false;
  submitted = false;
  form: NewRaffle = this.emptyForm();

  private sub = new Subscription();

  constructor(
    private host: HostService,
    private entities: EntityService,
    private promoService: PromotionService,
    private raffleService: RaffleService,
    private plans: PlanService,
    private translate: TranslateService,
    private alertCtrl: AlertController,
    private loadingCtrl: LoadingController,
    private toastCtrl: ToastController,
    private router: Router
  ) {
    this.sub.add(this.host.isHost$.subscribe(h => (this.isHost = h)));
  }

  /** Stops following the plan. */
  ngOnDestroy() {
    this.sub.unsubscribe();
  }

  /** Default values of a new raffle. */
  private emptyForm(): NewRaffle {
    return {
      title: '',
      description: '',
      discountPercent: 15,
      winnersCount: 1,
      promoValidDays: 60,
      minBookings: 2,
      periodMonths: 12,
      paidOnly: true
    };
  }

  /** Loads prizes (client) or raffles (host). */
  async ionViewWillEnter() {
    this.isLoading = true;
    this.promotions = (await this.promoService.myPromotions()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (this.isHost) {
      this.entity = await this.entities.loadMyEntity();
      if (this.entity) {
        await this.loadRaffles();
      }
    }
    this.isLoading = false;
  }

  /** Raffles of the host's entity. */
  private async loadRaffles() {
    if (!this.entity) {
      return;
    }
    [this.raffles, this.limit] = await Promise.all([
      this.raffleService.forEntity(this.entity.id),
      this.plans.checkEntityRaffles(this.entity.id)
    ]);
  }

  /** Prize still valid and unused. */
  isValid(p: Promotion): boolean {
    return !p.used && new Date(p.validUntil).getTime() >= Date.now();
  }

  /* ---------------------------- host ---------------------------- */

  /** First problem of the form, or "". */
  get formError(): string {
    const f = this.form;
    if (f.title.trim().length < 3) {
      return 'raffles.errTitle';
    }
    if (!(f.discountPercent >= 1 && f.discountPercent <= 90)) {
      return 'raffles.errDiscount';
    }
    if (!(f.winnersCount >= 1 && f.winnersCount <= 100)) {
      return 'raffles.errWinners';
    }
    if (!(f.minBookings >= 1) || !(f.periodMonths >= 1 && f.periodMonths <= 36) || !(f.promoValidDays >= 1)) {
      return 'raffles.errRule';
    }
    return '';
  }

  /** Opens the form (checks the plan limit). */
  async openForm() {
    if (!this.entity) {
      this.router.navigate(['/entity'], { queryParams: { setup: 1 } });
      return;
    }
    if (this.limit && !this.limit.allowed) {
      await this.limitAlert();
      return;
    }
    this.form = this.emptyForm();
    this.submitted = false;
    this.showForm = true;
  }

  /** Creates the raffle. */
  async create() {
    this.submitted = true;
    if (this.formError || !this.entity) {
      return;
    }
    const loading = await this.loadingCtrl.create({ message: this.t('raffles.saving') });
    await loading.present();
    try {
      await this.raffleService.create(this.entity, this.form);
      this.showForm = false;
      await this.loadRaffles();
      this.toast('raffles.created', 'success');
    } catch (err) {
      if (err instanceof Error && err.message === 'limit') {
        await this.limitAlert();
      } else {
        this.toast('raffles.saveError', 'danger');
      }
    } finally {
      await loading.dismiss();
    }
  }

  /** Counts who can win. */
  async checkCandidates(raffle: Raffle) {
    const loading = await this.loadingCtrl.create({ message: this.t('raffles.checking') });
    await loading.present();
    try {
      this.candidates = { ...this.candidates, [raffle.id]: await this.raffleService.candidates(raffle) };
    } finally {
      await loading.dismiss();
    }
  }

  /** Draws the winners (asks first). */
  async draw(raffle: Raffle) {
    if (!this.entity) {
      return;
    }
    const alert = await this.alertCtrl.create({
      header: this.t('raffles.drawConfirmTitle'),
      message: this.t('raffles.drawConfirm', { count: raffle.winnersCount, percent: raffle.discountPercent }),
      buttons: [
        { text: this.t('common.cancel'), role: 'cancel' },
        { text: this.t('raffles.draw'), role: 'confirm' }
      ]
    });
    await alert.present();
    if ((await alert.onDidDismiss()).role !== 'confirm') {
      return;
    }
    const loading = await this.loadingCtrl.create({ message: this.t('raffles.drawing') });
    await loading.present();
    try {
      const winners = await this.raffleService.draw(raffle, this.entity);
      await loading.dismiss();
      await this.loadRaffles();
      const done = await this.alertCtrl.create({
        header: this.t('raffles.drawnTitle'),
        message: winners.map(w => w.name || w.uid).join(', '),
        buttons: [this.t('common.close')]
      });
      await done.present();
    } catch (err) {
      await loading.dismiss();
      this.toast(err instanceof Error && err.message === 'no-candidates' ? 'raffles.noCandidates' : 'raffles.drawError', 'warning');
    }
  }

  /** Deletes a raffle. */
  async remove(raffle: Raffle) {
    await this.raffleService.remove(raffle);
    await this.loadRaffles();
  }

  /** "Plan limit reached" alert. */
  private async limitAlert() {
    const alert = await this.alertCtrl.create({
      header: this.t('plans.limitTitle'),
      message: this.t('plans.limitRaffles', { limit: this.limit?.limit ?? 0 }),
      buttons: [
        { text: this.t('common.close'), role: 'cancel' },
        { text: this.t('plans.seePlans'), handler: () => this.router.navigateByUrl('/plans') }
      ]
    });
    await alert.present();
  }

  /** Translate shortcut. */
  private t(key: string, params?: object): string {
    return this.translate.instant(key, params) as string;
  }

  /** Short message at the bottom. */
  private async toast(key: string, color: string) {
    const t = await this.toastCtrl.create({ message: this.t(key), duration: 2800, color });
    await t.present();
  }
}
