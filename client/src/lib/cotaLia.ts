/**
 * Cota gratuita do OpenRouter — enxergar e gastar menos.
 *
 * Os modelos `:free` têm limite por conta (não por modelo): 20 pedidos por
 * minuto e 50 por dia (dia UTC) para quem nunca comprou créditos; depois de
 * comprar US$ 10 uma vez, o teto diário sobe para 1.000. Tentativa que falha
 * também conta. Trocar de motor não renova a cota — por isso o aluno precisa
 * VER o contador e o app precisa não gastar pedido à toa.
 *
 * O número oficial vem de `GET /api/v1/key` (`free_model_daily_requests`),
 * o mesmo endpoint que já confere a chave, sem gastar modelo. Quando ele não
 * devolve o contador, mostramos a contagem local de tentativas do dia como
 * ESTIMATIVA rotulada — nunca como número oficial.
 *
 * Tudo aqui mora fora dos prefixos `astraschool.`/`atlas-v2-`: o cofre e o
 * backup exportável recolhem essas chaves, e contador/cache não são dados de
 * estudo para viajar no backup (o cache pode conter texto de respostas).
 */
import { chaveOpenRouter } from "./openRouterKey";

export const LIMITE_POR_MINUTO = 20;
export const LIMITE_DIARIO_SEM_CREDITOS = 50;
export const LIMITE_DIARIO_COM_CREDITOS = 1000;
/** Abaixo disto, tarefa de fundo pausa e a cota fica para o aluno na tela. */
export const RESERVA_DO_ALUNO = 10;

const CONTADOR_LOCAL = "astra-cota-local-v1";
const LEITURA_OFICIAL = "astra-cota-oficial-v1";
const CACHE = "astra-cache-lia-v1";
const CACHE_MAXIMO = 40;
const CACHE_VALIDADE_MS = 7 * 24 * 60 * 60 * 1000;

export type CotaOficial = { usados: number; limite: number; restantes: number };

function armazenamento(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Dia do limite gratuito: UTC, zera 00:00 UTC (21:00 em Brasília). */
export function diaUtc(agora = new Date()): string {
  return agora.toISOString().slice(0, 10);
}

/** Quando a cota diária volta, no horário de quem está estudando. */
export function quandoZera(agora = new Date()): Date {
  const virada = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate() + 1));
  return virada;
}

export function textoQuandoZera(agora = new Date()): string {
  const hora = quandoZera(agora).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return `a cota volta às ${hora} (horário do seu aparelho)`;
}

/** Lê `free_model_daily_requests` do corpo de `GET /api/v1/key`, se vier. */
export function lerCotaDoCorpo(corpo: unknown): CotaOficial | null {
  if (!corpo || typeof corpo !== "object") return null;
  const raiz = corpo as Record<string, unknown>;
  const dados = (raiz.data && typeof raiz.data === "object" ? raiz.data : raiz) as Record<string, unknown>;
  const bruto = dados.free_model_daily_requests;
  if (!bruto || typeof bruto !== "object") return null;
  const { used, limit, remaining } = bruto as Record<string, unknown>;
  const usados = Number(used);
  const limite = Number(limit);
  if (!Number.isFinite(usados) || !Number.isFinite(limite) || limite <= 0) return null;
  const restantes = Number.isFinite(Number(remaining))
    ? Math.max(0, Number(remaining))
    : Math.max(0, limite - usados);
  return { usados: Math.max(0, usados), limite, restantes };
}

/**
 * Contador oficial da conta, sem gastar modelo. Devolve null quando o
 * OpenRouter não informa (a tela cai na estimativa local rotulada).
 */
export async function buscarCotaOficial(
  chave = chaveOpenRouter(),
  buscar: typeof fetch = fetch,
): Promise<CotaOficial | null> {
  if (!chave) return null;
  try {
    const resposta = await buscar("https://openrouter.ai/api/v1/key", {
      headers: { Authorization: `Bearer ${chave}`, Accept: "application/json" },
      cache: "no-store",
    });
    if (!resposta.ok) return null;
    const cota = lerCotaDoCorpo(await resposta.json().catch(() => null));
    if (cota) guardarLeituraOficial(cota);
    return cota;
  } catch {
    return null;
  }
}

function guardarLeituraOficial(cota: CotaOficial): void {
  armazenamento()?.setItem(LEITURA_OFICIAL, JSON.stringify({ ...cota, dia: diaUtc(), em: Date.now() }));
}

/** Última leitura oficial de hoje (UTC), se houver. */
export function leituraOficialDeHoje(agora = new Date()): CotaOficial | null {
  try {
    const bruto = JSON.parse(armazenamento()?.getItem(LEITURA_OFICIAL) ?? "") as
      | (CotaOficial & { dia?: string })
      | null;
    if (!bruto || bruto.dia !== diaUtc(agora)) return null;
    return { usados: bruto.usados, limite: bruto.limite, restantes: bruto.restantes };
  } catch {
    return null;
  }
}

/**
 * Contagem local de tentativas de hoje (UTC). Cada tentativa conta no limite
 * do OpenRouter, inclusive a que falha — então contamos antes de saber o
 * resultado, igual a ele. É estimativa: outro aparelho na mesma conta não
 * aparece aqui.
 */
