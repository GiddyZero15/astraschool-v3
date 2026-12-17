# AstraSchool V3

**Português** | [English](README.en.md)

Plataforma de estudos com a **LIA**, uma tutora de IA que diagnostica o nível do
aluno, projeta módulos completos, escreve as aulas, corrige exercícios e acompanha o
progresso ao longo do tempo.

Ela roda de dois jeitos:

- **No celular, independente:** **[abrir/instalar o AstraSchool](https://giddyzero15.github.io/astraschool-v3/)**.
  O GitHub Pages entrega só a interface estática; cada pessoa usa a própria chave do
  OpenRouter e os dados ficam naquele aparelho, sem o PC de ninguém ligado.
- **No PC, local:** servidor Express na máquina do aluno, chave no `.env.local`, espelho
  dos dados em disco e funções de workspace/terminal.

> **Criado por GiddyZero15 — Igor Lima Oliveira**, desenvolvedor solo.
> Projeto de estudo e portfólio, desenvolvido como uma aplicação completa —
> não apenas uma tela ligada a uma API de IA.

**Versão atual / Current version: v3.5.1** — AstraSchool Mobile (PWA) — versão 3.5.1 ·
AstraSchool PC (local) — versão 3.5.1. O que mudou em cada versão está no
[CHANGELOG.md](CHANGELOG.md).

## Novidades da v3.5.1

**Correção: sair da página não para mais a IA**, celular e PC. O **chat da
LIA**, o **GDZ**, o **Atlas**, o **Construtor de projeto**, o **plano
adaptativo** e o **pedido à LIA na planilha** (carteira e finanças) agora
rodam em segundo plano, como as aulas já rodavam: trocar de aba no meio não
perde a resposta, a criação, o módulo, o projeto, o plano nem as células —
ao voltar, a tela mostra o andamento, o resultado pronto ou o erro. Clicar
de novo enquanto a IA trabalha **não duplica a chamada nem a cota**, e o
**cancelar geração do GDZ** continua funcionando para quem saiu e voltou no
meio. Honestidade: o trabalho em segundo plano vive enquanto o app está
aberto; fechar o app ou recarregar a página no meio ainda interrompe o
pedido em andamento (o que já estava guardado continua guardado). Nada foi
cortado. Detalhes em português e inglês no [CHANGELOG.md](CHANGELOG.md).

## Novidades da v3.5.0

**GDZ — gerador vivo, só na área do criador**: peça uma ferramenta, um
bloco ou um plugin e ele cria, recria e apaga dentro de uma caixa isolada
— abas dentro de abas, prévia viva, edição por conversa, exportar em
`.zip` e importar de volta, celular e PC. **Motor novo, criado do zero**
(schema, sandbox e ciclo criar → validar → corrigir → recriar próprios),
reaproveitando só a sua chave, a fila de motores com catálogo vivo, o
cofre e a cota, com o custo avisado antes de cada geração. "Cria quase um
VS Code" vira um editor funcional na caixa; "cria um plugin" vira o
projeto completo exportável para instalar fora. Honestidade: não é o VS
Code da Microsoft, não instala programa, não roda fora da caixa, e cada
geração gasta pedido da sua cota.

**Temas estruturais de verdade**, sempre nas cores originais: **Social**
vira feed com doca flutuante, **Material** vira grade com trilho estreito
de 116px, **Fluent** vira lista acrílica segmentada, **Terminal** vira
janela com menu horizontal (abas no topo no celular) e **Criador** vira
pôster com grade desencontrada. O tema **Original** continua idêntico.
**Capas das 9 áreas refeitas** em SVG desenhado no app, com mais qualidade
e sem imagem externa nem marca de terceiro. A **área do criador** foi
refeita como **placa do criador**: trilhos de listras azuis, fio neon
roxo, fundo azul-marinho fixo e placa de assinatura. No **GDZ**, o custo
ficou honesto e avisado antes — **1 a 3 rodadas** por geração, com aviso
quando a fila troca de motor —, **plugin nunca executa na prévia** (é
projeto para exportar e instalar fora), a **rede é permitida por
criação** e o **.zip vai e volta preservando a identidade** da criação.
**Erros e legibilidade**: o botão primário que sumia no celular foi
corrigido, a análise do mercado saiu de 1,14:1 para 10,41:1 de contraste,
gradientes e acentos ficaram em 4,5:1 ou mais, o foco de teclado ficou
visível e dezenas de contrastes foram corrigidos. Honestidade: nesta
versão ainda não houve conferência por captura visual das telas novas, e
a geração do GDZ ainda não foi testada com uma chave real. Nada foi
cortado. Detalhes em português e inglês no [CHANGELOG.md](CHANGELOG.md).

## Novidades da v3.4.0

**Seis temas que mudam o layout inteiro**: Original (padrão), Social
(inspirado em Meta), Material (inspirado em Google), Fluent (inspirado em
Windows), Terminal (inspirado em Linux) e **Criador**, com listras azuis e
neon roxo nas laterais. **Seis áreas novas**: Marketing, Conhecimentos
Gerais, Economia, Educação Financeira, Administração e Linguagens
(idiomas), com capa, trilhas e projetos — sem promessa de ganho, educação
separada de recomendação. **Perfil explícito do aluno** no Cérebro da LIA,
**primeira abertura guiada**, **lembrete de backup**, **aba do criador**
com listras azuis (versão, GiddyZero15 — Igor Lima Oliveira, desenvolvedor
solo, novidades e links) e **Modo Criador — explorar tudo** no potencial
máximo que a sua chave permite, sem furar cota nem desbloquear modelo pago
sem crédito. Nada foi cortado. Detalhes em português e inglês no
[CHANGELOG.md](CHANGELOG.md).


## Novidades da v3.3.0

Celular e PC juntos: **capas ilustradas das áreas** (Engenharia de Software,
Fortnite · UEFN e Investimentos) desenhadas no app, sem imagem externa nem
marca de terceiro — prateleira deslizável no celular e faixa ilustrada em
cada área no PC; **fim das partes gigantes em cinza**; **navegação fluida**
com barra flutuante, deslizar para trocar de aba, botão voltar previsível e,
no PC, doca lateral flutuante no tema Meta; **“Atlas — construir módulo”**
visível no menu e em destaque na tela de hoje; **leitor de pasta/.zip** em
“Meu código”, com árvore de arquivos, prévia de gasto, segredos nunca lidos
e roteiro guiado para refazer o projeto; e **harmonia de cores** no
diagnóstico, nas seleções e no Construtor de Projeto. Nada foi cortado.
Detalhes em português e inglês no [CHANGELOG.md](CHANGELOG.md).

## Novidades da v3.2.0

Interface nova no celular, ligada às funções reais: **motor de temas** com
seletor salvo no aparelho — **AstraSchool original** (padrão, idêntico ao de
antes) e tema **Meta**, com navegação inferior flutuante (Início, Estudar,
LIA, Progresso, Mais), busca de verdade nos seus módulos, círculos das áreas
com progresso real e cartões arredondados, sempre nas cores originais. Novas
telas: **Conversar com a LIA** (chat real, com a sua chave e a memória do
Cérebro), **Progresso** e **Mais** com todas as ferramentas. Nenhuma função
foi cortada. Detalhes em português e inglês no [CHANGELOG.md](CHANGELOG.md).

## Novidades da v3.1.0

Motores gratuitos sob controle: **medidor de cota** na tela "Chave e motor da
LIA" (contador oficial da conta no OpenRouter, ou estimativa do aparelho
rotulada como estimativa), explicação honesta do limite (20 pedidos/minuto e
50/dia sem créditos; US$ 10 uma vez sobe para 1.000/dia — opcional, sem
promessa de "ilimitado"), espera inteligente no limite por minuto, menos
gasto invisível da memória da LIA e cache local de respostas repetíveis.
Detalhes em português e inglês no [CHANGELOG.md](CHANGELOG.md).

