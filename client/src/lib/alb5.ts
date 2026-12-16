/**
 * ALB5 — acompanhamento de investimentos.
 *
 * Tudo aqui é MEDIÇÃO sobre dados históricos reais: variação, volatilidade,
 * frequência histórica de alta, maior queda registrada. Nada disso é previsão
 * — o passado descreve o comportamento do ativo, não garante o futuro. Deixar
 * essa diferença explícita faz parte do produto.
 */

export type AssetKind = "cripto" | "acao";

export type Quote = {
  symbol: string;
  name: string;
  price: number;
  change24h: number | null;
  currency: string;
  kind: AssetKind;
};

export type Position = {
  id: string;
  symbol: string;
  kind: AssetKind;
  quantity: number;
  /** Preço médio pago, em centavos. */
  avgPriceCents: number;
  createdAt: number;
};

export const PORTFOLIO_KEY = "astraschool.alb5.portfolio";

/* ------------------------------- carteira -------------------------------- */

export function parsePositions(raw: string | null): Position[] {
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (position): position is Position =>
        Boolean(position && typeof position.symbol === "string" && typeof position.quantity === "number" && typeof position.avgPriceCents === "number"),
    );
  } catch {
    return [];
  }
}

export function loadPositions(): Position[] {
  if (typeof window === "undefined") return [];
  return parsePositions(window.localStorage.getItem(PORTFOLIO_KEY));
}

function persist(positions: Position[]): Position[] {
  if (typeof window !== "undefined") window.localStorage.setItem(PORTFOLIO_KEY, JSON.stringify(positions));
  return positions;
}

/** Comprar de novo o mesmo ativo recalcula o preço médio, não cria duplicata. */
export function addPosition(input: { symbol: string; kind: AssetKind; quantity: number; avgPriceCents: number }): Position[] {
  const symbol = input.symbol.toUpperCase();
  const positions = loadPositions();
  const existing = positions.find((position) => position.symbol === symbol);

  if (existing) {
    const totalQuantity = existing.quantity + input.quantity;
    const totalCost = existing.quantity * existing.avgPriceCents + input.quantity * input.avgPriceCents;
    existing.quantity = totalQuantity;
    existing.avgPriceCents = Math.round(totalCost / totalQuantity);
    return persist([...positions]);
  }

  return persist([
    ...positions,
    { ...input, symbol, id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, createdAt: Date.now() },
  ]);
}

export function removePosition(id: string): Position[] {
  return persist(loadPositions().filter((position) => position.id !== id));
}

/* -------------------------------- resultado ------------------------------- */

export type PositionResult = {
  position: Position;
  quote: Quote | null;
  investedCents: number;
  currentCents: number;
  profitCents: number;
  profitPercent: number;
};

export function evaluate(positions: Position[], quotes: Quote[]): PositionResult[] {
  return positions.map((position) => {
    const quote = quotes.find((q) => q.symbol.toUpperCase() === position.symbol.toUpperCase()) ?? null;
    const investedCents = Math.round(position.quantity * position.avgPriceCents);
    const currentCents = quote ? Math.round(position.quantity * quote.price * 100) : investedCents;
    const profitCents = currentCents - investedCents;
    return {
      position,
      quote,
      investedCents,
      currentCents,
      profitCents,
      profitPercent: investedCents > 0 ? (profitCents / investedCents) * 100 : 0,
    };
  });
}

export function totals(results: PositionResult[]) {
  const invested = results.reduce((sum, r) => sum + r.investedCents, 0);
  const current = results.reduce((sum, r) => sum + r.currentCents, 0);
  const profit = current - invested;
  return { invested, current, profit, percent: invested > 0 ? (profit / invested) * 100 : 0 };
}

/* ------------------------- estatísticas do histórico ----------------------- */

