// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { estimativa, formatarDuracao, fracaoDecorrida, mediana, registrarDuracao, textoDoTempo } from "./liaTiming";

beforeEach(() => { window.localStorage.clear(); });

describe("estimativa de tempo da LIA", () => {
  it("usa a semente medida enquanto o aluno não tem histórico", () => {
    expect(estimativa("modulo")).toBe(70_000);
    expect(estimativa("aula")).toBe(35_000);
  });

  it("passa a usar o tempo real deste computador", () => {
    registrarDuracao("aula", 20_000);
    registrarDuracao("aula", 22_000);
    registrarDuracao("aula", 24_000);
    expect(estimativa("aula")).toBe(22_000);
  });

  it("uma execução que travou não estraga a expectativa das outras", () => {
    // É por isso que a previsão é mediana, e não média.
    [10_000, 11_000, 12_000, 13_000, 300_000].forEach((ms) => registrarDuracao("modulo", ms));
    expect(estimativa("modulo")).toBe(12_000);
  });

  it("ignora medições absurdas", () => {
    registrarDuracao("analise", 200);      // rápido demais para ter acontecido
    registrarDuracao("analise", 900_000);  // máquina suspensa no meio
    expect(estimativa("analise")).toBe(25_000);
  });

  it("guarda só as execuções recentes", () => {
    for (let i = 1; i <= 12; i++) registrarDuracao("revisao", i * 1_000 + 1_000);
    // as 8 últimas são 6s..13s; mediana entre 9s e 10s
    expect(estimativa("revisao")).toBe(9_500);
  });

  it("mediana lida com lista vazia e com par de valores", () => {
    expect(mediana([])).toBeNull();
    expect(mediana([4, 2])).toBe(3);
    expect(mediana([5, 1, 3])).toBe(3);
  });
});

describe("o que a tela mostra sobre o tempo", () => {
  it("escreve duração de um jeito legível", () => {
    expect(formatarDuracao(45_000)).toBe("45 s");
    expect(formatarDuracao(70_000)).toBe("1 min 10 s");
    expect(formatarDuracao(120_000)).toBe("2 min");
  });

  it("admite quando passou do previsto em vez de fingir", () => {
    expect(textoDoTempo(30_000, 60_000)).toBe("30 s de cerca de 1 min");
    expect(textoDoTempo(90_000, 60_000)).toMatch(/demorando mais que o normal/);
  });

  it("a barra nunca chega ao fim antes de terminar de verdade", () => {
    expect(fracaoDecorrida(0, 60_000)).toBe(0);
    expect(fracaoDecorrida(30_000, 60_000)).toBeCloseTo(0.5);
    expect(fracaoDecorrida(600_000, 60_000)).toBe(0.97);
  });
});
