import { Component, Input, OnChanges } from '@angular/core';
import { AlertController, ToastController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';

import {
  API_BASE,
  DHIS2_METRICS,
  IntegrationConfig,
  IntegrationService,
  isDhis2Uid,
  lastMonth
} from '../../shared/saas/integration.service';

/**
 * "Integrações" tab of the entity (Premium): API key for Power BI and scripts,
 * Primavera sales export, DHIS2 monthly figures.
 */
@Component({
  selector: 'app-entity-integrations',
  templateUrl: './integrations.component.html',
  styleUrls: ['./integrations.component.scss']
})
export class IntegrationsComponent implements OnChanges {
  @Input() entityId = '';
  @Input() isPremium = false;

  readonly apiBase = API_BASE;
  readonly metrics = DHIS2_METRICS;
  config: IntegrationConfig = {};
  /** Shown once, right after it is created. */
  newKey = '';
  loading = true;
  busy = false;
  period = lastMonth();
  monthFrom = '';
  monthTo = '';
  primavera = { docType: 'FR', series: '', customerCode: 'VD', itemCode: 'ALOJ', vatRate: 16 };
  dhis2 = { url: '', orgUnit: '', dataSet: '', categoryOptionCombo: '', dataElements: {} as Record<string, string> };
  login = { username: '', password: '' };
  preview = '';

  constructor(
    private integrations: IntegrationService,
    private translate: TranslateService,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController
  ) {
    const d = new Date();
    const first = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1));
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 0));
    this.monthFrom = first.toISOString().slice(0, 10);
    this.monthTo = last.toISOString().slice(0, 10);
  }

  /** Loads the settings when the entity is known. */
  async ngOnChanges() {
    if (!this.entityId || !this.isPremium) {
      this.loading = false;
      return;
    }
    this.loading = true;
    this.config = await this.integrations.load(this.entityId);
    this.primavera = { ...this.primavera, ...(this.config.primavera || {}) };
    const d = this.config.dhis2 || {};
    this.dhis2 = {
      url: d.url || '',
      orgUnit: d.orgUnit || '',
      dataSet: d.dataSet || '',
      categoryOptionCombo: d.categoryOptionCombo || '',
      dataElements: { ...(d.dataElements || {}) } as Record<string, string>
    };
    this.loading = false;
  }

  /** Example address for Power BI (Get data → Web). */
  get powerBiUrl(): string {
    return `${this.apiBase}/bookings?format=csv&key=${this.newKey || 'SUA_CHAVE'}`;
  }

  /** UID fields that are filled but wrong. */
  bad(uid: string): boolean {
    return !!uid && !isDhis2Uid(uid);
  }

  /** New API key (the old one stops working). */
  async createKey() {
    if (this.config.apiKeyLast4) {
      const ok = await this.confirm('integrations.replaceKeyTitle', 'integrations.replaceKeyMessage');
      if (!ok) {
        return;
      }
    }
    await this.run(async () => {
      this.newKey = await this.integrations.createKey();
      this.config = await this.integrations.load(this.entityId);
    });
  }

  /** Copies a text. */
  async copy(text: string) {
    await navigator.clipboard?.writeText(text).catch(() => undefined);
    this.toast('integrations.copied', 'success');
  }

  /** Saves the Primavera settings. */
  savePrimavera() {
    const vat = Number(this.primavera.vatRate);
    if (!(vat >= 0 && vat <= 100)) {
      return this.toast('integrations.badVat', 'danger');
    }
    return this.run(() => this.integrations.save(this.entityId, 'primavera', { ...this.primavera, vatRate: vat }), 'integrations.saved');
  }

  /** Downloads the Primavera CSV of the chosen dates. */
  downloadPrimavera() {
    return this.run(() => this.integrations.download('/primavera/sales', { from: this.monthFrom, to: this.monthTo }, `primavera-${this.monthFrom}.csv`));
  }

  /** Downloads all bookings as CSV (Excel / Power BI Desktop). */
  downloadBookings() {
    return this.run(() => this.integrations.download('/bookings', { format: 'csv', from: this.monthFrom, to: this.monthTo }, `reservas-${this.monthFrom}.csv`));
  }

  /** Saves the DHIS2 settings (and the login, when typed). */
  saveDhis2() {
    const d = this.dhis2;
    if (d.url && !/^https:\/\//.test(d.url)) {
      return this.toast('integrations.dhis2Https', 'danger');
    }
    const uids = [d.orgUnit, d.dataSet, d.categoryOptionCombo, ...Object.values(d.dataElements)];
    if (uids.some(u => this.bad(u))) {
      return this.toast('integrations.dhis2BadUid', 'danger');
    }
    return this.run(async () => {
      const elements: Record<string, string> = {};
      for (const m of this.metrics) {
        elements[m] = (d.dataElements[m] || '').trim();
      }
      await this.integrations.save(this.entityId, 'dhis2', {
        url: d.url.trim(), orgUnit: d.orgUnit.trim(), dataSet: d.dataSet.trim(), categoryOptionCombo: d.categoryOptionCombo.trim(), dataElements: elements
      });
      if (this.login.username && this.login.password) {
        await this.integrations.saveDhis2Login(this.entityId, this.login.username.trim(), this.login.password);
        this.login = { username: '', password: '' };
      }
      this.config = await this.integrations.load(this.entityId);
    }, 'integrations.saved');
  }

  /** Shows what would be sent for the month. */
  previewDhis2() {
    return this.run(async () => {
      const set = await this.integrations.get<object>('/dhis2/dataValueSets', { period: this.period });
      this.preview = JSON.stringify(set, null, 2);
    });
  }

  /** Sends the month to DHIS2. */
  async pushDhis2() {
    const ok = await this.confirm('integrations.pushTitle', 'integrations.pushMessage', { period: this.period });
    if (!ok) {
      return;
    }
    await this.run(async () => {
      const res = await this.integrations.pushDhis2(this.period);
      this.config = await this.integrations.load(this.entityId);
      this.toastText(this.translate.instant('integrations.pushed', res), 'success');
    });
  }

  /* ---------------------------- helpers ---------------------------- */

  /** Runs an action with the busy flag and a readable error. */
  private async run(action: () => Promise<unknown>, okKey?: string) {
    this.busy = true;
    try {
      await action();
      if (okKey) {
        this.toast(okKey, 'success');
      }
    } catch (err) {
      this.toastText((err as { error?: { message?: string } })?.error?.message || this.translate.instant('offline.genericError'), 'danger');
    } finally {
      this.busy = false;
    }
  }

  private async confirm(header: string, message: string, params?: object): Promise<boolean> {
    const alert = await this.alertCtrl.create({
      header: this.translate.instant(header),
      message: this.translate.instant(message, params),
      buttons: [
        { text: this.translate.instant('common.cancel'), role: 'cancel' },
        { text: this.translate.instant('common.confirm'), role: 'confirm' }
      ]
    });
    await alert.present();
    return (await alert.onDidDismiss()).role === 'confirm';
  }

  private toast(key: string, color: string) {
    return this.toastText(this.translate.instant(key), color);
  }

  private async toastText(message: string, color: string) {
    const t = await this.toastCtrl.create({ message, duration: 3000, color });
    await t.present();
  }
}
