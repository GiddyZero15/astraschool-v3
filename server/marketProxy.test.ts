import { describe, expect, it } from "vitest";
import { cotacaoDoYahoo, isValidSymbol, paraReais, simboloYahoo, type Cambio } from "./marketProxy";

/**
 * O sufixo do Yahoo.
 *
 * Nasceu de uma falha medida: o histórico de AAPL pedia `AAPL.SA`, que não
 * existe, e TODA ação estrangeira caía em "não consegui carregar". Na primeira
 * correção a barra do `\d` se perdeu no caminho e a expressão virou a letra
 * "d" — passava no olho e falhava em tudo. Estes testes travam os dois erros.
 */
describe("simboloYahoo", () => {
  it("põe .SA no papel da B3 — 4 letras e 1 ou 2 dígitos", () => {
    expect(simboloYahoo("PETR4")).toBe("PETR4.SA");
    expect(simboloYahoo("VALE3")).toBe("VALE3.SA");
    expect(simboloYahoo("KLBN11")).toBe("KLBN11.SA");
  });

  it("deixa o papel estrangeiro intacto", () => {
    expect(simboloYahoo("AAPL")).toBe("AAPL");
    expect(simboloYahoo("MSFT")).toBe("MSFT");
    expect(simboloYahoo("TSLA")).toBe("TSLA");
  });

  it("não dobra o sufixo de quem já veio com ele", () => {
    expect(simboloYahoo("PETR4.SA")).toBe("PETR4.SA");
    expect(simboloYahoo("petr4.sa")).toBe("PETR4.SA");
  });

  it("normaliza caixa e espaço", () => {
    expect(simboloYahoo("  petr4 ")).toBe("PETR4.SA");
    expect(simboloYahoo("aapl")).toBe("AAPL");
  });

  it("a expressão exige DÍGITO, não a letra d", () => {
    // Foi exatamente este o erro: /^[A-Z]{4}d{1,2}$/ casava "PETRD".
    expect(simboloYahoo("PETRD")).toBe("PETRD");
    expect(simboloYahoo("PETR")).toBe("PETR");
  });
});

describe("isValidSymbol", () => {
  it("aceita o que a B3 e as criptos usam", () => {
    for (const codigo of ["PETR4", "KLBN11", "AAPL", "BTC", "PETR4.SA", "BRK-B"]) {
      expect(isValidSymbol(codigo)).toBe(true);
    }
  });

  it("recusa o que não é código de ativo", () => {
    // A rota monta uma URL com este valor: deixar passar barra ou espaço
    // abriria caminho para pedir outra coisa na fonte.
    for (const lixo of ["", "../etc", "a b", "SYMBOL/../x", "A".repeat(13)]) {
      expect(isValidSymbol(lixo)).toBe(false);
    }
  });
});

const cambio: Cambio = { base: "BRL", rates: { BRL: 1, USD: 0.2, EUR: 0.18 }, at: 0 };

describe("paraReais", () => {
  it("real fica como está", () => {
    expect(paraReais(57.75, "BRL", null)).toBe(57.75);
    expect(paraReais(57.75, undefined, null)).toBe(57.75);
  });

  it("dólar e euro viram real pela taxa do dia", () => {
    // 1 real = 0,20 dólar → US$ 230 = R$ 1.150.
    expect(paraReais(230, "USD", cambio)).toBeCloseTo(1150);
    expect(paraReais(18, "eur", cambio)).toBeCloseTo(100);
  });

  it("sem taxa, não inventa: melhor sumir do que mostrar dólar como real", () => {
    expect(paraReais(230, "USD", null)).toBeNull();
    expect(paraReais(100, "GBP", cambio)).toBeNull();
  });
});

describe("cotacaoDoYahoo", () => {
  const grafico = (meta: Record<string, unknown>, closes: Array<number | null> = []) => ({ meta, indicators: { quote: [{ close: closes }] } });

  it("monta a cotação da B3 em real, com o nome e o código que a tela usa", () => {
    const q = cotacaoDoYahoo("petr4", grafico({ currency: "BRL", regularMarketPrice: 57.75, regularMarketChangePercent: -0.79, longName: "Petrobras" }), null);
    expect(q).toEqual({ symbol: "PETR4", name: "Petrobras", price: 57.75, change24h: -0.79, currency: "BRL", kind: "acao" });
  });

  it("converte ação de fora para real", () => {
    const q = cotacaoDoYahoo("AAPL", grafico({ currency: "USD", regularMarketPrice: 230 }), cambio);
    expect(q?.price).toBeCloseTo(1150);
    expect(q?.currency).toBe("BRL");
  });

  it("sem variação pronta, calcula pelos dois últimos fechamentos", () => {
    const r = cotacaoDoYahoo("VALE3", grafico({ currency: "BRL", regularMarketPrice: 55 }, [40, 50, 55]), null);
    expect(r?.change24h).toBeCloseTo(10);
    // Dia sem pregão vem como null no meio da série: é pulado, não vira zero.
    const q = cotacaoDoYahoo("VALE3", grafico({ currency: "BRL", regularMarketPrice: 55 }, [40, 50, null, 55]), null);
    expect(q?.change24h).toBeCloseTo(10);
  });

  it("sem preço não há cotação", () => {
    expect(cotacaoDoYahoo("XPTO3", grafico({ currency: "BRL" }), null)).toBeNull();
    expect(cotacaoDoYahoo("XPTO3", null, null)).toBeNull();
  });
});
