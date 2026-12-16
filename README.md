# AstraSchool V3

**Português** | [English](README.en.md)

Plataforma local de estudos com a **LIA**, uma tutora de IA que diagnostica o nível do
aluno, projeta módulos completos, escreve as aulas, corrige exercícios e acompanha o
progresso ao longo do tempo.

O projeto foi feito para rodar na máquina do próprio aluno. A interface, o servidor e os
dados de estudo ficam localmente; as chamadas externas são principalmente para os modelos
de IA do OpenRouter e para as cotações de mercado.

> Projeto de estudo e portfólio de **GiddyZero15**, desenvolvido como uma aplicação
> completa — não apenas uma tela ligada a uma API de IA.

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

As chaves do OpenRouter ficam somente no servidor. O proxy da LIA:

- escolhe modelos conforme a tarefa;
- tenta motores e chaves alternativas quando uma chamada falha;
- diferencia falha de modelo, falha de chave e limite de cota;
- repara respostas JSON quebradas ou acompanhadas de texto antes da validação;
- consulta um catálogo vivo de modelos gratuitos e sua disponibilidade.

O catálogo e as regras de escolha ficam em `shared/liaMotores.ts`, compartilhados entre
cliente e servidor.

### Persistência local com cofre

As telas usam `localStorage`, mas uma camada chamada **cofre** espelha os dados do aluno
em arquivos locais dentro de `dados/`. Isso permite recuperar cursos e progresso mesmo se
o navegador for limpo ou se a aplicação abrir em outra porta.

O servidor também mantém cópias de segurança e recusa gravações antigas que poderiam
sobrescrever dados mais novos.

A pasta `dados/` contém informações pessoais de estudo e **não é versionada**.

### Servidor local protegido

O servidor escuta em `127.0.0.1`. Uma camada de proteção recusa pedidos com origem ou
host incompatíveis com a própria aplicação, reduzindo o risco de outro site aberto no
navegador tentar acessar as rotas locais de IA, arquivos e laboratório.

### Testes

O repositório tem **71 arquivos de teste** e mais de **860 casos** escritos com Vitest e
Testing Library.

Os testes se concentram principalmente nas partes que podem falhar silenciosamente:
motor de planilha, geração de cursos, prática e revisão, persistência, proxies, mercado,
laboratório, Atlas, construtor de projeto e regras compartilhadas.

## Stack

| Parte | Tecnologias |
|---|---|
| Interface | React 19, TypeScript, Vite, Tailwind CSS, Radix UI, Lucide |
| Estado e dados no cliente | React Query, tRPC Client, Zod, SuperJSON |
| Servidor | Node.js, Express, tRPC |
| IA | OpenRouter, com proxy e seleção de modelos no servidor |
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

## PWA no Android e iPhone

O AstraSchool pode ser instalado como PWA, mas continua sendo uma aplicação
local: **o PC precisa estar ligado e com o servidor rodando** para a LIA,
sincronização, mercado e demais rotas `/api`. Offline, o service worker abre a
interface já visitada e os dados que já estão no aparelho; respostas da API e
da LIA nunca são guardadas no cache.

Por padrão o servidor escuta somente em `127.0.0.1`. Para usar no celular,
ative explicitamente o modo mobile no `.env.local` do PC:

```dotenv
ASTRASCHOOL_MOBILE_MODE=1
ASTRASCHOOL_MOBILE_PAIRING_TOKEN=<redacted>
```

Use um token aleatório com pelo menos 32 caracteres. Sem ele, o servidor
recusa subir exposto. Depois rode o build de produção (`pnpm build` e
`pnpm start`) e abra o endereço do PC no celular. Na primeira visita, digite o
token na tela de pareamento. O token não é embutido no aplicativo: o servidor
cria um cookie de sessão `HttpOnly` e `SameSite=Strict` válido por 30 dias.
Trocar o token no PC invalida as sessões pareadas.

Para instalar e registrar o service worker fora de `localhost`, Android e
iPhone exigem **HTTPS** (ou uma rede privada/túnel seguro que entregue HTTPS,
como um túnel autenticado). Acessar por `http://IP-do-PC:3000` na mesma Wi-Fi
pode abrir a interface e parear, mas o navegador pode não oferecer instalação
nem service worker. Não exponha a porta diretamente à internet sem HTTPS e
sem entender o risco: as rotas autenticadas incluem funções locais do
laboratório.

- **Android/Chrome:** abra o endereço HTTPS, toque em **Instalar** quando o
  AstraSchool ou o Chrome oferecer, ou use o menu do navegador >
  **Instalar app/Adicionar à tela inicial**.
- **iPhone/Safari:** abra o endereço HTTPS, toque em **Compartilhar** >
  **Adicionar à Tela de Início** > **Adicionar**.

## Variáveis de ambiente

As variáveis documentadas estão em [`.env.example`](.env.example):

| Variável | Uso |
|---|---|
| `OPENROUTER_API_KEY` | Chave principal da IA, usada somente no servidor |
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

- É uma aplicação local de estudo e portfólio, não um serviço público multiusuário.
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
- A PWA não torna o AstraSchool independente do PC: offline ela abre a interface e dados já no aparelho, mas LIA e sincronização exigem o servidor acessível.
- Os dados locais ficam na máquina do aluno; fazer backup da pasta `dados/` continua
  sendo responsabilidade de quem usa.

## Licença

O `package.json` declara a licença **MIT**.
