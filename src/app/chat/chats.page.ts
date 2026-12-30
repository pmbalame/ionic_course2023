import { Component } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { take } from 'rxjs/operators';

import { AuthService } from '../auth/auth.service';
import { Chat, ChatService, isUnread } from '../shared/saas/chat.service';

/** My conversations: with providers (as client) and with clients (as host). */
@Component({
  selector: 'app-chats',
  template: `
    <ion-header class="sp-float">
      <ion-toolbar>
        <ion-buttons slot="start"><ion-menu-button></ion-menu-button></ion-buttons>
        <ion-title>{{ 'chat.title' | translate }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <app-page-hero [title]="'chat.title' | translate" [subtitle]="'hero.chat' | translate" icon="chatbubbles" size="sm"></app-page-hero>
      <ion-refresher slot="fixed" (ionRefresh)="load($event)"><ion-refresher-content></ion-refresher-content></ion-refresher>
      <div class="sp-empty" *ngIf="isLoading"><ion-spinner name="crescent"></ion-spinner></div>
      <div class="sp-empty" *ngIf="!isLoading && chats.length === 0">
        <ion-icon name="chatbubbles-outline"></ion-icon>
        <p>{{ 'chat.empty' | translate }}</p>
      </div>
      <ion-list *ngIf="!isLoading && chats.length > 0">
        <ion-item *ngFor="let c of chats" [routerLink]="['/chats', c.id]" detail>
          <ion-avatar slot="start">
            <img *ngIf="c.clientUid === uid && c.entityLogo" [src]="c.entityLogo" alt="" />
            <div class="initial" *ngIf="!(c.clientUid === uid && c.entityLogo)">{{ title(c).charAt(0) | uppercase }}</div>
          </ion-avatar>
          <ion-label>
            <h2 [class.unread]="unread(c)">{{ title(c) }}</h2>
            <p *ngIf="c.placeTitle" class="place">{{ c.placeTitle }}</p>
            <p>{{ c.lastMessage || ('chat.noMessages' | translate) }}</p>
          </ion-label>
          <div slot="end" class="end">
            <small *ngIf="c.lastAt">{{ c.lastAt | date:'dd/MM HH:mm' }}</small>
            <ion-badge color="primary" *ngIf="unread(c)">{{ 'chat.new' | translate }}</ion-badge>
          </div>
        </ion-item>
      </ion-list>
    </ion-content>
  `,
  styles: [`
    .initial { width: 100%; height: 100%; border-radius: 50%; display: flex; align-items: center; justify-content: center;
      background: var(--ion-color-primary); color: var(--ion-color-primary-contrast); font-weight: 700; }
    ion-avatar img { object-fit: contain; background: #fff; }
    h2.unread { font-weight: 700; }
    .place { color: var(--ion-color-primary); font-size: 12px; }
    .end { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; small { color: var(--ion-color-medium); } }
  `]
})
export class ChatsPage {
  chats: Chat[] = [];
  uid = '';
  isLoading = true;

  constructor(private chatService: ChatService, private auth: AuthService) {}

  /** Loads the chats. */
  async ionViewWillEnter() {
    const uid: string | null = await firstValueFrom(this.auth.userId.pipe(take(1)));
    this.uid = uid || '';
    await this.load();
  }

  /** Loads the chats (pull to refresh). */
  async load(event?: Event) {
    try {
      this.chats = await this.chatService.myChats();
    } catch {
      this.chats = [];
    }
    this.isLoading = false;
    (event?.target as HTMLIonRefresherElement | undefined)?.complete();
  }

  /** As a client I see the entity's name; as a host, the client's name. */
  title(c: Chat): string {
    return c.clientUid === this.uid ? c.entityName : c.clientName || '—';
  }

  /** True when the chat has unread messages. */
  unread(c: Chat): boolean {
    return isUnread(c, this.uid);
  }
}