export type Stats = {
  samples: number;
  /** Variação percentual do primeiro ao último preço do período. */
  periodChange: number;
  /** Desvio padrão dos retornos diários, em % (volatilidade). */
  volatility: number;
  /** Em quantos % dos dias o preço subiu. */
  upDays: number;
  /** Maior queda do topo até o fundo no período, em %. */
  maxDrawdown: number;
  /** Média móvel de 7 e 30 dias. */
  sma7: number;
  sma30: number;
  last: number;
};

export function dailyReturns(prices: number[]): number[] {
  const returns: number[] = [];
  for (let i = 1; i < prices.length; i++) {
    const previous = prices[i - 1]!;
    if (previous > 0) returns.push((prices[i]! - previous) / previous);
  }
  return returns;
}

export function average(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

export function standardDeviation(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = average(values);
  const variance = average(values.map((value) => (value - mean) ** 2));
  return Math.sqrt(variance);
}

export function maxDrawdown(prices: number[]): number {
  let peak = prices[0] ?? 0;
  let worst = 0;
  for (const price of prices) {
    if (price > peak) peak = price;
    if (peak > 0) worst = Math.min(worst, (price - peak) / peak);
  }
  return worst * 100;
}

export function simpleMovingAverage(prices: number[], window: number): number {
  if (prices.length === 0) return 0;
  return average(prices.slice(-window));
}

export function computeStats(prices: number[]): Stats | null {
  if (prices.length < 5) return null;
  const returns = dailyReturns(prices);
  const first = prices[0]!;
  const last = prices[prices.length - 1]!;
  return {
    samples: prices.length,
    periodChange: first > 0 ? ((last - first) / first) * 100 : 0,
    volatility: standardDeviation(returns) * 100,
    upDays: returns.length ? (returns.filter((value) => value > 0).length / returns.length) * 100 : 0,
    maxDrawdown: maxDrawdown(prices),
    sma7: simpleMovingAverage(prices, 7),
    sma30: simpleMovingAverage(prices, 30),
    last,
  };
}

/**
 * Classificação do risco a partir da volatilidade medida.
 *
 * Devolve só o rótulo e a posição em relação à média — dado, não texto. Antes
 * isto montava uma frase pronta que parecia análise da IA e era sempre igual;
 * a leitura em palavras agora é gerada pela IA sobre estes números.
 */
export function classifyRisk(stats: Stats): { level: "baixo" | "médio" | "alto"; trend: "acima" | "abaixo" } {
  return {
    level: stats.volatility < 1.5 ? "baixo" : stats.volatility < 3.5 ? "médio" : "alto",
    trend: stats.last > stats.sma30 ? "acima" : "abaixo",
  };
}

/**
 * Memória da tela do ALB5.
 *
 * Vive fora do React: trocar de aba não pode apagar cotações, o ativo aberto
 * nem a análise já escrita. Ao voltar, o painel reaparece como estava.
 */
export type Alb5View = {
  quotes: Quote[];
  updatedAt: number | null;
  selected: string | null;
  stats: Stats | null;
  board: string[];
  extra: string[];
  catalog: { acoes: number; cripto: number } | null;
};

const EMPTY_VIEW: Alb5View = {
  quotes: [], updatedAt: null, selected: null, stats: null, board: [], extra: [], catalog: null,
};

let view: Alb5View = { ...EMPTY_VIEW };

export function getView(): Alb5View {
  return view;
}

export function saveView(patch: Partial<Alb5View>): Alb5View {
  view = { ...view, ...patch };
  return view;
}

/* ------------------------------- moedas ---------------------------------- */

export type Moeda = "BRL" | "USD" | "EUR";
export const MOEDAS: Array<{ id: Moeda; rotulo: string }> = [
  { id: "BRL", rotulo: "R$" },
  { id: "USD", rotulo: "US$" },
  { id: "EUR", rotulo: "€" },
];

const CHAVE_MOEDA = "astraschool.alb5.moeda";
const LOCALE: Record<Moeda, string> = { BRL: "pt-BR", USD: "en-US", EUR: "de-DE" };

/**
 * Tudo que chega das fontes está em REAL — a brapi só devolve real e o
 * CoinGecko é consultado em real. A conversão acontece na hora de mostrar,
 * então carteira e indicadores continuam guardados numa moeda só e não
 * precisam ser recalculados quando o aluno troca a exibição.
 */
let moedaAtual: Moeda = "BRL";
let taxas: Record<Moeda, number> = { BRL: 1, USD: 0, EUR: 0 };

try {
  const guardada = window.localStorage.getItem(CHAVE_MOEDA);
  if (guardada === "USD" || guardada === "EUR" || guardada === "BRL") moedaAtual = guardada;
} catch { /* navegador sem localStorage: segue em real */ }

export function getMoeda(): Moeda {
  return moedaAtual;
}

export function setMoeda(moeda: Moeda): Moeda {
  // Sem taxa carregada não dá para converter, e número errado é pior que não
  // trocar: a tela continua em real até o câmbio chegar.
  if (moeda !== "BRL" && !(taxas[moeda] > 0)) return moedaAtual;
  moedaAtual = moeda;
  try { window.localStorage.setItem(CHAVE_MOEDA, moeda); } catch { /* sem persistir, tudo bem */ }
  return moedaAtual;
}

export function setTaxas(novas: Partial<Record<Moeda, number>>): void {
  taxas = { BRL: 1, USD: Number(novas.USD) || 0, EUR: Number(novas.EUR) || 0 };
  // Se a moeda escolhida antes ficou sem taxa, volta para real em vez de
  // exibir valor dividido por zero.
  if (moedaAtual !== "BRL" && !(taxas[moedaAtual] > 0)) moedaAtual = "BRL";
}

export function temTaxa(moeda: Moeda): boolean {
  return moeda === "BRL" || taxas[moeda] > 0;
}

/** Converte um valor em reais para a moeda em exibição. */
export function converter(valorEmReais: number, moeda: Moeda = moedaAtual): number {
  const taxa = taxas[moeda];
  return moeda === "BRL" || !(taxa > 0) ? valorEmReais : valorEmReais * taxa;
}

/**
 * Formata um valor que chegou em CENTAVOS DE REAL, na moeda escolhida.
 *
 * Valor pequeno ganha mais casas: uma cripto barata viraria "US$ 0,00" com
 * duas casas, e isso parece defeito.
 */
export function formatMoney(cents: number): string {
  const valor = converter(cents / 100);
  const casas = valor !== 0 && Math.abs(valor) < 1 ? 6 : 2;
  return valor.toLocaleString(LOCALE[moedaAtual], {
    style: "currency",
    currency: moedaAtual,
    minimumFractionDigits: 2,
    maximumFractionDigits: casas,
  });
}

export function parseDecimal(input: string): number | null {
  const cleaned = input.replace(/[^\d,.-]/g, "").trim();
  if (!cleaned) return null;
  const normalized = cleaned.includes(",") ? cleaned.replace(/\./g, "").replace(",", ".") : cleaned;
  const value = Number(normalized);
  return Number.isFinite(value) && value > 0 ? value : null;
}

/* ------------------------------ cotações -------------------------------- */

/** O servidor atende no máximo 20 códigos por pedido. */
const CODIGOS_POR_PEDIDO = 20;

/**
 * Divide a lista em pedidos de até 20.
 *
 * O servidor corta em 20 calado: com o painel cheio (8 criptos + 12 ações),
 * todo ativo que o aluno buscava ou punha na carteira ficava de fora e nunca
 * recebia cotação.
 */
export function emLotesDeCodigos(codigos: string[], tamanho = CODIGOS_POR_PEDIDO): string[][] {
  const lotes: string[][] = [];
  for (let i = 0; i < codigos.length; i += tamanho) lotes.push(codigos.slice(i, i + tamanho));
  return lotes;
}
