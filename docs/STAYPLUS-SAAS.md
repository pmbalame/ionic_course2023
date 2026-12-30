# Stay+ SaaS — guia de implantação

*Stay+ é um produto da **PM - Digital Solutions**.*

A Stay+ é uma plataforma única onde várias **entidades** (hotéis, pensões, agências,
prestadores de serviços) publicam as suas ofertas. Cada entidade tem a sua marca
(nome, logótipo, tema, contactos). A marca **Stay+** aparece sempre ("Powered by Stay+").

## 1. Começar do zero (aplicação "fresh")

A aplicação já não traz dados de exemplo: todas as listas vêm da base de dados.
Para limpar a base de dados actual (é preciso a chave da conta de serviço, que nunca vai para o Git):

```bash
node scripts/reset-data.js            # simulação: mostra o que seria apagado
node scripts/reset-data.js --all --confirm   # apaga tudo excepto os administradores
```

Antes de apagar, o script guarda uma cópia completa em `backups/`.

## 2. Implantar regras e funções

```bash
firebase deploy --only database     # database.rules.json
firebase deploy --only functions    # pagamentos, planos (buyPlan, adReward), limites, API, SMS/USSD, chaves de licença
```

Atenção: `database.rules.json` **substitui** as regras que estão na consola do Firebase.
Compare-as antes de implantar. Os administradores são os utilizadores com `roles/{uid} = "admin"`.

## 3. Planos

**90 dias de Premium grátis.** Cada conta nova (cliente) e cada entidade nova começa com 90 dias
de Premium completo, sem anúncios (`subscriptions/{id}.trial = true`; funções `onUserCreated` e
`onEntityCreated`; uma só entidade de teste por dono). Depois passa sozinha ao plano grátis.
O valor está em `TRIAL_DAYS` (`functions/pricing.js` e `src/app/shared/saas/plans.ts`).

**Grátis para sempre, com anúncios.** O plano grátis não tem prazo: a pesquisa, as reservas
dentro do limite, a Saúde, as Autoridades e os Serviços Locais ficam sempre abertos. Os serviços
marcados com 🔒 no menu são Premium. Ao abri-los, o utilizador vê o cartão "Disponível no Premium"
com uma pré-visualização desfocada e o botão "Desbloquear com Premium", que abre a página de planos.
A lista está em `PREMIUM_FEATURES` (`src/app/shared/saas/plans.ts`). Um chat fica aberto quando o
cliente **ou** a entidade é Premium, por isso uma entidade Premium dá chat a todos os seus clientes.
O WhatsApp do alojamento continua grátis. Nota: os guias usam dados públicos e o bloqueio é feito na app.

| | Entidade grátis | Entidade Premium | Cliente grátis | Cliente Premium |
|---|---|---|---|---|
| Ofertas publicadas | 3 | ilimitadas | — | — |
| Reservas por ano | 60 recebidas | ilimitadas | 6 | ilimitadas |
| Sorteios por ano | 0 (Premium) | ilimitados | — | — |
| Cores à medida | não (temas prontos) | sim | — | — |
| Destaque no Descobrir | não | sim | — | — |
| Relatórios | não (Premium) | completo | — | — |
| Desconto em cada reserva | — | — | 0% | 5% |
| Participações nos sorteios | — | — | 1 | 2 |
| Publicidade | sim | não | sim | não |
| Chat interno | se o cliente for Premium | sim | se a entidade for Premium | sim |
| Guias: Eventos, Empregos, Educação, Fé, Património, Realojamento | não | sim | não | sim |
| Saúde, Autoridades, Serviços Locais, Refeições, pesquisa e reservas | sim | sim | sim | sim |

| API Power BI / Primavera / DHIS2 | não | sim | — | — |

### Preços (MT) — pagamento único, sem renovação automática