## O que a plataforma faz

### Áreas de estudo

A AstraSchool organiza o aprendizado em três áreas, cada uma com linguagem, regras,
trilhas iniciais e forma de cobrança próprias:

- **Engenharia de Software** — lógica, estruturas de dados, APIs, bancos de dados,
  testes, arquitetura e outros temas de programação.
- **Fortnite · UEFN** — criação de ilhas, dispositivos do editor e programação em Verse.
- **Investimentos** — renda fixa, ações, fundos imobiliários, cripto, risco, impostos e
  cálculos financeiros no contexto brasileiro.

### Cursos gerados e acompanhados pela LIA

- Diagnóstico inicial de competências e perfil do aluno.
- Criação de um módulo completo a partir de um tema.
- Geração das aulas uma a uma, salvando o progresso conforme cada aula termina.
- Se uma aula falhar durante a geração, ela pode ser refeita sem perder o módulo inteiro.
- Aulas com explicações, exemplos, perguntas de verificação, quiz e exercícios.
- Correção de exercícios pela LIA, com nota e retorno para o aluno.
- Critério de domínio da aula baseado no desempenho, não apenas em marcar “concluída”.
- Projeto final com entregáveis e critérios de aceitação avaliados separadamente.

### Sessão de estudo e memória do aluno

