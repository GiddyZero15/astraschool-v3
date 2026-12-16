// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  addPosition,
  computeStats,
  converter,
  dailyReturns,
  classifyRisk,
  emLotesDeCodigos,
  evaluate,
  formatMoney,
  getMoeda,
  loadPositions,
  maxDrawdown,
  parseDecimal,
  parsePositions,
  removePosition,
  setMoeda,
  setTaxas,
  simpleMovingAverage,
  standardDeviation,
  temTaxa,
  totals,
  type Quote,
} from "./alb5";

beforeEach(() => {
  window.localStorage.clear();
  // cada teste começa em real e sem câmbio, como o app ao abrir
  setTaxas({});
  setMoeda("BRL");
});

const btc: Quote = { symbol: "BTC", name: "bitcoin", price: 300000, change24h: 1.5, currency: "BRL", kind: "cripto" };

/**
 * Tudo chega das fontes em real. A moeda é só a lente de exibição — a
 * carteira continua guardada numa moeda só.
 */
describe("exibição em outras moedas", () => {
  it("sem câmbio carregado, não deixa sair do real", () => {
    // Trocar sem taxa mostraria valor errado; melhor não trocar.
    expect(setMoeda("USD")).toBe("BRL");
    expect(getMoeda()).toBe("BRL");
    expect(temTaxa("USD")).toBe(false);
    expect(temTaxa("BRL")).toBe(true);
  });

  it("converte a partir do real quando o câmbio chega", () => {
    setTaxas({ USD: 0.2, EUR: 0.16 });
    expect(setMoeda("USD")).toBe("USD");
    expect(converter(100)).toBeCloseTo(20, 6);
    expect(converter(100, "EUR")).toBeCloseTo(16, 6);
    expect(converter(100, "BRL")).toBe(100);
  });

  it("formata com o símbolo certo de cada moeda", () => {
    setTaxas({ USD: 0.2, EUR: 0.16 });
    // 42,00 reais em centavos
    expect(formatMoney(4200)).toContain("R$");
    setMoeda("USD");
    expect(formatMoney(4200)).toContain("$");
    setMoeda("EUR");
    expect(formatMoney(4200)).toContain("€");
  });

  it("dá mais casas decimais a valor pequeno", () => {
    // Cripto barata em dólar viraria "US$ 0,00" com duas casas.
    setTaxas({ USD: 0.2, EUR: 0.16 });
    setMoeda("USD");
    const texto = formatMoney(5); // R$ 0,05 -> US$ 0,01
    expect(texto).not.toMatch(/0[.,]00$/);
  });

  it("volta para o real se a moeda escolhida ficar sem taxa", () => {
    setTaxas({ USD: 0.2, EUR: 0.16 });
    setMoeda("EUR");
    expect(getMoeda()).toBe("EUR");
    setTaxas({}); // câmbio caiu numa recarga
    expect(getMoeda()).toBe("BRL");
  });

  it("lembra a moeda escolhida entre sessões", () => {
    setTaxas({ USD: 0.2, EUR: 0.16 });
    setMoeda("USD");
    expect(window.localStorage.getItem("astraschool.alb5.moeda")).toBe("USD");
  });
});

describe("carteira", () => {
  it("guarda uma posição", () => {
    addPosition({ symbol: "btc", kind: "cripto", quantity: 0.5, avgPriceCents: 20_000_000 });
    expect(loadPositions()[0]!.symbol).toBe("BTC");
  });

  it("comprar de novo recalcula o preço médio em vez de duplicar", () => {
    addPosition({ symbol: "BTC", kind: "cripto", quantity: 1, avgPriceCents: 10_000_000 });
    const positions = addPosition({ symbol: "BTC", kind: "cripto", quantity: 1, avgPriceCents: 20_000_000 });
    expect(positions).toHaveLength(1);
    expect(positions[0]!.quantity).toBe(2);
    expect(positions[0]!.avgPriceCents).toBe(15_000_000); // média entre 100k e 200k
  });

  it("remove uma posição", () => {
    const positions = addPosition({ symbol: "PETR4", kind: "acao", quantity: 100, avgPriceCents: 4000 });
    expect(removePosition(positions[0]!.id)).toHaveLength(0);
  });

  it("ignora dados corrompidos", () => {
    expect(parsePositions("{quebrado")).toEqual([]);
  });
});

