# ASTRASCHOOL V3 — guia para o Claude Code

Plataforma de estudo de engenharia de software com a **LIA** (IA que diagnostica o aluno,
projeta o curso, escreve cada aula, corrige exercícios). Roda **local, na máquina do
aluno** — não é app de nuvem. Equipe Zeros / GMTT.

**O código, os comentários e a interface são todos em português.** Escreva assim também.

## Comandos

```bash
pnpm dev      # servidor de desenvolvimento (tsx watch server/_core/index.ts)
pnpm dev:teste  # o mesmo na porta 3040, com dados em dados-de-teste/ — use este para testar
pnpm check    # tsc --noEmit
pnpm test     # vitest run
pnpm build    # vite build + esbuild do servidor para dist/
pnpm format   # prettier
```

Rodar um teste só: `pnpm vitest run client/src/lib/planilha.test.ts`

O usuário final abre por `ABRIR-ASTRASCHOOL.bat` (dois cliques). O `.bat` fixa
`PORT=3020`, baixa Node portátil para `runtime/` se a máquina não tiver, e não instala
nada fora da pasta.

## Arquitetura

React 19 + Vite (cliente) · Express + tRPC (servidor) · Drizzle/MySQL **opcional**.

- **Entrada do servidor: `server/_core/index.ts`.** É onde os proxies são registrados e
  onde a porta é escolhida (`PORT` ou 3000, varrendo +20 até achar livre) e gravada em
  `.astraschool-port` para o `.bat` achar o servidor certo.
- **`server/index.ts` é código morto** — sobra do template, sobe outro Express na 3000 e
  nada o importa. Não edite achando que é a entrada.
- **`_core/` (em `server/`, `client/src/`, `shared/`) é código de template.** Mexa só com
  motivo; a lógica do produto mora fora dele.
- **Rotas REST são `register*(app)`**, cada uma num arquivo do `server/`:
  `liaProxy` (IA), `atlasEngine`, `workspace`, `readerProxy`, `marketProxy`.
  `server/routers.ts` (tRPC) só tem `system` e `auth` — o resto do app não passa por lá.
- **Cliente sem router.** `App.tsx` troca de tela por estado (`type View`), apesar de
  `wouter` estar nas dependências. Aliases: `@` → `client/src`, `@shared` → `shared`.
- **Áreas de estudo** (`client/src/lib/areas.ts`): Engenharia, UEFN e Investimentos. Cada
  curso guarda `area`; curso antigo sem o campo é de engenharia. A área define quem a LIA é
  nos prompts, a linguagem padrão (UEFN = Verse), as regras e as trilhas. Investimentos tem
  duas abas: módulos e o ALB5 (mercado e carteira).
- **Dados do aluno: a tela lê do navegador, a cópia que vale fica em `dados/`.** As telas
  usam localStorage como sempre; o **cofre** espelha cada chave `astraschool.*` e `atlas-v2-*`
  em `dados/aluno/<chave>.json` e, na abertura, fica com o mais novo por chave. Navegador
  limpo ou outra porta: tudo volta do disco. O **Cérebro da LIA** tem arquivo próprio
  (`dados/cerebro.json`) e fica fora do cofre. Sem `DATABASE_URL` o app funciona inteiro;
  só chamadas à IA e a cotações saem da máquina. `dados/` está no `.gitignore`.
- **Tela inicial é "Hoje"**, não a biblioteca: a sessão do dia em três passos (revisão
  espaçada, a próxima aula não dominada, conceitos fracos do Cérebro).
- **Chaves da IA só no servidor.** `OPENROUTER_API_KEY` e `_2` em `.env.local`; o navegador
  nunca as recebe, e o proxy é que fala com o OpenRouter.
- **Servidor só em 127.0.0.1, API só para a própria tela.** `server/localGuard.ts` recusa
  Host de fora (DNS rebinding), Origin de outra página e corpo que não seja JSON. Sem isso,
  qualquer site aberto no navegador gravava e executava código pelas rotas do laboratório.

