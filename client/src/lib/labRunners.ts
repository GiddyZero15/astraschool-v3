/**
 * Motores de execução do laboratório.
 *
 * Tudo aqui roda dentro do navegador do aluno — nada é enviado para servidor
 * nenhum e nada precisa estar instalado na máquina. Isso é deliberado: a
 * plataforma é distribuída para pessoas cujo computador não tem compilador
 * algum, e um laboratório que só funciona "se você instalar o Go antes" é um
 * laboratório que não funciona.
 *
 * - JavaScript: Worker isolado, com limite de tempo.
 * - TypeScript: o compilador oficial remove os tipos e o JavaScript resultante
 *   roda no mesmo Worker. É exatamente o que o `tsx` faz — e, como lá, os tipos
 *   não são conferidos na execução.
 * - SQL: SQLite compilado para WebAssembly, banco novo e em memória a cada
 *   execução.
 */

export type RunResult = {
  output: string;
  error: string | null;
  /** Linha do código do aluno, quando o motor sabe apontá-la. */
  line?: number | null;
};

const TIMEOUT_MS = 10000;

export function runJavaScriptInWorker(code: string): Promise<RunResult> {
  const workerCode = `self.onmessage = ({data}) => { const logs=[]; const put=(...args)=>logs.push(args.map(v=>{try{return typeof v==='string'?v:JSON.stringify(v)}catch{return String(v)}}).join(' ')); try { const fn = new Function('console', '"use strict";\\n' + data); const result = fn({log:put,info:put,warn:put,error:put}); if (result !== undefined) put('→', result); self.postMessage({output:logs.join('\\n'),error:null}); } catch(error) { self.postMessage({output:logs.join('\\n'),error:error instanceof Error?error.message:String(error)}); } };`;
  const worker = new Worker(URL.createObjectURL(new Blob([workerCode], { type: "text/javascript" })));
  return new Promise((resolve) => {
    const timeout = window.setTimeout(() => { worker.terminate(); resolve({ output: "", error: "A execução passou de 10 segundos e foi interrompida — normalmente isso é um laço que nunca termina." }); }, TIMEOUT_MS);
    worker.onmessage = (event) => { window.clearTimeout(timeout); worker.terminate(); resolve(event.data as RunResult); };
    worker.onerror = (event) => { window.clearTimeout(timeout); worker.terminate(); resolve({ output: "", error: event.message || "Não foi possível executar o código." }); };
    worker.postMessage(code);
  });
}

// -------------------------------------------------------------------- Python

type Pyodide = {
  setStdout: (options: { batched: (line: string) => void }) => void;
  setStderr: (options: { batched: (line: string) => void }) => void;
  setStdin?: (options: { stdin: () => string | null }) => void;
  runPythonAsync: (code: string) => Promise<unknown>;
};
type PyodideLoader = (options: { indexURL: string }) => Promise<Pyodide>;
const PYODIDE_URL = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";

let pyodidePromise: Promise<Pyodide> | null = null;
/** Já foi baixado nesta sessão? Usado só para escolher a mensagem de espera. */
export function pythonIsWarm(): boolean { return pyodidePromise !== null; }

function loadPyodide(): Promise<Pyodide> {
  if (!pyodidePromise) {
    pyodidePromise = new Promise<Pyodide>((resolve, reject) => {
      const existing = (window as unknown as { loadPyodide?: PyodideLoader }).loadPyodide;
      if (existing) { void existing({ indexURL: PYODIDE_URL }).then(resolve, reject); return; }
      const script = document.createElement("script");
      script.src = `${PYODIDE_URL}pyodide.js`;
      script.onload = () => {
        const loader = (window as unknown as { loadPyodide?: PyodideLoader }).loadPyodide;
        loader ? void loader({ indexURL: PYODIDE_URL }).then(resolve, reject) : reject(new Error("Python indisponível."));
      };
      script.onerror = () => reject(new Error("Não foi possível carregar o Python. Verifique sua conexão."));
      document.head.appendChild(script);
    });
  }
  return pyodidePromise;
}

export async function runPython(code: string): Promise<RunResult> {
  try {
    const python = await loadPyodide();
    let output = "";
    python.setStdout({ batched: (line) => { output += `${line}\n`; } });
    python.setStderr({ batched: (line) => { output += `${line}\n`; } });
    // Sem isto, um input() no exercício congelaria a aba inteira.
    python.setStdin?.({ stdin: () => { throw new Error("Este laboratório não lê teclado. Troque input() por um valor fixo, por exemplo: nome = \"Igor\"."); } });
    await python.runPythonAsync(code);
    return { output: output.trim() || "(sem saída — use print())", error: null };
  } catch (error) {
    return { output: "", error: error instanceof Error ? error.message : String(error) };
  }
}

// ---------------------------------------------------------------- TypeScript

type TsDiagnostic = { start?: number; category?: number; messageText?: unknown };
type TsCompiler = { transpileModule: (input: string, options: unknown) => { outputText: string; diagnostics?: TsDiagnostic[] } };

let compilerPromise: Promise<TsCompiler> | null = null;
function loadTypeScriptCompiler(): Promise<TsCompiler> {
  // Chunk separado: o compilador só é baixado quando alguém escolhe TypeScript.
  if (!compilerPromise) compilerPromise = import("typescript").then((mod) => (mod.default ?? mod) as unknown as TsCompiler);
  return compilerPromise;
}

