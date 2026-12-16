import type { Express, NextFunction, Request, Response } from "express";

/**
 * Só a própria tela do ASTRASCHOOL fala com a API.
 *
 * O servidor roda na máquina do aluno e tem rotas que gravam um arquivo de
 * código e abrem um terminal rodando esse arquivo (o laboratório). Sem esta
 * guarda, qualquer site aberto no navegador enquanto o app estava no ar podia
 * mandar um formulário para http://127.0.0.1:3020 — formulário comum não
 * passa pela checagem de CORS — gravar um script e mandar executá-lo. Também
 * dava para gastar a cota da LIA com as chaves do aluno.
 *
 * Três barreiras, todas baratas:
 * - Host local: barra o "DNS rebinding", em que um domínio de fora passa a
 *   apontar para 127.0.0.1 e o navegador o trata como mesma origem.
 * - Origem: pedido que muda alguma coisa, vindo de outra página, é recusado.
 * - JSON: formulário HTML não consegue mandar `application/json` sem passar
 *   pela checagem de CORS, que este servidor não libera para ninguém.
 */

const HOSTS_LOCAIS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

function nomeDoHost(valor: string): string | null {
  try {
    return new URL(`http://${valor}`).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function hostLocal(host: string | undefined): boolean {
  const nome = host ? nomeDoHost(host) : null;
  return Boolean(nome && HOSTS_LOCAIS.has(nome));
}

const METODOS_SEGUROS = new Set(["GET", "HEAD", "OPTIONS"]);

export function motivoDeRecusa(pedido: { method: string; host?: string; origin?: string; contentType?: string; temCorpo: boolean }): string | null {
  if (!hostLocal(pedido.host)) return "host";
  if (METODOS_SEGUROS.has(pedido.method.toUpperCase())) return null;
  if (pedido.origin !== undefined) {
    let origem: URL;
    try {
      origem = new URL(pedido.origin);
    } catch {
      return "origem";
    }
    // Mesma máquina E mesma porta: outro app local também não manda aqui.
    if (!HOSTS_LOCAIS.has(origem.hostname.toLowerCase()) || origem.host.toLowerCase() !== (pedido.host ?? "").toLowerCase()) return "origem";
  }
  if (pedido.temCorpo && !(pedido.contentType ?? "").toLowerCase().startsWith("application/json")) return "formato";
  return null;
}

export function registerLocalGuard(app: Express) {
  app.use("/api", (req: Request, res: Response, next: NextFunction) => {
    const motivo = motivoDeRecusa({
      method: req.method,
      host: req.headers.host,
      origin: typeof req.headers.origin === "string" ? req.headers.origin : undefined,
      contentType: req.headers["content-type"],
      temCorpo: Number(req.headers["content-length"] ?? 0) > 0 || req.headers["transfer-encoding"] !== undefined,
    });
    if (!motivo) return next();
    console.warn(`[servidor] pedido recusado (${motivo}): ${req.method} ${req.originalUrl} host=${req.headers.host ?? "-"} origem=${req.headers.origin ?? "-"}`);
    res.status(403).json({ error: "Pedido recusado: só a própria tela do ASTRASCHOOL pode usar este servidor." });
  });
}
