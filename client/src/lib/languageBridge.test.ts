// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const completeWithLia = vi.fn();
vi.mock("./liaRuntime", () => ({ completeWithLia: (...args: unknown[]) => completeWithLia(...args) }));

import { getBridge, knownConcepts, normalizeBridge, switchLanguage } from "./languageBridge";
import { COURSES_KEY, type Course } from "./courseBuilder";
import { getMastery, getProfile, masteryKey, recordEvidence, saveProfile, type LearnerProfile } from "./learner";

const content = {
  summary: "s",
  concepts: [{ name: "c", explanation: "e" }],
  guidedExample: { scenario: "", code: "", walkthrough: "" },
  exercises: [],
  reviewCards: [],
  resources: [],
};

function course(): Course {
  return {
    id: "c1",
    topic: "Fundamentos",
    title: "Fundamentos",
    summary: "",
    language: "Python",
    level: "iniciante",
    createdAt: 1,
    units: [
      {
        id: "u1",
        title: "Base",
        goal: "",
        lessons: [
          { id: "l1", title: "Recursão", objective: "", minutes: 20, status: "pronta", content },
          { id: "l2", title: "Concorrência", objective: "", minutes: 20, status: "pronta", content },
          { id: "l3", title: "Nunca estudei", objective: "", minutes: 20, status: "pronta", content },
        ],
      },
    ],
    project: { title: "", brief: "", deliverables: [], acceptance: [] },
  };
}

const profile: LearnerProfile = {
  goal: "curiosidade",
  experience: "intermediario",
  language: "Python",
  weeklyHours: 6,
  areas: {},
  createdAt: 1,
};

const bridgeReply = {
  summary: "Você já sabe os conceitos; muda a forma de escrever.",
  items: [
    { concept: "Recursão", whatChanges: "Go não otimiza chamada de cauda.", example: "func f(n int) int { ... }" },
    { concept: "Concorrência", whatChanges: "Em vez de asyncio, use goroutines e canais.", example: "go worker()" },
  ],
  newTopics: ["goroutines", "canais"],
};

beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem(COURSES_KEY, JSON.stringify([course()]));
  saveProfile(profile);
  completeWithLia.mockReset();
});

describe("knownConcepts", () => {
  it("conta só o que o aluno realmente consolidou", () => {
    recordEvidence(masteryKey("Recursão"), "exercicio"); // nível 3 = conhecido
    recordEvidence(masteryKey("Concorrência"), "leu"); // nível 2 = ainda não
    expect(knownConcepts()).toEqual(["Recursão"]);
  });

  it("fica vazio quando nada foi consolidado", () => {
    expect(knownConcepts()).toEqual([]);
  });
});

describe("normalizeBridge", () => {
  it("descarta itens malformados sem derrubar a ponte", () => {
    const bridge = normalizeBridge({ summary: "ok", items: [{ concept: "A", whatChanges: "muda" }, { errado: true }], newTopics: [] }, "Python", "Go");
    expect(bridge!.items).toHaveLength(1);
    expect(bridge!.items[0]!.from).toBe("Python");
    expect(bridge!.items[0]!.to).toBe("Go");
  });
});

describe("switchLanguage", () => {
  it("recusa trocar para a mesma linguagem", async () => {
    await expect(switchLanguage("Python")).rejects.toThrow(/já está estudando/i);
  });

  it("troca direto quando ainda não há conceito consolidado — sem gastar IA", async () => {
    const bridge = await switchLanguage("Go");
    expect(completeWithLia).not.toHaveBeenCalled();
    expect(getProfile()!.language).toBe("Go");
    expect(bridge.items).toEqual([]);
  });

  it("monta a transição apenas do que já é dominado", async () => {
    recordEvidence(masteryKey("Recursão"), "exercicio");
    recordEvidence(masteryKey("Concorrência"), "dominou");
    completeWithLia.mockResolvedValue({ text: JSON.stringify(bridgeReply), model: "teste" });

    const bridge = await switchLanguage("Go");

    const prompt = String(completeWithLia.mock.calls[0]![0].messages[1].content);
    expect(prompt).toContain("Recursão");
    expect(prompt).toContain("Concorrência");
    expect(prompt).not.toContain("Nunca estudei");
    expect(prompt.toLowerCase()).toContain("não reensine");

    expect(bridge.items).toHaveLength(2);
    expect(bridge.newTopics).toContain("goroutines");
  });

  it("preserva o domínio dos conceitos após a troca", async () => {
    recordEvidence(masteryKey("Recursão"), "dominou");
    const before = getMastery(masteryKey("Recursão"));
    completeWithLia.mockResolvedValue({ text: JSON.stringify(bridgeReply), model: "teste" });

    await switchLanguage("Rust");

    expect(getMastery(masteryKey("Recursão"))).toBe(before);
    expect(getProfile()!.language).toBe("Rust");
  });

  it("guarda a ponte para o aluno consultar depois", async () => {
    recordEvidence(masteryKey("Recursão"), "exercicio");
    completeWithLia.mockResolvedValue({ text: JSON.stringify(bridgeReply), model: "teste" });
    await switchLanguage("Go");
    expect(getBridge()?.toLanguage).toBe("Go");
  });
});
