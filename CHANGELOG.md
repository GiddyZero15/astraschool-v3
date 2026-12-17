# Changelog — AstraSchool

Criado por **GiddyZero15 — Igor Lima Oliveira**, desenvolvedor solo.
Created by **GiddyZero15 — Igor Lima Oliveira**, solo developer.

Cada versão é um marco novo: versões anteriores nunca são sobrescritas.
Every release is a new milestone: previous versions are never overwritten.

- **Celular / Mobile:** AstraSchool Mobile (PWA) — versão indicada em cada seção.
- **PC / Desktop:** AstraSchool PC (local) / AstraSchool Desktop (local) — versão indicada em cada seção.

## v3.5.1 — 2026-12-17

**AstraSchool Mobile (PWA) — versão 3.5.1** · **AstraSchool PC (local) — versão 3.5.1**
**AstraSchool Mobile (PWA) — version 3.5.1** · **AstraSchool Desktop (local) — version 3.5.1**

### Português

Correção: sair da página não para mais a IA — celular e PC.

- **O problema:** parte do app já trabalhava em segundo plano (aulas,
  módulos, laboratório, leitura de links, prática, projeto final, Cérebro):
  trocar de aba não interrompia nada. Mas seis fluxos chamavam a IA direto
  na tela, com o resultado só no estado da página — ao sair no meio, a
  resposta se perdia ou a tela voltava fingindo que nada estava
  acontecendo, e clicar de novo gastava cota em dobro.
- **A correção, na mesma estrutura que já existia:** o **chat da LIA**, o
  **GDZ** (criar, editar por conversa e recriar), o **Atlas**, o
  **Construtor de projeto**, o **plano adaptativo** e o **pedido à LIA na
  planilha** (carteira e finanças, cada uma na sua chave) agora rodam como
  trabalho em segundo plano. O resultado é guardado dentro do próprio
  trabalho, fora da tela — a resposta entra na conversa, a criação entra
  na biblioteca, o módulo e o projeto entram nas suas listas, o plano é
  entregue e as células são aplicadas na grade guardada — mesmo com a
  página fechada na hora em que a IA termina. Ao voltar, a tela mostra o
  andamento (etapa, digitando, pensando), o resultado pronto ou o erro,
  com a mesma mensagem de antes.
- **Sem duplicar:** clicar de novo enquanto a IA trabalha não dispara
  outra chamada nem gasta cota em dobro. O **cancelar geração do GDZ**
  continua existindo e funciona também para quem saiu e voltou no meio.
  Editar a planilha ou a biblioteca do GDZ enquanto a IA trabalha não é
  apagado pelo resultado: ele é aplicado sobre o que está guardado na hora
  em que termina, e o desfazer da planilha continua cobrindo o que a LIA
  escreveu.
- **Honestidade:** o trabalho em segundo plano vive enquanto o app está
  aberto. Fechar o app ou recarregar a página no meio ainda interrompe o
  pedido em andamento — o que já estava guardado continua guardado, mas a
  chamada não sobrevive ao fechamento. Se uma criação do GDZ não couber no
  armazenamento do aparelho, ela continua na tela com o aviso de exportar o
  `.zip`, como antes.
- Nada foi cortado: os fluxos que já trabalhavam em segundo plano
  continuam como estavam, e tudo da v3.5.0 segue no lugar.

### English

Fix: leaving the page no longer stops the AI — phone and PC.

- **The problem:** part of the app already worked in the background
  (lessons, modules, lab, link reading, practice, final project, Brain):
  switching tabs interrupted nothing. But six flows called the AI directly
  on screen, with the result only in page state — leaving midway lost the
  reply or the screen came back pretending nothing was happening, and
  clicking again spent quota twice.
- **The fix, in the same structure that already existed:** the **LIA
  chat**, **GDZ** (create, edit by conversation and recreate), **Atlas**,
  the **Project Builder**, the **adaptive plan** and **asking LIA inside
  the spreadsheet** (portfolio and finances, each under its own key) now
  run as background jobs. The result is saved inside the job itself,
  outside the screen — the reply joins the conversation, the creation
  joins the library, the module and the project join their lists, the plan
  is delivered and the cells are applied to the saved grid — even if the
  page is closed the moment the AI finishes. When you come back, the
  screen shows the progress (stage, typing, thinking), the finished result
  or the error, with the same message as before.
