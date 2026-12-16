import { beforeEach, describe, expect, it, vi } from "vitest";

const completeWithLia = vi.fn();
vi.mock("./liaRuntime", () => ({
  completeWithLia: (...args: unknown[]) => completeWithLia(...args),
  streamWithLia: (...args: unknown[]) => completeWithLia(...args),
}));

import { consolidarCerebro, deveConsolidar, lerConsolidacao, pedidoDeConsolidacao, perguntasDeRevisao, registrarRevisao } from "./cerebroLia";
import { cerebroAtual, cerebroVazio, ensinar, mudarCerebro, registrarAula, registrarDesempenho, registrarEvento, trocarCerebroParaTeste, type Cerebro } from "./cerebro";

const T0 = Date.parse("2026-10-31T12:00:00");
const MIN = 60 * 1000;

function comEventos(n: number, base = cerebroVazio(T0)): Cerebro {
  let c = base;
  for (let i = 0; i < n; i++) {
    c = registrarDesempenho(c, { area: "engenharia", aula: "Recursão", conceitos: ["Caso base"], nota: 30, tipo: "exercicio", detalhe: `Exercício ${i}: esqueceu o caso base` }, T0 + i);
  }
  return c;
}

beforeEach(() => {
  completeWithLia.mockReset();
  trocarCerebroParaTeste(cerebroVazio(T0));
});

describe("pedidoDeConsolidacao", () => {
  it("mostra à LIA a memória atual e só o que é novo e relevante", () => {
    let c = ensinar(cerebroVazio(T0), "Prefiro exemplos com jogos", null, T0);
    c = registrarAula(c, { area: "engenharia", aula: "Recursão", conceitos: ["Caso base"] }, T0);
    c = comEventos(2, c);
    const pedido = pedidoDeConsolidacao(c);
    expect(pedido).toContain("[aluno, geral, peso 1.00] Prefiro exemplos com jogos");
    expect(pedido).toContain("esqueceu o caso base");
    expect(pedido).toContain("Caso base (engenharia,");
    // "aula escrita" é ruído para aprender sobre o aluno
    expect(pedido).not.toContain("Aula escrita");
  });
});

describe("lerConsolidacao", () => {
  it("descarta ação ou tipo desconhecidos e troca 'geral' por sem área", () => {
    const lida = lerConsolidacao({
      mudancas: [
        { acao: "criar", tipo: "erro", texto: "Esquece o caso base", area: "engenharia" },
        { acao: "apagar-tudo", tipo: "erro", texto: "x", area: "geral" },
        { acao: "criar", tipo: "aluno", texto: "LIA fingindo ser o aluno", area: "geral" },
        { acao: "criar", tipo: "preferencia", texto: "Gosta de exemplos curtos", area: "geral" },
      ],
      ligacoes: [{ de: "Pilha", para: "Recursão" }, { de: "", para: "x" }],
      resumo: "ok",
    });
    expect(lida?.mudancas.map((m) => [m.tipo, m.area])).toEqual([["erro", "engenharia"], ["preferencia", null]]);
    expect(lida?.ligacoes).toEqual([["Pilha", "Recursão"]]);
  });
});

describe("consolidarCerebro", () => {
  it("sem nada novo, não gasta a cota", async () => {
    await expect(consolidarCerebro()).rejects.toThrow(/nada de novo/);
    expect(completeWithLia).not.toHaveBeenCalled();
  });

  it("aplica o que a LIA aprendeu e guarda o resumo", async () => {
    trocarCerebroParaTeste(comEventos(3));
    completeWithLia.mockResolvedValueOnce({ text: JSON.stringify({ mudancas: [{ acao: "criar", tipo: "erro", texto: "Esquece o caso base na recursão", area: "engenharia" }], ligacoes: [], resumo: "Percebi que você esquece o caso base." }), model: "m" });
    const resumo = await consolidarCerebro();
    expect(resumo).toBe("Percebi que você esquece o caso base.");
    expect(cerebroAtual().lembrancas[0]).toMatchObject({ tipo: "erro", texto: "Esquece o caso base na recursão" });
    expect(completeWithLia.mock.calls[0]![0].responseFormat.type).toBe("json_schema");
  });

  it("o que acontece enquanto a LIA pensa continua novo para a próxima vez", async () => {
    trocarCerebroParaTeste(comEventos(3));
    completeWithLia.mockImplementationOnce(async () => {
      mudarCerebro((c) => registrarEvento(c, { tipo: "pergunta", area: "engenharia", detalhe: "chegou durante" }, Date.now() + 10_000));
      return { text: JSON.stringify({ mudancas: [], ligacoes: [], resumo: "" }), model: "m" };
    });
    await consolidarCerebro();
    const c = cerebroAtual();
    expect(c.eventos.filter((e) => c.consolidadoEm !== null && e.em > c.consolidadoEm).map((e) => e.detalhe)).toEqual(["chegou durante"]);
  });

  it("resposta ilegível vira mensagem, e a memória fica como estava", async () => {
    const antes = comEventos(3);
    trocarCerebroParaTeste(antes);
    completeWithLia.mockResolvedValueOnce({ text: "não sei", model: "m" });
    await expect(consolidarCerebro()).rejects.toThrow(/não conseguiu organizar/);
    expect(cerebroAtual()).toBe(antes);
  });
});

describe("deveConsolidar", () => {
  it("espera juntar eventos suficientes", () => {
    expect(deveConsolidar(comEventos(5), T0)).toBe(false);
    expect(deveConsolidar(comEventos(6), T0)).toBe(true);
  });

  it("respeita o intervalo e o teto por dia — a cota é do aluno", () => {
    const recente = { ...comEventos(6), consolidadoEm: T0 - 5 * MIN };
    expect(deveConsolidar({ ...recente, eventos: recente.eventos.map((e) => ({ ...e, em: T0 })) }, T0)).toBe(false);
    const cheio = { ...comEventos(6), consolidacoes: Array.from({ length: 6 }, (_, i) => ({ em: T0 - i * MIN, resumo: "" })) };
    expect(deveConsolidar(cheio, T0)).toBe(false);
  });
});

describe("revisão", () => {
  const conceito = { id: "caso-base", nome: "Caso base", area: "engenharia" as const, dominio: 30, vezes: 1, vistoEm: T0, revisarEm: T0, ligacoes: [], aula: "Recursão" };

  it("monta até 3 perguntas válidas", async () => {
    const q = (answer: number) => ({ question: "?", options: ["a", "b", "c", "d"], answer, explanation: "" });
    completeWithLia.mockResolvedValueOnce({ text: JSON.stringify({ quiz: [q(0), q(9), q(2), q(3)] }), model: "m" });
    const perguntas = await perguntasDeRevisao(conceito);
    expect(perguntas.map((p) => p.answer)).toEqual([0, 2, 3]);
    expect(completeWithLia.mock.calls[0]![0].messages[1].content).toContain("comece pelo básico");
  });

  it("o resultado da revisão muda o domínio e remarca a próxima", () => {
    trocarCerebroParaTeste(registrarDesempenho(cerebroVazio(T0), { area: "engenharia", aula: "Recursão", conceitos: ["Caso base"], nota: 30, tipo: "quiz", detalhe: "" }, T0));
    registrarRevisao(conceito, 3, 3);
    const k = cerebroAtual().conceitos.find((x) => x.id === "caso-base")!;
    expect(k.dominio).toBe(58);
    expect(k.revisarEm).toBeGreaterThan(Date.now());
  });
});
