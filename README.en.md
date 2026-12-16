# AstraSchool V3

[Português](README.md) | **English**

A local study platform built around **LIA**, an AI tutor that assesses the student's
level, designs complete modules, writes the lessons, grades exercises, and tracks
progress over time.

The project is made to run on the student's own machine. The interface, the server, and
the study data all stay local; external calls go mainly to OpenRouter's AI models and
to market quote APIs.

> A study and portfolio project by **GiddyZero15**, built as a complete application —
> not just a screen wired to an AI API.

## What the platform does

### Study areas

AstraSchool organizes learning into three areas, each with its own language, rules,
starter tracks, and way of assessing the student:

- **Software Engineering** — logic, data structures, APIs, databases, testing,
  architecture, and other programming topics.
- **Fortnite · UEFN** — island creation, editor devices, and programming in Verse.
- **Investing** — fixed income, stocks, real estate funds (FIIs), crypto, risk, taxes,
  and financial calculations in the Brazilian context.

### Courses generated and guided by LIA

- An initial assessment of the student's skills and profile.
- Creation of a complete module from a single topic.
- Lessons generated one at a time, saving progress as each lesson is finished.
- If a lesson fails during generation, it can be regenerated without losing the whole
  module.
- Lessons with explanations, examples, check questions, quizzes, and exercises.
- Exercises graded by LIA, with a score and feedback for the student.
- Lesson mastery based on performance, not just on marking it "done".
- A final project with deliverables and acceptance criteria assessed separately.

### Study session and student memory

- A **Today** screen that builds the day's session from reviews, the next lesson, and
  weak concepts.
- Spaced repetition with flashcards generated from lessons and from the student's
  mistakes.
- **LIA's Brain**: a record of concepts, mastery, learning events, and memories about
  the student that can personalize upcoming lessons.
- A profile with XP, day streaks, statistics, and a skills radar.
- A notebook and a reader that turns links into study material.

### Code lab

The lab has an editor and examples for **16 languages**:

JavaScript, TypeScript, Python, SQL, Java, C#, C++, C, Go, Rust, PHP, Ruby, Kotlin,
Swift, Shell/Bash, and Verse.

Four of them run inside the browser:

| Language | Execution |
|---|---|
| JavaScript | Isolated Worker |
| TypeScript | Types stripped, code runs in the Worker |
| Python | Real Python via Pyodide/WebAssembly |
| SQL | SQLite via sql.js/WebAssembly |

The other languages have an editor, examples, and LIA's analysis, with guidance for
running them outside the platform. Verse, for example, is reviewed by LIA and tested
in UEFN itself.

### My code

The student can send files, a folder, or a public GitHub repository to LIA to:

- get an overview of the project;
- explain files part by part;
- answer questions about the code;
- turn the project into a study module;
- record errors and risks found as learning events.

Sensitive files are refused by name before being read, including environment files,
private keys, and known credential files.

### Atlas and the project builder

- **Build a module (Atlas):** turns an intention into a structured system
  specification and generates bridge code to bring that module into LIA.
- **Project builder:** helps plan and track the construction of a project, connecting
  specification, steps, and learning.

### Schedule, finances, and market

- A schedule for study sessions and appointments.
- Financial tracking with due dates.
- A built-in spreadsheet with formulas, charts, and quote integration.
- A market area with crypto and stock prices, history, portfolio, and indicators.

![AstraSchool financial spreadsheet, with formulas and a chart](docs/tela-planilha.png)

![Market screen with quotes and history charts](docs/tela-mercado.png)

## Engineering highlights

### A spreadsheet engine written from scratch

`client/src/lib/planilha.ts` implements a spreadsheet engine without relying on a
ready-made library. It includes a tokenizer, a recursive descent parser, operator
precedence, ranges, error propagation, and circular reference detection.

Available functions:

```text
SOMA  MEDIA  MIN  MAX  CONT  ARRED  ABS  SE  SOMASE  CONTSE  PRECO
```

Examples:

```text
=A1+B2*2
=SOMA(A1:A10)
=PRECO("PETR4")
```

The `PRECO` function uses the quotes loaded by the application, so you can build a
portfolio spreadsheet with up-to-date values.

### AI with engine failover and response repair

OpenRouter keys live only on the server. LIA's proxy:

- picks models according to the task;
- tries alternative engines and keys when a call fails;
- distinguishes model failures, key failures, and quota limits;
- repairs broken JSON responses, or JSON wrapped in extra text, before validation;
- queries a live catalog of free models and their availability.

The catalog and selection rules live in `shared/liaMotores.ts`, shared between client
and server.

### Local persistence with a vault

Screens use `localStorage`, but a layer called the **vault** (*cofre*) mirrors the
student's data into local files under `dados/`. This makes it possible to recover
courses and progress even if the browser is cleared or the application opens on a
different port.

The server also keeps backups and refuses stale writes that could overwrite newer data.

The `dados/` folder contains personal study information and is **not versioned**.

### A protected local server

The server listens on `127.0.0.1`. A protection layer refuses requests whose origin or
host does not match the application itself, reducing the risk of another website open
in the browser trying to reach the local AI, file, and lab routes.

### Tests

The repository has **71 test files** and more than **860 test cases** written with
Vitest and Testing Library.

Tests focus mainly on the parts that can fail silently: the spreadsheet engine, course
generation, practice and review, persistence, proxies, market, lab, Atlas, the project
builder, and shared rules.

## Stack

| Part | Technologies |
|---|---|
| Interface | React 19, TypeScript, Vite, Tailwind CSS, Radix UI, Lucide |
| Client state and data | React Query, tRPC Client, Zod, SuperJSON |
| Server | Node.js, Express, tRPC |
| AI | OpenRouter, with a server-side proxy and model selection |
| Optional database | MySQL with Drizzle ORM |
| Code in the browser | Web Workers, Pyodide, and sql.js |
| Charts and content | Recharts, Mermaid, and Streamdown |
| Tests | Vitest, Testing Library, and jsdom |
| Package manager | pnpm |

## Architecture

```text
client/
  src/
    components/   Interface screens and components
    lib/          Study, course, spreadsheet, lab, and persistence rules
    contexts/     React contexts
    hooks/        Reusable hooks
    pages/        Auxiliary pages

server/
  _core/          Server entry point, Vite, OAuth, tRPC, and infrastructure
  liaProxy.ts     Proxy and resilience for AI calls
  marketProxy.ts  Market quotes
  atlasEngine.ts  Atlas engine
  projectEngine.ts
  readerProxy.ts  Link reading
  cofreStore.ts   Local persistence of student data
  cerebroStore.ts Persistence for LIA's Brain
  codigoFontes.ts Safe reading of projects sent by the student

shared/
  liaMotores.ts   AI engine catalog and rules
  atlasSpec.ts    Atlas specifications
  projectSpec.ts  Project specifications
  jsonRepair.ts   Repair of JSON returned by the models
  types.ts        Shared types

drizzle/
  schema.ts       Optional MySQL schema
  migrations/     Database migrations

docs/
  tela-mercado.png
  tela-planilha.png
```

Most of the product logic lives outside the `_core` folders, which hold the
infrastructure inherited from the project's initial structure.

## Running locally

### Prerequisites