| | Semanal (7 dias) | Mensal (30 dias) | Anual (365 dias, poupa 20%) |
|---|---|---|---|
| Cliente Premium | 79 | 250 | 2 400 |
| Entidade Premium | 450 | 1 500 | 14 400 |

Comprar de novo antes do fim **soma** os dias ao Premium que já tem.

### Pacotes quando um limite esgota (valem até 31 de Dezembro)

| Pacote | Preço |
|---|---|
| Cliente: +3 reservas | 60 MT |
| Entidade: +25 reservas recebidas | 300 MT |
| Entidade: +3 ofertas | 200 MT |
| Cliente grátis: ver um anúncio de 15 s = +1 reserva (até 2 por dia) | grátis |

Quando o limite esgota, o aviso leva directamente a **Planos** com o pacote certo em destaque.

### Onde mudar os valores
- App: `src/app/shared/saas/plans.ts` (`PRICES`, `TOP_UPS`, `AD_REWARD`, limites grátis).
- Servidor: `functions/pricing.js` (é este que cobra: a app nunca envia o preço).
- Os dois têm de ser iguais (há um teste que compara).

### Como o pagamento funciona
1. A pessoa escolhe Semanal/Mensal/Anual ou um pacote e toca em **Pagar**.
2. Escolhe M-Pesa ou e-Mola e o número; confirma com o PIN no telemóvel.
3. A função `buyPlan` calcula o preço, faz o pedido ao e2Payments e, se pago:
   - Premium → `subscriptions/{id}.until` avança 7, 30 ou 365 dias;
   - pacote → `planExtras/{id}/{ano}/bookings|offers` aumenta.
4. Fica um registo em `planPayments/{referência}` (o número de telefone não é guardado, só os 3 últimos dígitos).

Se os pagamentos por telemóvel não estiverem configurados, o botão envia um pedido à equipa
(`premiumRequests/`) e o administrador aprova em **Admin → Premium**, como antes.

O anúncio recompensado usa a função `adReward`: o servidor regista o início, só dá a reserva
depois de 15 segundos e no máximo 2 vezes por dia.

## API de integração (Power BI, Primavera, DHIS2) — Premium

Na app: **A minha entidade → Integrações**.

1. **Chave de API**: toque em *Criar chave de API*. A chave (`sp_...`) só aparece uma vez — guarde-a.
   Criar uma nova desactiva a anterior. Na base de dados só fica o hash (`apiKeys/`).
2. Endereço: `https://us-central1-<projecto>.cloudfunctions.net/api/v1/...`
   A chave vai no cabeçalho `X-Api-Key` ou no endereço `?key=`.

| Endereço | O que devolve |
|---|---|
| `GET /v1/summary?from=AAAA-MM-DD&to=AAAA-MM-DD` | totais: reservas, hóspedes, noites, dormidas, receita |
| `GET /v1/bookings?from&to&format=csv` | uma linha por reserva (JSON ou CSV) |
| `GET /v1/offers?format=csv` | as ofertas da entidade |
| `GET /v1/payments?from&to&format=csv` | só as reservas pagas |
| `GET /v1/primavera/sales?from&to` | linhas de venda CSV `;` para importar no Primavera (IVA incluído, 16% por omissão) |
| `GET /v1/dhis2/dataValueSets?period=AAAAMM` | números do mês no formato DHIS2 |
| `POST /v1/dhis2/push?period=AAAAMM` | envia esses números para o DHIS2 da entidade |

**Power BI Desktop**: Obter dados → Web → cole
`.../api/v1/bookings?format=csv&key=SUA_CHAVE` → Carregar. Actualize quando quiser.

**Primavera**: configure tipo de documento, série, cliente, artigo e IVA; *Descarregar vendas*
dá o CSV do período. Importe no Primavera (ex.: assistente de importação de documentos de venda,
ou Excel → importação), mapeando as colunas
`TipoDoc;Serie;NumLinha;Data;Cliente;Nome;Artigo;Descricao;Quantidade;PrecoUnitario;TaxaIVA;ValorIVA;Total;Moeda;Referencia`.

