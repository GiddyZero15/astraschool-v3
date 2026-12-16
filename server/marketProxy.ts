import type { Express, Request, Response } from "express";

/**
 * Cotações de mercado.
 *
 * O servidor busca (o navegador esbarra em CORS) e guarda em cache curto para
 * não estourar o limite das APIs públicas. Fontes: CoinGecko para cripto,
 * Yahoo para cotação e histórico de ações, brapi só para a lista de papéis.
 */

/** Toda fonte com prazo: uma API pública que pendura não pode pendurar a tela. */
const PRAZO_FONTE_MS = 12_000;

type CacheEntry = { at: number; data: unknown };
const cache = new Map<string, CacheEntry>();
const TTL_MS = 30_000;

async function cached<T>(key: string, loader: () => Promise<T>, ttl = TTL_MS): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.data as T;
  const data = await loader();
  cache.set(key, { at: Date.now(), data });
  return data;
}

/** Câmbio muda devagar; buscar a cada 30 segundos seria desperdício. */
const TTL_CAMBIO_MS = 60 * 60 * 1000;

export type Cambio = { base: "BRL"; rates: { BRL: number; USD: number; EUR: number }; at: number };

/**
 * Quanto vale 1 real em dólar e em euro.
 *
 * Tudo chega das fontes em BRL — a brapi só devolve real, e o CoinGecko é
 * consultado em real. Converter a partir do real dá um caminho só para cripto
 * e ação, em vez de um formato diferente por tipo de ativo.
 *
 * Duas fontes: se o Banco Central Europeu não responder, a segunda cobre.
 * Nenhuma das duas exige chave.
 */
export async function fetchCambio(): Promise<Cambio> {
  const tentar = async (url: string, ler: (json: any) => { USD: number; EUR: number }) => {
    const resposta = await fetch(url, { signal: AbortSignal.timeout(12_000) });
    if (!resposta.ok) throw new Error(`câmbio respondeu ${resposta.status}`);
    const valores = ler(await resposta.json());
    if (!(valores.USD > 0) || !(valores.EUR > 0)) throw new Error("câmbio veio sem cotação utilizável");
    return valores;
  };

  let valores: { USD: number; EUR: number };
  try {
    // O endereço antigo (api.frankfurter.app) só redireciona para este.
    valores = await tentar("https://api.frankfurter.dev/v1/latest?from=BRL&to=USD,EUR", (j) => ({
      USD: Number(j?.rates?.USD),
      EUR: Number(j?.rates?.EUR),
    }));
  } catch {
    valores = await tentar("https://open.er-api.com/v6/latest/BRL", (j) => ({
      USD: Number(j?.rates?.USD),
      EUR: Number(j?.rates?.EUR),
    }));
  }
  return { base: "BRL", rates: { BRL: 1, USD: valores.USD, EUR: valores.EUR }, at: Date.now() };
}

export type Quote = {
  symbol: string;
  name: string;
  price: number;
  change24h: number | null;
  currency: string;
  kind: "cripto" | "acao";
};

/** Aceita apenas códigos plausíveis — nada de repassar texto livre para a API. */
export function isValidSymbol(symbol: string): boolean {
  return /^[A-Za-z0-9.\-]{1,12}$/.test(symbol);
}

/** Semente mínima: garante que o essencial funcione mesmo sem catálogo remoto. */
const CRYPTO_SEED: Record<string, string> = {
  BTC: "bitcoin", ETH: "ethereum", SOL: "solana", ADA: "cardano", XRP: "ripple",
  DOGE: "dogecoin", BNB: "binancecoin", DOT: "polkadot", LTC: "litecoin", AVAX: "avalanche-2",
};

/** Mapa completo símbolo→id, preenchido a partir do catálogo do CoinGecko. */
const cryptoMap = new Map<string, string>(Object.entries(CRYPTO_SEED));
let cryptoCatalog: Array<{ symbol: string; name: string }> = Object.entries(CRYPTO_SEED).map(([symbol, id]) => ({ symbol, name: id }));
let cryptoLoadedAt = 0;

