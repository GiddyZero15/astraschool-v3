import { MODO_INDEPENDENTE } from "./runtimeMode";

/**
 * Mercado no PC e no celular independente.
 *
 * No PC, o servidor local continua sendo a fonte. No GitHub Pages, câmbio,
 * cripto e catálogo vêm direto de APIs públicas com CORS. Ações usam a brapi
 * quando ela responde sem token; quando a fonte exige token, a tela mostra
 * "sem cotação" em vez de inventar preço.
 */
export type MarketQuote = {
  symbol: string;
  name: string;
  price: number;
  change24h: number | null;
  currency: string;
  kind: "cripto" | "acao";
};

export type MarketCatalog = {
  totals: { acoes: number; cripto: number };
  topCripto: string[];
  topAcoes: string[];
};

export type MarketSearchResult = { symbol: string; name: string; kind: "cripto" | "acao" };

const PRAZO_MS = 12_000;
const CRYPTO_SEED: Record<string, string> = {
  BTC: "bitcoin", ETH: "ethereum", SOL: "solana", ADA: "cardano", XRP: "ripple",
  DOGE: "dogecoin", BNB: "binancecoin", DOT: "polkadot", LTC: "litecoin", AVAX: "avalanche-2",
};
const TOP_ACOES = ["PETR4", "VALE3", "ITUB4", "BBDC4", "BBAS3", "B3SA3", "ABEV3", "MGLU3", "WEGE3", "RENT3", "LREN3", "SUZB3"];

let cryptoMap = new Map(Object.entries(CRYPTO_SEED));
let cryptoCatalog: Array<{ symbol: string; name: string }> = Object.entries(CRYPTO_SEED).map(([symbol, id]) => ({ symbol, name: id }));
let stockCatalog: string[] = [];
let catalogoEm = 0;
let catalogoEmCurso: Promise<MarketCatalog> | null = null;
const cache = new Map<string, { em: number; valor: unknown }>();

async function comCache<T>(chave: string, ttl: number, carregar: () => Promise<T>): Promise<T> {
  const guardado = cache.get(chave);
  if (guardado && Date.now() - guardado.em < ttl) return guardado.valor as T;
  const valor = await carregar();
  cache.set(chave, { em: Date.now(), valor });
  return valor;
}

async function buscarJson(url: string): Promise<unknown> {
  const resposta = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(PRAZO_MS),
  });
  if (!resposta.ok) throw new Error(`Fonte de mercado respondeu ${resposta.status}.`);
  return resposta.json();
}

async function jsonLocal<T>(url: string): Promise<T> {
  const resposta = await fetch(url);
  const dados = (await resposta.json().catch(() => ({}))) as T & { error?: string };
  if (!resposta.ok) throw new Error(dados.error || "Mercado indisponível agora.");
  return dados;
}

export async function buscarCambio(): Promise<{ USD?: number; EUR?: number }> {
  if (!MODO_INDEPENDENTE) {
    const dados = await jsonLocal<{ rates?: { USD?: number; EUR?: number } }>("/api/market/rates");
    return dados.rates ?? {};
  }
  return comCache("cambio", 60 * 60_000, async () => {
    const fontes = [
      "https://api.frankfurter.dev/v1/latest?from=BRL&to=USD,EUR",
      "https://open.er-api.com/v6/latest/BRL",
    ];
    for (const fonte of fontes) {
      try {
        const dados = (await buscarJson(fonte)) as { rates?: { USD?: number; EUR?: number } };
        if ((dados.rates?.USD ?? 0) > 0 && (dados.rates?.EUR ?? 0) > 0) return dados.rates!;
      } catch {
        // tenta a próxima fonte pública
      }
    }
    throw new Error("Não consegui o câmbio agora. Os valores seguem em real.");
  });
}