**DHIS2**: indique o endereço (https), a unidade organizacional, o conjunto de dados e o UID
do elemento de dados de cada número (reservas, hóspedes, noites, dormidas, receita paga).
O utilizador e a palavra-passe ficam em `entitySecrets/` — ninguém os consegue ler, só o servidor
os usa para enviar. *Pré-visualizar* mostra o que vai ser enviado; *Enviar ao DHIS2* envia o mês.

Depois de alterar: `firebase deploy --only functions,database`.

## 4. Uma entidade, uma "app" própria (white-label)

- **Link dedicado:** `https://<domínio>/places/tabs/discover?entity=<nome-curto>` abre a Stay+
  só com as ofertas, o logótipo e as cores dessa entidade (o link aparece em "A minha entidade").
- **Build dedicado:** em `src/environments/environment.prod.ts` ponha `tenantSlug: '<nome-curto>'`
  e faça o build. Essa versão fica sempre dedicada a essa entidade.

Só mudam as cores primária/secundária e o logótipo; o resto do aspecto da Stay+ mantém-se.

## Tipos de conta

Cada conta escolhe o seu tipo no registo e pode mudá-lo em **O meu perfil → Tipo de conta**.
Todas podem reservar. O tipo decide o que a conta publica:

| Tipo | Publica em | Onde aparece |
|---|---|---|
| Cliente / viajante | — | — |
| Alojamento | `offered-places/` (ofertas, quartos e camas, ocupação), `entities/` | Descobrir |
| Organizador de eventos | `events/` | Eventos |
| Empregador / recrutador | `jobListings/` | Empregos |
| Prestador de serviços | `localServices/{categoria}/` | Serviços locais |
| Unidade de saúde / farmácia | `healthcare/` | Saúde |
| Escola / formação | `education/` | Educação |
| Instituição religiosa | `faith/` | Fé |
| Instituição pública / património | `authorities/`, `historic/` | Autoridades, Património |

Os tipos que publicam têm no menu a entrada própria («Os meus eventos», «A minha escola»…), que abre
**As minhas publicações** (`/my-listings`): lista, criar, editar e apagar. Os campos de cada área
estão em `CONTENT_SCHEMAS` (`src/app/shared/profile/profile-types.ts`); as regras (`PROFILE_NODES`
em `scripts/build-rules.py`) só deixam escrever o **dono** do item (`ownerUid`) com o tipo certo, ou um
administrador. O administrador continua a poder apagar qualquer publicação.

## Reserva + refeições para doenças crónicas (a inovação central)

Quem tem diabetes, hipertensão, doença renal ou doença celíaca reserva **só onde a sua dieta está coberta**.

1. **Cliente:** em *Perfil de saúde* indica as condições (fica só no telemóvel). A app traduz em
   necessidades de dieta: diabetes → *Diabéticos*; hipertensão/coração → *Baixo sódio*;
   celíaca → *Sem glúten*; renal → *Doença renal*; vegetariano/vegano; halal.
2. **Descobrir → «A minha dieta»** mostra só os sítios com pratos que servem **todas** as necessidades
   ao mesmo tempo (ex.: diabético **e** baixo sódio), com pelo menos 2 pratos. Cada oferta mostra
   «Dieta coberta · N pratos» ou «Dieta não coberta».
3. **Página da oferta:** caixa «Refeições e a sua dieta» com os pratos por dieta.
4. **Reservar** com refeições: a reserva leva só as necessidades escolhidas (`dietNeeds`, ex.
   `["diabetic","lowSodium"]`), nunca o perfil de saúde; a seguir abre o plano de refeições
   (`/meal-plan/<reserva>`) com os pratos seguros marcados.
