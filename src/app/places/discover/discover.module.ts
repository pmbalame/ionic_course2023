import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';

import { DiscoverPageRoutingModule } from './discover-routing.module';

import { DiscoverPage } from './discover.page';
import { ShareModule } from '../../shared/shared.module';
import { ScrollingModule } from '@angular/cdk/scrolling';
import {CdkVirtualScrollViewport} from "@angular/cdk/scrolling";

import { SaasModule } from '../../shared/saas/saas.module';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    SaasModule,
    DiscoverPageRoutingModule,
    ScrollingModule,
    CdkVirtualScrollViewport,
    ShareModule,
    TranslateModule
  ],
  declarations: [DiscoverPage]
})
export class DiscoverPageModule {}