## As peças que carregam o peso

| Arquivo | O que é |
|---|---|
| `client/src/lib/planilha.ts` | Motor de planilha do zero, sem dependência: tokenizer, parser recursivo descendente com precedência, detecção de ciclo (`#CICLO`), 10 funções. A tela (`Planilha.tsx`) é separada de propósito. |
| `client/src/lib/courseBuilder.ts` | A LIA projeta o curso e depois escreve aula por aula, salvando conforme termina. Aula que falha é marcada e refeita sozinha, sem derrubar o módulo. A aula traz `quiz` e `exercises` com `kind` e `starterCode`. |
| `client/src/lib/pratica.ts` + `components/PraticaDaAula.tsx` | A prática dentro da aula: quiz corrigido na hora (a primeira resposta vale) e exercício corrigido pela LIA com nota. Fica em `astraschool.pratica`, separado do curso. XP só pela melhora da melhor nota. |
| `client/src/lib/cerebro.ts` + `cerebroLia.ts` | **Cérebro da LIA.** Lembranças sobre o aluno (com peso que sobe quando confirmada e cai com o tempo), mapa de conceitos com domínio e revisão espaçada, e eventos (erro no teste, correção, pergunta). `consolidarCerebro` faz a LIA reler os eventos e reescrever as lembranças — roda sozinha com 6+ eventos, 20 min de intervalo e no máximo 6 por dia. A memória entra nos prompts por `learnerContext({ area, assunto })`. Tela: `components/Cerebro.tsx`. |
| `client/src/lib/cofre.ts` + `server/cofreStore.ts` | **O cofre.** Gancho em `Storage.prototype` (instalado só por `main.tsx`, antes de importar o `App`): todo `setItem` de chave do app marca a chave e a manda para `PUT /api/cofre/item`. Quando o localStorage estoura (~5 MB; todos os cursos moram numa chave só), o valor fica na memória e vai para o disco do mesmo jeito. O servidor recusa versão mais velha (409), guarda o estado do começo do dia em `dados/backup/AAAA-MM-DD/` e faz cópia de emergência quando um valor encolhe mais de 40% de uma vez. Chave nova de dado do aluno: use o prefixo `astraschool.` e ela já está coberta. Tela: `SeusDados.tsx` (em Meu perfil). |
| `client/src/lib/pratica.ts` (`dominioDaAula`) + `revisao.ts` + `sessaoDeHoje.ts` | **O método.** Aula **dominada** = 80% do teste + metade dos exercícios com nota 70+ (metade porque cada correção gasta cota); "concluí" sozinho é só "lida". `revisao.ts` agenda os cartões das aulas ESTUDADAS em caixas de Leitner (1, 3, 7, 16, 35, 90 dias), sem LIA. `sessaoDeHoje.ts` monta a tela Hoje, determinística. Na aula, cada conceito traz `check` ("pare e responda") e o exemplo traz `predict`: campos opcionais, aula antiga abre sem eles. |
| `shared/codigoArquivos.ts` + `server/codigoFontes.ts` + `client/src/lib/meuCodigo*.ts` | **Meu código.** O aluno manda arquivos/pasta pelo navegador, o caminho da pasta do VS Code (o servidor lê do disco; erros abrem no VS Code na linha) ou um repositório público do GitHub (`GITHUB_TOKEN` opcional no .env.local). A LIA faz visão geral, explica arquivo por partes, conversa e vira curso (briefing do projeto, `linguagemFixa`). **Segredo nunca é lido** (`.env`, `.pem`, `id_rsa`…), pelo NOME, antes de abrir. Erros e riscos do código do aluno viram eventos do Cérebro. |
| `revisao.ts` (`cartoesDeErro`) + `pratica.ts` (`erros`, `ordemDasAlternativas`) | **O erro do aluno vira cartão.** Pergunta do teste errada, "pare e responda" não sabido e previsão errada entram na revisão espaçada com a pergunta e a resposta da própria aula, sem gastar a LIA, e passam na frente dos cartões comuns entre os novos. O registro (`erros`) sobrevive a "refazer o teste" e "tentar de novo" — acertar logo depois de ver a resposta não é ter aprendido. Refazer o teste embaralha as alternativas (a certa nunca fica onde estava), menos quando uma alternativa cita as outras ("todas as anteriores", "A e C"). |
| `client/src/lib/projetoFinal.ts` + `components/ProjetoFinal.tsx` | **O projeto final.** Último passo da trilha, abre no lugar da aula: entregáveis marcáveis, critérios de aceitação à vista e a entrega avaliada pela LIA **critério por critério** (casados pelo número). A nota sai dos critérios (atende 1, parcial ½); aprovar pede 80+ e nenhum critério faltando. Fica em `astraschool.projetos`. |
| `client/src/components/ErrorBoundary.tsx` | Uma rede por tela (`tela={view}`) e outra no painel da direita: a tela que quebra mostra o aviso no lugar dela e o menu continua de pé. Trocar de tela esquece o erro. |
| `parseCourses` (`conferirCurso`/`conferirConteudo`) | Curso guardado é conferido ao ler: lista ausente vira vazia, item torto sai, pergunta com índice de resposta fora da lista sai, "pronta" sem conteúdo volta a "pendente". A tela de hoje lê todas as aulas na abertura — uma aula torta derrubava o app. |
| `client/src/lib/atlasBridge.ts` | Atlas → LIA. Gera código **autossuficiente** de propósito: guardar só um identificador não acharia módulo nenhum em outra máquina. |
| `server/marketProxy.ts` | Cotações reais (CoinGecko para cripto, Yahoo para ações). Proxy por causa de CORS, cache de 30 s. Papel da B3 precisa do sufixo `.SA`; papel estrangeiro **não pode** tê-lo. |
| `shared/liaMotores.ts` | **Fonte única dos motores.** Melhor motor por tarefa, fila de reservas, motores aposentados (ignorados mesmo se gravados no navegador) e quanto raciocínio pedir. Servidor e tela leem daqui. |
| `server/motoresCatalogo.ts` | Catálogo VIVO dos motores gratuitos do OpenRouter, com a saúde de cada um (consultas públicas, sem gastar cota). `filaViva` confere a fila curada contra ele: tira o que saiu, empurra o instável e completa com motor no ar. Rota `GET /api/lia/motores?atualizar=1`, usada pelo botão Atualizar na janela da LIA e no Atlas. |
| `server/liaProxy.ts` | `falarComOpenRouter` percorre motores × chaves: falha de **motor** (404, 429 "upstream", vazio, fora do formato) → próximo motor; falha de **chave** → próxima chave; **cota** da conta → para. O Atlas usa a mesma função. |
| `shared/jsonRepair.ts` | Modelo `:free` devolve JSON quebrado ou com prosa em volta. O reparo vem antes do `parse`, e o `parse` fica **dentro** da retentativa — a falha é intermitente. |
| `server/resilience.ts` | `guardAgainstCrashes` — o app está na máquina de outra pessoa, não pode morrer calado. |

