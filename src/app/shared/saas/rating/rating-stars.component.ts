import { Component, EventEmitter, Input, Output } from '@angular/core';

/** Five stars. Read-only by default; with [editable]="true" the user picks a value. */
@Component({
  selector: 'app-rating-stars',
  template: `
    <span class="stars" [class.stars--edit]="editable" role="img" [attr.aria-label]="value + '/5'">
      <ion-icon *ngFor="let i of [1,2,3,4,5]" [name]="icon(i)" (click)="pick(i)" [style.font-size.px]="size"></ion-icon>
      <span class="count" *ngIf="count !== null">{{ value | number:'1.1-1' }} ({{ count }})</span>
    </span>
  `,
  styles: [`
    .stars { display: inline-flex; align-items: center; gap: 2px; color: #F5A623; }
    .stars--edit ion-icon { cursor: pointer; padding: 4px; }
    .count { margin-left: 6px; font-size: 12px; color: var(--ion-color-medium); }
  `]
})
export class RatingStarsComponent {
  @Input() value = 0;
  @Input() editable = false;
  @Input() size = 16;
  /** Number of ratings, shown next to the average (null = hidden). */
  @Input() count: number | null = null;
  @Output() valueChange = new EventEmitter<number>();

  /** Full, half or empty star for position i. */
  icon(i: number): string {
    if (this.value >= i) {
      return 'star';
    }
    return this.value >= i - 0.5 ? 'star-half' : 'star-outline';
  }

  /** Chooses i stars (editable mode). */
  pick(i: number) {
    if (this.editable) {
      this.value = i;
      this.valueChange.emit(i);
    }
  }
}
