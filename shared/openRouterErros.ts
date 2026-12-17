/**
 * De quem é a culpa quando uma tentativa no OpenRouter falha — é isso que
 * decide se vale trocar de motor, trocar de chave ou parar.
 */
export type FalhaOpenRouter = "motor" | "chave" | "cota";

export function classificarFalha(status: number, mensagem = ""): FalhaOpenRouter {
  const texto = mensagem.toLowerCase();
  if (status === 429) return texto.includes("upstream") ? "motor" : "cota";
  if (status === 401) return "chave";
  if (status === 403 && /\bkey\b|chave/.test(texto)) return "chave";
  return "motor";
}

/**
 * Um motor congestionado pode responder HTTP 200 com `{"error":{...}}` no
 * corpo ou no primeiro evento do fluxo. Sem ler isso, o erro vira "resposta
 * vazia" e a reserva nunca é tentada.
 */
export function lerErroDoCorpo(corpo: string): { status: number; mensagem: string } | null {
  try {
    const dados = JSON.parse(corpo) as {
      error?: { message?: unknown; code?: unknown; metadata?: { raw?: unknown } };
    };
    if (!dados || typeof dados !== "object" || !dados.error) return null;
    const bruto = typeof dados.error.metadata?.raw === "string" ? dados.error.metadata.raw : "";
    const mensagem = `${typeof dados.error.message === "string" ? dados.error.message : ""} ${bruto}`.trim();
    return { status: Number(dados.error.code) || 502, mensagem };
  } catch {
    return null;
  }
}
