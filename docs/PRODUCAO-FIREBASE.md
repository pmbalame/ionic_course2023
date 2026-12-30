# Stay+ — montar o ambiente de produção no Firebase

Há dois projectos Firebase:

| | Teste | Produção |
|---|---|---|
| ID do projecto | `ioniccourse2023` | `stayplus-afba1` |
| Alias (`.firebaserc`) | `default` | `prod` |
| Configuração da app | `src/environments/environment.ts` | `src/environments/environment.prod.ts` |
| Usado por | `ng serve`, `ionic serve` | `ng build --configuration production`, APK/AAB e iPhone |

Os dados de teste ficam no projecto de teste. A produção começa vazia.
Faça os passos por ordem, no seu computador, na pasta do projecto (terminal do VS Code).
Os passos 1 a 3 são na consola: https://console.firebase.google.com

---

## 1. Criar o projecto (consola)

1. **Adicionar projecto** → nome "Stay+". O ID ficou **`stayplus-afba1`** (o `stayplus` estava ocupado);
   já está em `.firebaserc` (alias `prod`) e em todos os comandos abaixo. Consola:
   https://console.firebase.google.com/project/stayplus-afba1/overview
2. Google Analytics: opcional.
3. **Mudar para o plano Blaze** (ícone ⚙ → Utilização e faturação). As Cloud Functions só funcionam no Blaze.
   Defina um alerta de orçamento (ex.: 10 USD por mês). No início o custo é normalmente zero.

## 2. Criar a base de dados (consola)

**Build → Realtime Database → Criar base de dados**
- Localização: **Estados Unidos (us-central1)**: o endereço fica `https://stayplus-afba1-default-rtdb.firebaseio.com`.
  Bélgica (europe-west1) também serve, mas tem outro endereço: guarde-o para o passo 4 (`--db`).
- Modo: **bloqueado**. As regras certas são publicadas no passo 6.

## 3. Ligar a entrada (consola)

**Build → Authentication → Começar → Método de início de sessão**
- **E-mail/palavra-passe**: activar.
- **Google**: activar e escolher o e-mail de suporte.
- **Facebook** e **X** (opcional): precisam do ID e da chave da app em developers.facebook.com / developer.x.com.
  Copie o "URI de redireccionamento OAuth" que a consola mostra para a app do Facebook/X.

Em **Authentication → Definições → Domínios autorizados** ficam `stayplus-afba1.web.app` e `stayplus-afba1.firebaseapp.com`.
Junte depois os domínios próprios das entidades (ex.: `reservas.thamolelodge.co.mz`).

## Atalho (Windows): passos 4 a 6 num só comando

Depois dos passos 1 a 3 na consola, na pasta do projecto (PowerShell):

```bash
powershell -ExecutionPolicy Bypass -File scripts\finish-prod.ps1
```

Verifica cada passo e pára com uma mensagem clara se faltar algo na consola
(ex.: a base de dados ou o plano Blaze). Pede só os segredos que ainda não existem.
Pode correr de novo sem problema. No fim, mostra como ficar administrador (passo 7).

## 4. Ligar a app ao projecto (um comando)

```bash
npm install -g firebase-tools
firebase login
```

Primeiro veja o que vai acontecer (não muda nada):

```bash
node scripts/setup-prod.js
```

Depois faça:

```bash
node scripts/setup-prod.js --apply
```

O script:
- cria (se ainda não existirem) a **app web** e a **app Android** `com.stayplus.app` no projecto;
- escreve `src/environments/environment.prod.ts` e `android/app/google-services.json` com as chaves de produção;
- guarda os ficheiros antigos (de teste) como `.bak`.

Não apaga nada no Firebase nem toca nos dados.
Base de dados na Europa? Junte `--db https://stayplus-afba1-default-rtdb.europe-west1.firebasedatabase.app`.

**Entrar com Google no Android:** a consola precisa da impressão digital SHA-1 da chave que assina o APK.

```bash
cd android && ./gradlew signingReport
```