## Testes

**71 arquivos, 863 casos** (`environment: node`, `jsdom` só para `client/**/*.test.tsx`).

Regra da casa: testar o que **erra em silêncio**, não se o botão renderiza. Ciclo de
referência, precedência de operador, divisão por zero, JSON quebrado de modelo gratuito,
escala de gráfico, endereço de célula fora da grade. Ao mexer em `planilha.ts`,
`courseBuilder.ts` ou nos proxies, o teste vem junto.

`shared/` já ficou de fora do `include` do vitest uma vez — teste escrito lá nunca rodava e
dava falsa impressão de cobertura. Está corrigido; não regrida isso.

## Armadilhas conhecidas

- **Servidor de teste grava em `dados/` de verdade.** Rodar o app daqui com um navegador
  de teste sobrescreve o cofre e o Cérebro do aluno. Para testar, use `pnpm dev:teste`
  (porta 3040, `ASTRASCHOOL_DADOS=dados-de-teste`, no `.gitignore`) — nunca `pnpm dev`.
- **Dia é o do relógio do aluno, não UTC.** Sequência e agenda usam `diaLocal()` de
  `learner.ts`. Com `toISOString()` o dia virava às 21h no Brasil: a noite contava como
  dois dias, e estudar seg 20h + ter 22h quebrava a sequência.