describe("resultado da carteira", () => {
  it("calcula lucro quando o preço subiu", () => {
    addPosition({ symbol: "BTC", kind: "cripto", quantity: 1, avgPriceCents: 20_000_000 }); // pagou R$200.000
    const [result] = evaluate(loadPositions(), [btc]); // vale R$300.000
    expect(result!.profitCents).toBe(10_000_000);
    expect(Math.round(result!.profitPercent)).toBe(50);
  });

  it("calcula prejuízo quando o preço caiu", () => {
    addPosition({ symbol: "BTC", kind: "cripto", quantity: 1, avgPriceCents: 40_000_000 });
    const [result] = evaluate(loadPositions(), [btc]);
    expect(result!.profitCents).toBeLessThan(0);
  });

  it("sem cotação, considera o valor investido — não inventa lucro", () => {
    addPosition({ symbol: "XPTO3", kind: "acao", quantity: 10, avgPriceCents: 1000 });
    const [result] = evaluate(loadPositions(), []);
    expect(result!.currentCents).toBe(result!.investedCents);
    expect(result!.profitCents).toBe(0);
  });

  it("soma o total da carteira", () => {
    addPosition({ symbol: "BTC", kind: "cripto", quantity: 1, avgPriceCents: 20_000_000 });
    const resumo = totals(evaluate(loadPositions(), [btc]));
    expect(resumo.invested).toBe(20_000_000);
    expect(resumo.current).toBe(30_000_000);
    expect(Math.round(resumo.percent)).toBe(50);
  });
});

describe("estatísticas do histórico", () => {
  const subindo = [100, 102, 104, 103, 107, 110, 112, 115];

  it("mede a variação do período", () => {
    expect(Math.round(computeStats(subindo)!.periodChange)).toBe(15);
  });

  it("conta em quantos dias houve alta", () => {
    expect(computeStats(subindo)!.upDays).toBeGreaterThan(70);
  });

  it("mede a maior queda do topo ao fundo", () => {
    expect(Math.round(maxDrawdown([100, 120, 60, 90]))).toBe(-50);
  });

  it("calcula média móvel só do período pedido", () => {
    expect(simpleMovingAverage([1, 2, 3, 10, 20, 30], 3)).toBe(20);
  });

  it("volatilidade é zero quando o preço não muda", () => {
    expect(computeStats([50, 50, 50, 50, 50, 50])!.volatility).toBe(0);
  });

  it("reconhece um ativo mais volátil que outro", () => {
    const calmo = computeStats([100, 101, 100, 101, 100, 101])!;
    const agitado = computeStats([100, 130, 80, 140, 70, 120])!;
    expect(agitado.volatility).toBeGreaterThan(calmo.volatility);
  });

  it("não calcula com histórico curto demais", () => {
    expect(computeStats([100, 101])).toBeNull();
  });

  it("retornos diários ignoram divisão por zero", () => {
    expect(dailyReturns([0, 100, 200])).toHaveLength(1);
  });

  it("desvio padrão de um valor só é zero", () => {
    expect(standardDeviation([5])).toBe(0);
  });
});

describe("classificação de risco", () => {
  it("classifica pela volatilidade medida", () => {
    expect(classifyRisk(computeStats([100, 130, 80, 140, 70, 120])!).level).toBe("alto");
    expect(classifyRisk(computeStats([100, 100.5, 100, 100.4, 100, 100.3])!).level).toBe("baixo");
  });

  it("diz se o preço está acima ou abaixo da média de 30 dias", () => {
    expect(classifyRisk(computeStats([10, 10, 10, 10, 10, 50])!).trend).toBe("acima");
    expect(classifyRisk(computeStats([50, 50, 50, 50, 50, 10])!).trend).toBe("abaixo");
  });

  it("devolve dado, não frase pronta — a leitura em palavras é da IA", () => {
    const risk = classifyRisk(computeStats([100, 130, 80, 140, 70, 120])!);
    expect(Object.keys(risk).sort()).toEqual(["level", "trend"]);
  });
});

describe("entrada de números", () => {
  it("aceita formato brasileiro e internacional", () => {
    expect(parseDecimal("1.234,56")).toBe(1234.56);
    expect(parseDecimal("0.5")).toBe(0.5);
  });

  it("recusa zero e texto", () => {
    expect(parseDecimal("0")).toBeNull();
    expect(parseDecimal("abc")).toBeNull();
  });
});

describe("emLotesDeCodigos", () => {
  it("divide em pedidos de até 20 — o servidor corta o resto calado", () => {
    const codigos = Array.from({ length: 45 }, (_, i) => `A${i}`);
    const lotes = emLotesDeCodigos(codigos);
    expect(lotes.map((l) => l.length)).toEqual([20, 20, 5]);
    expect(lotes.flat()).toEqual(codigos);
  });

  it("lista vazia não faz pedido nenhum", () => {
    expect(emLotesDeCodigos([])).toEqual([]);
  });
});
