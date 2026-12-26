import { Component, OnDestroy, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AlertController, ToastController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { firstValueFrom, Subscription } from 'rxjs';

import { AuthService } from '../auth/auth.service';
import { RTDB_BASE } from '../shared/config';
import { HostService } from '../shared/host/host.service';
import { cleanItem, CONTENT_SCHEMAS, ContentNode, ContentSchema, profileInfo, ProfileType } from '../shared/profile/profile-types';

/** One published item, with where it is stored. */
interface Row { id: string; path: string; name: string; city: string; data: Record<string, any>; }

/**
 * "My listings": what an organizer, employer, provider, health unit, school, faith place or
 * institution publishes. Each item is saved in the section the public page reads
 * (events/, jobListings/, healthcare/...), with ownerUid, so it shows there at once.
 */
@Component({
  selector: 'app-my-listings',
  templateUrl: './my-listings.page.html',
  styleUrls: ['./my-listings.page.scss']
})
export class MyListingsPage implements OnInit, OnDestroy {
  type: ProfileType = 'guest';
  nodes: ContentNode[] = [];
  node: ContentNode | null = null;
  rows: Row[] = [];
  isLoading = true;
  /** Item being edited ('' id = new); null = list view. */
  editing: { id: string; oldPath: string; form: Record<string, any> } | null = null;
  saving = false;
  private uid = '';
  private sub = new Subscription();

  constructor(
    private http: HttpClient,
    private auth: AuthService,
    private host: HostService,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController,
    private translate: TranslateService
  ) {}

  get schema(): ContentSchema | null {
    return this.node ? CONTENT_SCHEMAS[this.node] : null;
  }

  ngOnInit() {
    this.sub.add(this.auth.userId.subscribe(uid => (this.uid = uid || '')));
    this.sub.add(this.host.profileType$.subscribe(t => {
      this.type = t;
      this.nodes = profileInfo(t).publishes;
      if (!this.node || !this.nodes.includes(this.node)) {
        this.node = this.nodes[0] || null;
      }
      this.load();
    }));
  }

  ngOnDestroy() {
    this.sub.unsubscribe();
  }

  selectNode(n: ContentNode) {
    this.node = n;
    this.editing = null;
    this.load();
  }

  /** Own items of the current section (read from the public node, filtered by owner). */
  async load() {
    const schema = this.schema;
    if (!schema || !this.uid) {
      this.rows = [];
      this.isLoading = false;
      return;
    }
    this.isLoading = true;
    try {
      const data = (await firstValueFrom(this.http.get<Record<string, any> | null>(`${RTDB_BASE}/${schema.node}.json`))) || {};
      const rows: Row[] = [];
      const add = (id: string, path: string, item: any) => {
        if (item && item.ownerUid === this.uid) {
          rows.push({ id, path, name: item[schema.nameKey] || '', city: item.city || '', data: item });
        }
      };
      if (schema.nestedBy) {
        Object.entries(data).forEach(([cat, items]) =>
          Object.entries(items || {}).forEach(([id, item]) => add(id, `${schema.node}/${cat}/${id}`, { ...(item as any), [schema.nestedBy!]: cat })));
      } else {
        Object.entries(data).forEach(([id, item]) => add(id, `${schema.node}/${id}`, item));
      }
      this.rows = rows.sort((a, b) => String(b.data['updatedAt'] || '').localeCompare(String(a.data['updatedAt'] || '')));
    } catch {
      this.rows = []; // offline
    }
    this.isLoading = false;
  }

  startNew() {
    const form: Record<string, any> = {};
    this.schema?.fields.forEach(f => (form[f.key] = f.kind === 'toggle' ? false : ''));
    this.editing = { id: '', oldPath: '', form };
  }

  edit(r: Row) {
    const form: Record<string, any> = {};
    this.schema?.fields.forEach(f => {
      const v = r.data[f.key];
      form[f.key] = f.kind === 'list' ? (Array.isArray(v) ? v.join(', ') : v || '') : f.kind === 'toggle' ? !!v : v ?? '';
    });
    this.editing = { id: r.id, oldPath: r.path, form };
  }

  /** Saves in the public section; a provider who changes the category moves the item. */
  async save() {
    const schema = this.schema;
    if (!schema || !this.editing || this.saving) {
      return;
    }
    const item = cleanItem(schema, this.editing.form, this.uid);
    if (typeof item === 'string') {
      return this.toast(this.translate.instant('publish.missing', { field: this.translate.instant('publish.f.' + item) }), 'warning');
    }
    const now = new Date().toISOString();
    const old = this.rows.find(r => r.id === this.editing!.id);
    item['createdAt'] = old?.data['createdAt'] || now;
    item['updatedAt'] = now;
    if (schema.node === 'jobListings') {
      item['postedAt'] = old?.data['postedAt'] || now.slice(0, 10);
    }
    let base = schema.node as string;
    if (schema.nestedBy) {
      base = `${schema.node}/${item[schema.nestedBy]}`;
      delete item[schema.nestedBy];
    }
    this.saving = true;
    try {
      const token = await firstValueFrom(this.auth.token);
      const id = this.editing.id || this.newId();
      const path = `${base}/${id}`;
      await firstValueFrom(this.http.put(`${RTDB_BASE}/${path}.json?auth=${token}`, item));
      if (this.editing.oldPath && this.editing.oldPath !== path) {
        await firstValueFrom(this.http.delete(`${RTDB_BASE}/${this.editing.oldPath}.json?auth=${token}`));
      }
      this.editing = null;
      this.toast(this.translate.instant('publish.saved'), 'success');
      await this.load();
    } catch {
      this.toast(this.translate.instant('publish.saveError'), 'danger');
    } finally {
      this.saving = false;
    }
  }

  async remove(r: Row) {
    const t = (k: string) => this.translate.instant(k) as string;
    const a = await this.alertCtrl.create({
      header: t('publish.deleteTitle'),
      message: r.name,
      buttons: [{ text: t('common.cancel'), role: 'cancel' }, { text: t('publish.delete'), role: 'confirm' }]
    });
    await a.present();
    if ((await a.onDidDismiss()).role !== 'confirm') {
      return;
    }
    try {
      const token = await firstValueFrom(this.auth.token);
      await firstValueFrom(this.http.delete(`${RTDB_BASE}/${r.path}.json?auth=${token}`));
      this.rows = this.rows.filter(x => x !== r);
    } catch {
      this.toast(t('publish.saveError'), 'danger');
    }
  }

  /** Time-ordered id, like the database's own push ids (no request needed). */
  private newId(): string {
    const rnd = Math.random().toString(36).slice(2, 8);
    return `u${Date.now().toString(36)}${rnd}`;
  }

  private async toast(message: string, color: string) {
    (await this.toastCtrl.create({ message, duration: 2500, color })).present();
  }
}
