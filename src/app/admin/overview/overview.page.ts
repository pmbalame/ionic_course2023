import { Component, HostBinding, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { take } from 'rxjs/operators';
import { AdminBooking, AdminOffer, AdminService } from '../../shared/admin/admin.service';

/** How long the full-screen image stays before the page appears. */
const INTRO_HOLD_MS = 1800;
/** Fade-out of the full-screen image (same timing as the original splash exit). */
const INTRO_FADE_MS = 700;

@Component({
  selector: 'app-overview',
  templateUrl: './overview.page.html',
  styleUrls: ['./overview.page.scss'],
})
export class OverviewPage implements OnInit, OnDestroy {
  /** Switched on when the intro hands over to the page, so the objects rise in. */
  @HostBinding('class.enter') animateIn = false;

  /** Full-screen image intro (plays on every visit to this tab). */
  showIntro = false;
  introLeaving = false;
  private timers: ReturnType<typeof setTimeout>[] = [];

  loading = true;
  error = false;

  userCount = 0;
  adminCount = 0;
  offerCount = 0;
  bookingCount = 0;

  recentOffers: AdminOffer[] = [];
  recentBookings: AdminBooking[] = [];

  private allOffers: AdminOffer[] = [];
  private allBookings: AdminBooking[] = [];
  private searchTerm = '';

  constructor(private adminService: AdminService, private router: Router) {}

  ngOnInit() {
    this.load();
  }

  /** Ionic keeps tab pages alive, so (re)start the intro on every visit. */
  ionViewWillEnter() {
    this.clearTimers();

    const reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduceMotion) {
      this.showIntro = false;
      this.introLeaving = false;
      this.animateIn = true;
      return;
    }

    this.animateIn = false;
    this.introLeaving = false;
    this.showIntro = true;

    // 1) full image zooms for a moment, 2) it fades out while the page objects rise in
    this.after(INTRO_HOLD_MS, () => {
      this.introLeaving = true;
      this.animateIn = true;
    });
    this.after(INTRO_HOLD_MS + INTRO_FADE_MS, () => {
      this.showIntro = false;
    });
  }

  ionViewWillLeave() {
    this.clearTimers();
    this.showIntro = false;
    this.introLeaving = false;
  }

  /** Tap/click on the full-screen image skips straight to the page. */
  skipIntro() {
    if (!this.showIntro || this.introLeaving) {
      return;
    }
    this.clearTimers();
    this.introLeaving = true;
    this.animateIn = true;
    this.after(INTRO_FADE_MS, () => {
      this.showIntro = false;
    });
  }

  ngOnDestroy() {
    this.clearTimers();
  }

  private after(ms: number, fn: () => void) {
    this.timers.push(setTimeout(fn, ms));
  }

  private clearTimers() {
    this.timers.forEach(t => clearTimeout(t));
    this.timers = [];
  }

  load() {
    this.loading = true;
    this.error = false;

    this.adminService
      .getOverview$()
      .pipe(take(1))
      .subscribe({
        next: o => {
          this.userCount = o.userCount;
          this.adminCount = o.adminCount;
          this.offerCount = o.offers.length;
          this.bookingCount = o.bookings.length;
          // Firebase push IDs sort chronologically, so newest = highest ID
          this.allOffers = [...o.offers].sort((a, b) => b.id.localeCompare(a.id));
          this.allBookings = [...o.bookings].sort((a, b) => b.id.localeCompare(a.id));
          this.applyFilter();
          this.loading = false;
        },
        error: err => {
          console.error('[Overview] Failed to load', err);
          this.error = true;
          this.loading = false;
        },
      });
  }

  onSearch(value: string) {
    this.searchTerm = (value || '').trim().toLowerCase();
    this.applyFilter();
  }

  private applyFilter() {
    const t = this.searchTerm;
    const offers = t
      ? this.allOffers.filter(o => (o.title || '').toLowerCase().includes(t))
      : this.allOffers;
    const bookings = t
      ? this.allBookings.filter(b =>
          `${b.placeTitle || ''} ${b.firstName || ''} ${b.lastName || ''}`.toLowerCase().includes(t))
      : this.allBookings;

    this.recentOffers = offers.slice(0, 10);
    this.recentBookings = bookings.slice(0, 6);
  }

  goTo(section: string) {
    this.router.navigate(['/admin', section]);
  }

  trackById(_: number, item: { id: string }) {
    return item.id;
  }

  // --- Display helpers (safe against missing or oddly formatted data) ---

  priceLabel(price?: number | string): string {
    if (price === undefined || price === null || price === '') { return ''; }
    const n = Number(price);
    return isNaN(n) ? String(price) : n.toLocaleString('pt-PT');
  }

  dateRange(from?: string, to?: string): string {
    const f = this.fmtDate(from);
    const t = this.fmtDate(to);
    return f && t ? `${f} – ${t}` : f || t;
  }

  guestName(b: AdminBooking): string {
    return `${b.firstName || ''} ${b.lastName || ''}`.trim();
  }

  private fmtDate(value?: string): string {
    if (!value) { return ''; }
    const d = new Date(value);
    return isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-PT');
  }
}