export function registrarPedidoLocal(agora = new Date()): number {
  const total = pedidosLocaisHoje(agora) + 1;
  armazenamento()?.setItem(CONTADOR_LOCAL, JSON.stringify({ dia: diaUtc(agora), pedidos: total }));
  return total;
}

export function pedidosLocaisHoje(agora = new Date()): number {
  try {
    const bruto = JSON.parse(armazenamento()?.getItem(CONTADOR_LOCAL) ?? "") as
      | { dia?: string; pedidos?: number }
      | null;
    return bruto?.dia === diaUtc(agora) ? Math.max(0, Number(bruto.pedidos) || 0) : 0;
  } catch {
    return 0;
  }
}

/**
 * Quantos pedidos gratuitos ainda restam hoje, pelo melhor número conhecido:
 * leitura oficial de hoje menos o que este aparelho gastou depois dela; sem
 * leitura, limite sem créditos menos a contagem local. Null quando não há
 * base nenhuma (ex.: modo PC, onde quem chama é o servidor).
 */
export function cotaRestanteConhecida(agora = new Date()): number | null {
  const oficial = leituraOficialDeHoje(agora);
  const locais = pedidosLocaisHoje(agora);
  if (oficial) return Math.max(0, oficial.limite - Math.max(oficial.usados, locais));
  if (locais > 0) return Math.max(0, LIMITE_DIARIO_SEM_CREDITOS - locais);
  return null;
}

/** 429 de cota do dia (não adianta tentar de novo) x 429 do minuto. */
export function ehLimitePorMinuto(mensagem = ""): boolean {
  return /per-?min|per minute|rate limit.*minute|too many requests.*minute/i.test(mensagem);
}

export function ehCotaDiaria(mensagem = ""): boolean {
  if (ehLimitePorMinuto(mensagem)) return false;
  return /per-?day|daily|quota|free-models|free model/i.test(mensagem);
}

/**
 * Quanto esperar antes de tentar UMA vez de novo num 429 por minuto.
 * Respeita `Retry-After` (segundos ou data HTTP), com teto para a tela não
 * ficar presa; sem cabeçalho, espera curta padrão.
 */
export function esperaDoRetryAfter(cabecalho: string | null, agora = Date.now()): number {
  const PADRAO_MS = 15_000;
  const TETO_MS = 65_000;
  if (!cabecalho) return PADRAO_MS;
  const segundos = Number(cabecalho);
  if (Number.isFinite(segundos) && segundos >= 0) return Math.min(TETO_MS, Math.max(1000, segundos * 1000));
  const quando = Date.parse(cabecalho);
  if (Number.isFinite(quando)) return Math.min(TETO_MS, Math.max(1000, quando - agora));
  return PADRAO_MS;
}

export const dormir = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("cancelado", "AbortError"));
      return;
    }
    const relogio = setTimeout(() => {
      signal?.removeEventListener("abort", cancelar);
      resolve();
    }, ms);
    const cancelar = () => {
      clearTimeout(relogio);
      reject(new DOMException("cancelado", "AbortError"));
    };
    signal?.addEventListener("abort", cancelar, { once: true });
  });

/**
 * Cache local de respostas repetíveis (mesma explicação, mesmo resumo, mesma
 * correção): pedido idêntico não gasta cota duas vezes. Só entra quem pede
 * explicitamente (`cacheavel`), fica no aparelho, fora do backup, sem chave,
 * com validade e teto de entradas.
 */
type EntradaDoCache = { texto: string; modelo: string; em: number };

function assinatura(texto: string): string {
  // FNV-1a: assinatura curta e estável; colisão só reaproveitaria uma
  // resposta errada se o texto inteiro também batesse no tamanho guardado.
  let hash = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    hash ^= texto.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${(hash >>> 0).toString(36)}-${texto.length}`;
}

function lerCache(): Record<string, EntradaDoCache> {
  try {
    const bruto = JSON.parse(armazenamento()?.getItem(CACHE) ?? "") as Record<string, EntradaDoCache>;
    return bruto && typeof bruto === "object" ? bruto : {};
  } catch {
    return {};
  }
}

export function respostaDoCache(pedido: string, agora = Date.now()): EntradaDoCache | null {
  const entrada = lerCache()[assinatura(pedido)];
  if (!entrada || agora - entrada.em > CACHE_VALIDADE_MS) return null;
  return entrada;
}

export function guardarNoCache(pedido: string, texto: string, modelo: string, agora = Date.now()): void {
  const cache = lerCache();
  cache[assinatura(pedido)] = { texto, modelo, em: agora };
  const entradas = Object.entries(cache)
    .filter(([, e]) => agora - e.em <= CACHE_VALIDADE_MS)
    .sort((a, b) => b[1].em - a[1].em)
    .slice(0, CACHE_MAXIMO);
  try {
    armazenamento()?.setItem(CACHE, JSON.stringify(Object.fromEntries(entradas)));
  } catch {
    /* aparelho sem espaço: cache é economia, não pode quebrar a aula */
  }
}
