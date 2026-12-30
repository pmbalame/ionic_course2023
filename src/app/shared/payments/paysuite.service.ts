import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ActionSheetController, AlertController, LoadingController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { Observable, firstValueFrom } from 'rxjs';
import { filter, map, switchMap, take } from 'rxjs/operators';
import { AuthService } from '../../auth/auth.service';
import { NetworkStatusService } from '../offline/network-status.service';
import { SyncService } from '../offline/sync.service';
import { FUNCTIONS_BASE, LINK_ORIGIN, RTDB_BASE } from '../config';
import { MANUAL_ICONS, ManualMethod, manualMethods, PayOptions } from './pay-options';

/**
 * Address of your Cloud Functions. After "firebase deploy" the terminal prints the
 * address of each function: it must look like this one (project id + region).
 */

/** Methods PaySuite accepts. Leave it out and the customer chooses on the PaySuite page. */
export type PaysuiteMethod = 'mpesa' | 'emola' | 'credit_card';

/** How each method works right now: 'push' = prompt on the phone (e2Payments), 'checkout' = PaySuite page, false = off. */
export interface PaymentMethods {
  mpesa: 'push' | 'checkout' | false;
  emola: 'push' | 'checkout' | false;
  card: 'checkout' | false;
  other: 'checkout' | false;
}

export interface Checkout {
  /** Secure PaySuite page where the customer pays (M-Pesa, e-Mola, mKesh or card). */
  checkoutUrl: string;
  reference: string;
  /** Amount in MZN, calculated on the server. */
  amount: number;
}

type Choice = { method: PaysuiteMethod | null; how: 'push' | 'checkout' } | { manual: ManualMethod; detail: string };

const NO_METHODS: PaymentMethods = { mpesa: false, emola: false, card: false, other: false };

@Injectable({
  providedIn: 'root'
})
export class PaysuiteService {
  private methodsCache: { at: number; value: PaymentMethods } | null = null;

  constructor(
    private http: HttpClient,
    private authService: AuthService,
    private sheetCtrl: ActionSheetController,
    private alertCtrl: AlertController,
    private loadingCtrl: LoadingController,
    private translate: TranslateService,
    private network: NetworkStatusService,
    private sync: SyncService
  ) {}

  /**
   * The one call a page needs:  const paid = await this.paysuite.startPayment(booking.id)
   * Asks "how do you want to pay?" (only the methods that are set up on the server), then
   *  - M-Pesa / e-Mola push: asks the number, the customer confirms with the PIN on the phone;
   *  - PaySuite: sends the customer to the secure PaySuite page.
   * Resolves true when the booking is paid now (push), so the page can refresh.
   */
  async startPayment(bookingId: string, currency = 'MZN', entityId = ''): Promise<boolean> {
    // Paying needs the server, and the booking must already be there
    // (a booking made offline is sent first).
    if (!(await this.readyToPay())) {
      return false;
    }
    // M-Pesa, e-Mola and PaySuite only take meticais; the host's own ways (cash, bank...) take any currency.
    const methods = currency === 'MZN' ? await this.availableMethods() : NO_METHODS;
    const manual = manualMethods(await this.payOptionsOf(entityId));
    const choice = await this.askMethod(methods, manual);
    if (!choice) {
      return false; // cancelled, or nothing available (already told)
    }
    if ('manual' in choice) {
      return this.payManually(bookingId, choice.manual, choice.detail);
    }
    if (choice.how === 'push' && (choice.method === 'mpesa' || choice.method === 'emola')) {
      return this.payByPush(bookingId, choice.method);
    }

    const loading = await this.loadingCtrl.create({ message: this.translate.instant('checkout.starting') });
    await loading.present();
    // method === null means "other methods": the customer chooses on the PaySuite page
    this.createCheckout$(bookingId, choice.method || undefined).subscribe({
      next: checkout => {
        loading.dismiss();
        this.goToCheckout(checkout.checkoutUrl);
      },
      error: err => {
        loading.dismiss();
        this.showError(err);
      }
    });
    return false;
  }

