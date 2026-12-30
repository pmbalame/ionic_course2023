import { NgModule } from '@angular/core';
import { SaasModule } from '../shared/saas/saas.module';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { RouterModule, Routes } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';

import { ChatsPage } from './chats.page';
import { ChatRoomPage } from './chat-room.page';

const routes: Routes = [
  { path: '', component: ChatsPage },
  { path: ':chatId', component: ChatRoomPage }
];

@NgModule({
  imports: [SaasModule, CommonModule, FormsModule, IonicModule, TranslateModule, RouterModule.forChild(routes)],
  declarations: [ChatsPage, ChatRoomPage]
})
export class ChatPageModule {}
