import { Injectable, NgZone } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, firstValueFrom, Observable } from 'rxjs';
import { take } from 'rxjs/operators';

import { AuthService } from '../../auth/auth.service';
import { RTDB_BASE } from '../offline/rtdb-utils';
import { Entity } from './entity.model';

/**
 * Internal chat between a client and an entity (service provider), so they don't need
 * another channel. One conversation per (client, entity): chats/{clientUid}_{entityId}.
 * Messages: chatMessages/{chatId}/{messageId}. Only the two sides (and admins) can read them.
 */
export interface Chat {
  id: string;
  clientUid: string;
  clientName: string;
  entityId: string;
  entityName: string;
  entityLogo?: string;
  /** Host account that owns the entity. */
  ownerUid: string;
  /** Place the conversation started from (optional). */
  placeId?: string;
  placeTitle?: string;
  lastMessage?: string;
  lastAt?: string;
  lastSender?: string;
  clientReadAt?: string;
  ownerReadAt?: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  sender: string;
  text: string;
  at: string;
}

export const MAX_MESSAGE_LENGTH = 1000;

/** Chat id: one chat per client and entity. */
export function chatIdFor(clientUid: string, entityId: string): string {
  return `${clientUid}_${entityId}`;
}

/** True when the other side wrote after I last opened the chat. */
export function isUnread(chat: Chat, uid: string): boolean {
  if (!chat.lastAt || !chat.lastSender || chat.lastSender === uid) {
    return false;
  }
  const readAt = chat.clientUid === uid ? chat.clientReadAt : chat.ownerReadAt;
  return !readAt || readAt < chat.lastAt;
}

@Injectable({ providedIn: 'root' })
export class ChatService {
  private _unread = new BehaviorSubject<number>(0);

  constructor(private http: HttpClient, private auth: AuthService, private zone: NgZone) {}

  get unread$(): Observable<number> {
    return this._unread.asObservable();
  }

  private async session(): Promise<{ uid: string; token: string }> {
    const uid = await firstValueFrom(this.auth.userId.pipe(take(1)));
    const token = await firstValueFrom(this.auth.token.pipe(take(1)));
    if (!uid || !token) {
      throw new Error('not-authenticated');
    }
    return { uid, token };
  }

  private toList<T>(data: Record<string, Omit<T, 'id'>> | null): T[] {
    return data ? Object.keys(data).map(id => ({ ...(data[id] as object), id }) as T) : [];
  }

  /** My conversations, as client and as provider, newest first. */
  async myChats(): Promise<Chat[]> {
    const { uid, token } = await this.session();
    const get = (field: string) =>
      firstValueFrom(
        this.http.get<Record<string, Omit<Chat, 'id'>> | null>(
          `${RTDB_BASE}/chats.json?orderBy="${field}"&equalTo="${uid}"&auth=${token}`
        )
      ).catch(() => null);
    const [asClient, asOwner] = await Promise.all([get('clientUid'), get('ownerUid')]);
    const map = new Map<string, Chat>();
    for (const c of [...this.toList<Chat>(asClient), ...this.toList<Chat>(asOwner)]) {
      map.set(c.id, c);
    }
    const chats = [...map.values()].sort((a, b) => (b.lastAt || b.createdAt).localeCompare(a.lastAt || a.createdAt));
    this._unread.next(chats.filter(c => isUnread(c, uid)).length);
    return chats;
  }

  /** Recounts unread chats (menu badge). */
  async refreshUnread(): Promise<void> {
    await this.myChats().catch(() => this._unread.next(0));
  }

  /** One chat by id, or null. */
  async getChat(chatId: string): Promise<Chat | null> {
    const { token } = await this.session();
    const data = await firstValueFrom(
      this.http.get<Omit<Chat, 'id'> | null>(`${RTDB_BASE}/chats/${chatId}.json?auth=${token}`)
    );
    return data ? { ...data, id: chatId } : null;
  }

  /** Opens (creating it the first time) the conversation of the logged-in client with an entity. */
  async openWithEntity(entity: Entity, clientName: string, place?: { id: string; title: string }): Promise<string> {
    const { uid, token } = await this.session();
    if (entity.ownerUid === uid) {
      throw new Error('own-entity');
    }
    const id = chatIdFor(uid, entity.id);
    const existing = await firstValueFrom(
      this.http.get<Omit<Chat, 'id'> | null>(`${RTDB_BASE}/chats/${id}.json?auth=${token}`)
    ).catch(() => null);
    if (!existing) {
      const chat: Omit<Chat, 'id'> = {
        clientUid: uid,
        clientName: clientName || '',
        entityId: entity.id,
        entityName: entity.name,
        entityLogo: entity.logo || '',
        ownerUid: entity.ownerUid,
        placeId: place?.id || '',
        placeTitle: place?.title || '',
        createdAt: new Date().toISOString()
      };
      await firstValueFrom(this.http.put(`${RTDB_BASE}/chats/${id}.json?auth=${token}`, chat));
    }
    return id;
  }

