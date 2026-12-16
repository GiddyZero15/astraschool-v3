// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  TELEMETRIA_KEY,
  caminhoDaLinha,
  formatarTokens,
  hojeISO,
  latenciaAtual,
  lerTelemetria,
  parseTelemetria,
  registrarChamada,
  tendencia,
} from "./liaTelemetry";

describe("telemetria da LIA", () => {
  beforeEach(() => window.localStorage.clear());

  it("conta requisição, soma token e guarda a latência da chamada", () => {
    registrarChamada({ ms: 240, rotulo: "aula escrita", tokens: 1200 });
    registrarChamada({ ms: 310, rotulo: "aula escrita", tokens: 800 });
    const t = lerTelemetria();
    expect(t.requisicoes).toBe(2);
    expect(t.tokens).toBe(2000);
    expect(latenciaAtual(t)).toBe(310);
    expect(t.ultima?.rotulo).toBe("aula escrita");
  });

  it("zera a contagem do dia quando vira a data, mas mantém as latências", () => {
    // O limite do plano gratuito é por dia: contar o de ontem como hoje faria
    // a tela dizer que o aluno já gastou o que ainda tem.
    const ontem = JSON.stringify({ dia: "2020-01-01", requisicoes: 44, tokens: 90000, latencias: [200, 260], ultima: null });
    const t = parseTelemetria(ontem, "2020-01-02");
    expect(t.requisicoes).toBe(0);
    expect(t.tokens).toBe(0);
    expect(t.latencias).toEqual([200, 260]);
  });

  it("usa a data local, senão o limite viraria no fuso errado", () => {
    expect(hojeISO(new Date(2026, 7, 19, 23, 30))).toBe("2026-08-19");
    expect(hojeISO(new Date(2026, 0, 5))).toBe("2026-01-05");
  });

  it("armazenamento corrompido não derruba a tela", () => {
    window.localStorage.setItem(TELEMETRIA_KEY, "{quebrado");
    expect(lerTelemetria().requisicoes).toBe(0);
    expect(latenciaAtual(lerTelemetria())).toBeNull();
  });

  it("só opina sobre tendência com amostra suficiente", () => {
    // Com duas medições qualquer oscilação normal viraria "piorando".
    for (const ms of [200, 500]) registrarChamada({ ms });
    expect(tendencia(lerTelemetria())).toBe("sem dados");
    for (const ms of [210, 205, 208, 202]) registrarChamada({ ms });
    expect(tendencia(lerTelemetria())).not.toBe("sem dados");
  });

  it("reconhece serviço degradando e melhorando", () => {
    for (const ms of [100, 100, 100, 400, 400, 400]) registrarChamada({ ms });
    expect(tendencia(lerTelemetria())).toBe("piorando");
    window.localStorage.clear();
    for (const ms of [400, 400, 400, 100, 100, 100]) registrarChamada({ ms });
    expect(tendencia(lerTelemetria())).toBe("melhorando");
  });

  it("a linha do gráfico só existe com dois pontos ou mais", () => {
    expect(caminhoDaLinha([])).toBe("");
    expect(caminhoDaLinha([240])).toBe("");
    const caminho = caminhoDaLinha([100, 200, 150], 280, 40);
    expect(caminho.startsWith("M0,")).toBe(true);
    expect(caminho.split("L")).toHaveLength(3);
  });

  it("latência menor desenha mais alto — é como se lê um gráfico", () => {
    const pontos = caminhoDaLinha([100, 400], 280, 40).split(/[ML]/).filter(Boolean);
    const [, yBaixa] = pontos[0]!.split(",").map(Number);
    const [, yAlta] = pontos[1]!.split(",").map(Number);
    expect(yBaixa!).toBeGreaterThan(yAlta!);
  });

  it("linha reta não divide por zero", () => {
    expect(() => caminhoDaLinha([250, 250, 250])).not.toThrow();
    expect(caminhoDaLinha([250, 250])).toContain("M0,");
  });

  it("formata token do jeito que a tela mostra", () => {
    expect(formatarTokens(980)).toBe("980");
    expect(formatarTokens(28_400)).toBe("28.4k");
    expect(formatarTokens(1_200_000)).toBe("1.2M");
  });

  it("avisa a tela sem ela precisar ficar consultando", async () => {
    const { assinarTelemetria } = await import("./liaTelemetry");
    const vistos: number[] = [];
    const parar = assinarTelemetria((t) => vistos.push(t.requisicoes));
    registrarChamada({ ms: 100 });
    parar();
    registrarChamada({ ms: 100 });
    expect(vistos).toEqual([1]);
  });
});