- Tela **Hoje**, que monta a sessão do dia com revisão, próxima aula e conceitos fracos.
- Revisão espaçada com cartões gerados a partir das aulas e dos erros do aluno.
- **Cérebro da LIA**: registro de conceitos, domínio, eventos de aprendizagem e
  lembranças sobre o aluno que podem ser usadas para personalizar as próximas aulas.
- Perfil com XP, sequência de dias, estatísticas e radar de competências.
- Caderno de anotações e leitor para transformar links em material de estudo.

### Laboratório de código

O laboratório tem editor e exemplos para **16 linguagens**:

JavaScript, TypeScript, Python, SQL, Java, C#, C++, C, Go, Rust, PHP, Ruby, Kotlin,
Swift, Shell/Bash e Verse.

Quatro executam dentro do navegador:

| Linguagem | Execução |
|---|---|
| JavaScript | Worker isolado |
| TypeScript | Tipos removidos e código executado no Worker |
| Python | Python real via Pyodide/WebAssembly |
| SQL | SQLite via sql.js/WebAssembly |

As demais linguagens têm editor, exemplos e análise da LIA, com orientação para execução
fora da plataforma. Verse, por exemplo, é corrigido pela LIA e testado no próprio UEFN.

### Meu código

O aluno pode enviar arquivos, uma pasta ou um repositório público do GitHub para a LIA:

- fazer uma visão geral do projeto;
- explicar arquivos por partes;
- responder perguntas sobre o código;
- transformar o projeto em um módulo de estudo;
- registrar erros e riscos encontrados como eventos de aprendizagem.

Arquivos sensíveis são recusados pelo nome antes da leitura, incluindo arquivos de
ambiente, chaves privadas e credenciais conhecidas.

### Atlas e construtor de projeto

- **Construir módulo (Atlas):** transforma uma intenção em uma especificação estruturada
  de sistema e gera um código de ponte para levar esse módulo para a LIA.
- **Construtor de projeto:** ajuda a planejar e acompanhar a construção de um projeto,
  conectando especificação, etapas e aprendizado.

### Agenda, finanças e mercado

- Agenda de estudos e compromissos.
- Controle financeiro com vencimentos.
- Planilha própria com fórmulas, gráficos e integração com cotações.
- Área de mercado com preços de criptomoedas e ações, histórico, carteira e indicadores.

