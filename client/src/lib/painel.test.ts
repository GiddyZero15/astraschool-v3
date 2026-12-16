import { describe, expect, it } from "vitest";
import {
  DIAS_DA_SEMANA,
  codigoDoModulo,
  desdeQuando,
  duracaoDaSessao,
  indiceDaSemana,
  inicial,
  radarEixos,
  radarPontos,
  relogio,
  semanaDeEstudo,
} from "./painel";

describe("semana de estudo", () => {
  // Quarta-feira, 19 de agosto de 2026.
  const quarta = new Date(2026, 7, 19);

  it("acende os dias da sequência, contando de trás para frente", () => {
    const semana = semanaDeEstudo({ streak: 3, lastStudyDate: "2026-08-19" }, quarta);
    expect(semana).toEqual([true, true, true, false, false, false, false]);
  });

  it("não invade a semana passada", () => {
    // Sequência de 10 dias: só os desta semana podem acender.
    const semana = semanaDeEstudo({ streak: 10, lastStudyDate: "2026-08-19" }, quarta);
    expect(semana.slice(3)).toEqual([false, false, false, false]);
    expect(semana.slice(0, 3)).toEqual([true, true, true]);
  });

  it("quem nunca estudou tem a semana apagada", () => {
    expect(semanaDeEstudo({ streak: 0, lastStudyDate: null }, quarta)).toEqual(Array(7).fill(false));
    expect(semanaDeEstudo({ streak: 5, lastStudyDate: null }, quarta)).toEqual(Array(7).fill(false));
  });

  it("data guardada torta não quebra a tela", () => {
    expect(semanaDeEstudo({ streak: 3, lastStudyDate: "ontem" }, quarta)).toEqual(Array(7).fill(false));
    expect(semanaDeEstudo({ streak: 3, lastStudyDate: "2026-08" }, quarta)).toEqual(Array(7).fill(false));
  });

  it("lê a data como local — à noite, UTC acenderia o dia seguinte", () => {
    const noite = new Date(2026, 7, 19, 23, 45);
    expect(semanaDeEstudo({ streak: 1, lastStudyDate: "2026-08-19" }, noite)).toEqual([false, false, true, false, false, false, false]);
  });

  it("a semana começa na segunda, como a tela mostra", () => {
    expect(DIAS_DA_SEMANA[0]).toBe("SEG");
    expect(indiceDaSemana(new Date(2026, 7, 17))).toBe(0); // segunda
    expect(indiceDaSemana(new Date(2026, 7, 23))).toBe(6); // domingo
  });
});

describe("radar", () => {
  it("põe o primeiro vértice no topo", () => {
    const [primeiro] = radarPontos([100, 0, 0, 0]).split(" ");
    const [x, y] = primeiro!.split(",").map(Number);
    expect(x).toBe(0);
    expect(y).toBe(-70);
  });

  it("um vértice por área, e o valor vira distância do centro", () => {
    expect(radarPontos([50, 50, 50]).split(" ")).toHaveLength(3);
    const [meio] = radarPontos([50]).split(" ");
    expect(Number(meio!.split(",")[1])).toBe(-35);
  });

  it("segura valor fora da faixa em vez de desenhar fora do círculo", () => {
    expect(radarPontos([500])).toBe("0,-70");
    expect(radarPontos([-80])).toBe("0,0");
  });

  it("sem área nenhuma não há polígono", () => {
    expect(radarPontos([])).toBe("");
  });

  it("os eixos batem com os vértices em quantidade e ângulo", () => {
    const eixos = radarEixos(14, 80);
    expect(eixos).toHaveLength(14);
    expect(eixos[0]).toEqual({ x: 0, y: -80 });
  });
});

describe("rótulos da tela", () => {
  it("a inicial do avatar, com reserva para quem não se nomeou", () => {
    expect(inicial("GiddyZero15")).toBe("G");
    expect(inicial("  ana  ")).toBe("A");
    expect(inicial("")).toBe("?");
  });

  it("o código do módulo traz posição, nível e linguagem", () => {
    expect(codigoDoModulo(0, "iniciante", "Python")).toBe("MOD.01·A · PYTHON");
    expect(codigoDoModulo(2, "intermediário", "SQL")).toBe("MOD.03·B · SQL");
    expect(codigoDoModulo(4, "avançado", "Rust")).toBe("MOD.05·C · RUST");
    expect(codigoDoModulo(6, "especialista", "Go")).toBe("MOD.07·D · GO");
  });

  it("nível escrito de outro jeito não vira letra errada", () => {
    expect(codigoDoModulo(0, "Avançado", "C#")).toContain("·C ·");
    expect(codigoDoModulo(0, "", "Java")).toContain("·A ·");
  });

  it("relógio e tempo de sessão com dois dígitos", () => {
    expect(relogio(new Date(2026, 7, 19, 9, 5, 3))).toBe("09:05:03");
    expect(duracaoDaSessao(0, 512_000)).toBe("08:32");
    expect(duracaoDaSessao(1000, 1000)).toBe("00:00");
  });

  it("diz há quanto tempo a LIA respondeu, na unidade que couber", () => {
    expect(desdeQuando(0, 12_000)).toBe("há 12s");
    expect(desdeQuando(0, 240_000)).toBe("há 4min");
    expect(desdeQuando(0, 7_200_000)).toBe("há 2h");
  });

  it("relógio adiantado não vira tempo negativo", () => {
    expect(desdeQuando(5000, 0)).toBe("há 0s");
    expect(duracaoDaSessao(5000, 0)).toBe("00:00");
  });
});
