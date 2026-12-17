import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./runtimeMode", () => ({ MODO_INDEPENDENTE: true, BASE_DO_APP: "/astraschool-v3/" }));

import { buscarAtivos, buscarCambio, buscarCatalogoMercado, buscarCotacoes, buscarHistoricoMercado } from "./marketRuntime";

const json = (valor: unknown) => new Response(JSON.stringify(valor), { status: 200, headers: { "Content-Type": "application/json" } });

describe("mercado independente", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("busca câmbio, catálogo, cotações e histórico direto, sem /api local", async () => {
    const buscar = vi.fn(async (url: string) => {
      if (url.includes("frankfurter")) return json({ rates: { USD: 0.19, EUR: 0.17 } });
      if (url.includes("coins/markets")) return json([{ id: "bitcoin", symbol: "btc", name: "Bitcoin" }]);
      if (url.includes("brapi.dev/api/available")) return json({ stocks: ["PETR4", "VALE3"] });
      if (url.includes("simple/price")) return json({ bitcoin: { brl: 500000, brl_24h_change: 2.5 } });
      if (url.includes("brapi.dev/api/quote/PETR4?range=")) return json({ results: [{ symbol: "PETR4", historicalDataPrice: [{ close: 40 }, { close: 41 }] }] });
      if (url.includes("brapi.dev/api/quote/PETR4")) return json({ results: [{ symbol: "PETR4", longName: "Petrobras", regularMarketPrice: 41, regularMarketChangePercent: 1.2 }] });
      if (url.includes("market_chart")) return json({ prices: [[1, 490000], [2, 500000]] });
      throw new Error(`URL inesperada: ${url}`);
    });
    vi.stubGlobal("fetch", buscar);

    await expect(buscarCambio()).resolves.toEqual({ USD: 0.19, EUR: 0.17 });
    await expect(buscarCatalogoMercado()).resolves.toMatchObject({ totals: { acoes: 2, cripto: 1 } });
    await expect(buscarAtivos("PETR")).resolves.toContainEqual({ symbol: "PETR4", name: "PETR4", kind: "acao" });
    await expect(buscarCotacoes(["BTC", "PETR4"])).resolves.toEqual(expect.arrayContaining([
      expect.objectContaining({ symbol: "BTC", price: 500000 }),
      expect.objectContaining({ symbol: "PETR4", price: 41 }),
    ]));
    await expect(buscarHistoricoMercado("PETR4")).resolves.toEqual([40, 41]);
    await expect(buscarHistoricoMercado("BTC")).resolves.toEqual([490000, 500000]);
    expect(buscar.mock.calls.every(([url]) => !String(url).startsWith("/api/"))).toBe(true);
  });
});
