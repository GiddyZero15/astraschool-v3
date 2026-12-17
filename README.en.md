# AstraSchool V3

[Português](README.md) | **English**

A study platform built around **LIA**, an AI tutor that assesses the student's level,
designs complete modules, writes the lessons, grades exercises, and tracks progress
over time.

It runs in two ways:

- **Independent phone mode:** **[open/install AstraSchool](https://giddyzero15.github.io/astraschool-v3/)**.
  GitHub Pages serves only the static interface; each person uses their own OpenRouter
  key and data stays on that device, with no one's PC left on.
- **Local PC mode:** an Express server on the student's machine, the key in
  `.env.local`, a disk mirror of the data, and workspace/terminal features.

> **Created by GiddyZero15 — Igor Lima Oliveira**, solo developer.
> A study and portfolio project, built as a complete application — not just a
> screen wired to an AI API.

**Current version / Versão atual: v3.5.1** — AstraSchool Mobile (PWA) — version 3.5.1 ·
AstraSchool Desktop (local) — version 3.5.1. What changed in each version is in
[CHANGELOG.md](CHANGELOG.md).

## What's new in v3.5.1

**Fix: leaving the page no longer stops the AI**, phone and PC. The **LIA
chat**, **GDZ**, **Atlas**, the **Project Builder**, the **adaptive plan**
and **asking LIA inside the spreadsheet** (portfolio and finances) now run
in the background, like lessons already did: switching tabs midway does not
lose the reply, the creation, the module, the project, the plan or the
cells — when you come back, the screen shows the progress, the finished
result or the error. Clicking again while the AI is working **does not
duplicate the call or the quota**, and GDZ's **cancel generation** keeps
working if you left and came back midway. Honesty: background work lives
while the app is open; closing the app or reloading the page midway still
interrupts the in-flight request (whatever was already saved stays saved).
Nothing was cut. Details in Portuguese and English in
[CHANGELOG.md](CHANGELOG.md).

## What's new in v3.5.0

**GDZ — a living generator, only in the creator area**: ask for a tool, a
block or a plugin and it creates, recreates and deletes inside an isolated
box — tabs within tabs, a live preview, editing by conversation, export as
`.zip` and import back, phone and PC. **A new engine, built from scratch**
(its own schema, sandbox and create → validate → fix → recreate cycle),
reusing only your key, the live-catalog engine queue, the vault and the
quota, with the cost shown before each generation. "Create almost a VS
Code" becomes a working editor in the box; "create a plugin" becomes the
complete project, exportable to install outside. Honesty: it is not
Microsoft's VS Code, it installs no programs, it runs nothing outside the
box, and each generation spends a request from your quota.

**Truly structural themes**, always in the original colors: **Social**
becomes a feed with a floating dock, **Material** becomes a grid with a
narrow 116px rail, **Fluent** becomes a segmented acrylic list,
**Terminal** becomes a window with a horizontal menu (top tabs on the
phone) and **Creator** becomes a poster with an offset grid. The
**Original** theme remains identical. **Cover art for all 9 areas
redone** as SVG drawn inside the app, with higher quality and no external
image or third-party brand. The **creator area** was rebuilt as a
**creator plate**: blue-striped rails, a purple neon thread, a fixed navy
background and a signature plate. In **GDZ**, the cost is now honest and
shown up front — **1 to 3 rounds** per generation, with a notice when the
queue switches engines —, a **plugin never runs in the preview** (it is a
project to export and install outside), **network permission is per
creation** and the **.zip round-trips preserving the creation's
identity**. **Bugs and readability**: the primary button that vanished on
the phone was fixed, market analysis went from 1.14:1 to 10.41:1
contrast, gradients and accents are now at 4.5:1 or more, keyboard focus
is visible and dozens of contrast issues were fixed. Honesty: in this
version the new screens have not yet been checked with visual
screenshots, and GDZ generation has not yet been tested with a real key.
Nothing was cut. Details in Portuguese and English in
[CHANGELOG.md](CHANGELOG.md).

## What's new in v3.4.0

**Six themes that change the whole layout**: Original (default), Social
(Meta-inspired), Material (Google-inspired), Fluent (Windows-inspired),
Terminal (Linux-inspired) and **Creator**, with blue stripes and purple
neon on the sides. **Six new areas**: Marketing, General Knowledge,
Economics, Financial Education, Business Administration and Languages,
each with cover art, tracks and projects — no promised gains, education
separated from investment advice. **Explicit student profile** in LIA's
Brain, **guided first opening**, **backup reminder**, **creator tab** with
blue stripes (version, GiddyZero15 — Igor Lima Oliveira, solo developer,
what's new and links) and **Creator Mode — explore everything** at the
maximum potential your own key allows, without bypassing quota or unlocking
paid models without credit. Nothing was cut. Details in Portuguese and
English in [CHANGELOG.md](CHANGELOG.md).


## What's new in v3.3.0

Phone and PC together: **illustrated area covers** (Software Engineering,
Fortnite · UEFN and Investments) drawn inside the app, with no external
image and no third-party brand — a swipeable shelf on the phone and an
illustrated banner in each area on PC; **no more giant gray areas**;
**fluid navigation** with a floating bar, swipe to switch tabs, a
predictable back button and, on PC, a floating side dock in the Meta theme;
**“Atlas — build a module”** visible in the menu and highlighted on the
Today screen; a **folder/.zip reader** in “My code”, with a file tree, cost
preview, secrets never read and a guided roadmap to remake the project; and
**color harmony** in the diagnostic, selections and the Project Builder.
Nothing was cut. Details in Portuguese and English in
[CHANGELOG.md](CHANGELOG.md).

## What's new in v3.2.0

New mobile interface, wired to the real features: a **theme engine** with a
picker saved on the device — **AstraSchool original** (the default, identical
to before) and the **Meta** theme, with floating bottom navigation (Home,
Study, LIA, Progress, More), real search across your modules, area circles
with real progress and rounded cards, always in the original colors. New
screens: **Chat with LIA** (a real chat, with your own key and the Brain's
memory), **Progress** and **More** with every tool. No feature was cut.
Details in Portuguese and English in [CHANGELOG.md](CHANGELOG.md).

## What's new in v3.1.0

Free engines under control: a **quota meter** on the "LIA key and engine"
screen (the account's official OpenRouter counter, or this device's estimate
labeled as an estimate), an honest explanation of the limit (20
requests/minute and 50/day without credits; a one-time US$ 10 purchase raises
it to 1,000/day — optional, with no "unlimited" promises), a smart wait on
the per-minute limit, less invisible spending by LIA's memory, and a local
cache for repeatable answers. Details in English and Portuguese in
[CHANGELOG.md](CHANGELOG.md).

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

On the PC, OpenRouter keys live only on the server. In independent phone mode, calls go
directly from the device to OpenRouter with the person's own key. In both modes, LIA's
queue:

- picks models according to the task;
- tries alternative engines when a call fails (and alternative keys on the PC);
- distinguishes model failures, key failures, and quota limits;
- repairs broken JSON responses, or JSON wrapped in extra text, before validation;
- queries a live catalog of free models and their availability.

The catalog and selection rules live in `shared/liaMotores.ts`, shared between client
and server.

### Local persistence with a vault

Screens use `localStorage`. On the PC, a layer called the **vault** (*cofre*) mirrors
the student's data into local files under `dados/`, with backups. In independent phone
mode there is no server or synchronization: data stays in that device's browser/app,
overflow goes to IndexedDB on the same device, and moving phones/browsers uses the
exportable backup — which never includes the key.

The `dados/` folder contains personal study information and is **not versioned**.

### A protected local server

The server listens on `127.0.0.1`. A protection layer refuses requests whose origin or
host does not match the application itself, reducing the risk of another website open
in the browser trying to reach the local AI, file, and lab routes.

### Tests

The repository has **85 test files** and **893 test cases** written with Vitest and
Testing Library.

Tests focus mainly on the parts that can fail silently: the spreadsheet engine, course
generation, practice and review, persistence, proxies, market, lab, Atlas, the project
builder, and shared rules.

## Stack

| Part | Technologies |
|---|---|
| Interface | React 19, TypeScript, Vite, Tailwind CSS, Radix UI, Lucide |
| Client state and data | `localStorage`/IndexedDB, Zod |
| Server | Node.js, Express, tRPC |
| AI | OpenRouter: PC proxy or direct calls with the person’s own key on the phone |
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

## Independent PWA on Android and iPhone

**Installable link:** https://giddyzero15.github.io/astraschool-v3/

This is the **each phone independent** mode: GitHub Pages hosts only the static
interface files. There is no AstraSchool server, no PC needs to stay on, and no one
else's key is embedded. LIA talks directly from the phone to OpenRouter using the
account of the person using it.

### Install

Shareable visual guide for phone users (in Portuguese):
**[how to install AstraSchool and set up LIA](https://giddyzero15.github.io/astraschool-v3/baixar.html)**.

- **Android/Chrome:** open the link, tap **Install** when AstraSchool or Chrome offers
  it, or use the browser menu > **Install app/Add to Home screen**.
- **iPhone/Safari:** open the link, tap **Share** > **Add to Home Screen** > **Add**.

Installing is optional: the link also works directly in the browser.

### Set up your own LIA key

1. Create an account/key at https://openrouter.ai/keys. Recommended: create the key
   with a **spending limit** on OpenRouter.
2. In AstraSchool, open **CHAVE E MOTOR** (“Key and engine”) at the top.
3. Paste the key into the masked field, choose **Remember on this device** or **This
   session only**, and tap **Save and test** (or **Save key and engine** in the footer).
4. To remove it, return to the same screen and tap **Delete key**.

The screen shows free engines from the live catalog, but usage counts against the
person's account quota; any credits consumed belong to that account. The key stays only
on that device/browser, outside the exportable backup, and never goes to GitHub or an
AstraSchool server. Remembering it on the device is convenience, not a strong vault:
anyone with access to the unlocked browser can use the app; session-only disappears when
the browser/app closes.

### Where data lives and what works offline

Courses, LIA's Brain, schedule, finances, spreadsheet, portfolio, and progress stay on
this device (`localStorage`, with IndexedDB for overflow). **There is no automatic
synchronization:** switching phones or browsers does not carry data by itself. Use
**Your data > Download backup** on the old device and **Import backup** on the new one;
the file does not include the key, so the key is entered again on the new device.

Offline, after the first visit, the stored interface and data already on the device
open; saved lessons/material, schedule, finances, spreadsheet, and the JS/TS/SQL lab
remain usable as already loaded. LIA, the engine catalog, market data, link reading,
GitHub, and Python's first load need internet. LIA/market/GitHub responses and any key
or student data never enter the service-worker cache.

### Real limitations of independent mode

- Without an OpenRouter key, LIA does not answer; the local remainder still opens.
- Free engines can get congested, leave the catalog, or hit the account quota.
- Direct market data: FX and crypto come from public sources; stocks use the public
  source when it allows access without a token. A symbol without a quote is shown as
  such — the app does not invent prices; the manual portfolio remains saved.
- Link reading tries directly from the phone. A site that blocks cross-origin reading
  (CORS), requires login, or is video/PDF needs the real alternative: open the original,
  copy the text, and paste it into AstraSchool.
- My code accepts files/folders chosen on this device and **public** GitHub repositories
  directly; private repositories do not open without an account/token and GitHub limits
  public queries per hour. A typed PC folder path cannot be read.
- Lab: JavaScript, TypeScript, Python, and SQL run on the device. Python downloads
  Pyodide (about 10 MB) the first time. Other languages are for writing,
  downloading/copying, and LIA analysis. There is no opening a PC terminal, folder, or
  VS Code.
- Clearing browser/app data can erase that device's study data. A downloaded backup is
  the copy the person controls.

### Difference from local PC mode

|  | Independent phone | Local PC |
|---|---|---|
| Hosting | GitHub Pages, interface only | Express server on the machine |
| LIA key | The person's own, on the device | In the PC's `.env.local` |
| Data | On this device; manual backup | Browser + mirror under `dados/` |
| PC left on | Not required | Required for LIA/local routes |
| Workspace/terminal/VS Code | No | Yes |
| Typed folder path | No | Yes |
| Link reading | Direct when the site allows; otherwise paste text | Through the local server |
| Market | Direct public sources, with limits | Local proxy |

The older phone-to-PC pairing mode still exists for local use: set
`ASTRASCHOOL_MOBILE_MODE=1` and a random 32+ character
`ASTRASCHOOL_MOBILE_PAIRING_TOKEN` in `.env.local`, run `pnpm build` + `pnpm start`, and
open the PC address behind HTTPS/a secure tunnel. It is optional and is not used by the
GitHub Pages link.

To generate the Pages artifact locally:

```bash
pnpm build:pages
```

## Environment variables

The documented variables are in [`.env.example`](.env.example):

| Variable | Purpose |
|---|---|
| `OPENROUTER_API_KEY` | Main AI key in PC mode, used only on the server |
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

- It is a study and portfolio application with local and independent PWA modes, not a
  public multi-user service with accounts or synchronization.
- LIA's features depend on the availability and limits of OpenRouter's models. Free
  models can leave the catalog, get congested, or hit the account's daily quota.
- Quotes depend on external APIs and can be delayed or unavailable.
- Python via Pyodide can be slow on the first run because the environment has to load
  in the browser.
- Java, C#, C++, C, Go, Rust, PHP, Ruby, Kotlin, Swift, Shell/Bash, and Verse do not
  run inside AstraSchool.
- The MySQL database and part of the OAuth infrastructure are optional and are not the
  core of the current product.
- In independent mode, data and key stay on the person's device; without a downloaded
  backup, clearing the browser/app can erase study data. On the PC, backing up `dados/`
  remains the user's responsibility.

## License

`package.json` declares the **MIT** license.