5. **Anfitrião:** *As minhas ofertas → oferta → Editar o menu* (`/places/tabs/offers/menu/<oferta>`):
   cada prato com as dietas a que serve. Ao guardar, a oferta recebe um resumo público
   (`offered-places/<id>/diets`, ex. `{"diabetic+lowSodium": 3, "none": 2}`). Na mesma página da
   oferta vê os **hóspedes com dieta** das próximas reservas.
6. Um cliente pode denunciar «A dieta anunciada não foi cumprida» (ver Governação).

Lógica em `src/app/shared/saas/diet.ts` (testada).

## Governação da plataforma (Stay+ global)

Todas as entidades (Thamole Lodge e as outras) vivem no **mesmo** projecto Firebase; a Stay+ global
decide quem aparece ao público. Painel: **Admin → Governação** (`/admin/saas/governance`).

**Só os administradores do Stay+ gerem as instâncias.** Um administrador é uma conta com
`roles/{uid} = "admin"` (só outro administrador a pode atribuir). Só os administradores podem:
aprovar, suspender e verificar entidades; ligar/desligar a aprovação obrigatória; mudar planos,
licenças, destaques e anúncios; ler denúncias, o registo de auditoria e os dados dos utilizadores
(empresa e representante legal); **apagar** uma entidade. O dono de uma entidade só edita os dados
da sua própria entidade: não a apaga, não a passa a outra conta e não altera o seu estado. Uma
entidade nova de um dono que já tem outra suspensa fica sempre em análise.
A área `/admin` exige o papel de administrador (guard `adminGuard`) e as regras da base de dados
repetem estas permissões, por isso não dependem só da app.

| O quê | Onde |
|---|---|
| Estado de cada entidade: `pending` (em análise), `approved`, `suspended`, selo `verified` | `entityStatus/{entityId}` (público; só admins e o servidor escrevem) |
| Aprovar entidades novas (ligado por omissão) | `governance/settings/requireApproval` |
| Denúncias dos clientes | `complaints/{id}` (só admins lêem) |
| Registo de quem fez o quê (aprovações, suspensões, planos, Premium, denúncias) | `auditLog/{id}` (só acrescentar; ninguém edita) |
| Termos aceites ao criar a entidade | `entities/{id}/termsVersion`, `termsAcceptedAt`; página `/terms` |

- O servidor (`onEntityCreated`) marca cada entidade nova como **em análise** (ou aprovada, se a
  aprovação estiver desligada) e escreve no registo; `onEntityUpdated` mantém nome e cidade.
- **Só entidades aprovadas** aparecem em Descobrir e no SMS/USSD; a base de dados **recusa reservas**
  novas de ofertas de entidades não aprovadas, e uma entidade suspensa não pode criar ofertas.
- O dono vê o estado em *A minha entidade* (em análise / aprovada / suspensa com o motivo).
- O painel mostra números (em análise, aprovadas, suspensas, verificadas, denúncias abertas),
  a lista para aprovar, **por cidade** (entidades, ofertas, quartos livres hoje, ofertas com menu de
  dieta, eventos) e o registo.

**Depois de publicar esta versão:** as entidades que já existiam ficam *em análise* (não têm estado).
Entre em Governação → «Aprovar todas» (ou uma a uma).

Descobrir também tem **Perto de mim** (ordena pela distância), **cidade**, **quartos livres hoje** e
**eventos da zona**. Lógica em `src/app/shared/saas/governance.ts` (testada).

## Quartos, camas e ocupação

Cada oferta é **um tipo de quarto** (ex.: 10 quartos duplos com cama queen). O anfitrião indica o número
de quartos e de camas, o tipo de quarto e de cama. Deixar vazio = sem controlo.
- O servidor conta cada noite em `occupancy/{ofertaId}/{AAAA-MM-DD} = {rooms, guests}` numa só
  transacção por reserva (`onBookingCreated`); quando já não há lugar, a reserva fica `blocked: "full"`.
  Ao cancelar (`onBookingDeleted`) os quartos voltam a ficar livres.
