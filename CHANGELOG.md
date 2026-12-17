# Changelog — AstraSchool

Criado por **GiddyZero15 — Igor Lima Oliveira**, desenvolvedor solo.
Created by **GiddyZero15 — Igor Lima Oliveira**, solo developer.

Cada versão é um marco novo: versões anteriores nunca são sobrescritas.
Every release is a new milestone: previous versions are never overwritten.

- **Celular / Mobile:** AstraSchool Mobile (PWA) — versão indicada em cada seção.
- **PC / Desktop:** AstraSchool PC (local) / AstraSchool Desktop (local) — versão indicada em cada seção.

## v3.2.0 — 2026-12-17

**AstraSchool Mobile (PWA) — versão 3.2.0** · **AstraSchool PC (local) — versão 3.2.0**
**AstraSchool Mobile (PWA) — version 3.2.0** · **AstraSchool Desktop (local) — version 3.2.0**

### Português

Interface nova no celular, ligada às funções reais — nada de dado de exemplo.

- **Motor de temas:** seletor em "Temas e mais" (e na aba Mais do celular),
  preferência salva no aparelho. **AstraSchool original** continua o padrão,
  idêntico ao de antes; o tema **Meta** traz a interface nova mantendo as
  cores originais. A estrutura já aceita temas futuros.
- **Interface mobile nova (tema Meta):** navegação inferior flutuante
  (Início, Estudar, LIA, Progresso, Mais), topo com avatar, busca de verdade
  nos seus módulos e aulas, círculos das áreas com o progresso real de cada
  uma, chips de área na biblioteca e cartões arredondados. No PC o tema só
  arredonda — a estrutura de colunas não muda.
- **Conversar com a LIA:** chat de verdade, com a sua chave e a memória do
  Cérebro no contexto; a conversa fica neste aparelho.
- **Progresso e Mais:** sequência, aulas concluídas, XP, domínio dos
  conceitos, revisões vencidas e todas as ferramentas reunidas — nenhuma
  função foi cortada; Atlas e LIA seguem criando módulos do zero.

### English

New mobile interface, wired to the real features — no sample data.

- **Theme engine:** picker under "Temas e mais" (and the phone's More tab),
  preference saved on the device. **AstraSchool original** stays the default,
  identical to before; the **Meta** theme brings the new interface while
  keeping the original colors. The structure already accepts future themes.
- **New mobile interface (Meta theme):** floating bottom navigation (Home,
  Study, LIA, Progress, More), header with avatar, real search across your
  modules and lessons, area circles with each area's real progress, area
  chips in the library and rounded cards. On desktop the theme only rounds
  corners — the column layout is unchanged.
- **Chat with LIA:** a real chat, with your own key and the Brain's memory in
  context; the conversation stays on this device.
- **Progress and More:** streak, completed lessons, XP, concept mastery, due
  reviews and every tool gathered in one place — no feature was cut; Atlas
  and LIA still create modules from scratch.

## v3.1.0 — 2026-12-16

**AstraSchool Mobile (PWA) — versão 3.1.0** · **AstraSchool PC (local) — versão 3.1.0**
**AstraSchool Mobile (PWA) — version 3.1.0** · **AstraSchool Desktop (local) — version 3.1.0**

### Português

Motores gratuitos sob controle: enxergar a cota e gastar menos pedidos.

- **Medidor de cota** na tela "Chave e motor da LIA": contador oficial da conta
  no OpenRouter ("37 de 50 pedidos gratuitos hoje"), com barra, quanto resta e
  quando a cota volta. Se o OpenRouter não informar o contador, a tela mostra
  a estimativa deste aparelho, rotulada como estimativa.
- **Explicação honesta do limite** na mesma tela: 20 pedidos por minuto e 50
  por dia nos motores gratuitos para quem nunca comprou créditos; US$ 10 em
  créditos uma única vez (não é assinatura) sobe para 1.000 por dia. Sem
  promessa de "ilimitado" e sem empurrar compra.
- **Espera inteligente no limite por minuto:** em vez de erro seco, a LIA
  espera a fila andar (respeitando o `Retry-After`) e tenta uma vez, avisando
  na tela. Na cota diária acabada, não tenta de novo: explica quando volta e
  o que continua funcionando sem IA.
- **Menos gasto invisível:** a consolidação automática da memória da LIA caiu
  de até 6 para até 3 vezes por dia, juntando mais eventos antes de rodar, e
  pausa sozinha quando a cota está acabando — o pedido do aluno na tela tem
  prioridade. Pedido que falhou por cota não é refeito.
- **Cache local de respostas repetíveis:** mesma revisão ou mesma correção não
  gasta um segundo pedido; fica no aparelho, fora do backup e sem a chave.

### English

Free engines under control: see the quota and spend fewer requests.

- **Quota meter** on the "LIA key and engine" screen: the account's official
  OpenRouter counter ("37 of 50 free requests today"), with a bar, how many
  remain, and when the quota resets. If OpenRouter does not report the
  counter, the screen shows this device's estimate, labeled as an estimate.
- **Honest explanation of the limit** on the same screen: 20 requests per
  minute and 50 per day on free engines for accounts that never bought
  credits; a one-time US$ 10 credit purchase (not a subscription) raises it
  to 1,000 per day. No "unlimited" promises and no purchase pushing.
- **Smart wait on the per-minute limit:** instead of a dry error, LIA waits
  for the queue to move (honoring `Retry-After`) and retries once, with an
  on-screen notice. When the daily quota is gone, it does not retry: it
  explains when it resets and what keeps working without AI.
- **Less invisible spending:** LIA's automatic memory consolidation dropped
  from up to 6 to up to 3 times a day, gathering more events before running,
  and pauses by itself when the quota is running low — the student's
  on-screen request has priority. A request that failed on quota is not redone.
- **Local cache for repeatable answers:** the same review or the same
  correction does not spend a second request; it stays on the device, outside
  the backup and without the key.

## v3.0.0 — 2026-12-16

**AstraSchool Mobile (PWA) — versão 3.0.0** · **AstraSchool PC (local) — versão 3.0.0**
**AstraSchool Mobile (PWA) — version 3.0.0** · **AstraSchool Desktop (local) — version 3.0.0**

### Português

Primeira versão pública: plataforma de estudos com a tutora de IA LIA — módulos,
aulas, laboratório de código, revisão espaçada, agenda, finanças e planilha.
No celular, PWA independente com a chave própria de cada pessoa e dados no
aparelho; no PC, modo local com servidor na máquina do aluno.

### English

First public release: a study platform with AI tutor LIA — modules, lessons,
code laboratory, spaced review, agenda, finances, and spreadsheet. On mobile,
an independent PWA with each person's own key and data on the device; on
desktop, local mode with a server on the student's machine.