/** Achata o `messageText` do TypeScript, que às vezes vem em cadeia. */
export function diagnosticText(messageText: unknown): string {
  if (typeof messageText === "string") return messageText;
  if (messageText && typeof messageText === "object") {
    const chain = messageText as { messageText?: unknown; next?: unknown[] };
    const head = typeof chain.messageText === "string" ? chain.messageText : "";
    const rest = Array.isArray(chain.next) ? chain.next.map(diagnosticText).filter(Boolean) : [];
    return [head, ...rest].filter(Boolean).join(" ");
  }
  return String(messageText ?? "");
}

/** Converte a posição em caracteres devolvida pelo compilador em número de linha. */
export function lineOfOffset(code: string, offset: number | undefined): number | null {
  if (typeof offset !== "number" || offset < 0) return null;
  return code.slice(0, offset).split("\n").length;
}

export async function runTypeScript(
  code: string,
  deps: { loadCompiler?: () => Promise<TsCompiler>; runJs?: (js: string) => Promise<RunResult> } = {},
): Promise<RunResult> {
  const loadCompiler = deps.loadCompiler ?? loadTypeScriptCompiler;
  const runJs = deps.runJs ?? runJavaScriptInWorker;
  let javascript: string;
  try {
    const ts = await loadCompiler();
    // ESNext em ambos: o Worker executa o resultado direto, sem empacotador.
    const compiled = ts.transpileModule(code, { compilerOptions: { target: 99, module: 99 }, reportDiagnostics: true });
    const errors = (compiled.diagnostics ?? []).filter((diagnostic) => diagnostic.category === 1);
    const first = errors[0];
    if (first) {
      return { output: "", error: `Erro de sintaxe: ${diagnosticText(first.messageText)}`, line: lineOfOffset(code, first.start) };
    }
    javascript = compiled.outputText;
  } catch (error) {
    return { output: "", error: `Não foi possível preparar o TypeScript: ${error instanceof Error ? error.message : String(error)}` };
  }
  return runJs(javascript);
}

// ----------------------------------------------------------------------- SQL

type SqlTable = { columns: string[]; values: unknown[][] };
type SqlDatabase = { exec: (sql: string) => SqlTable[]; getRowsModified: () => number; close: () => void };
type SqlEngine = { Database: new () => SqlDatabase };

let enginePromise: Promise<SqlEngine> | null = null;
function loadSqlEngine(): Promise<SqlEngine> {
  if (!enginePromise) {
    enginePromise = (async () => {
      // O .wasm é servido pela própria aplicação — sem CDN, funciona offline.
      const [sqlModule, wasm] = await Promise.all([import("sql.js"), import("sql.js/dist/sql-wasm.wasm?url")]);
      const init = (sqlModule.default ?? sqlModule) as unknown as (config: { locateFile: () => string }) => Promise<SqlEngine>;
      return init({ locateFile: () => wasm.default });
    })();
  }
  return enginePromise;
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (value instanceof Uint8Array) return "(binário)";
  return String(value);
}

/** Desenha o resultado como tabela alinhada — é assim que um cliente SQL mostra. */
export function formatSqlTable(table: SqlTable): string {
  const rows = table.values.map((row) => table.columns.map((_, index) => cellText(row[index])));
  const widths = table.columns.map((column, index) => Math.max(column.length, ...rows.map((row) => (row[index] ?? "").length)));
  const draw = (cells: string[]) => cells.map((cell, index) => cell.padEnd(widths[index] ?? 0)).join(" | ").trimEnd();
  const separator = widths.map((width) => "-".repeat(width)).join("-+-");
  return [draw(table.columns), separator, ...rows.map(draw), "", `${rows.length} linha(s)`].join("\n");
}

export async function runSql(code: string, loadEngine: () => Promise<SqlEngine> = loadSqlEngine): Promise<RunResult> {
  let database: SqlDatabase;
  try {
    const engine = await loadEngine();
    database = new engine.Database();
  } catch (error) {
    return { output: "", error: `Não foi possível carregar o SQLite: ${error instanceof Error ? error.message : String(error)}` };
  }
  try {
    const tables = database.exec(code);
    if (tables.length === 0) {
      const changed = database.getRowsModified();
      return { output: changed > 0 ? `Comando executado — ${changed} linha(s) afetada(s).` : "Comando executado. Nenhuma linha foi devolvida.", error: null };
    }
    return { output: tables.map(formatSqlTable).join("\n\n"), error: null };
  } catch (error) {
    return { output: "", error: error instanceof Error ? error.message : String(error) };
  } finally {
    database.close();
  }
}

/**
 * Executa no motor certo. Vive aqui, e não no laboratório, porque os
 * exercícios dentro da aula também rodam código — e dois despachantes iguais
 * acabariam divergindo.
 */
export function executar(engine: "javascript" | "typescript" | "python" | "sql", code: string): Promise<RunResult> {
  if (engine === "python") return runPython(code);
  if (engine === "typescript") return runTypeScript(code);
  if (engine === "sql") return runSql(code);
  return runJavaScriptInWorker(code);
}