- A Node.js version compatible with the project's dependencies
- pnpm
- An [OpenRouter](https://openrouter.ai/keys) key to use LIA's features

On Windows there is also `ABRIR-ASTRASCHOOL.bat`, made to open the application with a
double click and prepare the local environment when needed.

### Installation

```bash
git clone https://github.com/GiddyZero15/astraschool-v3.git
cd astraschool-v3
pnpm install
```

### Configuration

Copy the example file:

```bash
cp .env.example .env.local
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env.local
```

Then fill in at least:

```dotenv
OPENROUTER_API_KEY=
```

The second key is optional:

```dotenv
OPENROUTER_API_KEY_2=
```

Never send `.env.local` to GitHub. It is already covered by `.gitignore`.

### Development

```bash
pnpm dev
```

By default, the server looks for a free port starting at `3000` and listens only on
`127.0.0.1`. To choose another port:

```bash
PORT=3020 pnpm dev
```

To test with a separate data folder:

```bash
pnpm dev:teste
```

This script uses port `3040` and the `dados-de-teste` folder.

### Checks and tests

```bash
pnpm check
pnpm test
```

### Production build

```bash
pnpm build
pnpm start
```

The build outputs the interface and the server into `dist/`. The `pnpm start` command
runs the compiled server in production mode.

## PWA on Android and iPhone

AstraSchool can be installed as a PWA, but it remains a local application:
**the PC must stay on with the server running** for LIA, synchronization,
market data, and other `/api` routes. Offline, the service worker opens the
previously visited interface and data already stored on the device; API and
LIA responses are never cached.

By default, the server listens only on `127.0.0.1`. To use it from a phone,
explicitly enable mobile mode in the PC's `.env.local`:

```dotenv
ASTRASCHOOL_MOBILE_MODE=1
ASTRASCHOOL_MOBILE_PAIRING_TOKEN=<redacted>
```

Use a random token with at least 32 characters. Without one, the server
refuses to expose itself. Then run the production build (`pnpm build` and
`pnpm start`) and open the PC address on the phone. On the first visit, enter
the token on the pairing screen. The token is not embedded in the app: the
server creates an `HttpOnly`, `SameSite=Strict` session cookie valid for 30
days. Rotating the token on the PC invalidates paired sessions.

For installation and service-worker registration outside `localhost`, Android
and iPhone require **HTTPS** (or a private network/secure tunnel that provides
HTTPS, such as an authenticated tunnel). Opening `http://PC-IP:3000` on the
same Wi-Fi may load the interface and pair, but the browser may not offer
installation or a service worker. Do not expose the port directly to the
internet without HTTPS and a clear understanding of the risk: authenticated
routes include local lab features.

- **Android/Chrome:** open the HTTPS address, tap **Install** when AstraSchool
  or Chrome offers it, or use the browser menu > **Install app/Add to Home
  screen**.
- **iPhone/Safari:** open the HTTPS address, tap **Share** > **Add to Home
  Screen** > **Add**.

## Environment variables

The documented variables are in [`.env.example`](.env.example):

| Variable | Purpose |
|---|---|
| `OPENROUTER_API_KEY` | Main AI key, used only on the server |
| `OPENROUTER_API_KEY_2` | Optional alternative key |
| `DATABASE_URL` | Optional MySQL connection |
| `PORT` | Preferred server port |
| `JWT_SECRET` | Secret used by the authentication infrastructure |
| `BUILT_IN_FORGE_API_URL` | Optional Forge integration URL |
| `BUILT_IN_FORGE_API_KEY` | Optional Forge integration key |
| `OAUTH_SERVER_URL` | Optional OAuth server |
| `OWNER_OPEN_ID` | Optional owner identifier |
| `VITE_APP_ID` | Optional public application identifier |
| `VITE_OAUTH_PORTAL_URL` | Optional OAuth portal |
| `ASTRASCHOOL_DADOS` | Local student data folder |
| `ASTRASCHOOL_WORKSPACE` | Local workspace folder |
| `ASTRASCHOOL_MOBILE_MODE` | Opt-in for phone PWA access; off by default |
| `ASTRASCHOOL_MOBILE_PAIRING_TOKEN` | Long pairing token, required in mobile mode |
| `ASTRASCHOOL_HOST` | Network interface in mobile mode (`0.0.0.0` only in that mode) |
| `ASTRASCHOOL_MOBILE_SECURE_COOKIE` | Forces the `Secure` cookie behind HTTPS/a tunnel |

Only the OpenRouter key is required for LIA's main features. The other variables are
optional or belong to infrastructure integrations.

## Database

The MySQL database is **optional**. Without `DATABASE_URL`, the platform works with
study data persisted locally by the browser and the vault.

When a database is configured, the current schema is in `drizzle/schema.ts`, and
migrations can be generated and applied with:

```bash
pnpm db:push
```

The versioned schema currently contains the users table used by the authentication
infrastructure. Courses, progress, and other study data do not depend on this database.

## Project status and limitations

- It is a local study and portfolio application, not a public multi-user service.
- LIA's features depend on the availability and limits of OpenRouter's models. Free
  models can leave the catalog, get congested, or hit the account's daily quota.
- Quotes depend on external APIs and can be delayed or unavailable.
- Python via Pyodide can be slow on the first run because the environment has to load
  in the browser.
- Java, C#, C++, C, Go, Rust, PHP, Ruby, Kotlin, Swift, Shell/Bash, and Verse do not
  run inside AstraSchool.
- The MySQL database and part of the OAuth infrastructure are optional and are not the
  core of the current product.
- Local data stays on the student's machine; backing up the `dados/` folder remains
  the user's responsibility.

## License

`package.json` declares the **MIT** license.