/** Busca as 250 maiores criptos — muito além da lista escrita à mão. */
async function ensureCryptoCatalog(): Promise<void> {
  if (Date.now() - cryptoLoadedAt < 60 * 60 * 1000) return;
  try {
    const response = await fetch(
      "https://api.coingecko.com/api/v3/coins/markets?vs_currency=brl&order=market_cap_desc&per_page=250&page=1",
      { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(PRAZO_FONTE_MS) },
    );
    if (!response.ok) return;
    const data = (await response.json()) as Array<{ id?: string; symbol?: string; name?: string }>;
    const list: Array<{ symbol: string; name: string }> = [];
    for (const coin of data) {
      if (!coin.id || !coin.symbol) continue;
      const symbol = coin.symbol.toUpperCase();
      if (!cryptoMap.has(symbol)) cryptoMap.set(symbol, coin.id);
      list.push({ symbol, name: coin.name ?? coin.id });
    }
    if (list.length > 0) {
      cryptoCatalog = list;
      cryptoLoadedAt = Date.now();
    }
  } catch {
    // mantém a semente — melhor pouco funcionando que tudo quebrado
  }
}

export function cryptoIdFor(symbol: string): string | null {
  return cryptoMap.get(symbol.toUpperCase()) ?? null;
}

async function fetchCrypto(symbols: string[]): Promise<Quote[]> {
  const pairs = symbols.map((s) => [s.toUpperCase(), cryptoIdFor(s)] as const).filter((p): p is readonly [string, string] => Boolean(p[1]));
  if (pairs.length === 0) return [];
  const ids = pairs.map(([, id]) => id).join(",");
  const url = `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=brl&include_24hr_change=true`;
  const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(PRAZO_FONTE_MS) });
  if (!response.ok) throw new Error(`CoinGecko respondeu ${response.status}`);
  const data = (await response.json()) as Record<string, { brl?: number; brl_24h_change?: number }>;
  return pairs.flatMap(([symbol, id]) => {
    const entry = data[id];
    if (!entry?.brl) return [];
    return [{
      symbol,
      name: id.replace(/-/g, " "),
      price: entry.brl,
      change24h: typeof entry.brl_24h_change === "number" ? entry.brl_24h_change : null,
      currency: "BRL",
      kind: "cripto" as const,
    }];
  });
}

/**
 * O código do papel do jeito que o Yahoo entende.
 *
 * Papel da B3 pede o sufixo `.SA`; papel americano NÃO aceita. Antes o `.SA`
 * era colado em tudo, então o histórico de AAPL pedia `AAPL.SA` — que não
 * existe — e a tela recebia "não consegui carregar" para toda ação de fora.
 * Medido em 19/08/2026: AAPL=200 e AAPL.SA=404; PETR4.SA=200 e PETR4=404.
 *
 * A regra é a forma do código: na B3 são 4 letras seguidas de 1 ou 2 dígitos
 * (PETR4, KLBN11); fora dela o código é só letra (AAPL, MSFT).
 */
export function simboloYahoo(symbol: string): string {
  const limpo = symbol.trim().toUpperCase();
  if (limpo.endsWith(".SA")) return limpo;
  return /^[A-Z]{4}\d{1,2}$/.test(limpo) ? `${limpo}.SA` : limpo;
}

/**
 * Converte para real um valor que veio em outra moeda.
 *
 * A tela trata TODO preço como real (é o que a brapi e o CoinGecko em BRL
 * sempre devolveram). Ação de fora vem do Yahoo em dólar: sem converter, AAPL
 * a US$ 230 apareceria como R$ 230. Moeda sem taxa conhecida devolve null —
 * melhor não mostrar do que mostrar número na moeda errada.
 */
export function paraReais(valor: number, moeda: string | undefined, cambio: Cambio | null): number | null {
  const codigo = (moeda ?? "BRL").toUpperCase();
  if (codigo === "BRL") return valor;
  if ((codigo === "USD" || codigo === "EUR") && cambio && cambio.rates[codigo] > 0) return valor / cambio.rates[codigo];
  return null;
}

export type GraficoYahoo = {
  meta?: { currency?: string; regularMarketPrice?: number; regularMarketChangePercent?: number; longName?: string; shortName?: string };
  indicators?: { quote?: Array<{ close?: Array<number | null> }> };
};

