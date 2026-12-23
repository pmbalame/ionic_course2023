# Stay+ SaaS — guia de implantação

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
firebase deploy --only functions    # pagamentos + contadores/limites (onBookingCreated)
```

Atenção: `database.rules.json` **substitui** as regras que estão na consola do Firebase.
Compare-as antes de implantar. Os administradores são os utilizadores com `roles/{uid} = "admin"`.

## 3. Planos

| | Entidade grátis | Entidade Premium | Cliente grátis | Cliente Premium |
|---|---|---|---|---|
| Ofertas publicadas | 3 | ilimitadas | — | — |
| Reservas por ano | 60 recebidas | ilimitadas | 6 | ilimitadas |
| Sorteios por ano | 1 | ilimitados | — | — |
| Cores à medida | não (temas prontos) | sim | — | — |
| Destaque no Descobrir | não | sim | — | — |
| Relatório completo | 20 reservas mais recentes | completo | — | — |
| Desconto em cada reserva | — | — | 0% | 5% |
| Participações nos sorteios | — | — | 1 | 2 |
| Publicidade | sim | não | sim | não |

Os valores estão num só ficheiro: `src/app/shared/saas/plans.ts`
(e os limites de reservas também em `functions/index.js`, que os impõe no servidor).

O plano fica em `subscriptions/{uid ou entityId}`, que só os administradores e o servidor podem escrever.
A pessoa pede o Premium em **Planos**; o administrador aprova em **Admin → Premium**,
depois de combinar o pagamento.

## 4. Uma entidade, uma "app" própria (white-label)

- **Link dedicado:** `https://<domínio>/places/tabs/discover?entity=<nome-curto>` abre a Stay+
  só com as ofertas, o logótipo e as cores dessa entidade (o link aparece em "A minha entidade").
- **Build dedicado:** em `src/environments/environment.prod.ts` ponha `tenantSlug: '<nome-curto>'`
  e faça o build. Essa versão fica sempre dedicada a essa entidade.

Só mudam as cores primária/secundária e o logótipo; o resto do aspecto da Stay+ mantém-se.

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

Para passar a produção: crie o projecto (ex.: ID `stayplus-app`, nome "Stay+"), registe uma app Web,
copie o bloco `firebaseConfig` para `environment.prod.ts` (campo `firebase`) e:

```
firebase use --add            # escolha o projecto novo, alias "prod"
firebase use prod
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
