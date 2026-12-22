import { Component } from '@angular/core';
import { ToastController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';

import { Entity } from '../../shared/saas/entity.model';
import { EntityService } from '../../shared/saas/entity.service';
import { activePlan, PlanId, Subscription } from '../../shared/saas/plans';
import { SaasAdminService } from '../../shared/saas/saas-admin.service';

/** Date one year from today. */
function inOneYear(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

/** All entities (tenants) and their plan. The admin can change the plan and its end date. */
@Component({
  selector: 'app-admin-entities',
  template: `
    <ion-content class="ion-padding">
      <h2>{{ 'admin.entitiesTitle' | translate }} <small>({{ entities.length }})</small></h2>
      <ion-searchbar [(ngModel)]="search" [placeholder]="'admin.search' | translate"></ion-searchbar>
      <div class="sp-empty" *ngIf="!isLoading && filtered.length === 0">
        <ion-icon name="business-outline"></ion-icon><p>{{ 'common.emptyList' | translate }}</p>
      </div>
      <p class="hint" *ngIf="withDomains">{{ 'admin.domainsHint' | translate }}</p>
      <table *ngIf="filtered.length">
        <thead><tr>
          <th></th><th>{{ 'entity.name' | translate }}</th><th>{{ 'entity.city' | translate }}</th><th>{{ 'entity.contacts' | translate }}</th>
          <th>{{ 'plans.title' | translate }}</th><th>{{ 'admin.until' | translate }}</th><th></th>
        </tr></thead>
        <tbody>
          <tr *ngFor="let e of filtered">
            <td><img *ngIf="e.logo" [src]="e.logo" alt="" /></td>
            <td><strong>{{ e.name }}</strong><br /><small>/{{ e.slug }} · {{ e.currency || 'MZN' }} · {{ e.createdAt | date:'dd/MM/yyyy' }}</small>
              <div class="domains" *ngIf="e.domains?.length">
                <ion-icon name="globe-outline"></ion-icon>
                <a *ngFor="let d of e.domains" [href]="'https://' + d" target="_blank">{{ d }}</a>
              </div></td>
            <td>{{ e.city || '—' }}</td>
            <td><small>{{ e.email }}<br />{{ e.whatsapp || e.phone }}</small></td>
            <td>
              <ion-select interface="popover" [(ngModel)]="edit[e.id].plan">
                <ion-select-option value="free">{{ 'plans.free' | translate }}</ion-select-option>
                <ion-select-option value="premium">{{ 'plans.premium' | translate }}</ion-select-option>
              </ion-select>
            </td>
            <td><input type="date" [(ngModel)]="edit[e.id].until" [disabled]="edit[e.id].plan !== 'premium'" /></td>
            <td><ion-button size="small" (click)="save(e)">{{ 'common.save' | translate }}</ion-button></td>
          </tr>
        </tbody>
      </table>
    </ion-content>
  `,
  styles: [`
    h2 small { color: var(--ion-color-medium); font-weight: 400; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { padding: 6px; border-bottom: 1px solid var(--ion-color-light-shade); text-align: left; vertical-align: middle; }
    img { width: 36px; height: 36px; object-fit: contain; }
    small { color: var(--ion-color-medium); }
    .domains { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; font-size: 12px; margin-top: 2px; }
    .hint { font-size: 13px; color: var(--ion-color-medium-shade); }
  `]
})
export class AdminEntitiesPage {
  entities: Entity[] = [];
  subs: Record<string, Subscription> = {};
  edit: Record<string, { plan: PlanId; until: string }> = {};
  search = '';
  isLoading = true;

  /** Entities with an own domain (to connect in Firebase Hosting). */
  get withDomains(): number {
    return this.entities.filter(e => e.domains?.length).length;
  }

  constructor(
    private entityService: EntityService,
    private admin: SaasAdminService,
    private toastCtrl: ToastController,
    private translate: TranslateService
  ) {}

  /** Loads entities and plans. */
  async ionViewWillEnter() {
    this.isLoading = true;
    [this.entities, this.subs] = await Promise.all([this.entityService.listEntities(), this.admin.subscriptions()]);
    for (const e of this.entities) {
      const s = this.subs[e.id];
      this.edit[e.id] = { plan: activePlan(s), until: s?.until ? s.until.slice(0, 10) : inOneYear() };
    }
    this.isLoading = false;
  }

  /** Entities matching the search. */
  get filtered(): Entity[] {
    const q = this.search.trim().toLowerCase();
    return q ? this.entities.filter(e => `${e.name} ${e.slug} ${e.city} ${e.email}`.toLowerCase().includes(q)) : this.entities;
  }

  /** Saves the plan of an entity. */
  async save(e: Entity) {
    const v = this.edit[e.id];
    try {
      await this.admin.setPlan('entity', e.id, v.plan, v.until);
      this.toast('admin.saved', 'success');
    } catch {
      this.toast('admin.saveError', 'danger');
    }
  }

  /** Short message at the bottom. */
  private async toast(key: string, color: string) {
    const t = await this.toastCtrl.create({ message: this.translate.instant(key), duration: 2000, color });
    await t.present();
  }
}
