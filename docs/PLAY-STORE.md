# Publicar o Stay+ na Google Play

App: **Stay+** · pacote `com.stayplus.app` · versão **1.5.0 (17)** · ficheiro para a loja: `StayPlus-1.5.0.aab`.

> A publicação é feita por si, na sua conta de programador Google Play: a conta, os pagamentos e
> as declarações legais ficam em seu nome. Este guia tem tudo o que a consola pede.

## 0. Antes de começar (uma vez)

1. **Conta de programador** em https://play.google.com/console (taxa única de 25 USD; verificação de identidade
   com documento; para uma empresa, escolha conta de **Organização** e tenha o número D-U-N-S).
2. **Contas pessoais novas** têm de fazer um **teste fechado com pelo menos 12 testadores durante 14 dias**
   antes de poderem publicar em Produção. Contas de organização não têm esta regra.
3. **E-mail de privacidade**: a política indica `privacidade@stayinplus.com`. Crie-o grátis em
   Cloudflare → stayinplus.com → **Email → Email Routing** → reencaminhar para o seu e-mail.

## 1. Chave de upload (já criada)

- `stayplus-upload.jks` + `keystore.properties` (palavra-passe) foram-lhe enviados. **Guarde-os num lugar
  seguro** (cofre de palavras-passe / disco externo). Nunca os ponha no GitHub (estão no `.gitignore`).
- Na primeira publicação aceite a **Assinatura de apps do Google Play** (Play App Signing): a Google guarda a
  chave final; se perder a chave de upload, pode pedir uma nova ao suporte.
- Impressões digitais da chave de upload (para o Firebase → Definições do projecto → App Android → Adicionar impressão digital):
  - SHA-1: `D1:0D:A2:8F:33:9E:48:25:8B:5B:99:72:3B:5B:EE:A9:E5:BE:57:51`
  - SHA-256: `96:61:0D:97:F8:67:2C:D8:53:CB:E4:CD:B9:88:D4:B2:1F:66:5A:3E:DB:2A:B6:C6:70:9D:84:B3:D0:97:A5:1D`
  - Depois do primeiro envio, junte também o SHA-1 da **chave de assinatura da app** (Play Console →
    Configuração → Integridade da app), senão o «Entrar com Google» falha nas instalações da loja.

## 2. Criar a app na consola

**Criar app** → Nome: `Stay+ — Reservas com refeições` · Idioma: Português (Portugal) · App · Grátis.

### Ficha da loja (Store listing)
- **Nome (30):** `Stay+ Reservas e Refeições`
- **Descrição curta (80):** `Reserve alojamento com refeições adaptadas à sua dieta: diabetes, sódio, glúten.`
- **Descrição completa:**

```
Stay+ é a forma mais simples de encontrar e reservar lodges, pousadas e casas de hóspedes em Moçambique — com a garantia de que a sua dieta está coberta.

PARA QUEM TEM UMA DOENÇA CRÓNICA
• Indique a sua dieta (diabetes, hipertensão/baixo sódio, sem glúten, renal, vegetariano, halal) e veja só os locais com pratos adequados.
• Antes de reservar, a app mostra se o local cobre a sua dieta e quantos pratos tem para si.
• O seu perfil de saúde fica só no seu telemóvel; à entidade só chega a dieta que escolher partilhar.

RESERVAR
• Perto de mim, filtro por cidade, quartos livres e eventos na zona.
• Escolha quartos e camas, datas, refeições e pague por M-Pesa, e-Mola, transferência ou no local.
• Converse com o alojamento e avalie a estadia.

PARA HOTÉIS, LODGES E SERVIÇOS
• Publique ofertas, quartos, camas e o menu com as indicações de dieta.
• Controle a ocupação e as reservas, receba pagamentos e relatórios.
• Entidades verificadas pela Stay+.
```
- **Ícone 512×512:** `resources/` (ou `src/assets/icons/icon-512.webp` convertido para PNG).
- **Imagem de destaque 1024×500** e **pelo menos 2 capturas de ecrã de telemóvel** (Descobrir, oferta com a caixa de dieta, reserva).
- **Categoria:** Viagens e local · **E-mail de contacto:** `privacidade@stayinplus.com` · **Site:** https://stayinplus.com
- **Política de privacidade:** https://stayinplus.com/privacy

### Conteúdo da app (App content)
| Pergunta | Resposta |
|---|---|
| Política de privacidade | https://stayinplus.com/privacy |
| Anúncios | **Não** contém anúncios de terceiros (os destaques são da própria Stay+). Se a consola considerar os destaques como anúncios, responda Sim. |
| Acesso à app | Partes exigem conta: dê uma conta de teste (e-mail + palavra-passe) com instruções «Descobrir funciona sem conta; reservar exige conta». |
| Classificação de conteúdo | Questionário: categoria «Utilitário/Viagens»; sem violência, sexo, drogas, jogo; utilizadores comunicam entre si (chat) → **Sim**; partilha localização → **Não** (só ordena localmente). |
| Público-alvo | **18+** |
| Apps de notícias / COVID / governo | Não |
| Funcionalidades financeiras | Não (pagamentos de reservas por terceiros) |
| Saúde | Declare **Apps de saúde → Nutrição / gestão de dieta** (não é dispositivo médico). |
| **Eliminação de conta** | URL: https://stayinplus.com/privacy#delete · na app: Menu → Perfil → «Apagar a minha conta». |

### Segurança dos dados (Data safety)
- Dados cifrados em trânsito: **Sim** · O utilizador pode pedir a eliminação: **Sim** · Vende dados: **Não**.

| Tipo de dados | Recolhido | Partilhado | Obrigatório? | Para quê |
|---|---|---|---|---|
| Nome, e-mail, ID de utilizador | Sim | Sim (com o alojamento reservado) | Obrigatório | Conta, funcionalidade da app |
| Telefone, morada | Sim | Sim (com o alojamento) | Opcional | Funcionalidade, comunicações |
| Informação de pagamento / histórico de compras | Sim | Sim (prestador de pagamento) | Opcional | Funcionalidade |
| Informação de saúde (necessidades de dieta) | Sim | Sim (com o alojamento, só se o utilizador escolher) | Opcional | Funcionalidade |
| Localização aproximada e precisa | **Não** (usada só no telemóvel, não sai do aparelho) | — | — | — |
| Fotografias | Sim | Não | Opcional | Funcionalidade |
| Mensagens na app | Sim | Sim (com a outra parte da conversa) | Opcional | Funcionalidade |
| Outras acções na app (reservas, avaliações) | Sim | Sim (com o alojamento) | Obrigatório | Funcionalidade |

## 3. Enviar a versão

1. **Testes → Teste fechado** (contas pessoais) ou **Produção** → **Criar versão**.
2. Envie `StayPlus-1.5.0.aab`. Notas da versão:
   `Primeira versão: reservas com refeições adaptadas à dieta, perto de mim, eventos, pagamentos M-Pesa/e-Mola, entidades verificadas.`
3. Países: Moçambique (e outros que queira). **Rever e lançar.** A revisão da Google demora de horas a 7 dias.

## 4. Próximas versões

Aumente `versionCode` / `versionName` em `android/app/build.gradle` (e no iOS), gere um novo `.aab`
assinado com a **mesma** chave de upload e crie uma nova versão na consola.
