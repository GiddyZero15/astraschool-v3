import { jsxLocPlugin } from "@builder.io/vite-plugin-jsx-loc";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin, type ViteDevServer } from "vite";

// =============================================================================
// Coletor de logs do navegador (Equipe Zeros) - plugin de desenvolvimento
// Grava os logs do navegador em arquivo, cortando quando passa do tamanho.
// Vale só em desenvolvimento; nada disso vai para o app do aluno.
// =============================================================================

const PROJECT_ROOT = import.meta.dirname;
const LOG_DIR = path.join(PROJECT_ROOT, ".zeros-logs");
const MAX_LOG_SIZE_BYTES = 1 * 1024 * 1024; // 1MB per log file
const TRIM_TARGET_BYTES = Math.floor(MAX_LOG_SIZE_BYTES * 0.6); // Trim to 60% to avoid constant re-trimming

type LogSource = "browserConsole" | "networkRequests" | "sessionReplay";

function ensureLogDir() {
  if (!fs.existsSync(LOG_DIR)) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  }
}

function trimLogFile(logPath: string, maxSize: number) {
  try {
    if (!fs.existsSync(logPath) || fs.statSync(logPath).size <= maxSize) {
      return;
    }

    const lines = fs.readFileSync(logPath, "utf-8").split("\n");
    const keptLines: string[] = [];
    let keptBytes = 0;

    // Keep newest lines (from end) that fit within 60% of maxSize
    const targetSize = TRIM_TARGET_BYTES;
    for (let i = lines.length - 1; i >= 0; i--) {
      const lineBytes = Buffer.byteLength(`${lines[i]}\n`, "utf-8");
      if (keptBytes + lineBytes > targetSize) break;
      keptLines.unshift(lines[i]);
      keptBytes += lineBytes;
    }

    fs.writeFileSync(logPath, keptLines.join("\n"), "utf-8");
  } catch {
    /* ignore trim errors */
  }
}

function writeToLogFile(source: LogSource, entries: unknown[]) {
  if (entries.length === 0) return;

  ensureLogDir();
  const logPath = path.join(LOG_DIR, `${source}.log`);

  // Format entries with timestamps
  const lines = entries.map((entry) => {
    const ts = new Date().toISOString();
    return `[${ts}] ${JSON.stringify(entry)}`;
  });

  // Append to log file
  fs.appendFileSync(logPath, `${lines.join("\n")}\n`, "utf-8");

  // Trim if exceeds max size
  trimLogFile(logPath, MAX_LOG_SIZE_BYTES);
}

/**
 * Plugin do Vite que recolhe os logs do navegador em desenvolvimento.
 * - POST /__zeros__/logs: o navegador manda os logs, gravados em arquivo
 * - Arquivos: browserConsole.log, networkRequests.log, sessionReplay.log
 * - Cortado sozinho ao passar de 1 MB (mantém os mais recentes)
 */
function vitePluginZerosDebugCollector(): Plugin {
  return {
    name: "zeros-debug-collector",

    transformIndexHtml(html) {
      if (process.env.NODE_ENV === "production") {
        return html;
      }
      return {
        html,
        tags: [
          {
            tag: "script",
            attrs: {
              src: "/__zeros__/debug-collector.js",
              defer: true,
            },
            injectTo: "head",
          },
        ],
      };
    },

    configureServer(server: ViteDevServer) {
      // POST /__zeros__/logs: Browser sends logs (written directly to files)
      server.middlewares.use("/__zeros__/logs", (req, res, next) => {
        if (req.method !== "POST") {
          return next();
        }

        const handlePayload = (payload: any) => {
          // Write logs directly to files
          if (payload.consoleLogs?.length > 0) {
            writeToLogFile("browserConsole", payload.consoleLogs);
          }
          if (payload.networkRequests?.length > 0) {
            writeToLogFile("networkRequests", payload.networkRequests);
          }
          if (payload.sessionEvents?.length > 0) {
            writeToLogFile("sessionReplay", payload.sessionEvents);
          }

          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ success: true }));
        };

        const reqBody = (req as { body?: unknown }).body;
        if (reqBody && typeof reqBody === "object") {
          try {
            handlePayload(reqBody);
          } catch (e) {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ success: false, error: String(e) }));
          }
          return;
        }

        let body = "";
        req.on("data", (chunk) => {
          body += chunk.toString();
        });

        req.on("end", () => {
          try {
            const payload = JSON.parse(body);
            handlePayload(payload);
          } catch (e) {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ success: false, error: String(e) }));
          }
        });
      });
    },
  };
}

// O plugin de runtime do template de origem saiu daqui: não fazia falta
// nenhuma para o app rodar local e carregava o nome da plataforma para dentro
// do projeto. A dependência também foi removida do package.json.

const modoIndependente = ["1", "true"].includes(
  String(process.env.VITE_ASTRASCHOOL_STANDALONE ?? "").toLowerCase(),
);

function normalizarBase(valor: string | undefined): string {
  const base = valor?.trim() || (modoIndependente ? "/astraschool-v3/" : "/");
  if (base === "." || base === "./") return "./";
  return `/${base.replace(/^\/+|\/+$/g, "")}/`.replace("//", "/");
}

/** O coletor de debug é ferramenta de desenvolvimento: nunca vai no artefato. */
function removerDebugCollectorDoBuild(): Plugin {
  let outDir = "";
  return {
    name: "astraschool-remover-debug-collector",
    apply: "build",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      if (outDir) fs.rmSync(path.join(outDir, "__zeros__"), { recursive: true, force: true });
    },
  };
}

export default defineConfig(({ command }) => ({
  // GitHub Pages serve o projeto em /astraschool-v3/; no PC a raiz continua /.
  base: normalizarBase(process.env.VITE_BASE_PATH),
  plugins: [
    react(),
    tailwindcss(),
    ...(command === "serve" ? [jsxLocPlugin(), vitePluginZerosDebugCollector()] : []),
    removerDebugCollectorDoBuild(),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets"),
    },
  },
  envDir: path.resolve(import.meta.dirname),
  root: path.resolve(import.meta.dirname, "client"),
  publicDir: path.resolve(import.meta.dirname, "client", "public"),
  build: {
    outDir: process.env.ASTRASCHOOL_OUT_DIR
      ? path.resolve(import.meta.dirname, process.env.ASTRASCHOOL_OUT_DIR)
      : path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    host: true,
    // O app roda na máquina do aluno; os domínios da nuvem do template não
    // serviam para nada aqui.
    allowedHosts: ["localhost", "127.0.0.1"],
    fs: {
      strict: true,
      deny: ["**/.*"],
    },
  },
}));
