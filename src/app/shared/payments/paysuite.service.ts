import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ActionSheetController, AlertController, LoadingController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { Observable } from 'rxjs';
import { filter, map, switchMap, take } from 'rxjs/operators';
import { AuthService } from '../../auth/auth.service';
import { NetworkStatusService } from '../offline/network-status.service';
import { SyncService } from '../offline/sync.service';

/**
 * Address of your Cloud Functions. After "firebase deploy" the terminal prints the
 * address of each function: it must look like this one (project id + region).
 */
const FUNCTIONS_BASE = 'https://us-central1-ioniccourse2023.cloudfunctions.net';

/** Methods PaySuite accepts. Leave it out and the customer chooses on the PaySuite page. */
export type PaysuiteMethod = 'mpesa' | 'emola' | 'credit_card';

export interface Checkout {
  /** Secure PaySuite page where the customer pays (M-Pesa, e-Mola, mKesh or card). */
  checkoutUrl: string;
  reference: string;
  /** Amount in MZN, calculated on the server. */
  amount: number;
}

@Injectable({
  providedIn: 'root'
})
export class PaysuiteService {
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
   * The one call a page needs:  this.paysuite.startPayment(booking.id)
   * Asks "how do you want to pay?", gets the link from the server and sends the
   * customer to the secure PaySuite page. Shows a message if something goes wrong.
   */
  async startPayment(bookingId: string): Promise<void> {
    // Paying needs the server, and the booking must already be there
    // (a booking made offline is sent first).
    if (!(await this.readyToPay())) {
      return;
    }
    const method = await this.askMethod();
    if (method === undefined) {
      return; // the customer cancelled
    }

    const loading = await this.loadingCtrl.create({ message: this.translate.instant('checkout.starting') });
    await loading.present();

    // method === null means "other methods": the customer chooses on the PaySuite page
    this.createCheckout$(bookingId, method || undefined).subscribe({
      next: checkout => {
        loading.dismiss();
        this.goToCheckout(checkout.checkoutUrl);
      },
      error: err => {
        loading.dismiss();
        this.showError(err);
      }
    });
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
          { bookingId, method, returnUrl: `${window.location.origin}/bookings` },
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

  /** "How do you want to pay?"  ->  a method, null (other methods) or undefined (cancelled). */
  private async askMethod(): Promise<PaysuiteMethod | null | undefined> {
    let chosen: PaysuiteMethod | null | undefined;
    const t = (key: string) => this.translate.instant(key) as string;

    const sheet = await this.sheetCtrl.create({
      header: t('checkout.title'),
      buttons: [
        { text: t('profile.pay.mpesa'), handler: () => { chosen = 'mpesa'; } },
        { text: t('profile.pay.emola'), handler: () => { chosen = 'emola'; } },
        { text: t('profile.pay.groupCard'), handler: () => { chosen = 'credit_card'; } },
        { text: t('checkout.other'), handler: () => { chosen = null; } },
        { text: t('checkout.cancel'), role: 'cancel' }
      ]
    });
    await sheet.present();
    await sheet.onDidDismiss();
    return chosen;
  }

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