- **No duplicates:** clicking again while the AI is working does not fire
  another call or spend quota twice. GDZ's **cancel generation** still
  exists and works even if you left and came back midway. Editing the
  spreadsheet or the GDZ library while the AI works is not wiped by the
  result: it is applied over whatever is saved when it finishes, and
  spreadsheet undo still covers what LIA wrote.
- **Honesty:** background work lives while the app is open. Closing the
  app or reloading the page midway still interrupts the in-flight request
  — whatever was already saved stays saved, but the call does not survive
  closing. If a GDZ creation does not fit in the device's storage, it
  stays on screen with the warning to export the `.zip`, as before.
- Nothing was cut: the flows that already worked in the background remain
  as they were, and everything from v3.5.0 is still in place.

## v3.5.0 — 2026-12-17

**AstraSchool Mobile (PWA) — versão 3.5.0** · **AstraSchool PC (local) — versão 3.5.0**
**AstraSchool Mobile (PWA) — version 3.5.0** · **AstraSchool Desktop (local) — version 3.5.0**

### Português

Temas estruturais, capas novas, placa do criador, GDZ corrigido e
legibilidade — celular e PC juntos.

- **Temas estruturais de verdade**, sempre nas cores originais — não é só
  cor nem canto arredondado: **Social** vira feed com doca flutuante,
  **Material** vira grade com trilho estreito de 116px, **Fluent** vira
  lista acrílica segmentada, **Terminal** vira janela com menu horizontal
  (e abas no topo no celular) e **Criador** vira pôster com grade
  desencontrada. O tema **Original** continua idêntico ao de antes.
- **Capas das 9 áreas refeitas:** arte em SVG desenhada no próprio app,
  refeita com mais qualidade para as nove áreas, sem imagem externa e sem
  marca de terceiro.
- **Área do criador refeita como placa do criador:** trilhos de listras
  azuis com fio neon roxo, fundo azul-marinho fixo (não muda com o tema) e
  placa de assinatura de **GiddyZero15 — Igor Lima Oliveira**,
  desenvolvedor solo.
- **GDZ — gerador vivo, só na área do criador** (listras azuis e neon roxo):
  peça uma ferramenta, um bloco ou um plugin e ele **cria, recria e apaga**
  dentro de uma caixa isolada — abas dentro de abas, prévia viva, arquivos
  com código legível, edição por conversa, duplicar, exportar em `.zip` e
  importar de volta. Cada criação fica guardada no aparelho, no cofre e no
  backup (sem a chave, como sempre).
- **Motor novo, criado do zero** para gerar ferramenta viva — não é o motor
  do Atlas/LIA reciclado: schema próprio, sandbox própria e ciclo
  **criar → validar → corrigir → recriar**. Reaproveita só a
  infraestrutura provada: a chave da própria pessoa, a fila de motores com
  catálogo vivo e troca automática, o cofre de dados e a cota. O **custo é
  honesto e avisado antes**: cada geração leva de **1 a 3 rodadas** (a
  rodada de conserto conta), a tela avisa quando a fila **troca de motor**
  no meio do caminho, e a confirmação continua em dois passos.
- **Sandbox de verdade:** a criação roda em `iframe` isolado
  (`allow-scripts`, nunca `allow-same-origin`) com CSP fechada — sem acesso
  à chave, aos dados do aluno nem à rede, a menos que a pessoa permita a
  rede explicitamente **naquela criação** — a permissão é por criação,
  não uma chave geral ligada para sempre. Avisos de segurança aparecem quando
  o código gerado tenta rede, armazenamento ou `eval`.
