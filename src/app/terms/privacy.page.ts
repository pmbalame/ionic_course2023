import { Component, NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { RouterModule } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

import { PRIVACY_EMAIL, PRIVACY_VERSION } from '../shared/brand';

interface Section { id?: string; title: string; text: string[]; }

/**
 * Privacy policy (public: https://stayinplus.com/privacy). Google Play links to it, and to the
 * "#delete" section for account deletion. Keep it in step with what the app really collects.
 */
const PT: Section[] = [
  { title: '1. Quem somos', text: ['A Stay+ (stayinplus.com, app Android com.stayplus.app) é uma plataforma de reservas de alojamento, refeições e serviços turísticos, gerida pela PM - Digital Solutions. Contacto para privacidade: ' + PRIVACY_EMAIL + '.'] },
  { title: '2. Que dados recolhemos', text: [
    'Conta: e-mail, nome, faixa etária, tipo de conta e, se for uma empresa ou instituição, o nome, NUIT, contactos e o representante legal.',
    'Perfil (opcional): data de nascimento, género, nacionalidade, número de documento, profissão, telefones, país e província, e dados para pagamentos (método, conta, comprovativos).',
    'Uso do serviço: reservas, pedidos de refeições, conversas com as entidades, avaliações, denúncias, ofertas e menus publicados.',
    'Localização: só quando usa «Perto de mim» ou escolhe um local no mapa, para ordenar ofertas por distância. Não é guardada no servidor.',
    'Fotografias: as que escolhe para o perfil, ofertas ou comprovativos. A app usa o seletor de fotografias do sistema e só acede às imagens que escolher.',
    'Saúde: o perfil de saúde (doenças crónicas, alergias, dieta) fica guardado apenas no seu telemóvel. Numa reserva, só as necessidades de dieta que escolher partilhar (por exemplo «diabético», «baixo sódio») são enviadas à entidade, para preparar as refeições.'] },
  { title: '3. Para que usamos os dados', text: ['Para criar e proteger a sua conta, fazer e gerir reservas e pagamentos, mostrar ofertas e menus adequados à sua dieta, permitir a conversa com as entidades, validar as entidades (aprovação e selo «Verificada») e tratar denúncias.', 'Não vendemos dados pessoais. Não usamos publicidade de terceiros nem ferramentas de rastreio de terceiros.'] },
  { title: '4. Com quem partilhamos', text: ['Com a entidade onde reserva: o seu nome, contactos, datas, pedidos e as necessidades de dieta que escolher partilhar.', 'Com prestadores que fazem o serviço funcionar: Google Firebase (alojamento, base de dados, autenticação), e os meios de pagamento que escolher (por exemplo M-Pesa, e-Mola, PaySuite).', 'Com autoridades, só quando a lei o exigir.'] },
  { title: '5. Segurança e conservação', text: ['Os dados viajam cifrados (HTTPS). As regras da base de dados garantem que cada pessoa só lê o que lhe diz respeito; os administradores da Stay+ só acedem ao necessário para gerir a plataforma e as suas ações ficam registadas.', 'Guardamos os dados enquanto a conta existir. As reservas e pagamentos podem ser guardados mais tempo quando a lei (por exemplo fiscal) o exige.'] },
  { id: 'delete', title: '6. Apagar a conta e os dados', text: [
    'Na app ou no site: Menu → Perfil → «Apagar a minha conta». A conta e o perfil são apagados de imediato.',
    'Sem acesso à app: envie um e-mail para ' + PRIVACY_EMAIL + ' a partir do endereço da conta, com o assunto «Apagar conta». Apagamos em até 30 dias.',
    'O que é apagado: a conta de acesso, o perfil, os dados da empresa e do representante, os comprovativos e as preferências. O que pode ficar: reservas e pagamentos já feitos (anonimizados, quando a lei obriga a guardá-los) e as entidades, que a administração da Stay+ encerra a seguir.'] },
  { title: '7. Os seus direitos', text: ['Pode ver e corrigir os seus dados no Perfil, pedir uma cópia ou a sua eliminação, e retirar o consentimento para a partilha da dieta em cada reserva. Contacte ' + PRIVACY_EMAIL + '.'] },
  { title: '8. Crianças', text: ['A Stay+ destina-se a maiores de 18 anos.'] },
  { title: '9. Alterações', text: ['Esta política pode ser actualizada; a versão em vigor está nesta página. Versão: ' + PRIVACY_VERSION + '.'] }
];
const EN: Section[] = [
  { title: '1. Who we are', text: ['Stay+ (stayinplus.com, Android app com.stayplus.app) is a platform for booking lodging, meals and tourism services, run by PM - Digital Solutions. Privacy contact: ' + PRIVACY_EMAIL + '.'] },
  { title: '2. What we collect', text: [
    'Account: email, name, age range, account type and, for a company or institution, its name, tax number, contacts and legal representative.',
    'Profile (optional): birthday, gender, nationality, ID number, occupation, phones, country and province, and payment details (method, account, proofs).',
    'Use of the service: bookings, meal orders, chats with entities, ratings, reports, and offers and menus published.',
    'Location: only when you use "Near me" or pick a place on the map, to sort offers by distance. It is not stored on the server.',
    'Photos: those you choose for your profile, offers or proofs. The app uses the system photo picker and only accesses the images you choose.',
    'Health: the health profile (chronic diseases, allergies, diet) is stored only on your phone. In a booking, only the diet needs you choose to share (e.g. "diabetic", "low sodium") are sent to the entity, so it can prepare the meals.'] },
  { title: '3. Why we use it', text: ['To create and protect your account, make and manage bookings and payments, show offers and menus that suit your diet, let you chat with entities, validate entities (approval and "Verified" badge) and handle reports.', 'We do not sell personal data. We use no third-party advertising or third-party tracking tools.'] },
  { title: '4. Who we share it with', text: ['The entity you book with: your name, contacts, dates, orders and the diet needs you choose to share.', 'Providers that run the service: Google Firebase (hosting, database, authentication) and the payment methods you choose (e.g. M-Pesa, e-Mola, PaySuite).', 'Authorities, only when the law requires it.'] },
  { title: '5. Security and retention', text: ['Data travels encrypted (HTTPS). Database rules ensure each person reads only what concerns them; Stay+ administrators access only what is needed to run the platform and their actions are logged.', 'We keep data while the account exists. Bookings and payments may be kept longer when the law (e.g. tax) requires it.'] },
  { id: 'delete', title: '6. Deleting your account and data', text: [
    'In the app or on the website: Menu → Profile → "Delete my account". The account and profile are deleted at once.',
    'Without access to the app: email ' + PRIVACY_EMAIL + ' from the account\'s address with the subject "Delete account". We delete it within 30 days.',
    'What is deleted: the sign-in account, profile, company and representative data, payment proofs and preferences. What may remain: bookings and payments already made (anonymised, when the law requires keeping them) and entities, which Stay+ administration closes afterwards.'] },
  { title: '7. Your rights', text: ['You can view and correct your data in Profile, ask for a copy or for deletion, and withdraw consent to share your diet in each booking. Contact ' + PRIVACY_EMAIL + '.'] },
  { title: '8. Children', text: ['Stay+ is for people aged 18 and over.'] },
  { title: '9. Changes', text: ['This policy may be updated; the version in force is on this page. Version: ' + PRIVACY_VERSION + '.'] }
];

@Component({
  selector: 'app-privacy',
  template: `
    <ion-header><ion-toolbar>
      <ion-buttons slot="start"><ion-back-button defaultHref="/places"></ion-back-button></ion-buttons>
      <ion-title>{{ 'privacy.title' | translate }}</ion-title>
    </ion-toolbar></ion-header>
    <ion-content class="ion-padding">
      <article class="terms" data-pw="privacy">
        <h1>{{ 'privacy.title' | translate }}</h1>
        <p class="version">{{ 'governance.termsVersion' | translate }} {{ version }}</p>
        <section *ngFor="let s of sections" [attr.id]="s.id || null">
          <h2>{{ s.title }}</h2>
          <p *ngFor="let t of s.text">{{ t }}</p>
        </section>
      </article>
    </ion-content>`,
  styles: [`.terms { max-width: 760px; margin: 0 auto; line-height: 1.55; }
    h1 { font-size: 22px; margin-bottom: 0; } h2 { font-size: 16px; margin-top: 22px; }
    .version { color: var(--ion-color-medium); font-size: 13px; }`]
})
export class PrivacyPage {
  version = PRIVACY_VERSION;
  constructor(private translate: TranslateService) {}
  get sections(): Section[] {
    return (this.translate.currentLang || 'pt').startsWith('pt') ? PT : EN;
  }
  /** Opened as /privacy#delete (the link given to Google Play): scroll to that section. */
  ionViewDidEnter() {
    if (location.hash === '#delete') {
      setTimeout(() => document.getElementById('delete')?.scrollIntoView({ behavior: 'smooth' }), 200);
    }
  }
}

@NgModule({
  imports: [CommonModule, IonicModule, TranslateModule, RouterModule.forChild([{ path: '', component: PrivacyPage }])],
  declarations: [PrivacyPage]
})
export class PrivacyPageModule {}