  /** The host opens (or creates) the conversation of his entity with a client. */
  async openAsOwner(entity: Entity, clientUid: string, clientName: string): Promise<Chat> {
    const { uid, token } = await this.session();
    if (entity.ownerUid !== uid) {
      throw new Error('not-owner');
    }
    const id = chatIdFor(clientUid, entity.id);
    const existing = await firstValueFrom(
      this.http.get<Omit<Chat, 'id'> | null>(`${RTDB_BASE}/chats/${id}.json?auth=${token}`)
    ).catch(() => null);
    if (existing) {
      return { ...existing, id };
    }
    const chat: Omit<Chat, 'id'> = {
      clientUid,
      clientName: clientName || '',
      entityId: entity.id,
      entityName: entity.name,
      entityLogo: entity.logo || '',
      ownerUid: uid,
      createdAt: new Date().toISOString()
    };
    await firstValueFrom(this.http.put(`${RTDB_BASE}/chats/${id}.json?auth=${token}`, chat));
    return { ...chat, id };
  }

  /** Messages of a chat, oldest first. */
  async messages(chatId: string): Promise<ChatMessage[]> {
    const { token } = await this.session();
    const data = await firstValueFrom(
      this.http.get<Record<string, Omit<ChatMessage, 'id'>> | null>(
        `${RTDB_BASE}/chatMessages/${chatId}.json?orderBy="$key"&limitToLast=200&auth=${token}`
      )
    );
    return this.toList<ChatMessage>(data).sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  }

  /** Sends a message and updates the chat summary. */
  async send(chat: Chat, text: string): Promise<ChatMessage> {
    const { uid, token } = await this.session();
    const clean = text.trim().slice(0, MAX_MESSAGE_LENGTH);
    if (!clean) {
      throw new Error('empty');
    }
    const at = new Date().toISOString();
    const res = await firstValueFrom(
      this.http.post<{ name: string }>(`${RTDB_BASE}/chatMessages/${chat.id}.json?auth=${token}`, { sender: uid, text: clean, at })
    );
    const mine = chat.clientUid === uid ? 'clientReadAt' : 'ownerReadAt';
    await firstValueFrom(
      this.http.patch(`${RTDB_BASE}/chats/${chat.id}.json?auth=${token}`, {
        lastMessage: clean.slice(0, 120),
        lastAt: at,
        lastSender: uid,
        [mine]: at
      })
    ).catch(() => undefined);
    return { id: res.name, sender: uid, text: clean, at };
  }

  /** Marks the chat as read for the current user. */
  async markRead(chat: Chat): Promise<void> {
    const { uid, token } = await this.session();
    const field = chat.clientUid === uid ? 'clientReadAt' : 'ownerReadAt';
    await firstValueFrom(
      this.http.patch(`${RTDB_BASE}/chats/${chat.id}.json?auth=${token}`, { [field]: new Date().toISOString() })
    ).catch(() => undefined);
  }

  /**
   * Live updates through the Realtime Database REST streaming API (Server-Sent Events).
   * Calls onChange whenever something under chatMessages/{chatId} changes.
   * Returns a function that stops listening. Without EventSource it polls every 5 s.
   */
  async listen(chatId: string, onChange: () => void): Promise<() => void> {
    const { token } = await this.session();
    const run = () => this.zone.run(onChange);
    if (typeof EventSource === 'undefined') {
      const timer = setInterval(run, 5000);
      return () => clearInterval(timer);
    }
    const source = new EventSource(`${RTDB_BASE}/chatMessages/${chatId}.json?auth=${token}`);
    let first = true;
    const handler = () => {
      if (first) {
        first = false; // the first 'put' is the current content, already loaded
        return;
      }
      run();
    };
    source.addEventListener('put', handler);
    source.addEventListener('patch', handler);
    // If streaming fails (proxy, token expired...), fall back to polling.
    let timer: ReturnType<typeof setInterval> | null = null;
    source.onerror = () => {
      if (!timer) {
        source.close();
        timer = setInterval(run, 5000);
      }
    };
    return () => {
      source.close();
      if (timer) {
        clearInterval(timer);
      }
    };
  }
}
