import { Component, OnDestroy, OnInit } from '@angular/core';
import { AlertController, ToastController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { Observable, Subscription } from 'rxjs';
import { debounceTime, filter } from 'rxjs/operators';

import { NetworkStatusService } from '../network-status.service';
import { OfflineDataService } from '../offline-data.service';
import { SyncService, SyncState } from '../sync.service';

/**
 * Small bar at the bottom of the screen that tells the user:
 *   - there is no connection (the data shown is the copy saved on the device)
 *   - how many changes are waiting to be sent / are being sent
 *   - which changes the server refused (try again / discard)
 * Also shows a short message when a change is saved offline and when the
 * waiting changes reach the server.
 */
@Component({
  selector: 'app-offline-indicator',
  templateUrl: './offline-indicator.component.html',
  styleUrls: ['./offline-indicator.component.scss']
})
export class OfflineIndicatorComponent implements OnInit, OnDestroy {
  state$!: Observable<SyncState>;
  private subs = new Subscription();

  constructor(
    private sync: SyncService,
    private data: OfflineDataService,
    private network: NetworkStatusService,
    private toastCtrl: ToastController,
    private alertCtrl: AlertController,
    private translate: TranslateService
  ) {}

  ngOnInit() {
    this.state$ = this.sync.state$;

    // "Saved on the device" — once per burst of changes, only when really offline.
    this.subs.add(
      this.data.queued$
        .pipe(
          debounceTime(400),
          filter(() => !this.network.isOnline)
        )
        .subscribe(() => this.toast('offline.savedOffline', 'medium'))
    );

    this.subs.add(
      this.sync.synced$.subscribe(count => this.toast('offline.synced', 'success', { count }))
    );
  }

  retry() {
    this.sync.retryFailed();
  }

  syncNow() {
    this.sync.flush();
  }

  async discard() {
    const alert = await this.alertCtrl.create({
      header: this.translate.instant('offline.discardTitle'),
      message: this.translate.instant('offline.discardMessage'),
      buttons: [
        { text: this.translate.instant('offline.cancel'), role: 'cancel' },
        {
          text: this.translate.instant('offline.discard'),
          role: 'destructive',
          handler: () => {
            this.sync.discardFailed();
          }
        }
      ]
    });
    await alert.present();
  }

  private async toast(key: string, color: string, params?: Record<string, unknown>) {
    const toast = await this.toastCtrl.create({
      message: this.translate.instant(key, params),
      duration: 2500,
      position: 'top',
      color
    });
    await toast.present();
  }

  ngOnDestroy() {
    this.subs.unsubscribe();
  }
}