- **Exemplos que ele já encara:** "cria quase um VS Code" vira um editor de
  código funcional dentro da caixa (inclusive um modelo inicial pronto, sem
  gastar cota); "cria um plugin" vira o projeto completo — por exemplo uma
  extensão de VS Code com `package.json`, código e README de instalação —
  exportável em `.zip` para instalar fora e importável de volta pelo
  próprio GDZ, **preservando a identidade** da criação na ida e na volta.
  **Plugin nunca executa na prévia**: a prévia é só para ferramenta e
  bloco; plugin é projeto, para exportar e instalar fora da caixa. Criação
  em branco e edição manual do arquivo de entrada também estão lá, sem
  gastar pedido.
- **Honestidade:** o GDZ **não** cria o VS Code da Microsoft, **não**
  instala programa no sistema e **não** roda código fora da caixa. Cada
  geração gasta pedido da cota da pessoa (tentativa de conserto também
  conta) e a qualidade depende do modelo que a chave dela alcança;
  ferramenta grande sai em etapas, editando por conversa.
- **Erros e legibilidade corrigidos:** o botão primário que sumia no
  celular foi corrigido; a análise do mercado saiu de **1,14:1 para
  10,41:1** de contraste; gradientes e acentos ficaram em **4,5:1 ou
  mais**; o **foco de teclado** ficou visível; e **dezenas de contrastes**
  foram corrigidos nas telas e nos temas.
- **Honestidade desta versão:** ainda **não houve conferência por captura
  visual** das telas novas, e a **geração do GDZ ainda não foi testada com
  uma chave real** — o ciclo está coberto por testes, mas a primeira
  geração de verdade é com a chave de quem usar.
- Nada foi cortado: Atlas e LIA seguem criando módulos do zero, layouts e
  camadas intactos, o Cérebro e a fila de motores que se autorrecria em
  outro motor continuam como estavam, e tudo da v3.4.0 segue no lugar.

### English

Structural themes, new cover art, the creator plate, GDZ fixed and
readability — phone and PC together.

- **Truly structural themes**, always in the original colors — not just
  color or rounded corners: **Social** becomes a feed with a floating
  dock, **Material** becomes a grid with a narrow 116px rail, **Fluent**
  becomes a segmented acrylic list, **Terminal** becomes a window with a
  horizontal menu (and top tabs on the phone) and **Creator** becomes a
  poster with an offset grid. The **Original** theme remains identical to
  before.
- **Cover art for all 9 areas redone:** SVG art drawn inside the app
  itself, redone with higher quality for all nine areas, with no external
  image and no third-party brand.
- **Creator area rebuilt as a creator plate:** blue-striped rails with a
  purple neon thread, a fixed navy background (it does not change with the
  theme) and a signature plate for **GiddyZero15 — Igor Lima Oliveira**,
  solo developer.
- **GDZ — a living generator, only in the creator area** (blue stripes and
  purple neon): ask for a tool, a block or a plugin and it **creates,
  recreates and deletes** inside an isolated box — tabs within tabs, a live
  preview, readable code files, editing by conversation, duplicate, export
  as `.zip` and import back. Each creation is kept on the device, in the
  vault and in the backup (without the key, as always).
- **A new engine, built from scratch** to generate living tools — not the
  Atlas/LIA engine recycled: its own schema, its own sandbox and a
  **create → validate → fix → recreate** cycle. It reuses only
  the proven infrastructure: the person's own key, the live-catalog engine
  queue with automatic switching, the data vault and the quota. The
  **cost is honest and shown up front**: each generation takes **1 to 3
  rounds** (the repair round counts), the screen warns when the queue
  **switches engines** along the way, and confirmation remains two-step.
- **A real sandbox:** the creation runs in an isolated `iframe`
  (`allow-scripts`, never `allow-same-origin`) under a closed CSP — no
  access to the key, the student's data or the network, unless the person
  explicitly allows the network **for that creation** — permission is per
  creation, not a general switch left on forever. Security warnings show
  when generated code tries network, storage or `eval`.
