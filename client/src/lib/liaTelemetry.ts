/**
 * Telemetria da LIA — o que o painel do topo e a coluna da direita mostram.
 *
 * O redesenho pede latência, requisições do dia e tokens gastos. Nada disso
 * era medido: os números existiam só na maquete. Aqui eles passam a ser reais,
 * registrados a cada chamada de verdade.
 *
 * Fica no navegador, com o dia gravado junto: o limite do plano gratuito da
 * OpenRouter é por dia, então um contador que não sabe a data mostraria o
 * consumo de ontem como se fosse de hoje.
 */

export type Telemetria = {
  /** Dia (AAAA-MM-DD) a que as contagens se referem. */
  dia: string;
  /** Requisições feitas hoje. */
  requisicoes: number;
  /** Tokens somados hoje, quando o provedor informa. */
  tokens: number;
  /** Latência das últimas chamadas, em milissegundos — a mais nova por último. */
  latencias: number[];
  /**
   * Última chamada que terminou: o que era, quanto levou e QUEM respondeu —
   * quando o motor pedido falha a reserva responde, e a tela mostrava o nome
   * do motor pedido como se tivesse sido ele.
   */
  ultima: { rotulo: string; ms: number; em: number; modelo?: string } | null;
};

export const TELEMETRIA_KEY = "astraschool.lia.telemetria";

/** Quantas latências guardar. O gráfico da direita usa esta janela. */
const JANELA = 30;

/** Teto diário do plano gratuito da OpenRouter, para o "37/50" da tela. */
export const LIMITE_DIARIO = 50;

export function hojeISO(agora = new Date()): string {
  // Data local, não UTC: o limite vira à meia-noite de quem está estudando.
  const mes = `${agora.getMonth() + 1}`.padStart(2, "0");
  const dia = `${agora.getDate()}`.padStart(2, "0");
  return `${agora.getFullYear()}-${mes}-${dia}`;
}

const vazia = (dia: string): Telemetria => ({ dia, requisicoes: 0, tokens: 0, latencias: [], ultima: null });

export function parseTelemetria(bruto: string | null, dia = hojeISO()): Telemetria {
  try {
    const dados = JSON.parse(bruto ?? "") as Partial<Telemetria>;
    // Virou o dia: as contagens zeram, mas as latências continuam — elas
    // descrevem o serviço, não o consumo.
    if (dados.dia !== dia) {
      return { ...vazia(dia), latencias: Array.isArray(dados.latencias) ? dados.latencias.slice(-JANELA) : [] };
    }
    return {
      dia,
      requisicoes: Number(dados.requisicoes) || 0,
      tokens: Number(dados.tokens) || 0,
      latencias: Array.isArray(dados.latencias) ? dados.latencias.filter((n) => typeof n === "number").slice(-JANELA) : [],
      ultima: dados.ultima && typeof dados.ultima.ms === "number" ? dados.ultima : null,
    };
  } catch {
    return vazia(dia);
  }
}

export function lerTelemetria(): Telemetria {
  if (typeof window === "undefined") return vazia(hojeISO());
  return parseTelemetria(window.localStorage.getItem(TELEMETRIA_KEY));
}

// Vetor, e não Set: o tsconfig deste projeto não define `target`, e percorrer
// um Set exige ES2015. Aqui a lista tem meia dúzia de itens.
const ouvintes: Array<(t: Telemetria) => void> = [];

/** A tela acompanha sem precisar consultar de tempos em tempos. */
export function assinarTelemetria(ouvinte: (t: Telemetria) => void): () => void {
  ouvintes.push(ouvinte);
  return () => {
    const i = ouvintes.indexOf(ouvinte);
    if (i >= 0) ouvintes.splice(i, 1);
  };
}

/** Registra uma chamada concluída. Chamado pelo liaRuntime, não pela tela. */
export function registrarChamada(entrada: { ms: number; rotulo?: string; tokens?: number; modelo?: string }): Telemetria {
  const atual = lerTelemetria();
  const proxima: Telemetria = {
    ...atual,
    requisicoes: atual.requisicoes + 1,
    tokens: atual.tokens + (entrada.tokens ?? 0),
    latencias: [...atual.latencias, Math.max(0, Math.round(entrada.ms))].slice(-JANELA),
    ultima: { rotulo: entrada.rotulo ?? "resposta da LIA", ms: Math.round(entrada.ms), em: Date.now(), ...(entrada.modelo ? { modelo: entrada.modelo } : {}) },
  };
  if (typeof window !== "undefined") window.localStorage.setItem(TELEMETRIA_KEY, JSON.stringify(proxima));
  for (const ouvinte of ouvintes) ouvinte(proxima);
  return proxima;
}

/** Última latência medida, ou null enquanto nenhuma chamada tiver acontecido. */
export function latenciaAtual(t: Telemetria): number | null {
  return t.latencias.length ? t.latencias[t.latencias.length - 1]! : null;
}

/**
 * Para onde a latência está indo, comparando a metade nova com a antiga.
 *
 * Só opina com amostra suficiente: com duas ou três medições, qualquer
 * oscilação normal viraria "piorando" e o aviso perderia o sentido.
 */
export function tendencia(t: Telemetria): "estável" | "melhorando" | "piorando" | "sem dados" {
  if (t.latencias.length < 6) return "sem dados";
  const meio = Math.floor(t.latencias.length / 2);
  const media = (lista: number[]) => lista.reduce((s, n) => s + n, 0) / lista.length;
  const antes = media(t.latencias.slice(0, meio));
  const depois = media(t.latencias.slice(meio));
  const variacao = (depois - antes) / (antes || 1);
  if (variacao > 0.2) return "piorando";
  if (variacao < -0.2) return "melhorando";
  return "estável";
}

/** Caminho SVG da linha de latência, normalizado na altura pedida. */
export function caminhoDaLinha(latencias: number[], largura = 280, altura = 40): string {
  if (latencias.length < 2) return "";
  const maior = Math.max(...latencias);
  const menor = Math.min(...latencias);
  const faixa = maior - menor || 1;
  const passo = largura / (latencias.length - 1);
  return latencias
    .map((valor, i) => {
      const x = Math.round(i * passo * 100) / 100;
      // Invertido: latência menor desenha mais alto, que é como se lê um gráfico.
      const y = Math.round((altura - 4 - ((valor - menor) / faixa) * (altura - 8)) * 100) / 100;
      return `${i === 0 ? "M" : "L"}${x},${y}`;
    })
    .join(" ");
}

/** "28.4k", "980" — o formato compacto que a tela usa. */
export function formatarTokens(total: number): string {
  if (total >= 1_000_000) return `${(total / 1_000_000).toFixed(1)}M`;
  if (total >= 1000) return `${(total / 1000).toFixed(1)}k`;
  return `${total}`;
}
