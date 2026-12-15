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
