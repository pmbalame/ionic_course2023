import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { take } from 'rxjs/operators';

import { AuthService } from '../../auth/auth.service';
import { RTDB_BASE } from '../offline/rtdb-utils';
import { ChatService } from './chat.service';
import { Entity } from './entity.model';
import { PlanService } from './plan.service';
import { CLIENT_PLANS } from './plans';
import { BookingLike, Candidate, cryptoRandom, eligibleClients, RaffleRule, weightedDraw, Winner } from './raffle.logic';

/** raffles/{id} */
export interface Raffle extends RaffleRule {
  id: string;
  entityId: string;
  entityName: string;
  ownerUid: string;
  title: string;
  description?: string;
  /** Discount the winners get, in percent. */
  discountPercent: number;
  winnersCount: number;
  /** Days the prize can be used after the draw. */
  promoValidDays: number;
  status: 'open' | 'drawn';
  createdAt: string;
  drawnAt?: string;
  winners?: Winner[];
  /** Who could win and with how many entries (kept for transparency). */
  candidates?: Candidate[];
}

export type NewRaffle = Pick<
  Raffle,
  'title' | 'description' | 'discountPercent' | 'winnersCount' | 'promoValidDays' | 'minBookings' | 'periodMonths' | 'paidOnly'
>;

@Injectable({ providedIn: 'root' })
export class RaffleService {
  constructor(
    private http: HttpClient,
    private auth: AuthService,
    private plans: PlanService,
    private chats: ChatService,
    private translate: TranslateService
  ) {}

  /** Auth token (throws when logged out). */
  private async token(): Promise<string> {
    const token = await firstValueFrom(this.auth.token.pipe(take(1)));
    if (!token) {
      throw new Error('not-authenticated');
    }
    return token;
  }

  /** Raffles of an entity, newest first. */
  async forEntity(entityId: string): Promise<Raffle[]> {
    const token = await this.token();
    const data = await firstValueFrom(
      this.http.get<Record<string, Omit<Raffle, 'id'>> | null>(
        `${RTDB_BASE}/raffles.json?orderBy="entityId"&equalTo="${entityId}"&auth=${token}`
      )
    ).catch(() => null);
    const list = data ? Object.keys(data).map(id => ({ ...data[id], id })) : [];
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  /** Creates a raffle (checks the plan limit; throws "limit"). */
  async create(entity: Entity, values: NewRaffle): Promise<string> {
    const check = await this.plans.checkEntityRaffles(entity.id);
    if (!check.allowed) {
      throw new Error('limit');
    }
    const token = await this.token();
    const raffle: Omit<Raffle, 'id'> = {
      ...values,
      title: values.title.trim(),
      description: (values.description || '').trim(),
      discountPercent: Math.min(90, Math.max(1, Math.round(values.discountPercent))),
      winnersCount: Math.min(100, Math.max(1, Math.round(values.winnersCount))),
      promoValidDays: Math.min(365, Math.max(1, Math.round(values.promoValidDays))),
      minBookings: Math.max(1, Math.round(values.minBookings)),
      periodMonths: Math.min(36, Math.max(1, Math.round(values.periodMonths))),
      paidOnly: !!values.paidOnly,
      entityId: entity.id,
      entityName: entity.name,
      ownerUid: entity.ownerUid,
      status: 'open',
      createdAt: new Date().toISOString()
    };
    const res = await firstValueFrom(this.http.post<{ name: string }>(`${RTDB_BASE}/raffles.json?auth=${token}`, raffle));
    return res.name;
  }

  /** Deletes a raffle that was not drawn. */
  async remove(raffle: Raffle): Promise<void> {
    const token = await this.token();
    await firstValueFrom(this.http.delete(`${RTDB_BASE}/raffles/${raffle.id}.json?auth=${token}`));
  }

  /** The assiduous clients of the entity, with their entries (premium = more entries). */
  async candidates(raffle: Raffle): Promise<Candidate[]> {
    const token = await this.token();
    const data = await firstValueFrom(
      this.http.get<Record<string, BookingLike> | null>(
        `${RTDB_BASE}/bookings.json?orderBy="entityId"&equalTo="${raffle.entityId}"&auth=${token}`
      )
    ).catch(() => null);
    const list = eligibleClients(Object.values(data || {}), raffle, raffle.ownerUid);
    for (const c of list) {
      const plan = await this.plans.planOf(c.uid);
      c.entries = CLIENT_PLANS[plan].raffleEntries;
    }
    return list;
  }

  /**
   * Draws the winners, saves the result, gives each one a promotion and tells them in the chat.
   */
  async draw(raffle: Raffle, entity: Entity): Promise<Winner[]> {
    if (raffle.status === 'drawn') {
      return raffle.winners || [];
    }
    const candidates = await this.candidates(raffle);
    if (candidates.length === 0) {
      throw new Error('no-candidates');
    }
    const winners = weightedDraw(candidates, raffle.winnersCount, cryptoRandom);
    const token = await this.token();
    const now = new Date();
    const validUntil = new Date(now.getTime() + raffle.promoValidDays * 86400000).toISOString();

    await firstValueFrom(
      this.http.patch(`${RTDB_BASE}/raffles/${raffle.id}.json?auth=${token}`, {
        status: 'drawn',
        drawnAt: now.toISOString(),
        winners,
        candidates
      })
    );

    for (const w of winners) {
      await firstValueFrom(
        this.http.post(`${RTDB_BASE}/promotions.json?auth=${token}`, {
          uid: w.uid,
          entityId: raffle.entityId,
          entityName: raffle.entityName,
          raffleId: raffle.id,
          raffleTitle: raffle.title,
          discountPercent: raffle.discountPercent,
          validUntil,
          used: false,
          createdAt: now.toISOString()
        })
      );
      // Let the winner know, inside Stay+.
      try {
        const chat = await this.chats.openAsOwner(entity, w.uid, w.name);
        const text = this.translate.instant('raffles.winnerMessage', {
          title: raffle.title,
          percent: raffle.discountPercent,
          date: validUntil.slice(0, 10)
        });
        await this.chats.send(chat, text);
      } catch (err) {
        console.warn('[Raffles] could not message the winner', err);
      }
    }
    return winners;
  }
}
