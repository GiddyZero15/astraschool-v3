import { extractReadableText } from "@shared/readerText";
import { MODO_INDEPENDENTE } from "./runtimeMode";

export type PaginaLida = {
  url: string;
  title: string;
  text: string;
  chars: number;
  embeddable?: boolean;
};

const MAX_BYTES = 1_500_000;

function urlPublica(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error("Endereço inválido. Use um link público começando com https://");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Endereço inválido. Use um link público começando com https://");
  }
  return url;
}

/**
 * No PC, o servidor lê a página. No celular independente, tenta direto: só
 * funciona quando o site permite leitura por outro endereço (CORS). Se não
 * permitir, quem chama oferece colar o texto — sem proxy escondido.
 */
export async function lerPagina(rawUrl: string): Promise<PaginaLida> {
  const url = urlPublica(rawUrl);
  if (!MODO_INDEPENDENTE) {
    const resposta = await fetch("/api/read-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: url.toString() }),
    });
    const dados = (await resposta.json().catch(() => ({}))) as PaginaLida & { error?: string };
    if (!resposta.ok) throw new Error(dados.error || "Não consegui abrir esta página.");
    return dados;
  }

  let resposta: Response;
  try {
    resposta = await fetch(url.toString(), {
      headers: { Accept: "text/html,text/plain;q=0.9" },
      signal: AbortSignal.timeout(15_000),
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
  } catch {
    throw new Error("Este site não deixou o celular ler a página direto. Abra o original, copie o texto e cole aqui para a LIA estudar.");
  }
  if (!resposta.ok) {
    throw new Error(`A página respondeu ${resposta.status}. Talvez exija login; abra o original e cole o texto aqui.`);
  }
  const tipo = resposta.headers.get("content-type") ?? "";
  if (!tipo.includes("text/html") && !tipo.includes("text/plain")) {
    throw new Error("Esse link não é uma página de texto (pode ser vídeo ou PDF). Cole o texto ou envie o arquivo pelo caderno.");
  }
  const bruto = (await resposta.text()).slice(0, MAX_BYTES);
  const { title, text } = tipo.includes("text/plain")
    ? { title: url.hostname, text: bruto.trim().slice(0, 12_000) }
    : extractReadableText(bruto);
  if (!text) throw new Error("Não encontrei texto legível nessa página. Cole o texto aqui para continuar.");
  return { url: url.toString(), title: title || url.hostname, text, chars: text.length, embeddable: false };
}

export function paginaDeTextoColado(url: string, title: string, texto: string): PaginaLida {
  const limpo = texto.trim().slice(0, 12_000);
  if (limpo.length < 40) throw new Error("Cole um trecho maior do texto para a LIA conseguir estudar.");
  let endereco = url.trim();
  try {
    endereco = urlPublica(endereco).toString();
  } catch {
    endereco = "texto-colado";
  }
  return {
    url: endereco,
    title: title.trim() || "Texto colado",
    text: limpo,
    chars: limpo.length,
    embeddable: false,
  };
}
