# Stay+ 1.4.8-beta — guia para testadores

*Stay+ — um produto da PM - Digital Solutions.*

Obrigado por testar o Stay+! Esta é uma versão de teste: os dados podem ser apagados.

## Instalar (Android 5.1 ou mais recente)

1. Abra o ficheiro **StayPlus-1.4.8-beta.apk** no telemóvel (WhatsApp, e-mail ou Google Drive).
2. Se aparecer "Instalação bloqueada", toque em **Definições** e permita **instalar apps desta fonte**.
3. Toque em **Instalar**. Se o Play Protect avisar, escolha **Instalar mesmo assim** (a app ainda não está na Play Store).
4. Para uma versão nova: desinstale a anterior primeiro, se a instalação falhar.

## O que testar

**Como convidado (sem conta)**
- Abrir a app sem entrar: deve aparecer o cartão "Está a navegar como convidado" em Descobrir.
- Ver ofertas, preços e os guias grátis (Saúde, Autoridades, Serviços locais) sem conta.
- Tocar "Reservar" numa oferta: abre o Entrar com a mensagem "Depois voltamos à página onde estava". Depois de entrar (ou de tocar "Navegar como convidado") deve voltar à mesma oferta.

**Refeições e dieta (doenças crónicas)**
- Em "Perfil de saúde" indicar, por exemplo, diabetes e hipertensão.
- Em Descobrir tocar "A minha dieta": só ficam os sítios com pratos para diabéticos **e** baixo sódio; cada oferta diz "Dieta coberta · N pratos" ou "Dieta não coberta".
- Abrir uma oferta: a caixa "Refeições e a sua dieta" mostra os pratos por dieta.
- Reservar com refeições: depois de reservar abre o plano de refeições.
- Também em Descobrir: "Perto de mim", escolher a cidade, ver "quartos livres" e os eventos da zona.
- Numa oferta: "Denunciar esta oferta".

**Como cliente**
- Criar conta e escolher o tipo de conta (há 9: cliente, alojamento, eventos, empregador, serviços, saúde, escola, fé, instituição pública).
- As contas novas têm 90 dias de Premium grátis: em "Planos" deve aparecer "Premium grátis (teste de 90 dias) até …".
- Ver alojamentos, reservar (datas, hóspedes, número de quartos). Escolher datas cheias: a app deve dizer que já não há lugar.
- Pagar de outra forma (transferência, dinheiro à chegada, M-Pesa do anfitrião) e tocar "Já paguei".
- Escrever uma chave de licença em "Planos → Tem uma chave de licença?".
- Num telemóvel simples: enviar SMS "PRECOS" ou "RESERVAR 1001 05/01 2 2" para o número da Stay+ (quando estiver ligado).
- Plano grátis: Empregos, Eventos, Educação, Fé, Património e Realojamento mostram 🔒 e o botão "Desbloquear com Premium"; Saúde, Autoridades e Serviços Locais abrem sempre.
- Conversar com o fornecedor pelo WhatsApp (grátis) e no chat (abre se o cliente ou o alojamento for Premium).
- Avaliar o serviço depois da reserva.
- Ver os seus prémios em "Sorteios".
- Usar a app sem internet e voltar a ligar (as reservas devem sincronizar).
- Abrir "Planos": escolher Semanal, Mensal ou Anual e pagar com M-Pesa/e-Mola (confirmar com o PIN).
- Depois de 6 reservas no ano: comprar +3 reservas ou ver um anúncio de 15 s para ganhar +1.

**Como fornecedor (anfitrião)**
- Ao criar a entidade é preciso aceitar os termos; depois aparece "Em análise" até a Stay+ aprovar.
- Na oferta: "Editar o menu" e marcar em cada prato as dietas (diabéticos, baixo sódio, sem glúten, doença renal, vegetariano, halal). Ver os hóspedes com dieta das próximas reservas.
- Escolher o perfil Anfitrião e criar a sua entidade (nome, logotipo, tema).
- Publicar uma oferta com fotografia tirada no momento e localização automática, com número de quartos e camas e o tipo de quarto/cama.
- Tocar na oferta: ver a Ocupação das próximas 14 noites e confirmar pagamentos recebidos fora da app.
- Em "A minha entidade → Preços": indicar dinheiro à chegada, o seu número M-Pesa e a conta bancária.
- Em "A minha entidade": ligar/desligar serviços, mudar a moeda e os preços.
- Entidade grátis: Sorteios (os meus sorteios) e Relatórios mostram "Disponível no Premium".
- Com Premium: responder às mensagens dos clientes, fazer um sorteio e assinar um relatório.
- Com 3 ofertas publicadas, tentar a 4.ª: o aviso deve oferecer o pacote +3 ofertas.
- Premium: em "A minha entidade → Integrações", criar a chave de API e descarregar o CSV para o Primavera.

**Outros tipos de conta**
- Em "O meu perfil → Tipo de conta", mudar para (por exemplo) Unidade de saúde, Escola ou Organizador de eventos.
- No menu, abrir a entrada nova ("A minha unidade de saúde", "Os meus eventos"…), publicar, editar e apagar.
- Confirmar que a publicação aparece na página pública (Saúde, Eventos…).

## Como reportar um problema

Envie ao responsável do teste:
1. O que estava a fazer (passo a passo);
2. O que esperava e o que aconteceu;
3. Uma captura de ecrã;
4. Modelo do telemóvel e versão do Android.

Os pagamentos automáticos só funcionam quando o servidor estiver configurado; até lá use "pagar depois" ou as outras formas de pagamento.
