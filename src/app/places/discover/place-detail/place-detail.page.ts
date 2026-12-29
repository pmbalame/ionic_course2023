import { Component, OnInit, OnDestroy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  NavController,
  ModalController,
  AlertController
} from '@ionic/angular';
import { firstValueFrom, Subscription } from 'rxjs';
import { switchMap, take } from 'rxjs/operators';

import { PlacesService } from '../../places.service';
import { Place } from '../../place.model';
import { CreateBookingComponent } from '../../../bookings/create-booking/create-booking.component';
import { AuthService } from '../../../auth/auth.service';
import { MapModalComponent } from '../../../../app/shared/map-modal/map-modal.component';
import { TranslateService } from '@ngx-translate/core';
import { EntityService } from '../../../shared/saas/entity.service';
import { Entity, ServiceId, serviceOn, whatsappLink } from '../../../shared/saas/entity.model';
import { ChatService } from '../../../shared/saas/chat.service';
import { Rating, RatingService, RatingSummary, summarize } from '../../../shared/saas/rating.service';
import { goToLogin } from '../../../auth/login-redirect';
import { ToastController } from '@ionic/angular';
import { GovernanceService } from '../../../shared/saas/governance.service';
import { COMPLAINT_REASONS, ComplaintReason, EntityStatus, statusOf } from '../../../shared/saas/governance';
import { coverage, Coverage, DIET_FLAGS, DIET_INFO, DietFlag, dishesFor, needsFromProfile, totalDishes } from '../../../shared/saas/diet';
import { HealthService } from '../../../shared/health.service';

@Component({
  selector: 'app-place-detail',
  templateUrl: './place-detail.page.html',
  styleUrls: ['./place-detail.page.scss']
})
export class PlaceDetailPage implements OnInit, OnDestroy {
  place: Place | any;
  isBookable = false;
  isLoading = false;
  private placeSub: Subscription | any;

  constructor(
    private navCtrl: NavController,
    private route: ActivatedRoute,
    private placesService: PlacesService,
    private modalCtrl: ModalController,
    private authService: AuthService,
    private alertCtrl: AlertController,
    private router: Router,
    private translate: TranslateService,
    private entities: EntityService,
    private chatService: ChatService,
    private ratingService: RatingService,
    private governance: GovernanceService,
    private health: HealthService,
    private toastCtrl: ToastController
  ) {}

  /** Governance: review status of the provider (only approved ones can be booked). */
  status: EntityStatus | null = null;
  get statusId() {
    return statusOf(this.status);
  }
  get providerOk(): boolean {
    return !this.place?.entityId || this.statusId === 'approved';
  }

  /** Diets of the menu and the person's needs (health profile, on the phone). */
  needs: DietFlag[] = [];
  dietInfo = DIET_INFO;
  get diet(): Coverage {
    return coverage(this.place?.diets, this.needs);
  }
  get totalDishes(): number {
    return totalDishes(this.place?.diets);
  }
  /** Each diet with its number of dishes (only those with dishes). */
  get dietRows(): { flag: DietFlag; dishes: number; mine: boolean }[] {
    return DIET_FLAGS.map(flag => ({ flag, dishes: dishesFor(this.place?.diets, [flag]), mine: this.needs.includes(flag) }))
      .filter(r => r.dishes > 0 || r.mine);
  }

  /** A signed-in client flags the offer to Stay+. */
  async onReport() {
    if (!this.isAuthenticated) {
      goToLogin(this.router);
      return;
    }
    const t = (k: string) => this.translate.instant(k) as string;
    const pick = await this.alertCtrl.create({
      header: t('complaints.title'),
      inputs: COMPLAINT_REASONS.map((id, i) => ({ type: 'radio' as const, label: t('complaints.reason.' + id), value: id, checked: i === 0 })),
      buttons: [{ text: t('common.cancel'), role: 'cancel' }, { text: t('common.next'), role: 'confirm' }]
    });
    await pick.present();
    const first = await pick.onDidDismiss();
    if (first.role !== 'confirm' || !first.data?.values) {
      return;
    }
    const reason = first.data.values as ComplaintReason;
    const details = await this.alertCtrl.create({
      header: t('complaints.reason.' + reason),
      message: t('complaints.detailsHint'),
      inputs: [{ name: 'text', type: 'textarea', attributes: { maxlength: 500 } }],
      buttons: [{ text: t('common.cancel'), role: 'cancel' }, { text: t('complaints.send'), role: 'confirm' }]
    });
    await details.present();
    const second = await details.onDidDismiss();
    if (second.role !== 'confirm') {
      return;
    }
    try {
      await this.governance.report(this.place, reason, second.data?.values?.text || '');
      this.toast('complaints.sent', 'success');
    } catch {
      this.toast('complaints.error', 'danger');
    }
  }

  private async toast(key: string, color: string) {
    const toast = await this.toastCtrl.create({ message: this.translate.instant(key), duration: 2500, color });
    await toast.present();
  }

