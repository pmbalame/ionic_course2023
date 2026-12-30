import { Component } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AlertController, ToastController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { RTDB_BASE } from '../../shared/config';
import { Entity } from '../../shared/saas/entity.model';
import { EntityService } from '../../shared/saas/entity.service';
import { GovernanceService } from '../../shared/saas/governance.service';
import { AuditEntry, cityKey, Complaint, countByStatus, EntityStatus, EntityStatusId, statusOf } from '../../shared/saas/governance';
import { dayKey, freeFor, Occupancy } from '../../shared/saas/capacity.logic';
import { dietsOffered } from '../../shared/saas/diet';

interface OfferLite { entityId?: string; rooms?: number; beds?: number; diets?: Record<string, number>; title?: string; }
interface CityRow { name: string; entities: number; approved: number; offers: number; freeRooms: number; withDiet: number; events: number; }

/**
 * Stay+ global governance: entities by status and city, approvals, suspensions, the
 * verified badge, clients' complaints, the approval setting and the audit log.
 */
import { Organization } from '../../shared/profile/organization';
@Component({
  selector: 'app-admin-governance',
  templateUrl: './admin-governance.page.html',
  styleUrls: ['./admin-governance.page.scss']
})
export class AdminGovernancePage {
  isLoading = true;
  entities: Entity[] = [];
  /** Owner uid -> organisation registered at sign-up (legal representative, NUIT, contacts). */
  orgs: Record<string, Organization> = {};
  statuses: Record<string, EntityStatus | undefined> = {};
  complaints: Complaint[] = [];
  audit: AuditEntry[] = [];
  cityRows: CityRow[] = [];
  requireApproval = true;
  tab: 'pending' | 'all' | 'complaints' | 'cities' | 'audit' = 'pending';
  filter: 'all' | EntityStatusId = 'all';
  search = '';
  counts = { pending: 0, approved: 0, suspended: 0, verified: 0 };
  offerCount: Record<string, number> = {};

  constructor(
    private http: HttpClient,
    private entityService: EntityService,
    private governance: GovernanceService,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController,
    private translate: TranslateService
  ) {}

  async ionViewWillEnter() {
    await this.load();
  }

  async load() {
    this.isLoading = true;
    const [entities, statuses, complaints, audit, requireApproval, offers, occ, events, users] = await Promise.all([
      this.entityService.listEntities(),
      this.governance.statuses(true).then(s => s || {}),
      this.governance.complaints().catch(() => []),
      this.governance.auditLog().catch(() => []),
      this.governance.requireApproval(),
      firstValueFrom(this.http.get<Record<string, OfferLite> | null>(`${RTDB_BASE}/offered-places.json`)).catch(() => null),
      firstValueFrom(this.http.get<Record<string, Occupancy> | null>(`${RTDB_BASE}/occupancy.json`)).catch(() => null),
      firstValueFrom(this.http.get<Record<string, { city?: string; date?: string }> | null>(`${RTDB_BASE}/events.json`)).catch(() => null),
      // Organisation + legal representative of each owner (admins only can read users/).
      firstValueFrom(this.http.get<Record<string, { organization?: Organization }> | null>(`${RTDB_BASE}/users.json`)).catch(() => null)
    ]);
    this.entities = entities;
    this.orgs = {};
    Object.entries(users || {}).forEach(([uid, u]) => u?.organization && (this.orgs[uid] = u.organization));
    this.statuses = statuses;
    this.complaints = complaints;
    this.audit = audit;
    this.requireApproval = requireApproval;
    this.counts = countByStatus(entities.map(e => e.id), statuses as Record<string, EntityStatus>);
    this.offerCount = {};
    Object.values(offers || {}).forEach(o => o?.entityId && (this.offerCount[o.entityId] = (this.offerCount[o.entityId] || 0) + 1));
    this.cityRows = this.buildCities(entities, offers || {}, occ || {}, events || {});
    if (this.tab === 'pending' && !this.counts.pending) {
      this.tab = this.openComplaints ? 'complaints' : 'all';
    }
    this.isLoading = false;
  }

  /** Per city: entities, approved, offers, free rooms tonight, offers with a diet menu, coming events. */
  private buildCities(entities: Entity[], offers: Record<string, OfferLite>, occ: Record<string, Occupancy>, events: Record<string, { city?: string; date?: string }>): CityRow[] {
    const rows = new Map<string, CityRow>();
    const row = (name: string) => {
      const k = cityKey(name) || '—';
      if (!rows.has(k)) rows.set(k, { name: name || '—', entities: 0, approved: 0, offers: 0, freeRooms: 0, withDiet: 0, events: 0 });
      return rows.get(k)!;
    };
    const cityOfEntity: Record<string, string> = {};
    for (const e of entities) {
      cityOfEntity[e.id] = e.city || '';
      const r = row(e.city || '');
      r.entities++;
      if (statusOf(this.statuses[e.id]) === 'approved') r.approved++;
    }
    const tonight = [dayKey(new Date())];
    for (const [id, o] of Object.entries(offers)) {
      if (!o?.entityId || statusOf(this.statuses[o.entityId]) !== 'approved') continue;
      const r = row(cityOfEntity[o.entityId] || '');
      r.offers++;
      r.freeRooms += freeFor(o, occ[id], tonight).rooms || 0;
      if (dietsOffered(o.diets).length) r.withDiet++;
    }
    const today = new Date().toISOString().slice(0, 10);
    for (const ev of Object.values(events)) {
      if (ev?.city && (!ev.date || String(ev.date).slice(0, 10) >= today)) row(ev.city).events++;
    }
    return [...rows.values()].sort((a, b) => b.offers - a.offers || a.name.localeCompare(b.name));
  }