![Planilha financeira da AstraSchool, com fórmulas e gráfico](docs/tela-planilha.png)

![Tela de mercado com cotações e gráficos de histórico](docs/tela-mercado.png)

## Destaques de engenharia

### Motor de planilha escrito do zero

`client/src/lib/planilha.ts` implementa um motor de planilha sem depender de uma
biblioteca pronta. Ele inclui tokenizador, parser recursivo descendente, precedência de
operadores, intervalos, propagação de erros e detecção de referência circular.

Funções disponíveis:

```text
SOMA  MEDIA  MIN  MAX  CONT  ARRED  ABS  SE  SOMASE  CONTSE  PRECO
```

Exemplos:

```text
=A1+B2*2
=SOMA(A1:A10)
=PRECO("PETR4")
```

A função `PRECO` usa as cotações carregadas pela aplicação, permitindo montar uma
planilha de carteira com valores atualizados.

### IA com troca de motores e reparo de respostas

No PC, as chaves do OpenRouter ficam somente no servidor. No celular independente, a
chamada vai direto do aparelho ao OpenRouter com a chave da própria pessoa. Nos dois
modos, a fila da LIA:

- escolhe modelos conforme a tarefa;
- tenta motores alternativos quando uma chamada falha (e chaves alternativas no PC);
- diferencia falha de modelo, falha de chave e limite de cota;
- repara respostas JSON quebradas ou acompanhadas de texto antes da validação;
- consulta um catálogo vivo de modelos gratuitos e sua disponibilidade.

O catálogo e as regras de escolha ficam em `shared/liaMotores.ts`, compartilhados entre
cliente e servidor.

### Persistência local com cofre

As telas usam `localStorage`. No PC, uma camada chamada **cofre** espelha os dados do
aluno em arquivos locais dentro de `dados/`, com cópias de segurança. No celular
independente não há servidor nem sincronização: os dados ficam no navegador/app daquele
aparelho, o que não couber no `localStorage` vai para o IndexedDB do mesmo aparelho, e a
troca de celular/navegador é feita pelo backup exportável — que nunca inclui a chave.

A pasta `dados/` contém informações pessoais de estudo e **não é versionada**.

### Servidor local protegido

O servidor escuta em `127.0.0.1`. Uma camada de proteção recusa pedidos com origem ou
host incompatíveis com a própria aplicação, reduzindo o risco de outro site aberto no
navegador tentar acessar as rotas locais de IA, arquivos e laboratório.

### Testes

O repositório tem **85 arquivos de teste** e **893 casos** escritos com Vitest e
Testing Library.

Os testes se concentram principalmente nas partes que podem falhar silenciosamente:
motor de planilha, geração de cursos, prática e revisão, persistência, proxies, mercado,
laboratório, Atlas, construtor de projeto e regras compartilhadas.

## Stack

| Parte | Tecnologias |
|---|---|
| Interface | React 19, TypeScript, Vite, Tailwind CSS, Radix UI, Lucide |
| Estado e dados no cliente | `localStorage`/IndexedDB, Zod |
| Servidor | Node.js, Express, tRPC |
| IA | OpenRouter: proxy no PC ou chamada direta com a chave da pessoa no celular |
| Banco opcional | MySQL com Drizzle ORM |
| Código no navegador | Web Workers, Pyodide e sql.js |
| Gráficos e conteúdo | Recharts, Mermaid e Streamdown |
| Testes | Vitest, Testing Library e jsdom |
| Gerenciador de pacotes | pnpm |

## Arquitetura

