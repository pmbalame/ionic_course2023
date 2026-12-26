import { Component, Input } from '@angular/core';

/**
 * Photo header in the paywall style, used at the top of every service page and the login:
 * photo fading into the page colour, a "Stay+ · <icon>" pill, a large title and a line of text.
 * Put it first inside <ion-content>; anything inside the tag (chips, search) goes under the title.
 * Pair it with <ion-header class="sp-float"> so the top bar floats, transparent, over the photo.
 */
@Component({
  selector: 'app-page-hero',
  template: `
    <div class="ph" [class.ph--lg]="size === 'lg'" [class.ph--sm]="size === 'sm'">
      <img class="ph__img" [src]="image" alt="" />
      <div class="ph__shade"></div>
      <div class="ph__text">
        <span class="ph__pill"><img *ngIf="logo; else ic" [src]="logo" alt="" /><ng-template #ic><ion-icon [name]="icon"></ion-icon></ng-template> {{ tag }}</span>
        <h1>{{ title }}</h1>
        <p *ngIf="subtitle">{{ subtitle }}</p>
      </div>
    </div>
    <div class="ph__extra"><ng-content></ng-content></div>
  `,
  styles: [`
    :host { display: block; }
    /* full width even when the page has padding */
    :host-context(ion-content.ion-padding) { margin: calc(var(--ion-padding, 16px) * -1) calc(var(--ion-padding, 16px) * -1) 0; }
    .ph { position: relative; height: calc(210px + env(safe-area-inset-top)); overflow: hidden; }
    .ph--lg { height: calc(270px + env(safe-area-inset-top)); }
    .ph--sm { height: calc(170px + env(safe-area-inset-top)); }
    .ph__img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .ph__shade { position: absolute; inset: 0;
      background: linear-gradient(180deg, rgba(0,0,0,.35) 0%, rgba(0,0,0,.05) 38%, var(--sp-bg) 100%); }
    .ph__text { position: absolute; left: max(18px, calc(50% - 262px)); right: max(18px, calc(50% - 262px)); bottom: 4px; }
    .ph__pill { display: inline-flex; gap: 6px; align-items: center; padding: 4px 10px; border-radius: 999px;
      background: var(--sp-highlight); color: var(--sp-highlight-text); font-weight: 700; font-size: 13px; }
    .ph__pill img { width: 20px; height: 20px; object-fit: contain; }
    h1 { margin: 8px 0 0; font-family: var(--sp-font-head); font-size: 26px; line-height: 1.2; color: var(--sp-text); }
    p { margin: 4px 0 0; color: var(--sp-muted); font-size: 14px; }
    .ph__extra:empty { display: none; }
    .ph__extra { padding: 8px max(12px, calc(50% - 270px)) 0; }
  `]
})
export class PageHeroComponent {
  @Input() title = '';
  @Input() subtitle = '';
  @Input() icon = 'star';
  @Input() tag = 'Stay+';
  @Input() image = 'assets/images/hero.jpg';
  /** Optional logo in the pill instead of the icon. */
  @Input() logo = '';
  @Input() size: 'sm' | 'md' | 'lg' = 'md';
}