- **Examples it already takes on:** "create almost a VS Code" becomes a
  working code editor inside the box (including a ready starter template
  that spends no quota); "create a plugin" becomes the complete project —
  for example a VS Code extension with `package.json`, code and an install
  README — exportable as a `.zip` to install outside and importable back
  into GDZ itself, **preserving the creation's identity** on the round
  trip. **A plugin never runs in the preview**: the preview is only for
  tools and blocks; a plugin is a project, to export and install outside
  the box. Blank creation and manual editing of the entry file are there
  too, spending no requests.
- **Honesty:** GDZ does **not** create Microsoft's VS Code, does **not**
  install programs on your system and does **not** run code outside the
  box. Each generation spends a request from the person's quota (repair
  attempts count too) and quality depends on the model their key reaches;
  a large tool comes out in steps, edited by conversation.
- **Bugs and readability fixed:** the primary button that vanished on the
  phone was fixed; market analysis went from **1.14:1 to 10.41:1**
  contrast; gradients and accents are now at **4.5:1 or more**;
  **keyboard focus** is visible; and **dozens of contrast issues** were
  fixed across screens and themes.
- **Honesty for this version:** the new screens have **not yet been
  checked with visual screenshots**, and **GDZ generation has not yet been
  tested with a real key** — the cycle is covered by tests, but the first
  real generation happens with the key of whoever uses it.
- Nothing was cut: Atlas and LIA still create modules from scratch, layouts
  and layers intact, the Brain and the engine queue that recreates itself
  on another engine remain as they were, and everything from v3.4.0 is
  still in place.

## v3.4.0 — 2026-12-17

**AstraSchool Mobile (PWA) — versão 3.4.0** · **AstraSchool PC (local) — versão 3.4.0**
**AstraSchool Mobile (PWA) — version 3.4.0** · **AstraSchool Desktop (local) — version 3.4.0**

### Português

Mais temas, mais áreas e a área do criador — celular e PC juntos.

- **Seis temas que mudam o layout inteiro** (não só a cor), com seletor salvo
  no aparelho: **Original** (padrão, idêntico), **Social** (inspirado em
  Meta), **Material** (inspirado em Google: superfícies suaves, elevação,
  botões grandes, barra inferior cheia), **Fluent** (inspirado em Windows:
  acrílico translúcido, cantos moderados, grade alinhada), **Terminal**
  (inspirado em Linux: denso, mono, cantos retos, verde sobre preto) e
  **Criador** (listras azuis e neon roxo brilhante nas laterais, sobre o
  fundo escuro do AstraSchool). Rótulos descritivos "inspirado em", sem
  marca ou logo de terceiro.
- **Seis áreas novas separadas e integráveis**, pelo mesmo mecanismo das
  anteriores, com capa própria desenhada no app, trilhas e projetos
  práticos: **Marketing** (anti-promessa-falsa e antiplágio),
  **Conhecimentos Gerais** (fato separado de opinião, com fontes),
  **Economia** e **Educação Financeira** (educação, não recomendação de
  investimento; sem promessa de ganho), **Administração** e
  **Linguagens (idiomas)**. O cérebro e a consolidação reconhecem as áreas
  novas; curso antigo continua onde estava.
- **Perfil explícito do aluno no Cérebro da LIA:** objetivo, tempo por dia,
  jeito de aprender e prazo — visível e corrigível na tela do Cérebro, usado
  em toda aula e conversa, sem gastar pedido. É memória declarada; quem
  raciocina continua sendo o motor externo.
- **Primeira abertura guiada** para quem recebe o link: chave própria,
  instalar no celular e primeiro módulo — dá para pular e quem já usa não é
  travado.
