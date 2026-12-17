/**
 * A chave OpenRouter da própria pessoa, no modo independente.
 *
 * Ela mora fora dos prefixos `astraschool.`/`atlas-v2-` de propósito: o cofre
 * e o backup exportável recolhem essas chaves, e a credencial nunca pode ir
 * junto. Também não entra em log, erro, telemetria ou cache do service worker.
 *
 * Guardar no aparelho é conveniência, não cofre forte: qualquer script da
 * mesma origem consegue ler o armazenamento do navegador. Por isso a tela
 * oferece "só nesta sessão" e recomenda criar a chave com limite de gasto.
 */
export type PersistenciaDaChave = "aparelho" | "sessao";

const CHAVE_NO_APARELHO = "astra-openrouter-key-device-v1";
const CHAVE_NA_SESSAO = "astra-openrouter-key-session-v1";
const EVENTO = "astraschool:openrouter-key";

function armazenamento(tipo: PersistenciaDaChave): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return tipo === "aparelho" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function avisar() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENTO));
}

export function assinarChaveOpenRouter(ouvinte: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(EVENTO, ouvinte);
  return () => window.removeEventListener(EVENTO, ouvinte);
}

export function persistenciaDaChave(): PersistenciaDaChave | null {
  if (armazenamento("sessao")?.getItem(CHAVE_NA_SESSAO)) return "sessao";
  if (armazenamento("aparelho")?.getItem(CHAVE_NO_APARELHO)) return "aparelho";
  return null;
}

export function chaveOpenRouter(): string | null {
  const chave =
    armazenamento("sessao")?.getItem(CHAVE_NA_SESSAO) ??
    armazenamento("aparelho")?.getItem(CHAVE_NO_APARELHO) ??
    "";
  const limpa = chave.trim();
  return limpa || null;
}

export function temChaveOpenRouter(): boolean {
  return chaveOpenRouter() !== null;
}

/** Valida só a forma; quem confirma se a chave vale é o OpenRouter. */
export function validarFormatoDaChave(chave: string): string {
  const limpa = chave.trim();
  if (!limpa) throw new Error("Cole a sua chave do OpenRouter para continuar.");
  if (/\s/.test(limpa) || limpa.length < 20 || limpa.length > 512) {
    throw new Error("Essa chave não parece completa. Confira se copiou tudo, sem espaços.");
  }
  return limpa;
}

export function salvarChaveOpenRouter(chave: string, persistencia: PersistenciaDaChave): void {
  const limpa = validarFormatoDaChave(chave);
  const destino = armazenamento(persistencia);
  if (!destino) throw new Error("Este navegador não deixou guardar a chave. Tente a opção só nesta sessão.");
  // Uma casa só: trocar a persistência não deixa uma segunda cópia esquecida.
  armazenamento("aparelho")?.removeItem(CHAVE_NO_APARELHO);
  armazenamento("sessao")?.removeItem(CHAVE_NA_SESSAO);
  destino.setItem(persistencia === "aparelho" ? CHAVE_NO_APARELHO : CHAVE_NA_SESSAO, limpa);
  avisar();
}

export function apagarChaveOpenRouter(): void {
  armazenamento("aparelho")?.removeItem(CHAVE_NO_APARELHO);
  armazenamento("sessao")?.removeItem(CHAVE_NA_SESSAO);
  avisar();
}

/**
 * Confere a chave sem gastar modelo: o OpenRouter devolve os dados da própria
 * chave. A resposta não é guardada nem mostrada com a credencial.
 */
export async function testarChaveOpenRouter(
  chave = chaveOpenRouter(),
  buscar: typeof fetch = fetch,
): Promise<void> {
  if (!chave) throw new Error("Configure a sua chave do OpenRouter primeiro.");
  let resposta: Response;
  try {
    resposta = await buscar("https://openrouter.ai/api/v1/key", {
      headers: { Authorization: `Bearer ${chave}`, Accept: "application/json" },
      cache: "no-store",
    });
  } catch {
    throw new Error("Não consegui falar com o OpenRouter agora. Confira a internet e tente de novo.");
  }
  if (resposta.status === 401 || resposta.status === 403) {
    throw new Error("O OpenRouter recusou esta chave. Confira se ela foi copiada inteira ou crie outra.");
  }
  if (!resposta.ok) throw new Error("Não consegui conferir a chave agora. Tente de novo em instantes.");
}
