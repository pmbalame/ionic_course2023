# Modo offline e sincronização (Stay+)

Todos os pedidos à Firebase Realtime Database passam pelo `OfflineInterceptor`,
por isso os serviços e as páginas **não precisam de código especial**: continuam
a usar `HttpClient` como antes.

| Ficheiro | O que faz |
|---|---|
| `offline.interceptor.ts` | GET: pede ao servidor e guarda a resposta no dispositivo; sem rede (ou se o servidor demorar mais de 12 s) responde com a cópia guardada. POST/PUT/PATCH/DELETE: sem rede, guarda a alteração na fila e devolve à página a mesma resposta que o servidor daria. |
| `offline-data.service.ts` | A cache das respostas e a fila de alterações (IndexedDB). Mostra as alterações ainda não enviadas por cima dos dados guardados. |
| `sync.service.ts` | Envia a fila, pela ordem, quando a ligação volta, quando a app volta ao primeiro plano, quando o token é renovado e a cada 30 s. Usa sempre o token actual. |
| `network-status.service.ts` | Sabe se há ligação (o `navigator.onLine` e também se os pedidos chegam mesmo ao servidor). |
| `offline-indicator/` | A barra no fundo do ecrã: sem ligação, alterações por sincronizar, alterações recusadas (tentar de novo / descartar). |
| `rtdb-utils.ts` | IDs push gerados no dispositivo e aplicação de uma alteração a uma árvore JSON guardada. |

## Regras

- Um `POST` passa a `PUT` em `caminho/<id-push>` gerado no dispositivo: o registo
  criado offline já tem o id final e reenviá-lo nunca cria duplicados.
- Conflitos: ganha a última alteração enviada (regra da Realtime Database).
- O servidor recusa uma alteração (ex.: 403 Permission denied): fica marcada como
  recusada e o utilizador pode tentar de novo ou descartar. 401/429/5xx: tenta mais tarde.
- Cada alteração pertence ao utilizador que a fez e só é enviada com a sessão dele.
- Ao sair (logout) a cache é apagada; as alterações por enviar ficam no dispositivo
  e são enviadas quando o mesmo utilizador voltar a entrar.
- Sem rede, a renovação do token falha mas o utilizador **não** é desligado:
  a renovação é repetida quando a ligação voltar.

## Precisam sempre de ligação
Login/registo, pagamentos (PaySuite), envio de fotografias (Cloud Function) e
dados de outros serviços (meteorologia, câmbio, mapas). A app avisa o utilizador.

## Para excluir um pedido do modo offline
```ts
import { HttpContext } from '@angular/common/http';
import { OFFLINE_BYPASS } from '../shared/offline/offline.interceptor';
this.http.get(url, { context: new HttpContext().set(OFFLINE_BYPASS, true) });
```