  statusId(e: Entity): EntityStatusId {
    return statusOf(this.statuses[e.id]);
  }

  get pending(): Entity[] {
    return this.entities.filter(e => this.statusId(e) === 'pending').sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  }

  get filtered(): Entity[] {
    const q = this.search.trim().toLowerCase();
    return this.entities.filter(e => (this.filter === 'all' || this.statusId(e) === this.filter)
      && (!q || `${e.name} ${e.slug} ${e.city} ${e.email} ${e.phone}`.toLowerCase().includes(q)));
  }

  get openComplaints(): number {
    return this.complaints.filter(c => c.status === 'open').length;
  }

  entityName(id?: string): string {
    return (id && (this.entities.find(e => e.id === id)?.name || this.statuses[id]?.name)) || '—';
  }

  async approve(e: Entity) {
    await this.change(e, { status: 'approved' }, 'governance.approved');
  }

  async approveAll() {
    const list = this.pending;
    if (!list.length || !(await this.confirm('governance.approveAllTitle', { n: list.length }))) return;
    for (const e of list) {
      await this.governance.setStatus(e.id, { status: 'approved', name: e.name, city: e.city || '' }).catch(() => undefined);
    }
    this.toast('governance.approved', 'success');
    await this.load();
  }

  async suspend(e: Entity) {
    const t = (k: string, p?: object) => this.translate.instant(k, p) as string;
    const ask = await this.alertCtrl.create({
      header: t('governance.suspendTitle', { name: e.name }),
      message: t('governance.suspendHint'),
      inputs: [{ name: 'reason', type: 'textarea', placeholder: t('governance.reason'), attributes: { maxlength: 300 } }],
      buttons: [{ text: t('common.cancel'), role: 'cancel' }, { text: t('governance.suspend'), role: 'confirm' }]
    });
    await ask.present();
    const res = await ask.onDidDismiss();
    if (res.role !== 'confirm') return;
    const reason = String(res.data?.values?.reason || '').trim();
    if (!reason) {
      this.toast('governance.reasonRequired', 'warning');
      return;
    }
    await this.change(e, { status: 'suspended', reason }, 'governance.suspended');
  }

  async review(e: Entity) {
    await this.change(e, { status: 'pending' }, 'admin.saved');
  }

  async toggleVerified(e: Entity) {
    await this.change(e, { status: this.statusId(e), verified: !this.statuses[e.id]?.verified }, 'admin.saved');
  }

  private async change(e: Entity, change: { status: EntityStatusId; verified?: boolean; reason?: string }, okKey: string) {
    try {
      await this.governance.setStatus(e.id, { ...change, name: e.name, city: e.city || '' });
      this.statuses = { ...this.statuses, [e.id]: { ...(this.statuses[e.id] || {}), ...change, reason: change.status === 'suspended' ? change.reason : '' } as EntityStatus };
      this.counts = countByStatus(this.entities.map(x => x.id), this.statuses as Record<string, EntityStatus>);
      this.toast(okKey, 'success');
      this.governance.auditLog().then(a => (this.audit = a)).catch(() => undefined);
    } catch {
      this.toast('admin.saveError', 'danger');
    }
  }

  async setRequireApproval(on: boolean) {
    try {
      await this.governance.setRequireApproval(on);
      this.requireApproval = on;
      this.toast('admin.saved', 'success');
    } catch {
      this.toast('admin.saveError', 'danger');
    }
  }

  async resolve(c: Complaint, suspendEntity = false) {
    const t = (k: string) => this.translate.instant(k) as string;
    const ask = await this.alertCtrl.create({
      header: t('complaints.resolveTitle'),
      inputs: [{ name: 'text', type: 'textarea', placeholder: t('complaints.resolution'), attributes: { maxlength: 300 } }],
      buttons: [{ text: t('common.cancel'), role: 'cancel' }, { text: t('complaints.resolve'), role: 'confirm' }]
    });
    await ask.present();
    const res = await ask.onDidDismiss();
    if (res.role !== 'confirm') return;
    try {
      await this.governance.resolveComplaint(c, String(res.data?.values?.text || '').trim() || t('complaints.resolved'));
      c.status = 'resolved';
      this.toast('admin.saved', 'success');
      const entity = suspendEntity && c.entityId ? this.entities.find(e => e.id === c.entityId) : null;
      if (entity) await this.suspend(entity);
    } catch {
      this.toast('admin.saveError', 'danger');
    }
  }

  private async confirm(key: string, params: object): Promise<boolean> {
    const t = (k: string, p?: object) => this.translate.instant(k, p) as string;
    const a = await this.alertCtrl.create({
      header: t(key, params),
      buttons: [{ text: t('common.cancel'), role: 'cancel' }, { text: t('common.confirm'), role: 'confirm' }]
    });
    await a.present();
    return (await a.onDidDismiss()).role === 'confirm';
  }

  private async toast(key: string, color: string) {
    const t = await this.toastCtrl.create({ message: this.translate.instant(key), duration: 2000, color });
    await t.present();
  }
}
