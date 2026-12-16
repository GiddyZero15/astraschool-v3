import "dotenv/config";
import dotenv from "dotenv";
import express from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { registerLiaProxy } from "../liaProxy";
import { registerWorkspaceRoutes } from "../workspace";
import { registerAtlasRoutes } from "../atlasEngine";
import { registerProjectRoutes } from "../projectEngine";
import { registerReaderRoutes } from "../readerProxy";
import { registerMarketRoutes } from "../marketProxy";
import { clearPortFileOnExit, writePortFile } from "../portFile";
import { guardAgainstCrashes } from "../resilience";
import { mobileAccessConfig, registerMobileAccess, registerMobileAccessRoutes } from "../mobileAccess";
import { carregarCatalogo, registerMotoresRoutes } from "../motoresCatalogo";
import { registerCerebroRoutes } from "../cerebroStore";
import { registerCodigoRoutes } from "../codigoFontes";
import { registerCofreRoutes } from "../cofreStore";

dotenv.config({ path: ".env.local" });
dotenv.config();

/**
 * Padrão: só a própria máquina. O modo mobile é opt-in e só sobe com token
 * longo de pareamento; mobileAccessConfig recusa expor o servidor sem ele.
 */
const mobileAccess = mobileAccessConfig();
const HOST = mobileAccess.host;

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, HOST, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  guardAgainstCrashes(process);
  const app = express();
  const server = createServer(app);
  // Configure body parser with larger size limit for file uploads
  // Antes da leitura do corpo: pedido recusado nem chega a ser lido.
  registerMobileAccess(app, mobileAccess);
  // Só JSON: nenhuma tela manda formulário, e aceitar formulário era o que
  // deixava outro site disparar as rotas daqui sem passar pelo CORS.
  app.use(express.json({ limit: "50mb" }));
  registerMobileAccessRoutes(app, mobileAccess);
  registerStorageProxy(app);
  registerOAuthRoutes(app);
  registerLiaProxy(app);
  registerMotoresRoutes(app);
  // Já na subida: o primeiro pedido à LIA encontra a fila conferida.
  void carregarCatalogo().catch(() => undefined);
  registerAtlasRoutes(app);
  registerCerebroRoutes(app);
  registerCofreRoutes(app);
  registerCodigoRoutes(app);
  registerProjectRoutes(app);
  registerWorkspaceRoutes(app);
  registerReaderRoutes(app);
  registerMarketRoutes(app);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, HOST, () => {
    // O atalho lê esta marca para abrir ESTE servidor, e não outro que já
    // estivesse no ar numa porta vizinha.
    writePortFile(port);
    clearPortFileOnExit();
    console.log(`Server running on http://${HOST}:${port}/`);
    if (mobileAccess.enabled) console.log("Modo mobile ativo: acesso remoto à API exige pareamento.");
  });
}

startServer().catch(console.error);