```text
client/
  src/
    components/   Telas e componentes da interface
    lib/          Regras de estudo, cursos, planilha, laboratório e persistência
    contexts/     Contextos do React
    hooks/        Hooks reutilizáveis
    pages/        Páginas auxiliares

server/
  _core/          Entrada do servidor, Vite, OAuth, tRPC e infraestrutura
  liaProxy.ts     Proxy e resiliência das chamadas de IA
  marketProxy.ts  Cotações de mercado
  atlasEngine.ts  Motor do Atlas
  projectEngine.ts
  readerProxy.ts  Leitura de links
  cofreStore.ts   Persistência local dos dados do aluno
  cerebroStore.ts Persistência do Cérebro da LIA
  codigoFontes.ts Leitura segura de projetos enviados pelo aluno

shared/
  liaMotores.ts   Catálogo e regras dos motores de IA
  atlasSpec.ts    Especificações do Atlas
  projectSpec.ts  Especificações de projeto
  jsonRepair.ts   Reparo de JSON retornado pelos modelos
  types.ts        Tipos compartilhados

drizzle/
  schema.ts       Schema opcional do MySQL
  migrations/     Migrações do banco

docs/
  tela-mercado.png
  tela-planilha.png
```

A maior parte da lógica do produto fica fora das pastas `_core`, que concentram a
infraestrutura herdada da estrutura inicial do projeto.

## Como rodar localmente

### Pré-requisitos

