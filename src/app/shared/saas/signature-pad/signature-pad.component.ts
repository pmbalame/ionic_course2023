import { AfterViewInit, Component, ElementRef, EventEmitter, Output, ViewChild } from '@angular/core';

/**
 * Draw a signature with the mouse, a pen or a finger (pointer events).
 * Emits the signature as a PNG data URL ('' when cleared).
 */
@Component({
  selector: 'app-signature-pad',
  template: `
    <div class="pad">
      <canvas #canvas (pointerdown)="down($event)" (pointermove)="move($event)" (pointerup)="up()" (pointerleave)="up()"></canvas>
      <span class="line"></span>
      <span class="placeholder" *ngIf="empty">{{ 'reports.signHere' | translate }}</span>
    </div>
    <ion-button size="small" fill="clear" color="medium" (click)="clear()" [disabled]="empty">
      <ion-icon name="refresh" slot="start"></ion-icon>{{ 'reports.clearSignature' | translate }}
    </ion-button>
  `,
  styles: [`
    .pad { position: relative; height: 160px; border: 1px solid var(--ion-color-medium); border-radius: 10px; background: #fff; touch-action: none; }
    canvas { width: 100%; height: 100%; display: block; cursor: crosshair; }
    .line { position: absolute; left: 16px; right: 16px; bottom: 36px; border-bottom: 1px dashed #bbb; pointer-events: none; }
    .placeholder { position: absolute; left: 0; right: 0; bottom: 12px; text-align: center; color: #aaa; font-size: 12px; pointer-events: none; }
  `]
})
export class SignaturePadComponent implements AfterViewInit {
  @ViewChild('canvas', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;
  @Output() signed = new EventEmitter<string>();

  empty = true;
  private drawing = false;
  private ctx!: CanvasRenderingContext2D;

  /** Prepares the canvas. */
  ngAfterViewInit() {
    const canvas = this.canvasRef.nativeElement;
    const ratio = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(300, rect.width) * ratio;
    canvas.height = Math.max(120, rect.height) * ratio;
    this.ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    this.ctx.scale(ratio, ratio);
    this.ctx.lineWidth = 2.2;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.ctx.strokeStyle = '#1a237e';
  }

  /** Pointer position inside the canvas. */
  private point(e: PointerEvent): [number, number] {
    const r = this.canvasRef.nativeElement.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  /** Starts a stroke. */
  down(e: PointerEvent) {
    this.drawing = true;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    const [x, y] = this.point(e);
    this.ctx.beginPath();
    this.ctx.moveTo(x, y);
  }

  /** Draws while the pointer is down. */
  move(e: PointerEvent) {
    if (!this.drawing) {
      return;
    }
    const [x, y] = this.point(e);
    this.ctx.lineTo(x, y);
    this.ctx.stroke();
    this.empty = false;
  }

  /** Ends the stroke and emits the PNG. */
  up() {
    if (!this.drawing) {
      return;
    }
    this.drawing = false;
    if (!this.empty) {
      this.signed.emit(this.canvasRef.nativeElement.toDataURL('image/png'));
    }
  }

  /** Erases the signature. */
  clear() {
    const c = this.canvasRef.nativeElement;
    this.ctx.clearRect(0, 0, c.width, c.height);
    this.empty = true;
    this.signed.emit('');
  }
}