No Windows: `gradlew.bat signingReport`.
Copie o SHA-1 (da variante `release` para a Play Store; `debug` para os APK de teste) para
**⚙ Definições do projecto → As suas apps → Stay+ Android → Adicionar impressão digital**.
Depois corra de novo `node scripts/setup-prod.js --apply` para trazer o `google-services.json` actualizado.

## 5. Segredos das funções

Cada comando pede o valor. Responda `none` aos que ainda não tem: essa função fica desligada.

```bash
firebase functions:secrets:set E2PAYMENTS_CLIENT_ID --project stayplus-afba1
```

Faça o mesmo para cada segredo:

| Segredo | Para quê |
|---|---|
| `E2PAYMENTS_CLIENT_ID`, `E2PAYMENTS_CLIENT_SECRET` | e2Payments (M-Pesa / e-Mola), em e2payments.explicador.co.mz → admin/credentials |
| `E2PAYMENTS_MPESA_WALLET`, `E2PAYMENTS_EMOLA_WALLET` | ID de cada carteira, sem `#` |
| `PAYSUITE_TOKEN`, `PAYSUITE_WEBHOOK_SECRET` | PaySuite (opcional, cartões) |
| `BASICPHONE_TOKEN` | SMS/USSD: uma palavra longa e secreta, a mesma nos endereços do fornecedor de SMS |
| `SMS_SEND_URL`, `SMS_SEND_KEY` | envio de SMS de resposta (opcional) |

Use **valores de produção**, não os de teste.

## 6. Publicar regras, funções e site

```bash
python3 scripts/build-rules.py
```

```bash
npx ng build --configuration production
```

```bash
firebase deploy --project stayplus-afba1 --only database,functions,hosting
```

A primeira publicação das funções demora alguns minutos e pode pedir para activar APIs: responda **sim**.
No fim, o site fica em **https://stayplus-afba1.web.app**; depois de ligar o domínio, em **https://stayinplus.com** (secção «Domínio stayinplus.com»).

## 7. Ficar administrador

1. Abra https://stayplus-afba1.web.app e crie a sua conta.
2. Consola → **Authentication → Utilizadores**: copie o seu **UID**.
3. **Realtime Database → Dados**: no topo, **+**, chave `roles`, dentro dela a chave = o seu UID, valor `"admin"`.
4. Saia e entre de novo: o menu mostra a área de administração em https://stayplus-afba1.web.app/admin.

## 8. Apps para as lojas

Com o `environment.prod.ts` e o `google-services.json` de produção:

```bash
npx ng build --configuration production
```

```bash
npx cap sync android
```

Depois, no Android Studio: **Build → Generate Signed Bundle** (AAB para a Play Store).
iPhone: no Mac, junte `GoogleService-Info.plist` (consola → app iOS) em `ios/App/App/` e siga o guia iOS.

## Depois do primeiro deploy: aprovar as entidades

Cada entidade nova fica **em análise** até um administrador a aprovar em **Admin → Governação**
(só as aprovadas aparecem e recebem reservas). Para desligar a aprovação, use o interruptor
«Aprovar entidades novas» no mesmo painel. Detalhes em `docs/STAYPLUS-SAAS.md` (Governação).

## Domínio stayinplus.com (o único endereço público)

O Stay+ corre só em **https://stayinplus.com**. Os endereços do Firebase
(`stayplus-afba1.web.app`, `stayplus-afba1.firebaseapp.com`) e `www.stayinplus.com` passam a
enviar para lá, mantendo a página pedida. As apps Android/iOS e os links que elas partilham
usam também `stayinplus.com`.

**Antes de tudo: o domínio tem de ser seu.** Compre-o (ou confirme que já o tem) num
registador de domínios; vai precisar de acesso à zona DNS.

1. Consola → **Hosting → Adicionar domínio personalizado** → `stayinplus.com`.
   O Firebase mostra um registo **TXT** (prova de que o domínio é seu) e depois registos **A**.
2. No registador, em DNS, crie exactamente esses registos. Apague outros registos **A/AAAA**
   antigos de `stayinplus.com` (de um site anterior), senão o certificado não é emitido.