  /** Entity (provider) that publishes this place. */
  entity: Entity | null = null;
  ratings: Rating[] = [];
  summary: RatingSummary = { average: 0, count: 0, distribution: [0, 0, 0, 0, 0] };
  openingChat = false;

  /** Is this service of the provider on? */
  on(id: ServiceId): boolean {
    return serviceOn(this.entity, id);
  }

  get whatsapp(): string {
    return this.entity?.whatsapp
      ? whatsappLink(this.entity.whatsapp, `${this.translate.instant('chat.whatsappAbout')} ${this.place?.title || ''}`)
      : '';
  }

  private async loadExtras(place: Place) {
    this.entity = place.entityId ? await this.entities.getEntity(place.entityId) : null;
    await this.health.loadProfile();
    this.needs = needsFromProfile(this.health.profile());
    if (place.entityId) {
      this.status = await this.governance.statusOfEntity(place.entityId);
      this.applyUser(this.lastUser); // bookable depends on the status
    }
    this.ratings = await this.ratingService.forPlace(place.id);
    this.summary = summarize(this.ratings);
  }

  /** Internal chat with the provider (needs an account). */
  async onChat() {
    if (!this.isAuthenticated) {
      goToLogin(this.router);
      return;
    }
    if (!this.entity || this.openingChat) {
      return;
    }
    this.openingChat = true;
    try {
      const profile = ((await firstValueFrom(this.authService.userProfile.pipe(take(1)))) || {}) as Record<string, unknown>;
      const name = `${profile['firstName'] || ''} ${profile['lastName'] || ''}`.trim();
      const chatId = await this.chatService.openWithEntity(this.entity, name, { id: this.place.id, title: this.place.title });
      this.router.navigate(['/chats', chatId]);
    } catch (err) {
      console.error('[PlaceDetail] could not open the chat', err);
      const a = await this.alertCtrl.create({
        header: this.translate.instant('auth.notice'),
        message: this.translate.instant('chat.openError'),
        buttons: [this.translate.instant('auth.okay')]
      });
      await a.present();
    } finally {
      this.openingChat = false;
    }
  }


  /** True when the logged-in user is the host who published this place. */
  isOwner = false;
  isAuthenticated = false;

  ngOnInit() {
    this.route.paramMap.subscribe(paramMap => {
      if (!paramMap.has('placeId')) {
        this.navCtrl.navigateBack('/places/tabs/discover');
        return;
      }
      this.isLoading = true;
      const placeId = paramMap.get('placeId') || '';
      let userId: string | null = null;

      // Anyone can see a place; booking needs an account.
      this.placeSub = this.authService.userId
        .pipe(
          take(1),
          switchMap(id => {
            userId = id;
            return this.placesService.getPlace(placeId);
          })
        )
        .subscribe({
          next: place => {
            this.place = place;
            this.applyUser(userId);
            this.isLoading = false;
            // The session may be restored after the page opened (deep link): follow it.
            this.userSub?.unsubscribe();
            this.userSub = this.authService.userId.subscribe(id => this.applyUser(id));
            this.loadExtras(place).catch(() => undefined);
          },
          error: error => {
            console.error('Error fetching place:', error);
            this.isLoading = false;
            this.alertCtrl
              .create({
                header: this.translate.instant('auth.notice'),
                message: this.translate.instant('placeDetail.loadError'),
                buttons: [
                  {
                    text: this.translate.instant('auth.okay'),
                    handler: () => {
                      this.router.navigate(['/places/tabs/discover']);
                    }
                  }
                ]
              })
              .then(alertEl => alertEl.present());
          }
        });
    });
  }

  private userSub?: Subscription;

  private lastUser: string | null = null;

  private applyUser(userId: string | null) {
    this.lastUser = userId;
    if (!this.place) {
      return;
    }
    this.isAuthenticated = !!userId;
    this.isOwner = !!userId && this.place.userId === userId;
    // A host cannot book his own place, and a place whose period ended cannot be booked.
    // Governance: offers of entities under review or suspended cannot be booked.
    this.isBookable = !this.isOwner && new Date(this.place.availableTo) >= new Date() && this.providerOk;
  }

  get pricePeriodKey(): string {
    return this.place?.rentalType === 'long_term' ? 'offers.perMonth' : 'offers.perNight';
  }

  onBookPlace() {
    if (!this.isAuthenticated) {
      goToLogin(this.router);
      return;
    }
    if (!this.isBookable) {
      return;
    }
    this.modalCtrl
      .create({
        component: CreateBookingComponent,
        componentProps: { selectedPlace: this.place, selectedMode: 'select' }
      })
      .then(modalEl => modalEl.present());
  }

  onShowFullMap(){
    this.modalCtrl.create({component: MapModalComponent, componentProps:{
      center:{lat: this.place.location.lat, lng: this.place.location.lng},
      selectable: false,
      closeButtonText: this.translate.instant('common.close'),
      title: this.place.location.address

    }}).then(modalEl => {
      modalEl.present();
    });
  }

  ngOnDestroy() {
    if (this.placeSub) {
      this.placeSub.unsubscribe();
    }
    this.userSub?.unsubscribe();
  }
}


