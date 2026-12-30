import { Component, OnDestroy, ViewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IonContent, ToastController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { take } from 'rxjs/operators';

import { AuthService } from '../auth/auth.service';
import { Chat, ChatMessage, ChatService, MAX_MESSAGE_LENGTH } from '../shared/saas/chat.service';
import { EntityService } from '../shared/saas/entity.service';
import { PlanService } from '../shared/saas/plan.service';
import { whatsappLink } from '../shared/saas/entity.model';

@Component({
  selector: 'app-chat-room',
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button defaultHref="/chats"></ion-back-button></ion-buttons>
        <ion-title>
          {{ title }}
          <div class="sub" *ngIf="chat?.placeTitle">{{ chat?.placeTitle }}</div>
        </ion-title>
        <ion-buttons slot="end" *ngIf="whatsapp">
          <ion-button [href]="whatsapp" target="_blank" color="success" [attr.aria-label]="'chat.whatsapp' | translate">
            <ion-icon name="logo-whatsapp" slot="icon-only"></ion-icon>
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="room">
      <div class="sp-empty" *ngIf="isLoading"><ion-spinner name="crescent"></ion-spinner></div>
      <div class="sp-empty" *ngIf="!isLoading && !chat">
        <ion-icon name="alert-circle-outline"></ion-icon><p>{{ 'chat.notFound' | translate }}</p>
      </div>
      <ng-container *ngIf="chat">
        <app-premium-gate feature="chat" [unlocked]="open"></app-premium-gate>
        <p class="hint" *ngIf="messages.length === 0">{{ 'chat.startHint' | translate }}</p>
        <div class="msg" *ngFor="let m of messages" [class.mine]="m.sender === uid">
          <div class="bubble">{{ m.text }}</div>
          <small>{{ m.at | date:'dd/MM HH:mm' }}</small>
        </div>
      </ng-container>
    </ion-content>
    <ion-footer *ngIf="chat && open">
      <ion-toolbar>
        <div class="composer">
          <ion-textarea [(ngModel)]="text" [autoGrow]="true" rows="1" [maxlength]="max"
            [placeholder]="'chat.placeholder' | translate" (keydown.enter)="onEnter($event)"></ion-textarea>
          <ion-button (click)="send()" [disabled]="!text.trim() || sending" [attr.aria-label]="'chat.send' | translate">
            <ion-icon name="send" slot="icon-only"></ion-icon>
          </ion-button>
        </div>
      </ion-toolbar>
    </ion-footer>
  `,
  styles: [`
    .sub { font-size: 12px; font-weight: 400; color: var(--ion-color-medium); }
    .room { --padding-start: 10px; --padding-end: 10px; --padding-top: 10px; --padding-bottom: 10px; }
    .hint { text-align: center; color: var(--ion-color-medium); font-size: 13px; }
    .msg { display: flex; flex-direction: column; align-items: flex-start; margin: 6px 0; }
    .msg.mine { align-items: flex-end; }
    .bubble { max-width: 80%; padding: 8px 12px; border-radius: 14px 14px 14px 4px; background: var(--ion-color-light);
      white-space: pre-wrap; word-break: break-word; font-size: 14px; }
    .mine .bubble { border-radius: 14px 14px 4px 14px; background: var(--ion-color-primary); color: var(--ion-color-primary-contrast); }
    .msg small { font-size: 10px; color: var(--ion-color-medium); margin: 2px 4px; }
    .composer { display: flex; align-items: flex-end; gap: 6px; padding: 4px 8px; }
    .composer ion-textarea { background: var(--ion-color-light); border-radius: 18px; --padding-start: 12px; --padding-end: 12px; max-height: 120px; }
  `]
})
export class ChatRoomPage implements OnDestroy {
  @ViewChild(IonContent) content?: IonContent;

  chat: Chat | null = null;
  messages: ChatMessage[] = [];
  uid = '';
  text = '';
  sending = false;
  isLoading = true;
  whatsapp = '';
  /** Chat is Premium: open when the client or the entity is Premium (null = still checking). */
  open: boolean | null = null;
  readonly max = MAX_MESSAGE_LENGTH;
  private stop: (() => void) | null = null;

  constructor(
    private route: ActivatedRoute,
    private chatService: ChatService,
    private auth: AuthService,
    private entities: EntityService,
    private plans: PlanService,
    private toastCtrl: ToastController,
    private translate: TranslateService
  ) {}

  /** Name of the other side. */
  get title(): string {
    if (!this.chat) {
      return this.translate.instant('chat.title');
    }
    return this.chat.clientUid === this.uid ? this.chat.entityName : this.chat.clientName;
  }

  /** Loads the chat and starts listening. */
  async ionViewWillEnter() {
    const chatId = this.route.snapshot.paramMap.get('chatId') || '';
    const uid: string | null = await firstValueFrom(this.auth.userId.pipe(take(1)));
    this.uid = uid || '';
    try {
      this.chat = await this.chatService.getChat(chatId);
    } catch {
      this.chat = null;
    }
    if (this.chat) {
      const [client, entity] = await Promise.all([this.plans.planOf(this.chat.clientUid), this.plans.planOf(this.chat.entityId)]);
      this.open = client === 'premium' || entity === 'premium';
      await this.reload();
      this.chatService.markRead(this.chat);
      this.stop = await this.chatService.listen(this.chat.id, () => this.reload());
      // WhatsApp as an alternative channel: the client sees the entity's number.
      if (this.chat.clientUid === this.uid) {
        const entity = await this.entities.getEntity(this.chat.entityId);
        this.whatsapp = entity?.whatsapp ? whatsappLink(entity.whatsapp, this.chat.placeTitle || '') : '';
      }
    }
    this.isLoading = false;
  }

  /** Stops listening. */
  ionViewWillLeave() {
    this.cleanup();
  }

  /** Stops listening. */
  ngOnDestroy() {
    this.cleanup();
  }

  /** Closes the live connection and timers. */
  private cleanup() {
    if (this.stop) {
      this.stop();
      this.stop = null;
    }
    if (this.chat) {
      this.chatService.markRead(this.chat).then(() => this.chatService.refreshUnread());
    }
  }

  /** Reloads the messages and marks them read. */
  private async reload() {
    if (!this.chat) {
      return;
    }
    try {
      this.messages = await this.chatService.messages(this.chat.id);
      setTimeout(() => this.content?.scrollToBottom(200), 50);
    } catch {
      /* keep what we have */
    }
  }

  /** Enter sends, Shift+Enter breaks the line. */
  onEnter(event: Event) {
    const e = event as KeyboardEvent;
    if (!e.shiftKey) {
      e.preventDefault();
      this.send();
    }
  }

  /** Sends the typed message. */
  async send() {
    if (!this.chat || !this.text.trim() || this.sending) {
      return;
    }
    this.sending = true;
    const text = this.text;
    try {
      const msg = await this.chatService.send(this.chat, text);
      this.text = '';
      if (!this.messages.find(m => m.id === msg.id)) {
        this.messages = [...this.messages, msg];
      }
      setTimeout(() => this.content?.scrollToBottom(200), 50);
    } catch {
      const t = await this.toastCtrl.create({ message: this.translate.instant('chat.sendError'), duration: 2500, color: 'danger' });
      await t.present();
    } finally {
      this.sending = false;
    }
  }
}
