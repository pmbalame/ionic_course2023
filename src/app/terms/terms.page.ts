import { Component, NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { RouterModule } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

import { TERMS_VERSION } from '../shared/saas/governance';

interface Section { title: string; text: string[]; }

/** Terms of use and privacy of the Stay+ platform (Portuguese; English for the other languages). */
const PT: Section[] = [
  { title: '1. O que é a Stay+', text: ['A Stay+ é uma plataforma onde entidades (hotéis, lodges, casas de hóspedes, agências e prestadores de serviços) publicam ofertas e os clientes reservam, conversam, pagam e escolhem refeições.', 'A Stay+ liga as partes; cada entidade é responsável pelas suas ofertas, preços, quartos, refeições e pelo serviço que presta.'] },
  { title: '2. Registo e aprovação das entidades', text: ['Ao criar uma entidade, o responsável declara que os dados (nome, contactos, cidade, documentos pedidos) são verdadeiros e que tem autorização para representar o negócio.', 'Uma entidade nova fica em análise até ser aprovada pela Stay+. Só as entidades aprovadas aparecem ao público e recebem reservas.', 'A Stay+ pode pedir documentos (por exemplo NUIT ou alvará) e atribuir o selo «Verificada» às entidades confirmadas.'] },
  { title: '3. Ofertas, quartos e refeições', text: ['As ofertas devem corresponder à realidade: fotografias, preços, número de quartos e camas, datas e localização.', 'Os pratos marcados como adequados a uma dieta (diabéticos, baixo sódio, sem glúten, vegetariano, halal) devem cumprir essa indicação. Quem tem uma doença crónica confia nessa informação para reservar.', 'A informação de dieta não substitui o conselho médico; o cliente deve confirmar com a entidade em caso de dúvida.'] },
  { title: '4. Conduta e denúncias', text: ['É proibido publicar ofertas falsas, enganosas, discriminatórias ou ilegais.', 'Qualquer cliente pode denunciar uma oferta. A Stay+ analisa a denúncia e pode corrigir, esconder a oferta ou suspender a entidade.', 'Uma entidade suspensa deixa de aparecer e de receber reservas novas; os seus dados mantêm-se e as reservas existentes continuam visíveis para as partes.'] },
  { title: '5. Planos e pagamentos', text: ['O plano grátis tem limites e anúncios; o Premium remove-os pelo período pago. Os preços estão na página Planos.', 'Os pagamentos de reservas vão para a entidade pelos meios que ela indica, ou pelos pagamentos automáticos da Stay+ quando disponíveis.'] },
  { title: '6. Privacidade', text: ['Cada parte vê apenas o necessário: o cliente vê as suas reservas e conversas; a entidade vê as reservas que recebe; os administradores da Stay+ veem o necessário para gerir a plataforma.', 'O perfil de saúde fica guardado só no telemóvel do cliente. Numa reserva, apenas as necessidades de dieta escolhidas (por exemplo «diabético», «baixo sódio») são enviadas à entidade, para preparar as refeições.', 'As ações dos administradores (aprovações, suspensões, alterações de plano) ficam registadas.'] },
  { title: '7. Alterações', text: ['A Stay+ pode actualizar estes termos; as entidades serão informadas na app. Versão em vigor: ' + TERMS_VERSION + '.'] }
];
const EN: Section[] = [
  { title: '1. What Stay+ is', text: ['Stay+ is a platform where entities (hotels, lodges, guest houses, agencies and service providers) publish offers and clients book, chat, pay and choose meals.', 'Stay+ connects the parties; each entity is responsible for its offers, prices, rooms, meals and the service it provides.'] },
  { title: '2. Registration and approval of entities', text: ['By creating an entity, its manager states that the details (name, contacts, city, documents requested) are true and that they may represent the business.', 'A new entity is under review until Stay+ approves it. Only approved entities are shown to the public and receive bookings.', 'Stay+ may ask for documents (e.g. tax number or licence) and give the "Verified" badge to confirmed entities.'] },
  { title: '3. Offers, rooms and meals', text: ['Offers must match reality: photos, prices, rooms and beds, dates and location.', 'Dishes marked as suitable for a diet (diabetic, low sodium, gluten free, vegetarian, halal) must meet it. People with a chronic disease rely on this to book.', 'Diet information is not medical advice; clients should confirm with the entity when in doubt.'] },
  { title: '4. Conduct and complaints', text: ['False, misleading, discriminatory or illegal offers are forbidden.', 'Any client can report an offer. Stay+ reviews it and may correct or hide the offer, or suspend the entity.', 'A suspended entity is hidden and receives no new bookings; its data is kept and existing bookings stay visible to both parties.'] },
  { title: '5. Plans and payments', text: ['The free plan has limits and ads; Premium removes them for the period paid. Prices are on the Plans page.', 'Booking payments go to the entity by the means it gives, or through Stay+ automatic payments where available.'] },
  { title: '6. Privacy', text: ['Each party sees only what it needs: clients see their bookings and chats; entities see the bookings they receive; Stay+ administrators see what is needed to run the platform.', 'The health profile stays only on the client\'s phone. In a booking, only the diet needs chosen (e.g. "diabetic", "low sodium") are sent to the entity, so it can prepare the meals.', 'Administrator actions (approvals, suspensions, plan changes) are logged.'] },
  { title: '7. Changes', text: ['Stay+ may update these terms; entities will be told in the app. Version in force: ' + TERMS_VERSION + '.'] }
];

@Component({
  selector: 'app-terms',
  template: `
    <ion-header><ion-toolbar>
      <ion-buttons slot="start"><ion-back-button defaultHref="/places"></ion-back-button></ion-buttons>
      <ion-title>{{ 'governance.termsTitle' | translate }}</ion-title>
    </ion-toolbar></ion-header>
    <ion-content class="ion-padding">
      <article class="terms">
        <h1>{{ 'governance.termsTitle' | translate }}</h1>
        <p class="version">{{ 'governance.termsVersion' | translate }} {{ version }}</p>
        <section *ngFor="let s of sections">
          <h2>{{ s.title }}</h2>
          <p *ngFor="let t of s.text">{{ t }}</p>
        </section>
      </article>
    </ion-content>`,
  styles: [`.terms { max-width: 760px; margin: 0 auto; line-height: 1.55; }
    h1 { font-size: 22px; margin-bottom: 0; } h2 { font-size: 16px; margin-top: 22px; }
    .version { color: var(--ion-color-medium); font-size: 13px; }`]
})
export class TermsPage {
  version = TERMS_VERSION;
  constructor(private translate: TranslateService) {}
  get sections(): Section[] {
    return (this.translate.currentLang || 'pt').startsWith('pt') ? PT : EN;
  }
}

@NgModule({
  imports: [CommonModule, IonicModule, TranslateModule, RouterModule.forChild([{ path: '', component: TermsPage }])],
  declarations: [TermsPage]
})
export class TermsPageModule {}