3. Repita para `www.stayinplus.com` e escolha **Redireccionar para stayinplus.com**.
4. Espere até a consola mostrar **Ligado** (de minutos a 24 h) e `https://stayinplus.com` abrir o site
   com cadeado.
5. **Authentication → Definições → Domínios autorizados → Adicionar** `stayinplus.com`.
O redireccionamento **já está ligado e liga-se sozinho**: a app só envia os visitantes para
`stayinplus.com` depois de confirmar que esse domínio serve mesmo este site (lê
`https://stayinplus.com/stayplus-site.json`, um marcador que só este site publica).
Enquanto o domínio não estiver ligado (ou se pertencer a outra pessoa), nada muda e os endereços
do Firebase continuam a funcionar. Não é preciso publicar nada de novo quando o domínio ficar ligado.
Para desligar de vez: `REDIRECT_TO_SITE_DOMAIN = false` em `src/app/shared/brand.ts`.

O domínio fica escrito em dois sítios, com o mesmo valor: `SITE_DOMAIN` em
`src/app/shared/brand.ts` e em `functions/index.js`. A entrada com Google/Facebook continua a usar
as páginas do Firebase (`/__/auth/…`), que não são redireccionadas.

Os domínios próprios das entidades (Premium, ex.: `reservas.thamolelodge.co.mz`) continuam a
funcionar: mostram a app dessa entidade.

## 9. Verificar antes de abrir ao público

- [ ] Criar conta, entrar e sair (e-mail e Google).
- [ ] Criar uma entidade (ex.: Thamole Lodge) e uma oferta com quartos e camas.
- [ ] Reservar como convidado → entrar → voltar à oferta → reservar.
- [ ] Um pagamento real pequeno de M-Pesa (ex.: 10 MT) chega ao fim como "pago".
- [ ] Dentro do limite do plano grátis, os anúncios aparecem; com Premium, não.
- [ ] https://stayplus-afba1.web.app/admin abre para si e não abre para uma conta normal.

## Voltar ao projecto de teste

`ng serve` usa sempre o projecto de teste (`environment.ts`).
Para fazer um APK de teste com a produção desligada, recupere os ficheiros `.bak`:

```bash
cp src/environments/environment.prod.ts.bak src/environments/environment.prod.ts
```

```bash
cp android/app/google-services.json.bak android/app/google-services.json
```

Os comandos `firebase` sem `--project` usam o projecto de teste (`default`).
**Use sempre `--project stayplus-afba1` para mexer na produção.**

## Segurança

- Nunca envie `service-account-key.json` para o Git nem por e-mail ou chat.
- As chaves em `environment.prod.ts` e `google-services.json` são públicas por natureza (vão dentro da app).
  Quem protege os dados são as regras da base de dados (`database.rules.json`).
- Limite a chave do Google Maps aos domínios do site e ao pacote `com.stayplus.app` em
  Google Cloud → APIs e serviços → Credenciais.

## Entrar com Google e com o número de telefone

### 1. Activar os métodos (Firebase → Authentication → Sign-in method)
- **Email/Password**: activar.
- **Google**: activar (e-mail de suporte: o seu).
- **Phone** (telefone): activar. O Firebase cobra os SMS a partir de certo volume (plano Blaze); em
  **Settings → SMS region policy** pode permitir só Moçambique (MZ) e os países onde tem clientes,
  para evitar abusos.
- **Facebook** e **X (Twitter)**: ver as secções abaixo. Para esconder os botões: `SHOW_FACEBOOK_X_LOGIN = false` em `src/app/shared/brand.ts`.

### 2. Autorizar o site (Authentication → Settings → Authorized domains)
Adicionar `stayinplus.com` (e `www.stayinplus.com` se usar). Sem isto, "Continuar com Google" e o
telefone falham no site com `unauthorized-domain`.

### 3. Registar a app Android (Definições do projecto → As suas apps → com.stayplus.app → Adicionar impressão digital)
Sem estas impressões digitais, o Google na app falha com o código `10` e o telefone com `app-not-authorized`.
Adicione **as quatro**:

