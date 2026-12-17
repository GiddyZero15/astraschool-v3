import type { Express, Request, Response } from "express";
import { extractReadableText } from "../shared/readerText";

export { extractReadableText };

/**
 * Leitor de páginas.
 *
 * O navegador não consegue buscar o conteúdo de outro site (CORS), então o
 * servidor busca, limpa o HTML e devolve texto — que a LIA usa para resumir e
 * transformar em material de estudo, sempre mantendo o link da fonte.
 */

const MAX_BYTES = 1_500_000;
const MAX_CHARS = 12_000;
const TIMEOUT_MS = 15_000;

/** Só http(s) e nada de endereço interno — evita usar o servidor como ponte. */
export function isReadableUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;

  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal")) return false;
  if (/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(host)) {
    const [a, b] = host.split(".").map(Number) as [number, number];
    if (a === 127 || a === 10 || a === 0 || a === 169) return false;
    if (a === 192 && b === 168) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
  }
  // IPv6 literal (`[::1]`, `[::ffff:7f00:1]`, `[fd00::1]`): nenhuma página de
  // estudo é servida assim, e cobrir cada faixa interna em IPv6 à mão é pedir
  // para esquecer uma.
  if (host.startsWith("[") || host === "::1") return false;
  return true;
}

const MAX_REDIRECIONAMENTOS = 5;

/**
 * Busca seguindo redirecionamento À MÃO, rechecando cada destino.
 *
 * Com `redirect: "follow"` a checagem acima só valia para o primeiro link: um
 * endereço público que respondesse "301 → http://127.0.0.1:3020/..." (ou para
 * o roteador da casa, 192.168.0.1) era seguido sem pergunta, e o conteúdo
 * interno voltava como "texto da página".
 */
export async function buscarComRedirecionamentoSeguro(url: string, init: RequestInit, buscar: typeof fetch = fetch): Promise<globalThis.Response> {
  let atual = url;
  for (let salto = 0; salto <= MAX_REDIRECIONAMENTOS; salto++) {
    const resposta = await buscar(atual, { ...init, redirect: "manual" });
    const destino = resposta.headers.get("location");
    if (resposta.status < 300 || resposta.status >= 400 || !destino) return resposta;
    atual = new URL(destino, atual).toString();
    if (!isReadableUrl(atual)) throw new Error("redirecionamento para endereço interno");
  }
  throw new Error("redirecionamentos demais");
}

export function registerReaderRoutes(app: Express) {
  app.post("/api/read-url", async (req: Request, res: Response) => {
    const url = typeof req.body?.url === "string" ? req.body.url.trim() : "";
    if (!isReadableUrl(url)) {
      return res.status(400).json({ error: "Endereço inválido. Use um link público começando com https://" });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await buscarComRedirecionamentoSeguro(url, {
        signal: controller.signal,
        headers: { "User-Agent": "ASTRASCHOOL/1.0 (leitor de estudo)", Accept: "text/html,text/plain;q=0.9" },
      });
      if (!response.ok) {
        return res.status(502).json({ error: `A página respondeu ${response.status}. Talvez exija login.` });
      }
      const type = response.headers.get("content-type") ?? "";
      if (!type.includes("text/html") && !type.includes("text/plain")) {
        return res.status(415).json({ error: "Esse link não é uma página de texto (pode ser vídeo ou PDF)." });
      }

      // Descobre aqui se a página aceita ser exibida dentro do app, em vez de
      // deixar o navegador mostrar "conexão recusada" para o aluno.
      const xFrame = (response.headers.get("x-frame-options") ?? "").toLowerCase();
      const csp = (response.headers.get("content-security-policy") ?? "").toLowerCase();
      const frameAncestors = /frame-ancestors\s+([^;]*)/.exec(csp)?.[1]?.trim() ?? "";
      const embeddable =
        !xFrame.includes("deny") &&
        !xFrame.includes("sameorigin") &&
        !(frameAncestors !== "" && !frameAncestors.includes("*"));

      const raw = await response.text();
      const clipped = raw.length > MAX_BYTES ? raw.slice(0, MAX_BYTES) : raw;
      const { title, text } = extractReadableText(clipped);
      if (!text) return res.status(422).json({ error: "Não encontrei texto legível nessa página." });

      return res.json({ url, title, text, chars: text.length, embeddable });
    } catch (error) {
      const aborted = error instanceof Error && error.name === "AbortError";
      if (error instanceof Error && error.message.includes("interno")) {
        return res.status(400).json({ error: "Esse link redireciona para um endereço interno. Use um link público." });
      }
      return res.status(504).json({ error: aborted ? "A página demorou demais para responder." : "Não consegui abrir esse link." });
    } finally {
      clearTimeout(timer);
    }
  });
}
