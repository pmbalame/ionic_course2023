import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { HostToolsPageRoutingModule } from './host-tools-routing.module';

import { HostToolsPage } from './host-tools.page';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    HostToolsPageRoutingModule
  ],
  declarations: [HostToolsPage]
})
export class HostToolsPageModule {}
