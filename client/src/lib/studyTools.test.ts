// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const completeWithLia = vi.fn();
vi.mock("./liaRuntime", () => ({ completeWithLia: (...args: unknown[]) => completeWithLia(...args) }));

import {
  HINT_LADDER,
  THINKING_MODE_INSTRUCTION,
  TOOLS,
  evaluateWork,
  hintPenalty,
  hintPrompt,
  isEvaluated,
  normalizeEvaluation,
  toolPrompt,
} from "./studyTools";
import { getMastery, getProgress, masteryKey, masteryLabel } from "./learner";

beforeEach(() => {
  window.localStorage.clear();
  completeWithLia.mockReset();
});

describe("ferramentas", () => {
  it("marca como avaliadas apenas as que geram nota", () => {
    expect(isEvaluated("ensinar")).toBe(true);
    expect(isEvaluated("cacaBugs")).toBe(true);
    expect(isEvaluated("socratico")).toBe(false);
    expect(TOOLS.filter((t) => t.evaluated)).toHaveLength(3);
  });

  it("no caça-bugs, a LIA esconde o erro em vez de entregar", () => {
    const prompt = toolPrompt("cacaBugs", "listas", "Python");
    expect(prompt).toContain("Python");
    expect(prompt.toLowerCase()).toContain("não revele");
  });

  it("no explicar de volta, quem explica é o aluno", () => {
    expect(toolPrompt("ensinar", "transações", "Go").toLowerCase()).toContain("não explique você");
  });
});

describe("modo pensar", () => {
  it("muda a metodologia em vez de só avisar que está pensando", () => {
    expect(THINKING_MODE_INSTRUCTION).toContain("não entregue a solução pronta");
    expect(THINKING_MODE_INSTRUCTION).toContain("terminando com uma pergunta");
  });
});

describe("dicas escalonadas", () => {
  it("vai da orientação leve até a solução completa", () => {
    expect(hintPrompt(0)).toContain("Dica 1");
    expect(hintPrompt(0)).toContain("NÃO dê a resposta");
    expect(hintPrompt(HINT_LADDER.length - 1)).toContain("solução completa");
  });

  it("não estoura o fim da escada", () => {
    expect(hintPrompt(99)).toBe(HINT_LADDER[HINT_LADDER.length - 1]);
  });

  it("cobra um preço crescente, mas limitado, por usar dicas", () => {
    expect(hintPenalty(0)).toBe(0);
    expect(hintPenalty(2)).toBe(12);
    expect(hintPenalty(50)).toBe(30);
  });
});

describe("normalizeEvaluation", () => {
  it("deduz o veredito quando o modelo não manda um válido", () => {
    expect(normalizeEvaluation({ score: 90 })?.verdict).toBe("aprovado");
    expect(normalizeEvaluation({ score: 60 })?.verdict).toBe("parcial");
    expect(normalizeEvaluation({ score: 10 })?.verdict).toBe("revisar");
  });

  it("recusa avaliação sem nota", () => {
    expect(normalizeEvaluation({ summary: "boa" })).toBeNull();
  });

  it("mantém a nota dentro de 0 a 100", () => {
    expect(normalizeEvaluation({ score: 150 })?.score).toBe(100);
    expect(normalizeEvaluation({ score: -20 })?.score).toBe(0);
  });
});

describe("evaluateWork", () => {
  const reply = (payload: unknown) => ({ text: JSON.stringify(payload), model: "teste" });

  it("dá nota, sobe o domínio e concede XP", async () => {
    completeWithLia.mockResolvedValue(
      reply({ score: 90, verdict: "aprovado", strengths: ["clareza"], gaps: [], summary: "muito bom" }),
    );

    const evaluation = await evaluateWork({
      tool: "ensinar",
      subject: "Transações",
      conversation: [{ role: "user", content: "transação é tudo ou nada" }],
    });

    expect(evaluation.score).toBe(90);
    expect(masteryLabel(getMastery(masteryKey("Transações")))).toBe("Dominado");
    expect(getProgress().xp).toBe(30);
  });

  it("usar muitas dicas reduz a evidência de domínio", async () => {
    completeWithLia.mockResolvedValue(reply({ score: 90, verdict: "aprovado", strengths: [], gaps: [], summary: "ok" }));

    await evaluateWork({
      tool: "cacaBugs",
      subject: "Ponteiros",
      conversation: [{ role: "user", content: "achei" }],
      hintsUsed: 5,
    });

    // 90 - 30 de penalidade = 60 → competente, não dominado
    expect(masteryLabel(getMastery(masteryKey("Ponteiros")))).toBe("Competente");
  });

  it("avisa em vez de inventar quando a resposta não é avaliável", async () => {
    completeWithLia.mockResolvedValue({ text: "não sei avaliar isso", model: "teste" });
    await expect(
      evaluateWork({ tool: "refatorar", subject: "x", conversation: [] }),
    // O texto amigável, e não o SyntaxError do navegador (que por acaso
    // também continha "avaliar" e deixava este teste passar).
    ).rejects.toThrow(/^Não consegui avaliar/);
  });
});