- **Campo de código é mono.** `nocturne-views.css` força a fonte de texto em todo campo
  com `!important`; a exceção é `textarea[spellcheck="false"]` ou `.codigo`. Editor novo
  de código: marque um dos dois, senão a indentação (que em Python e Verse é sintaxe) sai
  desalinhada.
- **Título dentro de `.course-studio` é 15px por força.** Mesma camada, `h3 { 15px
  !important }`. Título que precisa ser título pede seletor mais específico (ver
  `metodo.css`, título da aula e do projeto).
- **Não apague texto com `opacity` no cartão inteiro.** Medido: o rótulo de 10px caía
  para 3,3:1. Recue pela moldura (tracejada, sem fundo) e dê cor própria ao texto.
- **Onde o projeto mora: `C:\JOGOS E Arquivos\estudo v3`.** Mudou para cá em 16/11/2026,
  vindo de `C:\JOGOS E Arquivos\Beckup\ASTRASCHOOL V3`. A pasta é do próprio usuário e o git
  funciona direto. O travamento por `dubious ownership` era da cópia antiga em
  `D:/Beckup/estudo-v3`. Se o projeto for copiado de outro disco ou usuário e o git
  recusar, libere o caminho NOVO: `git config --global --add safe.directory "<pasta>"`.
- **Mover a pasta: sessão aberta nela trava o Windows.** Uma sessão do Claude Code aberta
  na pasta (ou com ela em `--add-dir`) impede renomear ou mover. Copie com
  `robocopy /E /XD node_modules` — que também pula `runtime\node-*\node_modules`, onde
  mora o corepack; copie essa à parte — e depois rode `pnpm install --ignore-scripts`.
- **Cota do OpenRouter.** Modelos `:free` dão 50 requisições/dia **por conta**, não por
  chave. As duas chaves da mesma conta dividem a mesma cota: a segunda protege contra chave
  revogada, não contra o limite. Criar um módulo gasta 2 ou mais requisições.
- **Modelo `:free` some sem aviso.** Em 21/10/2026 o padrão (`nemotron-3-super`) passou a dar
  404 e a reserva saiu do catálogo — a LIA inteira parou; em 26/10 o minimax saiu do grátis.
  O catálogo vivo cobre isso sozinho, mas antes de trocar um motor curado em
  `liaMotores.ts`, meça com as chaves reais: responde? devolve JSON válido no schema?
- **Nem todo modelo `:free` honra `json_schema`** (e o OpenRouter descarta o parâmetro
  calado). Pedido com `responseFormat` só vai para motor que entrega JSON, e o servidor
  recusa resposta em prosa e chama a reserva. Se a saída vier torta, suspeite do modelo.
- **Raciocínio come o orçamento.** Os motores atuais gastavam ~90% dos tokens "pensando" e o
  JSON saía cortado. Trabalho estruturado vai com `reasoning` desligado (ou com teto, no
  minimax, que não aceita desligar).
- **Cotação de ação vem do Yahoo.** A brapi passou a exigir token; ficou só a lista de papéis.
  Ação de fora vem em dólar e é convertida para real no servidor — a tela trata tudo como real.
- O README anuncia porta 3020, mas o padrão no código é 3000 — quem fixa 3020 é o `.bat`.
- **O pacote de distribuição leva o `.env.local` de propósito.** `ASTRASCHOOL.zip` e `.rar`
  incluem as chaves do OpenRouter preenchidas, para o app abrir funcionando sem exigir conta
  de quem recebe. O `.gitignore` cobre o arquivo, então parece vazamento e não é — é decisão
  tomada. Ao montar pacote novo, mantenha; não "conserte".
