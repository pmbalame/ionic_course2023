import { Component } from '@angular/core';
import { ToastController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';

import { EntityService } from '../../shared/saas/entity.service';
import { PremiumRequest, SaasAdminService } from '../../shared/saas/saas-admin.service';

/** Requests to move to Premium (clients and entities): approve with an end date, or reject. */
@Component({
  selector: 'app-admin-premium',
  template: `
    <ion-content class="ion-padding">
      <h2>{{ 'admin.premiumTitle' | translate }}</h2>
      <p class="hint">{{ 'admin.premiumHint' | translate }}</p>
      <div class="sp-empty" *ngIf="!isLoading && requests.length === 0">
        <ion-icon name="star-outline"></ion-icon><p>{{ 'common.emptyList' | translate }}</p>
      </div>
      <ion-card *ngFor="let r of requests">
        <ion-card-header>
          <ion-card-subtitle>
            <ion-badge [color]="r.status === 'pending' ? 'warning' : r.status === 'approved' ? 'success' : 'medium'">
              {{ ('admin.req_' + r.status) | translate }}
            </ion-badge>
            · {{ (r.kind === 'entity' ? 'plans.forEntities' : 'plans.forClients') | translate }} · {{ r.createdAt | date:'dd/MM/yyyy HH:mm' }}
          </ion-card-subtitle>
          <ion-card-title>{{ names[r.subjectId] || r.subjectId }}</ion-card-title>
        </ion-card-header>
        <ion-card-content>
          <p *ngIf="r.note">“{{ r.note }}”</p>
          <div class="actions" *ngIf="r.status === 'pending'">
            <label>{{ 'admin.until' | translate }} <input type="date" [(ngModel)]="until[r.id]" /></label>
            <ion-button size="small" color="success" (click)="resolve(r, true)">{{ 'admin.approve' | translate }}</ion-button>
            <ion-button size="small" color="medium" fill="outline" (click)="resolve(r, false)">{{ 'admin.reject' | translate }}</ion-button>
          </div>
        </ion-card-content>
      </ion-card>
    </ion-content>
  `,
  styles: [`.hint { color: var(--ion-color-medium); font-size: 13px; }
    .actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; font-size: 13px; }`]
})
export class AdminPremiumPage {
  requests: PremiumRequest[] = [];
  names: Record<string, string> = {};
  until: Record<string, string> = {};
  isLoading = true;

  constructor(
    private admin: SaasAdminService,
    private entities: EntityService,
    private toastCtrl: ToastController,
    private translate: TranslateService
  ) {}

  /** Loads the requests and the names. */
  async ionViewWillEnter() {
    this.isLoading = true;
    this.requests = await this.admin.requests().catch(() => []);
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    for (const r of this.requests) {
      this.until[r.id] = this.until[r.id] || d.toISOString().slice(0, 10);
      if (r.kind === 'entity' && !this.names[r.subjectId]) {
        const e = await this.entities.getEntity(r.subjectId);
        this.names[r.subjectId] = e ? e.name : r.subjectId;
      }
    }
    this.isLoading = false;
  }

  /** Approves or rejects a request. */
  async resolve(r: PremiumRequest, approve: boolean) {
    try {
      await this.admin.resolve(r, approve, this.until[r.id]);
      await this.ionViewWillEnter();
      const t = await this.toastCtrl.create({ message: this.translate.instant('admin.saved'), duration: 2000, color: 'success' });
      await t.present();
    } catch {
      const t = await this.toastCtrl.create({ message: this.translate.instant('admin.saveError'), duration: 2500, color: 'danger' });
      await t.present();
    }
  }
}