- O cliente vê na reserva os quartos e camas livres nessas datas e escolhe quantos quartos quer;
  o preço é por quarto × noites.
- O anfitrião vê a página **Ocupação** (toque na oferta): 14 noites, livres e cheias.

## Telemóveis sem internet (SMS e USSD)

Quem não tem smartphone pode ver preços, reservar, ver as reservas, pagar com M-Pesa/e-Mola e cancelar.
Cada oferta recebe um código curto (ex.: 1001), mostrado na página da oferta.

| SMS | Faz |
|---|---|
| `PRECOS` (ou `PRECOS Tofo`) | lista de ofertas com código e preço |
| `VER 1001` | detalhe: preço, tipo de quarto, quartos livres |
| `RESERVAR 1001 05/01 2 3` | reserva: código, dia de entrada, noites, pessoas [, quartos] |
| `RESERVAS` | as minhas reservas, com a referência (ex.: K7Q2M) |
| `PAGAR K7Q2M` (ou `PAGAR K7Q2M EMOLA`) | pedido de pagamento M-Pesa (ou e-Mola) no telemóvel; confirma com o PIN |
| `CANCELAR K7Q2M` | cancela |
| `AJUDA` | lista dos comandos |

O menu USSD faz o mesmo (1 Preços, 2 Reservar, 3 As minhas reservas, 4 Pagar, 5 Ajuda; 0 volta).
Uma entidade pode desligar o SMS em **A minha entidade → Serviços**.