async function carregarCatalogosDiretos(): Promise<MarketCatalog> {
  if (catalogoEm && Date.now() - catalogoEm < 60 * 60_000) {
    return {
      totals: { acoes: stockCatalog.length, cripto: cryptoCatalog.length },
      topCripto: cryptoCatalog.slice(0, 12).map((coin) => coin.symbol),
      topAcoes: TOP_ACOES.filter((symbol) => !stockCatalog.length || stockCatalog.includes(symbol)),
    };
  }
  if (catalogoEmCurso) return catalogoEmCurso;
  catalogoEmCurso = (async () => {
    const [cripto, acoes] = await Promise.allSettled([
      buscarJson("https://api.coingecko.com/api/v3/coins/markets?vs_currency=brl&order=market_cap_desc&per_page=250&page=1"),
      buscarJson("https://brapi.dev/api/available"),
    ]);
    if (cripto.status === "fulfilled" && Array.isArray(cripto.value)) {
      const lista: Array<{ symbol: string; name: string }> = [];
      const mapa = new Map(Object.entries(CRYPTO_SEED));
      for (const coin of cripto.value as Array<{ id?: string; symbol?: string; name?: string }>) {
        if (!coin.id || !coin.symbol) continue;
        const symbol = coin.symbol.toUpperCase();
        if (!mapa.has(symbol)) mapa.set(symbol, coin.id);
        lista.push({ symbol, name: coin.name ?? coin.id });
      }
      if (lista.length) {
        cryptoMap = mapa;
        cryptoCatalog = lista;
      }
    }
    if (acoes.status === "fulfilled") {
      const stocks = (acoes.value as { stocks?: unknown }).stocks;
      if (Array.isArray(stocks)) stockCatalog = stocks.filter((item): item is string => typeof item === "string");
    }
    catalogoEm = Date.now();
    return {
      totals: { acoes: stockCatalog.length, cripto: cryptoCatalog.length },
      topCripto: cryptoCatalog.slice(0, 12).map((coin) => coin.symbol),
      topAcoes: TOP_ACOES.filter((symbol) => !stockCatalog.length || stockCatalog.includes(symbol)),
    };
  })().finally(() => { catalogoEmCurso = null; });
  return catalogoEmCurso;
}

export async function buscarCatalogoMercado(): Promise<MarketCatalog> {
  if (!MODO_INDEPENDENTE) return jsonLocal<MarketCatalog>("/api/market/catalog");
  return carregarCatalogosDiretos();
}

export async function buscarAtivos(termo: string): Promise<MarketSearchResult[]> {
  if (!MODO_INDEPENDENTE) {
    const dados = await jsonLocal<{ results?: MarketSearchResult[] }>(`/api/market/search?q=${encodeURIComponent(termo)}`);
    return dados.results ?? [];
  }
  await carregarCatalogosDiretos();
  const upper = termo.trim().toUpperCase();
  const cripto = cryptoCatalog
    .filter((coin) => coin.symbol.includes(upper) || coin.name.toUpperCase().includes(upper))
    .slice(0, 15)
    .map((coin) => ({ symbol: coin.symbol, name: coin.name, kind: "cripto" as const }));
  const acoes = stockCatalog
    .filter((symbol) => symbol.includes(upper))
    .sort((a, b) => Number(b.startsWith(upper)) - Number(a.startsWith(upper)) || a.localeCompare(b))
    .slice(0, 50)
    .map((symbol) => ({ symbol, name: symbol, kind: "acao" as const }));
  return [...cripto, ...acoes];
}

async function cotacoesCripto(symbols: string[]): Promise<MarketQuote[]> {
  const pares = symbols
    .map((symbol) => [symbol.toUpperCase(), cryptoMap.get(symbol.toUpperCase())] as const)
    .filter((par): par is readonly [string, string] => Boolean(par[1]));
  if (!pares.length) return [];
  const ids = pares.map(([, id]) => id).join(",");
  const dados = (await buscarJson(
    `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=brl&include_24hr_change=true`,
  )) as Record<string, { brl?: number; brl_24h_change?: number }>;
  return pares.flatMap(([symbol, id]) => {
    const item = dados[id];
    return item?.brl
      ? [{ symbol, name: id.replace(/-/g, " "), price: item.brl, change24h: item.brl_24h_change ?? null, currency: "BRL", kind: "cripto" as const }]
      : [];
  });
}