| De onde | SHA-1 / SHA-256 |
|---|---|
| Chave de envio (APK que distribuímos e AAB) | SHA-1 `D1:0D:A2:8F:33:9E:48:25:8B:5B:99:72:3B:5B:EE:A9:E5:BE:57:51` |
| | SHA-256 `96:61:0D:97:F8:67:2C:D8:53:CB:E4:CD:B9:88:D4:B2:1F:66:5A:3E:DB:2A:B6:C6:70:9D:84:B3:D0:97:A5:1D` |
| Google Play (depois do primeiro envio) | Play Console → Teste e lançamento → Integridade da app → **Assinatura de apps**: copiar o SHA-1 e o SHA-256 da "chave de assinatura da app" |

Depois: descarregar o novo `google-services.json` para `android/app/` e gerar de novo a app.
Para o telefone em Android, activar também a **Play Integrity API** no Google Cloud do projecto
(console.cloud.google.com → APIs → "Play Integrity API" → Activar).

### 4. Ficar administrador
1. Crie a sua conta na app ou no site (e-mail, Google ou telefone).
2. No PC, na pasta do projecto:
   ```
   node scripts/make-admin.js o-seu-email@exemplo.com            (só mostra)
   node scripts/make-admin.js o-seu-email@exemplo.com --apply    (aplica)
   ```
   Também aceita o telefone (`+258842203220`) ou o UID.
3. Saia e entre de novo. O painel de administração está em **https://stayinplus.com/admin** (só no site).

## Entrar com Facebook

1. **developers.facebook.com → My Apps → Create app** → caso de uso "Authenticate and request data
   from users with Facebook Login" → nome **Stay+**. (Ou use a app que já existe, ID `2847595832282420`,
   se for sua.)
2. **App settings → Basic**: copiar **App ID** e **App secret**. Preencher:
   - Privacy policy URL: `https://stayinplus.com/privacy`
   - Terms of service URL: `https://stayinplus.com/terms`
   - User data deletion: `https://stayinplus.com/privacy#delete`
   - Category: Travel; ícone 1024×1024; App domains: `stayinplus.com`
3. **Firebase → Authentication → Sign-in method → Facebook → Enable**: colar App ID e App secret.
   Copiar o **OAuth redirect URI** que aparece (`https://stayplus-afba1.firebaseapp.com/__/auth/handler`).
4. **Facebook → Facebook Login → Settings → Valid OAuth Redirect URIs**: colar esse endereço.
5. **App settings → Basic → Add platform → Android**:
   - Package name: `com.stayplus.app`
   - Class name: `com.stayplus.app.MainActivity`
   - Key hashes: `0Q2ijzOeSCWLW5lyO1vuqeW+V1E=` (chave de envio). Depois do primeiro envio ao Google Play,
     juntar também o da chave de assinatura do Play (o SHA-1 de "App signing" em base64).
6. **App settings → Advanced → Client token**: se a app for nova, pôr o App ID e o Client token em
   `android/app/src/main/res/values/strings.xml` (`facebook_app_id`, `fb_login_protocol_scheme` = `fb<App ID>`,
   `facebook_client_token`) e gerar de novo a app.
7. Pôr a app em **Live** (no topo da página). Em modo "Development" só entram os administradores e testadores da app.

## Entrar com X (Twitter)

1. **developer.x.com → Developer Portal** (plano Free chega) → **Projects & Apps → Create App** → nome **Stay+**.
2. **User authentication settings → Set up**:
   - App permissions: **Read**; ligar **Request email from users**
   - Type of App: **Web App, Automated App or Bot**
   - Callback URI: `https://stayplus-afba1.firebaseapp.com/__/auth/handler`
   - Website URL: `https://stayinplus.com`; Terms: `https://stayinplus.com/terms`; Privacy: `https://stayinplus.com/privacy`
3. **Keys and tokens → Consumer Keys (API Key and Secret)** → copiar os dois.
4. **Firebase → Authentication → Sign-in method → Twitter → Enable**: colar API key e API secret.

Nota: quem já tem conta com o mesmo e-mail criada por outro método recebe a mensagem
"Já existe uma conta com este e-mail…" e deve entrar com o método original.