async function graficoYahoo(symbol: string, range: string): Promise<GraficoYahoo | null> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${simboloYahoo(symbol)}?interval=1d&range=${range}`;
  // Sem User-Agent de navegador o Yahoo responde 429 (medido).
  const response = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(PRAZO_FONTE_MS) });
  if (!response.ok) throw new Error(`Yahoo respondeu ${response.status}`);
  const data = (await response.json()) as { chart?: { result?: GraficoYahoo[] } };
  return data.chart?.result?.[0] ?? null;
}

const fechamentos = (grafico: GraficoYahoo | null) =>
  (grafico?.indicators?.quote?.[0]?.close ?? []).filter((value): value is number => typeof value === "number");

/** O câmbio só é buscado quando aparece preço fora do real. */
const cambioSeHouver = () => cached("cambio", fetchCambio, TTL_CAMBIO_MS).catch(() => null);

/** Monta a cotação a partir do gráfico do Yahoo, já em real. */
export function cotacaoDoYahoo(symbol: string, grafico: GraficoYahoo | null, cambio: Cambio | null): Quote | null {
  const meta = grafico?.meta;
  const bruto = meta?.regularMarketPrice;
  if (typeof bruto !== "number" || !(bruto > 0)) return null;
  const price = paraReais(bruto, meta?.currency, cambio);
  if (price === null) return null;
  // Variação em %: não depende da moeda. Sem o campo pronto, compara os dois
  // últimos fechamentos.
  const closes = fechamentos(grafico);
  const anterior = closes.length >= 2 ? closes[closes.length - 2]! : null;
  const change24h = typeof meta?.regularMarketChangePercent === "number"
    ? meta.regularMarketChangePercent
    : anterior ? (bruto / anterior - 1) * 100 : null;
  return { symbol: symbol.toUpperCase(), name: meta?.longName || meta?.shortName || symbol.toUpperCase(), price, change24h, currency: "BRL", kind: "acao" };
}

/**
 * Cotação de ação pelo Yahoo, que atende B3 e bolsa de fora sem chave.
 *
 * Antes vinha da brapi, que passou a exigir token — medido em 21/10/2026:
 * 401 "Token de autenticação não fornecido" até para PETR4. TODA cotação de
 * ação falhava e o painel mostrava só cripto, sem dizer por quê.
 */
async function fetchStocks(symbols: string[]): Promise<Quote[]> {
  if (symbols.length === 0) return [];
  const graficos = await Promise.all(symbols.map((symbol) => graficoYahoo(symbol, "5d").catch(() => null)));
  const precisaCambio = graficos.some((g) => g?.meta?.currency && g.meta.currency.toUpperCase() !== "BRL");
  const cambio = precisaCambio ? await cambioSeHouver() : null;
  return symbols.flatMap((symbol, i) => {
    const quote = cotacaoDoYahoo(symbol, graficos[i] ?? null, cambio);
    return quote ? [quote] : [];
  });
}

/** Fechamentos diários — base para as estatísticas e para o gráfico. */

export async function fetchHistory(symbol: string, kind: "cripto" | "acao"): Promise<number[]> {
  if (kind === "cripto") {
    const id = cryptoIdFor(symbol);
    if (!id) return [];
    const url = `https://api.coingecko.com/api/v3/coins/${id}/market_chart?vs_currency=brl&days=90&interval=daily`;
    const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(PRAZO_FONTE_MS) });
    if (!response.ok) throw new Error(`CoinGecko respondeu ${response.status}`);
    const data = (await response.json()) as { prices?: Array<[number, number]> };
    return (data.prices ?? []).map(([, price]) => price);
  }

  const grafico = await graficoYahoo(symbol, "3mo");
  const moeda = grafico?.meta?.currency;
  const cambio = moeda && moeda.toUpperCase() !== "BRL" ? await cambioSeHouver() : null;
  // Mesma moeda da cotação: senão o gráfico de AAPL ficaria em dólar ao lado
  // de um preço em real.
  return fechamentos(grafico).flatMap((valor) => {
    const emReais = paraReais(valor, moeda, cambio);
    return emReais === null ? [] : [emReais];
  });
}

/** Lista completa da B3 — são mais de 1.800 papéis, guardados por 1 hora. */
let stockCatalog: string[] = [];
let stockLoadedAt = 0;

async function ensureStockCatalog(): Promise<string[]> {
  if (stockCatalog.length > 0 && Date.now() - stockLoadedAt < 60 * 60 * 1000) return stockCatalog;
  const response = await fetch("https://brapi.dev/api/available", { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(PRAZO_FONTE_MS) });
  if (!response.ok) throw new Error(`brapi respondeu ${response.status}`);
  const data = (await response.json()) as { stocks?: string[] };
  if (Array.isArray(data.stocks) && data.stocks.length > 0) {
    stockCatalog = data.stocks;
    stockLoadedAt = Date.now();
  }
  return stockCatalog;
}

/** Busca em TODO o catálogo, não numa lista escrita à mão. */
async function searchStocks(term: string): Promise<Array<{ symbol: string; name: string }>> {
  const all = await ensureStockCatalog();
  const upper = term.toUpperCase();
  return all
    .filter((symbol) => symbol.includes(upper))
    // quem começa com o termo aparece antes
    .sort((a, b) => Number(b.startsWith(upper)) - Number(a.startsWith(upper)) || a.localeCompare(b))
    .slice(0, 50)
    .map((symbol) => ({ symbol, name: symbol }));
}