- **Lembrete de backup:** quando já há estudo guardado e faz tempo da última
  exportação, o app avisa (e mostra a data do último backup em "Seus
  dados"), sem gastar cota.
- **Aba do criador, com listras azuis:** versão, criador **GiddyZero15 —
  Igor Lima Oliveira**, desenvolvedor solo, o que mudou na versão (PT/EN) e
  links do projeto (repositório, instalação, app e releases).
- **Modo Criador — explorar tudo / potencial máximo, com honestidade:** usa
  o motor gratuito mais forte que a chave da própria pessoa alcança, o
  contexto mais completo do Cérebro e respostas mais profundas. **Não fura
  cota nem desbloqueia modelo pago sem crédito** — o limite continua sendo a
  chave e a cota da pessoa, e cada exploração gasta pedido como uma
  conversa.
- **Legibilidade refeita (WCAG AA):** a tela do módulo do Atlas foi refeita
  — textos que mediam ~2,4:1 de contraste agora passam de 7:1 — e o
  Laboratório foi harmonizado (sem verde-azulado brigando, seletor de
  linguagem sem corte, saída sem altura gigante vazia). Foco visível,
  alvos de toque de 44px e fonte legível em todas as telas e temas.
- Nada foi cortado: Atlas e LIA seguem criando módulos do zero, layouts e
  camadas intactos, leitor de pasta/.zip continua ignorando segredos sem ler
  nem enviar, e o tema original continua o padrão.

### English

More themes, more areas and the creator area — phone and PC together.

- **Six themes that change the whole layout** (not just color), with the
  choice saved on the device: **Original** (default, identical), **Social**
  (Meta-inspired), **Material** (Google-inspired: soft surfaces, elevation,
  large buttons, full bottom bar), **Fluent** (Windows-inspired:
  translucent acrylic, moderate corners, aligned grid), **Terminal**
  (Linux-inspired: dense, mono, square corners, green on black) and
  **Creator** (blue stripes and bright purple neon on the sides, over
  AstraSchool's dark background). Descriptive "inspired by" labels, no
  third-party brand or logo.
- **Six new separate, integrable areas**, through the same mechanism as the
  existing ones, each with its own cover drawn in the app, tracks and
  practical projects: **Marketing** (no false promises, no plagiarism),
  **General Knowledge** (fact separated from opinion, with sources),
  **Economics** and **Financial Education** (education, not investment
  advice; no promised gains), **Business Administration** and
  **Languages**. The Brain and its consolidation recognize the new areas;
  old courses stay where they were.
- **Explicit student profile in LIA's Brain:** goal, minutes per day,
  learning style and deadline — visible and correctable on the Brain screen,
  used in every lesson and conversation, spending no requests. It is
  declared memory; reasoning still comes from the external engine.
- **Guided first opening** for people receiving the link: own key, install
  on the phone and first module — skippable, and existing users are never
  blocked.
- **Backup reminder:** when study data exists and the last export was a
  while ago, the app warns (and shows the last backup date in "Your data"),
  spending no quota.
- **Creator tab, with blue stripes:** version, creator **GiddyZero15 —
  Igor Lima Oliveira**, solo developer, what changed in the version
  (PT/EN) and project links (repository, install guide, app and releases).
- **Creator Mode — explore everything / maximum potential, honestly:** it
  uses the strongest free engine the person's own key can reach, the fullest
  Brain context and deeper answers. **It does not bypass quota or unlock
  paid models without credit** — the limit remains the person's key and
  quota, and each exploration spends a request like any conversation.
- **Readability redone (WCAG AA):** the Atlas module screen was rebuilt
  — text that measured ~2.4:1 contrast now exceeds 7:1 — and the Lab was
  harmonized (no clashing teal, language picker no longer clipped, output
  without giant empty height). Visible focus, 44px touch targets and
  readable type across every screen and theme.
- Nothing was cut: Atlas and LIA still create modules from scratch, layouts
  and layers intact, the folder/.zip reader still ignores secrets without
  reading or sending them, and the original theme remains the default.

## v3.3.0 — 2026-12-17

**AstraSchool Mobile (PWA) — versão 3.3.0** · **AstraSchool PC (local) — versão 3.3.0**
**AstraSchool Mobile (PWA) — version 3.3.0** · **AstraSchool Desktop (local) — version 3.3.0**

### Português

Celular e PC juntos: capas nas áreas, camada nova de verdade, leitor de
pasta/.zip e harmonia de cores.

- **Capas ilustradas das áreas:** Engenharia de Software, Fortnite · UEFN e
  Investimentos ganham capa própria desenhada no app (SVG nas cores
  originais, sem imagem externa e sem marca de terceiro). No celular, uma
  prateleira que desliza de lado com o progresso real de cada área; no PC, a
  faixa ilustrada abre cada área e a prateleira aparece no tema Meta. Tocar
  numa área abre aquela área.
- **Fim das partes gigantes em cinza:** a grade de PC (trilhos + coluna
  central) vazava para o celular e superfícies vazias herdavam cinza
  chapado. Agora a camada mobile ocupa a tela inteira, as superfícies usam
  o gradiente da identidade e nada da interface antiga de PC aparece no
  celular — nem no PC.
- **Navegação fluida:** barra flutuante com indicador deslizante, deslizar
  para o lado troca de aba (sem brigar com a rolagem nem com prateleiras),
  botão **Voltar** flutuante e previsível, alvos de toque de 44px e
  safe-area — padrão de uso inspirado em Meta Quest e iPhone, sem copiar
  marca. No PC, o tema Meta vira doca lateral flutuante com busca em pílula,
  mantendo as colunas úteis.
- **Atlas fácil de achar:** o menu diz **“Atlas — construir módulo”** no PC e
  no celular, com ação em destaque na tela de hoje.
- **Leitor de pasta/.zip:** em “Meu código”, o aluno entrega a pasta inteira
  ou um `.zip`; a leitura é só no aparelho, com árvore de arquivos, prévia
  do gasto (1 pedido) antes de analisar, e segredos (`.env`),
  `node_modules` e binários ignorados sem serem lidos nem enviados. Depois
  da explicação por partes, um **roteiro guiado para refazer o projeto**,
  sem gastar pedido extra.
- **Harmonia de cores:** o diagnóstico (“Suas competências”), as seleções e
  o **Construtor de Projeto** deixaram de brigar com a identidade —
  gradiente único, seleção clara sem gritar e camadas com profundidade
  coerente, no celular e no PC.
- Nada foi cortado: Atlas e LIA seguem criando módulos do zero, layouts e
  camadas intactos, e o tema original continua o padrão.

### English

Phone and PC together: area covers, a real new layer, a folder/.zip reader
and color harmony.

- **Illustrated area covers:** Software Engineering, Fortnite · UEFN and
  Investments each get their own cover drawn inside the app (SVG in the
  original colors, no external image and no third-party brand). On the
  phone, a sideways-scrolling shelf with each area's real progress; on PC,
  an illustrated banner opens each area and the shelf shows in the Meta
  theme. Tapping an area opens that area.
- **No more giant gray areas:** the PC grid (rails + center column) leaked
  onto the phone and empty surfaces inherited flat gray. The mobile layer
  now fills the screen, surfaces use the identity gradient, and nothing
  from the old PC interface shows on the phone — or on PC.
- **Fluid navigation:** floating bar with a sliding indicator, swipe
  sideways to switch tabs (without fighting scrolling or shelves), a
  predictable floating **Back** button, 44px touch targets and safe-area —
  a usage pattern inspired by Meta Quest and iPhone, without copying any
  brand. On PC, the Meta theme becomes a floating side dock with pill
  search, keeping the useful columns.
- **Atlas easy to find:** the menu says **“Atlas — build a module”** on PC
  and phone, with a highlighted action on the Today screen.
- **Folder/.zip reader:** in “My code”, the student hands over a whole
  folder or a `.zip`; reading happens only on the device, with a file tree,
  a preview of the cost (1 request) before analyzing, and secrets (`.env`),
  `node_modules` and binaries skipped without being read or sent. After the
  part-by-part explanation, a **guided roadmap to remake the project**, with
  no extra request spent.
- **Color harmony:** the diagnostic (“Your skills”), selections and the
  **Project Builder** no longer fight the identity — one gradient, clear
  selection without shouting and coherent layered depth, on phone and PC.
- Nothing was cut: Atlas and LIA still create modules from scratch, layouts
  and layers remain intact, and the original theme stays the default.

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