type BrapiQuote = {
  symbol?: string;
  longName?: string;
  shortName?: string;
  regularMarketPrice?: number;
  regularMarketChangePercent?: number;
  historicalDataPrice?: Array<{ close?: number | null; adjustedClose?: number | null }>;
};

async function brapi(symbols: string[], historico = false): Promise<BrapiQuote[]> {
  if (!symbols.length) return [];
  const consulta = historico ? "?range=3mo&interval=1d" : "";
  const dados = (await buscarJson(`https://brapi.dev/api/quote/${symbols.map(encodeURIComponent).join(",")}${consulta}`)) as {
    results?: BrapiQuote[];
  };
  return dados.results ?? [];
}

async function cotacoesAcoes(symbols: string[]): Promise<MarketQuote[]> {
  if (!symbols.length) return [];
  let resultados: BrapiQuote[] = [];
  try {
    resultados = await brapi(symbols);
  } catch {
    // Sem token, a brapi libera só alguns papéis de teste. Tenta um a um para
    // aproveitar os que responderem, sem fingir cotação para os demais.
    const individuais = await Promise.allSettled(symbols.map((symbol) => brapi([symbol])));
    resultados = individuais.flatMap((item) => item.status === "fulfilled" ? item.value : []);
  }
  return resultados.flatMap((item) =>
    item.symbol && typeof item.regularMarketPrice === "number" && item.regularMarketPrice > 0
      ? [{
          symbol: item.symbol.toUpperCase(),
          name: item.longName || item.shortName || item.symbol,
          price: item.regularMarketPrice,
          change24h: item.regularMarketChangePercent ?? null,
          currency: "BRL",
          kind: "acao" as const,
        }]
      : [],
  );
}

export async function buscarCotacoes(symbols: string[]): Promise<MarketQuote[]> {
  const limpos = Array.from(new Set(symbols.map((symbol) => symbol.trim().toUpperCase()).filter(Boolean))).slice(0, 20);
  if (!MODO_INDEPENDENTE) {
    const dados = await jsonLocal<{ quotes?: MarketQuote[] }>(`/api/market/quotes?symbols=${limpos.join(",")}`);
    return dados.quotes ?? [];
  }
  await carregarCatalogosDiretos().catch(() => undefined);
  return comCache(`cotacoes:${[...limpos].sort().join(",")}`, 30_000, async () => {
    const cripto = limpos.filter((symbol) => cryptoMap.has(symbol));
    const acoes = limpos.filter((symbol) => !cryptoMap.has(symbol));
    const [a, b] = await Promise.allSettled([cotacoesCripto(cripto), cotacoesAcoes(acoes)]);
    const juntas = [
      ...(a.status === "fulfilled" ? a.value : []),
      ...(b.status === "fulfilled" ? b.value : []),
    ];
    if (!juntas.length) throw new Error("Nenhuma cotação disponível agora. A carteira continua salva neste aparelho.");
    return juntas;
  });
}

export async function buscarHistoricoMercado(symbol: string): Promise<number[]> {
  const limpo = symbol.trim().toUpperCase();
  if (!MODO_INDEPENDENTE) {
    const dados = await jsonLocal<{ prices?: number[] }>(`/api/market/history?symbol=${encodeURIComponent(limpo)}`);
    return dados.prices ?? [];
  }
  await carregarCatalogosDiretos().catch(() => undefined);
  return comCache(`historico:${limpo}`, 30_000, async () => {
    const idCripto = cryptoMap.get(limpo);
    if (idCripto) {
      const dados = (await buscarJson(
        `https://api.coingecko.com/api/v3/coins/${encodeURIComponent(idCripto)}/market_chart?vs_currency=brl&days=90&interval=daily`,
      )) as { prices?: Array<[number, number]> };
      return (dados.prices ?? []).map(([, preco]) => preco).filter((preco) => Number.isFinite(preco));
    }
    const [resultado] = await brapi([limpo], true);
    return (resultado?.historicalDataPrice ?? [])
      .map((item) => item.adjustedClose ?? item.close)
      .filter((preco): preco is number => typeof preco === "number" && Number.isFinite(preco));
  });
}
