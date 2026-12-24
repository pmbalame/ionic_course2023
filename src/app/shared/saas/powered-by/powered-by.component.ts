import { Component, Input } from '@angular/core';
import { COMPANY_NAME } from '../../brand';

/**
 * The Stay+ mark. It is shown on every entity-branded screen (menu, reports, entity page)
 * and cannot be switched off: entities customise their logo and colours, Stay+ stays visible.
 * The full version also names the company that makes Stay+.
 */
@Component({
  selector: 'app-powered-by',
  template: `
    <div class="sp-powered" [class.sp-powered--compact]="compact">
      <img src="assets/logo/logo_title.png" alt="" />
      <span>{{ 'saas.poweredBy' | translate }} <strong>Stay<span class="plus">+</span></strong></span>
    </div>
    <div class="sp-company" *ngIf="!compact">© {{ year }} {{ company }}</div>
  `,
  styles: [`
    .sp-powered { display: flex; align-items: center; justify-content: center; gap: 6px;
      font-size: 12px; color: var(--ion-color-medium); padding: 8px 0; }
    .sp-powered img { height: 18px; width: auto; }
    .sp-powered strong { color: #06627A; } /* Stay+ brand: deep sea */
    .sp-powered .plus { color: #F26B4F; } /* Stay+ brand: coral */
    :host-context(.sp-dark) .sp-powered strong { color: #2EC4B6; }
    /* On the top bar: follow the bar's text colour so it stays readable */
    :host-context(ion-toolbar) .sp-powered { color: var(--sp-toolbar-text); opacity: 0.85; }
    :host-context(ion-toolbar) .sp-powered strong { color: var(--sp-toolbar-text); }
    :host-context(ion-toolbar) .sp-powered .plus { color: var(--sp-highlight); }
    .sp-powered--compact { padding: 2px 0; font-size: 11px; }
    .sp-powered:has(+ .sp-company) { padding-bottom: 0; }
    .sp-company { text-align: center; font-size: 11px; color: var(--ion-color-medium); padding: 2px 0 8px; }
    :host-context(ion-toolbar) .sp-company { color: var(--sp-toolbar-text); opacity: 0.75; }
  `]
})
export class PoweredByComponent {
  @Input() compact = false;
  readonly company = COMPANY_NAME;
  readonly year = new Date().getFullYear();
}
