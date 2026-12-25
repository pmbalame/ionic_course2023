import { Component, HostBinding, Input, OnChanges, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';

import { EntityService } from '../entity.service';
import { PlanService } from '../plan.service';
import { PREMIUM_FEATURES, PremiumFeature } from '../plans';

/**
 * Lock for a Premium-only service (the free plan never ends, but these are Premium).
 * Put it right after <app-page-hero>: when locked it shows the "Desbloquear" card and
 * everything after it on the page becomes a blurred, untouchable preview (see global.scss).
 * [unlocked] forces the answer (the chat also opens when the other side is Premium).
 */
@Component({
  selector: 'app-premium-gate',
  template: `
    <div class="gate" *ngIf="locked" data-pw="gate">
      <div class="gate__icon"><ion-icon [name]="icon"></ion-icon><ion-icon class="gate__lock" name="lock-closed"></ion-icon></div>
      <span class="gate__pill">PREMIUM</span>
      <h2>{{ 'gate.title' | translate }}</h2>
      <p>{{ 'gate.' + feature | translate }}</p>
      <ion-button expand="block" shape="round" (click)="unlock()" data-pw="gate-unlock">
        <ion-icon name="sparkles" slot="start"></ion-icon>{{ 'gate.unlock' | translate }}
      </ion-button>
      <small>{{ 'gate.freeNote' | translate }}</small>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .gate { margin: 14px max(12px, calc(50% - 270px)); padding: 20px 18px; text-align: center;
      background: var(--sp-card); border: 1px solid var(--sp-border); border-radius: var(--sp-radius, 18px);
      box-shadow: 0 10px 30px rgba(0,0,0,.10); position: relative; z-index: 2; }
    .gate__icon { position: relative; width: 64px; height: 64px; margin: 0 auto 8px; border-radius: 50%;
      display: grid; place-items: center; background: var(--sp-accent); color: #fff; font-size: 30px; }
    .gate__lock { position: absolute; right: -4px; bottom: -4px; font-size: 18px; padding: 5px; border-radius: 50%;
      background: var(--sp-highlight); color: var(--sp-highlight-text); }
    .gate__pill { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 800;
      letter-spacing: .08em; background: var(--sp-highlight); color: var(--sp-highlight-text); }
    h2 { margin: 10px 0 4px; font-family: var(--sp-font-head); font-size: 22px; color: var(--sp-text); }
    p { margin: 0 0 14px; color: var(--sp-muted); font-size: 14px; line-height: 1.45; }
    small { display: block; margin-top: 10px; color: var(--sp-muted); font-size: 12px; }
  `]
})
export class PremiumGateComponent implements OnInit, OnChanges, OnDestroy {
  @Input() feature: PremiumFeature = 'events';
  /** Forces open (true) or closed (false); null = decide from the person's plan. */
  @Input() unlocked: boolean | null = null;

  private fromPlan: boolean | null = null;
  private sub?: Subscription;

  constructor(private plans: PlanService, private entities: EntityService, private router: Router) {}

  /** Locked only once we know (never flashes for Premium users). */
  @HostBinding('class.locked') get locked(): boolean {
    if (this.unlocked !== null) {
      return !this.unlocked;
    }
    return this.fromPlan === false;
  }

  get icon(): string {
    return PREMIUM_FEATURES[this.feature]?.icon || 'star';
  }

  ngOnInit() {
    this.watch();
  }

  ngOnChanges() {
    this.watch();
  }

  private watch() {
    this.sub?.unsubscribe();
    this.sub = this.plans.unlocked$(this.feature).subscribe(v => (this.fromPlan = v));
  }

  /** Opens the paywall on the right plan (entity for hosts). */
  unlock() {
    const kind = PREMIUM_FEATURES[this.feature].kind;
    const asEntity = kind === 'entity' || (kind === 'any' && !!this.entities.myEntity);
    this.router.navigate(['/plans'], { queryParams: { kind: asEntity ? 'entity' : 'client', feature: this.feature } });
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
  }
}