Configuração (ex.: Africa's Talking):
```
firebase functions:secrets:set BASICPHONE_TOKEN    # palavra secreta longa, à sua escolha
firebase functions:secrets:set SMS_SEND_URL         # africastalking:<username>  ou  https://... (outro serviço)
firebase functions:secrets:set SMS_SEND_KEY         # chave da API do serviço de SMS
firebase deploy --only functions
```
No painel do serviço:
- SMS recebidos → `https://us-central1-<projecto>.cloudfunctions.net/smsIncoming?token=<BASICPHONE_TOKEN>&send=1`
- USSD → `https://us-central1-<projecto>.cloudfunctions.net/ussd?token=<BASICPHONE_TOKEN>`

Limite: 30 mensagens por hora por número. O número de telefone nunca é guardado por inteiro
(a conta usa um código `tel_…` calculado a partir dele).

## Premium por chave de licença

Para quem paga ao vendedor fora da app (M-Pesa, transferência, dinheiro):
1. O cliente paga ao vendedor.
2. O administrador, em **Admin → Premium → Chaves de licença**, escolhe cliente/entidade, 30/90/180/365 dias
   e quantas chaves; as chaves (ex.: `SPLS-7K4Q-X9TD-2MRB-H6WF`) aparecem **uma só vez** para copiar.
3. O cliente escreve a chave em **Planos → Tem uma chave de licença?** e o Premium fica activo.
4. Renovar = nova chave (soma-se ao tempo que falta).

Só o resumo (SHA-256) e os últimos 4 caracteres ficam em `licenseKeys/`; cada chave serve uma vez;
10 tentativas por hora por conta (funções `licenseAdmin` e `redeemLicense`).

## Outras formas de pagamento

Além do M-Pesa/e-Mola automáticos:
- **O anfitrião** escolhe em **A minha entidade → Preços → Outras formas de pagamento**: dinheiro à chegada,
  o seu número M-Pesa / e-Mola / mKesh, transferência bancária (banco, NIB, titular) e outra (POS, PayPal…).
  O cliente vê-as ao pagar (em qualquer moeda), paga e toca **Já paguei**; a reserva fica «à espera».
  O anfitrião confirma em **As minhas ofertas → oferta → Pagamentos por confirmar** (Recebido / Não recebi).
  Só o servidor marca a reserva como paga (função `confirmManualPayment`, que guarda o registo em `payments/`).
- **A Stay+** (Premium): o administrador indica os dados em **Admin → Premium → Formas de pagamento da Stay+**
  (`platformPay`). O cliente paga, envia a referência e o pedido aparece em Admin → Premium para aprovar
  (ou responder com uma chave de licença).

## 5. Funcionalidades

- **Chat interno** cliente ↔ entidade (`chats/`, `chatMessages/`), em tempo real, e botão **WhatsApp** (wa.me).
- **Avaliação** (1–5 estrelas) logo após cada reserva e na lista de reservas.
- **Sorteios** para clientes assíduos: o prémio é uma tarifa promocional usada automaticamente
  na reserva seguinte; o servidor volta a calcular o desconto no pagamento.
- **Publicidade** gerida em Admin → Publicidade; nunca aparece a Premium.
- **Relatórios** (web): KPIs, alojamentos, reservas, avaliações e sorteios; imprimir/PDF, CSV,
  assinatura desenhada guardada com código de verificação SHA-256.

## Pagamentos (M-Pesa / e-Mola)

A app só mostra os métodos que estão configurados no servidor (função `paymentMethods`).
Sem nada configurado, o cliente é informado de que pode pagar no local.

| Serviço | Para quê | Segredos |
|---|---|---|
| **e2Payments** (Explicador) — recomendado | M-Pesa e e-Mola: o cliente recebe o pedido no telemóvel e confirma com o PIN, sem sair da app | `E2PAYMENTS_CLIENT_ID`, `E2PAYMENTS_CLIENT_SECRET`, `E2PAYMENTS_MPESA_WALLET`, `E2PAYMENTS_EMOLA_WALLET` |
| **PaySuite** (opcional) | Página de pagamento própria, também cartões | `PAYSUITE_TOKEN`, `PAYSUITE_WEBHOOK_SECRET` |

Responda `none` a qualquer segredo que ainda não tenha: esse método fica desligado.

1. Crie conta em e2payments.explicador.co.mz.
2. Em **admin/credentials** crie o *client id* e o *client secret*.
3. Em **admin/mpesa** (e na carteira e-Mola) copie o *wallet id* (sem o `#`).
4. Grave-os e publique as funções:
   ```
   firebase functions:secrets:set E2PAYMENTS_CLIENT_ID
   firebase functions:secrets:set E2PAYMENTS_CLIENT_SECRET
   firebase functions:secrets:set E2PAYMENTS_MPESA_WALLET
   firebase functions:secrets:set E2PAYMENTS_EMOLA_WALLET
   firebase deploy --only functions
   ```
5. Faça um pagamento real pequeno (ex.: 1 MT de oferta de teste) antes de abrir ao público.

Segurança: o valor é sempre calculado no servidor (preço × noites − descontos válidos);
um segundo toque em "Pagar" não cobra duas vezes (bloqueio por reserva); o número completo
do cliente não é guardado. Se o serviço não responder a tempo, o pagamento fica `pending` com
`flag: no_answer` em `payments/` para verificação no painel da e2Payments.

## Configurações da entidade (A minha entidade)

| Separador | O que a entidade controla |
|---|---|
| **Marca** | Nome, logotipo, tema (14 temas prontos, modo claro/escuro, letra, cantos; cores próprias = Premium), contactos |
| **Serviços** | Liga/desliga para os seus clientes: chat, WhatsApp, avaliações, sorteios, refeições e os guias da cidade (emprego, saúde, educação, eventos...). O que estiver desligado desaparece do menu, das suas ofertas e das reservas, e a página fica bloqueada (`serviceGuard`) |
| **Preços** | Moeda (MZN, USD, EUR, ZAR...) e preço de cada oferta, tudo num só ecrã |
| **Domínio** | Link dedicado (`?entity=slug`) e **domínio próprio** (Premium) |

Pagamentos online (M-Pesa, e-Mola, PaySuite) só em meticais. Noutras moedas o cliente paga no local.

## Domínio próprio de uma entidade (SaaS)

1. A entidade (Premium) escreve o domínio no separador **Domínio**. Fica guardado em
   `entities/{id}/domains` e no índice público `entityDomains/{reservas,hotel,com} = entityId`.
2. O administrador Stay+, em **Administração → Entidades**, vê os domínios e, na consola Firebase:
   - **Hosting → Adicionar domínio personalizado** (o Firebase mostra os registos DNS e cria o HTTPS);
   - **Authentication → Definições → Domínios autorizados** (para o login Google/Facebook).
3. A entidade cria os registos DNS no seu fornecedor de domínio.
4. Quem abrir esse endereço vê a app já com a marca, tema, serviços e ofertas dessa entidade
   (`BrandingService.findTenant`). Nesse endereço não é possível "sair" para o Stay+ geral.

## Projecto de teste e projecto de produção

Toda a configuração Firebase da app está num só sítio:

- `src/environments/environment.ts` → **teste** (`ioniccourse2023`), usado por `ng serve` / build de desenvolvimento;
- `src/environments/environment.prod.ts` → **produção**, usado por `ng build --configuration production`.

### Nomes de produção

| O quê | Nome |
|---|---|
| Empresa | **PM - Digital Solutions** ("Stay+ · Powered by PM - Digital Solutions": páginas, menu, admin e relatórios) |
| Produto / marca | **Stay+** |
| Projecto Firebase (ID) | **`stayplus-afba1`** |
| Base de dados (Realtime Database) | **`stayplus-afba1-default-rtdb`** → `https://stayplus-afba1-default-rtdb.firebaseio.com` |
| Site (Hosting) | `https://stayplus-afba1.web.app` |
| Funções | `https://us-central1-stayplus-afba1.cloudfunctions.net` |

O nome da empresa e do projecto estão em `src/app/shared/brand.ts`.

Passos:
1. Firebase console → *Adicionar projecto* → nome **Stay+**; o ID ficou **`stayplus-afba1`** (o `stayplus` estava ocupado)
   (o ID não se muda depois; se já estiver ocupado o Firebase propõe outro, ex. `stayplus-pm` —
   use esse e troque-o em `.firebaserc` e `brand.ts`).
2. *Realtime Database* → *Criar base de dados* (fica `stayplus-afba1-default-rtdb`).
   Se quiser os dados em África/Europa escolha a região `europe-west1`; o endereço passa a
   `https://stayplus-afba1-default-rtdb.europe-west1.firebasedatabase.app` (use-o em `environment.prod.ts`
   e no `reset-data.js --db`).
3. Registe uma app Web e copie o bloco `firebaseConfig` para `environment.prod.ts` (campo `firebase`).
4. Deploy:

```
firebase use prod             # alias já criado em .firebaserc -> stayplus-afba1
python3 scripts/build-rules.py
firebase deploy --only database,functions,hosting
```

`src/app/shared/config.ts` dá a todo o código `RTDB_BASE`, `FUNCTIONS_BASE` e `FIREBASE_CONFIG`.
As funções e o `scripts/reset-data.js` descobrem o projecto sozinhos (projecto activo / chave usada).
Para Android, descarregue também o `google-services.json` do projecto de produção para `android/app/`.

## Regras da base de dados

Edite `scripts/build-rules.py` (legível) e gere o `database.rules.json` com `python3 scripts/build-rules.py`.

## Temas

- **Tema padrão: Praia tropical** (lagoa turquesa, coral hibisco, sol manga, oceano profundo, areia quente). A barra do topo é um degradê do oceano para a lagoa. É o aspecto do Stay+ e de qualquer entidade sem tema escolhido.
- Tudo vem de `src/app/shared/saas/theme.ts`: `THEME_PRESETS` (14 temas prontos), `resolveTheme()` (preenche o que falta) e `themeVars()` (gera as variáveis CSS).
- As páginas usam só variáveis: `--sp-accent` (cor principal), `--sp-secondary`, `--sp-highlight`, `--sp-toolbar`, `--sp-bg`, `--sp-card`, `--sp-text`, `--sp-muted`, `--sp-radius`, `--sp-font-body`/`--sp-font-head`. Não escreva cores fixas nas páginas.
- `src/theme/variables.scss` tem o tema padrão (gerado por `themeVars()`), para o primeiro ecrã já sair com as cores certas.
- **Grátis:** temas prontos, modo claro/escuro, letra (Moderna, Clássica, Arredondada, Simples) e cantos (Suaves, Redondos, Rectos).
- **Premium:** cores próprias (principal, secundária, destaque, barra do topo, fundo).
- Avisos e notificações: alertas com topo do tema e botões redondos; toasts com cores fixas para o significado não mudar: sucesso verde-palmeira, aviso manga, erro hibisco (`NOTICE` em `theme.ts`).
- Entidades antigas com o tema `stayplus` passam automaticamente para Praia tropical.
- As letras vêm do Google Fonts (em `src/index.html`). Sem internet a app usa as letras do sistema; o aspecto não se estraga.

## Logótipo

- O logótipo Stay+ (`STAYPLUS_LOGO` em `entity.model.ts`) é a marca da plataforma: entrada, menu do Stay+ e "Powered by Stay+".
- Onde aparece o logótipo de uma entidade, use `[src]="entity.logo | entityLogo"`: sem logótipo próprio, mostra o logótipo Stay+ no lugar.

## Web (site) e iOS

**Web** — é a mesma app, publicada no Firebase Hosting (`firebase deploy --only hosting`):
- abre em qualquer navegador (telemóvel ou computador) em `https://stayplus-afba1.web.app`;
- pode ser **instalada no ecrã inicial** (Android: menu → *Instalar app*; iPhone/Safari: Partilhar →
  *Adicionar ao ecrã principal*) — `src/manifest.webmanifest`;
- depois da primeira visita **abre sem internet** (`src/sw.js`, só na versão web; as apps Android/iOS
  não precisam dele). Os dados feitos sem rede sincronizam como na app;
- a fotografia usa a câmara/galeria do navegador; a localização pede permissão (só funciona em https);
- login Google/Facebook no site: em Firebase → Authentication → *Authorized domains* acrescente
  cada domínio próprio de entidade (o `stayplus-afba1.web.app` já está autorizado).

**iOS** — o projecto Xcode já está na pasta `ios/` (Capacitor 6, `com.stayplus.app`, versão 1.4.4,
ícones e ecrã inicial, textos de permissão da câmara, fotografias e localização, só vertical no iPhone).
No Mac (com Xcode e uma conta Apple Developer, 99 USD/ano):

```
npm install
npm run build -- --configuration production
npx cap sync ios          # copia a app e corre o "pod install" (precisa do CocoaPods: sudo gem install cocoapods)
npx cap open ios          # abre no Xcode
```

1. Firebase → *Adicionar app* → iOS, bundle `com.stayplus.app` → descarregue `GoogleService-Info.plist`
   e arraste-o para `ios/App/App/` no Xcode (marque *Copy items* e o alvo *App*).
2. Login Google: em `Info.plist` → *URL Types* acrescente um URL scheme com o valor `REVERSED_CLIENT_ID`
   desse ficheiro (o pod do Google já está no `Podfile`).
3. Login Facebook no iPhone: precisa do SDK do Facebook (`CapacitorFirebaseAuthentication/Facebook` no `Podfile`
   e `FacebookAppID`/`FacebookClientToken` no `Info.plist`). Até lá, use e-mail ou Google.
4. Xcode → *Signing & Capabilities* → escolha a sua *Team*.
5. *Product → Archive* → *Distribute App* → **TestFlight**; convide os testadores no App Store Connect.