  /** The host's own ways to be paid (entities/{id}/payOptions, public). Null when none or unreadable. */
  async payOptionsOf(entityId: string): Promise<PayOptions | null> {
    if (!entityId) {
      return null;
    }
    try {
      return await firstValueFrom(this.http.get<PayOptions | null>(`${RTDB_BASE}/entities/${entityId}/payOptions.json`));
    } catch {
      return null;
    }
  }

  /**
   * Paid outside the app: shows how (number, bank account, or "pay on arrival"),
   * and "I paid" marks the booking 'awaiting' until the host confirms it.
   */
  private async payManually(bookingId: string, method: ManualMethod, detail: string): Promise<boolean> {
    const t = (key: string, p?: object) => this.translate.instant(key, p) as string;
    const ref = bookingId.slice(-6).toUpperCase();
    const alert = await this.alertCtrl.create({
      header: t('payOpt.' + method),
      cssClass: 'manual-pay',
      message: t(method === 'cash' ? 'payOpt.howCash' : 'payOpt.howOther', { detail, ref }),
      buttons: [
        { text: t('checkout.cancel'), role: 'cancel' },
        { text: t(method === 'cash' ? 'payOpt.willPayCash' : 'payOpt.iPaid'), role: 'confirm' }
      ]
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role !== 'confirm') {
      return false;
    }
    try {
      const token = await firstValueFrom(this.authService.token);
      await firstValueFrom(this.http.patch(`${RTDB_BASE}/bookings/${bookingId}.json?auth=${token}`, {
        paymentStatus: 'awaiting', manualMethod: method, manualAt: new Date().toISOString()
      }));
      const done = await this.alertCtrl.create({
        header: t('payOpt.sentTitle'),
        message: t('payOpt.sentMessage'),
        buttons: [t('auth.okay')]
      });
      await done.present();
      return true;
    } catch (err) {
      this.showError(err);
      return false;
    }
  }

  /** Host: the money arrived (or not: reject). Done by the server; only it may set 'paid'. */
  async confirmManual(bookingId: string, reject = false): Promise<void> {
    const token = await firstValueFrom(this.authService.token);
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
    await firstValueFrom(this.http.post(`${FUNCTIONS_BASE}/confirmManualPayment`, { bookingId, reject }, { headers }));
  }

  /** What the server can take now (asked again after 5 minutes). */
  async availableMethods(): Promise<PaymentMethods> {
    if (this.methodsCache && Date.now() - this.methodsCache.at < 5 * 60 * 1000) {
      return this.methodsCache.value;
    }
    try {
      const res = await firstValueFrom(this.http.get<PaymentMethods>(`${FUNCTIONS_BASE}/paymentMethods`));
      const value: PaymentMethods = { ...NO_METHODS, ...res };
      this.methodsCache = { at: Date.now(), value };
      return value;
    } catch (err) {
      console.warn('[Payments] could not read the payment methods', err);
      return NO_METHODS;
    }
  }

  /** Wallets that can pay by push now (M-Pesa / e-Mola). Empty = phone payments are off. */
  async pushWallets(): Promise<('mpesa' | 'emola')[]> {
    if (!this.network.deviceSaysOnline) {
      return [];
    }
    const m = await this.availableMethods();
    return (['mpesa', 'emola'] as const).filter(w => m[w] === 'push');
  }

  /**
   * Plan purchases: asks the wallet (only when there are two) and the number.
   * null = cancelled. The caller sends both to the server.
   */
  async chooseWallet(wallets: ('mpesa' | 'emola')[]): Promise<{ method: 'mpesa' | 'emola'; phone: string } | null> {
    let method: 'mpesa' | 'emola' | null = wallets.length === 1 ? wallets[0] : null;
    if (!method && wallets.length > 1) {
      const t = (key: string) => this.translate.instant(key) as string;
      const sheet = await this.sheetCtrl.create({
        header: t('checkout.title'),
        buttons: [
          ...wallets.map(w => ({ text: t('profile.pay.' + w), handler: () => { method = w; } })),
          { text: t('checkout.cancel'), role: 'cancel' }
        ]
      });
      await sheet.present();
      await sheet.onDidDismiss();
    }
    if (!method) {
      return null;
    }
    const phone = await this.askPhone(method);
    return phone ? { method, phone } : null;
  }

  /** M-Pesa / e-Mola: the customer gets a prompt on the phone and confirms with the PIN. */
  private async payByPush(bookingId: string, method: 'mpesa' | 'emola'): Promise<boolean> {
    const phone = await this.askPhone(method);
    if (!phone) {
      return false;
    }
    const loading = await this.loadingCtrl.create({
      message: this.translate.instant('checkout.confirmOnPhone', { wallet: this.walletName(method) }),
      backdropDismiss: false
    });
    await loading.present();
    try {
      const token = await firstValueFrom(this.authService.token.pipe(filter(t => !!t), take(1)));
      const res = await firstValueFrom(
        this.http.post<{ status: string; paid: boolean; reference: string; amount: number }>(
          `${FUNCTIONS_BASE}/payMobile`,
          { bookingId, method, phone },
          { headers: new HttpHeaders({ Authorization: `Bearer ${token}` }) }
        )
      );
      await loading.dismiss();
      const alert = await this.alertCtrl.create({
        header: this.translate.instant('checkout.paidTitle'),
        message: this.translate.instant('checkout.paidMessage', { amount: res.amount, reference: res.reference }),
        buttons: [this.translate.instant('auth.okay')]
      });
      await alert.present();
      return !!res.paid;
    } catch (err) {
      await loading.dismiss();
      this.showError(err);
      return false;
    }
  }

  /** "M-Pesa" or "e-Mola". */
  walletName(method: 'mpesa' | 'emola'): string {
    return method === 'mpesa' ? 'M-Pesa' : 'e-Mola';
  }

  /** Asks the wallet number, filled in with the profile phone when it fits. */
  private async askPhone(method: 'mpesa' | 'emola'): Promise<string | null> {
    const prefixes = method === 'mpesa' ? ['84', '85'] : ['86', '87'];
    const profile = await firstValueFrom(this.authService.userProfile.pipe(take(1))).catch(() => null);
    const own = String((profile && profile.phone) || '').replace(/\D/g, '').replace(/^258(?=\d{9}$)/, '');
    const initial = own.length === 9 && prefixes.includes(own.slice(0, 2)) ? own : '';

    let resolve: (v: string | null) => void = () => undefined;
    const answer = new Promise<string | null>(r => (resolve = r));
    const alert = await this.alertCtrl.create({
      header: this.translate.instant('checkout.phoneTitle', { wallet: this.walletName(method) }),
      message: this.translate.instant('checkout.phoneHint', { prefixes: prefixes.join(' / ') }),
      inputs: [{ name: 'phone', type: 'tel', value: initial, placeholder: prefixes[0] + 'xxxxxxx', attributes: { maxlength: 13, inputmode: 'tel' } }],
      buttons: [
        { text: this.translate.instant('checkout.cancel'), role: 'cancel', handler: () => resolve(null) },
        {
          text: this.translate.instant('checkout.payNow'),
          handler: value => {
            const digits = String((value && value.phone) || '').replace(/\D/g, '').replace(/^258(?=\d{9}$)/, '');
            if (digits.length !== 9 || !prefixes.includes(digits.slice(0, 2))) {
              alert.message = this.translate.instant('checkout.phoneInvalid', { prefixes: prefixes.join(' / ') });
              return false; // keep the box open
            }
            resolve(digits);
            return true;
          }
        }
      ]
    });
    // closed by tapping outside: same as cancel (a second resolve is ignored)
    alert.onDidDismiss().then(() => resolve(null));
    await alert.present();
    return answer;
  }

  /**
   * Asks the server for a payment link for one booking.
   * The app sends only the booking id: the price is calculated on the server.
   */
  createCheckout$(bookingId: string, method?: PaysuiteMethod): Observable<Checkout> {
    return this.authService.token.pipe(
      filter(token => !!token),
      take(1),
      switchMap(token =>
        this.http.post<{ status: string; checkoutUrl: string; reference: string; amount: number }>(
          `${FUNCTIONS_BASE}/createPayment`,
          { bookingId, method, returnUrl: `${LINK_ORIGIN}/bookings` },
          { headers: new HttpHeaders({ Authorization: `Bearer ${token}` }) }
        )
      ),
      map(res => ({ checkoutUrl: res.checkoutUrl, reference: res.reference, amount: res.amount }))
    );
  }

  /** False (after telling the customer why) when the payment cannot start now. */
  private async readyToPay(): Promise<boolean> {
    if (!this.network.deviceSaysOnline) {
      this.showMessage('offline.payNeedsConnection');
      return false;
    }
    const allSent = await this.sync.flushAndCheck();
    if (!allSent) {
      this.showMessage(this.network.isOnline ? 'offline.payNeedsSync' : 'offline.payNeedsConnection');
      return false;
    }
    return true;
  }

  /** Alert with a translated message. */
  private showMessage(key: string) {
    this.alertCtrl
      .create({
        header: this.translate.instant('checkout.errorTitle'),
        message: this.translate.instant(key),
        buttons: [this.translate.instant('auth.okay')]
      })
      .then(a => a.present());
  }

  /** Sends the customer to the secure PaySuite page. */
  goToCheckout(checkoutUrl: string) {
    window.location.href = checkoutUrl;
  }

  /** A readable message from a failed request. */
  errorMessage(err: any): string {
    return (err && err.error && err.error.message) || this.translate.instant('checkout.genericError');
  }

  /** "How do you want to pay?" with only what is set up. Undefined = cancelled or nothing available. */
  private async askMethod(methods: PaymentMethods, manual: { id: ManualMethod; detail: string }[] = []): Promise<Choice | undefined> {
    const t = (key: string) => this.translate.instant(key) as string;
    const options: { text: string; icon?: string; choice: Choice }[] = [];
    if (methods.mpesa) {
      options.push({ text: t('profile.pay.mpesa'), choice: { method: 'mpesa', how: methods.mpesa } });
    }
    if (methods.emola) {
      options.push({ text: t('profile.pay.emola'), choice: { method: 'emola', how: methods.emola } });
    }
    if (methods.card) {
      options.push({ text: t('profile.pay.groupCard'), choice: { method: 'credit_card', how: 'checkout' } });
    }
    if (methods.other) {
      options.push({ text: t('checkout.other'), choice: { method: null, how: 'checkout' } });
    }
    // the host's own ways: cash on arrival, own M-Pesa number, bank transfer...
    manual.forEach(m => options.push({
      text: t('payOpt.' + m.id) + (m.id === 'cash' ? '' : ' · ' + t('payOpt.direct')),
      icon: MANUAL_ICONS[m.id],
      choice: { manual: m.id, detail: m.detail }
    }));
    if (!options.length) {
      this.showMessage('checkout.unavailable');
      return undefined;
    }

    let chosen: Choice | undefined;
    const sheet = await this.sheetCtrl.create({
      header: t('checkout.title'),
      buttons: [
        ...options.map(o => ({ text: o.text, icon: o.icon, handler: () => { chosen = o.choice; } })),
        { text: t('checkout.cancel'), role: 'cancel' }
      ]
    });
    await sheet.present();
    await sheet.onDidDismiss();
    return chosen;
  }

  /** Alert with the server's error message. */
  private showError(err: any) {
    this.alertCtrl
      .create({
        header: this.translate.instant('checkout.errorTitle'),
        message: this.errorMessage(err),
        buttons: [this.translate.instant('auth.okay')]
      })
      .then(a => a.present());
  }
}