export function registerMarketRoutes(app: Express) {
  /** Câmbio do real para dólar e euro, para a tela mostrar na moeda escolhida. */
  app.get("/api/market/rates", async (_req: Request, res: Response) => {
    try {
      res.json(await cached("cambio", fetchCambio, TTL_CAMBIO_MS));
    } catch (erro) {
      console.warn(`[mercado] câmbio indisponível: ${erro instanceof Error ? erro.message : String(erro)}`);
      // Sem inventar taxa: a tela fica só em real, que é o dado real que temos.
      res.status(503).json({ error: "Não consegui o câmbio agora. Os valores seguem em real." });
    }
  });

  /** Quantos ativos existem e quais são os principais — para o painel abrir cheio. */
  app.get("/api/market/catalog", async (_req: Request, res: Response) => {
    await ensureCryptoCatalog();
    let stocks: string[] = [];
    try {
      stocks = await ensureStockCatalog();
    } catch {
      stocks = [];
    }
    res.json({
      totals: { acoes: stocks.length, cripto: cryptoCatalog.length },
      topCripto: cryptoCatalog.slice(0, 12).map((coin) => coin.symbol),
      // papéis mais negociados da B3, para o painel não abrir vazio
      topAcoes: ["PETR4", "VALE3", "ITUB4", "BBDC4", "BBAS3", "B3SA3", "ABEV3", "MGLU3", "WEGE3", "RENT3", "LREN3", "SUZB3"]
        .filter((symbol) => stocks.length === 0 || stocks.includes(symbol)),
    });
  });

  app.get("/api/market/search", async (req: Request, res: Response) => {
    const term = String(req.query.q ?? "").trim();
    if (term.length < 1) return res.json({ results: [] });
    if (!/^[A-Za-z0-9À-ÿ .\-]{1,24}$/.test(term)) return res.status(400).json({ error: "Busca inválida." });

    await ensureCryptoCatalog();
    const upper = term.toUpperCase();
    const crypto = cryptoCatalog
      .filter((coin) => coin.symbol.includes(upper) || coin.name.toUpperCase().includes(upper))
      .slice(0, 15)
      .map((coin) => ({ symbol: coin.symbol, name: coin.name, kind: "cripto" as const }));

    try {
      const stocks = await cached(`search:${upper}`, () => searchStocks(term));
      return res.json({ results: [...crypto, ...stocks.map((s) => ({ ...s, kind: "acao" as const }))] });
    } catch {
      return res.json({ results: crypto });
    }
  });

  app.get("/api/market/quotes", async (req: Request, res: Response) => {
    const raw = String(req.query.symbols ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 20);
    const invalid = raw.find((symbol) => !isValidSymbol(symbol));
    if (invalid) return res.status(400).json({ error: `Código inválido: ${invalid}` });

    const crypto = raw.filter((symbol) => cryptoIdFor(symbol));
    const stocks = raw.filter((symbol) => !cryptoIdFor(symbol));

    try {
      const quotes = await cached(`quotes:${[...raw].map((s) => s.toUpperCase()).sort().join(",")}`, async () => {
        const [a, b] = await Promise.allSettled([fetchCrypto(crypto), fetchStocks(stocks)]);
        const juntas = [
          ...(a.status === "fulfilled" ? a.value : []),
          ...(b.status === "fulfilled" ? b.value : []),
        ];
        // Lançar aqui impede o cache de guardar o vazio: antes uma falha
        // momentânea das fontes deixava a tela sem cotação por 30s inteiros,
        // mesmo com elas já de volta.
        if (juntas.length === 0) throw new Error("nenhuma cotação");
        return juntas;
      });
      return res.json({ quotes, at: Date.now() });
    } catch {
      return res.status(502).json({ error: "Nenhuma cotação disponível agora. Tente em instantes." });
    }
  });

  app.get("/api/market/history", async (req: Request, res: Response) => {
    const symbol = String(req.query.symbol ?? "").trim();
    if (!isValidSymbol(symbol)) return res.status(400).json({ error: "Código inválido." });
    const kind = cryptoIdFor(symbol) ? "cripto" : "acao";
    try {
      const prices = await cached(`hist:${symbol.toUpperCase()}`, () => fetchHistory(symbol, kind));
      if (prices.length < 5) return res.status(502).json({ error: "Histórico insuficiente para este ativo." });
      return res.json({ symbol: symbol.toUpperCase(), kind, prices });
    } catch {
      return res.status(502).json({ error: "Não consegui carregar o histórico agora." });
    }
  });
}