- Node.js compatível com as dependências do projeto
- pnpm
- Uma chave do [OpenRouter](https://openrouter.ai/keys) para usar os recursos da LIA

No Windows, também existe o arquivo `ABRIR-ASTRASCHOOL.bat`, feito para abrir a
aplicação com dois cliques e preparar o ambiente local quando necessário.

### Instalação

```bash
git clone https://github.com/GiddyZero15/astraschool-v3.git
cd astraschool-v3
pnpm install
```

### Configuração

Copie o arquivo de exemplo:

```bash
cp .env.example .env.local
```

No Windows PowerShell:

```powershell
Copy-Item .env.example .env.local
```

Depois preencha pelo menos:

```dotenv
OPENROUTER_API_KEY=
```

A segunda chave é opcional:

```dotenv
OPENROUTER_API_KEY_2=
```

Nunca envie o `.env.local` para o GitHub. Ele já está coberto pelo `.gitignore`.

### Desenvolvimento

```bash
pnpm dev
```

Por padrão, o servidor procura uma porta livre a partir de `3000` e escuta somente em
`127.0.0.1`. Para escolher outra porta:

```bash
PORT=3020 pnpm dev
```

Para testar com uma pasta de dados separada:

```bash
pnpm dev:teste
```

Esse script usa a porta `3040` e a pasta `dados-de-teste`.

### Verificações e testes

```bash
pnpm check
pnpm test
```

### Build de produção

```bash
pnpm build
pnpm start
```

O build gera a interface e o servidor em `dist/`. O comando `pnpm start` executa o
servidor compilado em modo de produção.

## PWA independente no Android e iPhone

**Link instalável:** https://giddyzero15.github.io/astraschool-v3/

Esse é o modo **cada celular independente**: o GitHub Pages hospeda apenas os arquivos
estáticos da interface. Não há servidor do AstraSchool, não precisa do PC ligado e
nenhuma chave de outra pessoa vem embutida. A LIA fala direto do celular com o
OpenRouter usando a conta de quem está usando.

### Instalar

Guia visual para compartilhar com quem vai usar no celular:
**[como baixar/instalar e ativar a LIA](https://giddyzero15.github.io/astraschool-v3/baixar.html)**.

- **Android/Chrome:** abra o link, toque em **Instalar** quando o AstraSchool ou o
  Chrome oferecer, ou use o menu do navegador > **Instalar app/Adicionar à tela
  inicial**.
- **iPhone/Safari:** abra o link, toque em **Compartilhar** > **Adicionar à Tela de
  Início** > **Adicionar**.

Instalar é opcional: o link também funciona direto no navegador.

### Configurar a própria chave da LIA

1. Crie uma conta/chave em https://openrouter.ai/keys. Recomendado: crie a chave com
   **limite de gasto** no OpenRouter.
2. No AstraSchool, abra **CHAVE E MOTOR** no topo.
3. Cole a chave no campo mascarado, escolha **Lembrar neste aparelho** ou **Só nesta
   sessão**, e toque em **Salvar e testar** (ou **Salvar chave e motor** no rodapé).
4. Para remover, volte à mesma tela e toque em **Apagar chave**.

A tela mostra motores gratuitos do catálogo vivo, mas o uso conta na cota da conta da
pessoa; se algum crédito for consumido, é da conta dela. A chave fica só naquele
aparelho/navegador, fora do backup exportável, e nunca vai para o GitHub nem para um
servidor do AstraSchool. Guardar no aparelho é conveniência, não cofre forte: quem tiver
acesso ao navegador desbloqueado pode usar o app; a opção só nesta sessão some ao fechar.

### Onde ficam os dados e o que funciona offline

Cursos, Cérebro da LIA, agenda, finanças, planilha, carteira e progresso ficam neste
aparelho (`localStorage`, com IndexedDB para o que não couber). **Não há sincronização
automática:** trocar de celular ou navegador não leva os dados sozinho. Use **Seus
dados > Baixar backup** no aparelho antigo e **Importar backup** no novo; o arquivo não
inclui a chave, então ela é informada de novo no aparelho novo.

Offline, depois da primeira visita, a interface guardada e os dados já neste aparelho
abrem; aulas/material já salvos, agenda, finanças, planilha e laboratório JS/TS/SQL
continuam utilizáveis conforme já carregados. LIA, catálogo de motores, mercado, leitura
de links, GitHub e a primeira carga do Python precisam de internet. Respostas da LIA,
mercado, GitHub e qualquer chave/dado do aluno nunca entram no cache do service worker.

### Limitações reais do modo independente

- Sem chave do OpenRouter, a LIA não responde; o restante local continua abrindo.
- Motores gratuitos podem congestionar, sair do catálogo ou bater na cota da conta.
- Mercado direto: câmbio e cripto vêm de fontes públicas; ações usam a fonte pública
  quando ela libera sem token. Papel sem cotação aparece como sem cotação — o app não
  inventa preço; a carteira manual continua salva.
- Leitura de link tenta direto do celular. Site que bloqueia leitura por outro endereço
  (CORS), exige login ou é vídeo/PDF pede a alternativa real: abrir o original, copiar
  o texto e colar no AstraSchool.
- Meu código aceita arquivos/pasta escolhidos neste aparelho e repositório **público**
  do GitHub direto; privado não abre sem conta/token e o GitHub limita consultas
  públicas por hora. Não dá para ler uma pasta do PC pelo caminho digitado.
- Laboratório: JavaScript, TypeScript, Python e SQL executam no aparelho. Python baixa
  o Pyodide (cerca de 10 MB) na primeira vez. As outras linguagens servem para escrever,
  baixar/copiar e analisar com a LIA. Não há abrir terminal, pasta ou VS Code do PC.
- Apagar dados do navegador/app pode apagar o estudo daquele aparelho. Backup baixado é
  a cópia que a pessoa controla.

### Diferença para o modo local no PC

|  | Celular independente | PC local |
|---|---|---|
| Hospedagem | GitHub Pages, só interface | Servidor Express na máquina |
| Chave da LIA | Da própria pessoa, no aparelho | No `.env.local` do PC |
| Dados | Neste aparelho; backup manual | Navegador + espelho em `dados/` |
| PC ligado | Não precisa | Precisa para LIA/rotas locais |
| Workspace/terminal/VS Code | Não | Sim |
| Pasta por caminho digitado | Não | Sim |
| Leitura de links | Direta quando o site permite; senão colar texto | Pelo servidor local |
| Mercado | Fontes públicas diretas, com limites | Proxy local |

O modo antigo de parear o celular com o PC continua existindo para quem roda localmente:
ative `ASTRASCHOOL_MOBILE_MODE=1` e um `ASTRASCHOOL_MOBILE_PAIRING_TOKEN` aleatório de
32+ caracteres no `.env.local`, rode `pnpm build` + `pnpm start` e abra o endereço do PC
atrás de HTTPS/túnel seguro. Ele é opcional e não é usado pelo link do GitHub Pages.

Para gerar o artefato do Pages localmente:

```bash
pnpm build:pages
```

## Variáveis de ambiente

As variáveis documentadas estão em [`.env.example`](.env.example):

| Variável | Uso |
|---|---|
| `OPENROUTER_API_KEY` | Chave principal da IA no modo PC, usada somente no servidor |
| `OPENROUTER_API_KEY_2` | Chave alternativa opcional |
| `DATABASE_URL` | Conexão opcional com MySQL |
| `PORT` | Porta preferida do servidor |
| `JWT_SECRET` | Segredo usado pela infraestrutura de autenticação |
| `BUILT_IN_FORGE_API_URL` | URL opcional da integração Forge |
| `BUILT_IN_FORGE_API_KEY` | Chave opcional da integração Forge |
| `OAUTH_SERVER_URL` | Servidor OAuth opcional |
| `OWNER_OPEN_ID` | Identificador opcional do proprietário |
| `VITE_APP_ID` | Identificador público opcional da aplicação |
| `VITE_OAUTH_PORTAL_URL` | Portal OAuth opcional |
| `ASTRASCHOOL_DADOS` | Pasta local de dados do aluno |
| `ASTRASCHOOL_WORKSPACE` | Pasta local de workspace |
| `ASTRASCHOOL_MOBILE_MODE` | Opt-in para acesso PWA pelo celular; desligado por padrão |
| `ASTRASCHOOL_MOBILE_PAIRING_TOKEN` | Token longo de pareamento, obrigatório no modo mobile |
| `ASTRASCHOOL_HOST` | Interface de rede no modo mobile (padrão `0.0.0.0` só nesse modo) |
| `ASTRASCHOOL_MOBILE_SECURE_COOKIE` | Força cookie `Secure` atrás de HTTPS/túnel |

Somente a chave do OpenRouter é necessária para os recursos principais da LIA. As demais
variáveis são opcionais ou pertencem às integrações de infraestrutura.

## Banco de dados

O banco MySQL é **opcional**. Sem `DATABASE_URL`, a plataforma funciona com os dados de
estudo persistidos localmente pelo navegador e pelo cofre.

Quando um banco for configurado, o schema atual fica em `drizzle/schema.ts` e as
migrações podem ser geradas e aplicadas com:

```bash
pnpm db:push
```

O schema versionado atualmente contém a tabela de usuários usada pela infraestrutura de
autenticação. Os cursos, o progresso e os demais dados de estudo não dependem desse banco.

## Estado do projeto e limitações

- É uma aplicação de estudo e portfólio com modo local e PWA independente; não é um
  serviço público multiusuário com contas ou sincronização.
- Os recursos da LIA dependem da disponibilidade e dos limites dos modelos do
  OpenRouter. Modelos gratuitos podem sair do catálogo, ficar congestionados ou atingir
  a cota diária da conta.
- As cotações dependem de APIs externas e podem atrasar ou ficar indisponíveis.
- Python via Pyodide pode demorar na primeira execução porque o ambiente precisa ser
  carregado no navegador.
- Java, C#, C++, C, Go, Rust, PHP, Ruby, Kotlin, Swift, Shell/Bash e Verse não executam
  dentro da AstraSchool.
- O banco MySQL e parte da infraestrutura OAuth são opcionais e não são o centro do
  produto atual.
- No modo independente, dados e chave ficam no aparelho da pessoa; sem backup baixado,
  apagar o navegador/app pode apagar o estudo. No PC, backup da pasta `dados/` continua
  sendo responsabilidade de quem usa.

## Licença

O `package.json` declara a licença **MIT**.
