// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  AREAS,
  bumpStreak,
  completeItem,
  currentLevel,
  diaLocal,
  getMastery,
  getProfile,
  getProgress,
  learnerContext,
  masteredAreas,
  masteryKey,
  masteryLabel,
  overallPercent,
  parseProfile,
  ratingToPercent,
  recordEvidence,
  recordScore,
  saveProfile,
  weakestAreas,
  type LearnerProfile,
} from "./learner";

function profileWith(areas: Record<string, number>): LearnerProfile {
  return {
    name: "Igor",
    goal: "primeiro-emprego",
    experience: "pouco",
    language: "Python",
    weeklyHours: 10,
    areas,
    createdAt: Date.now(),
  };
}

beforeEach(() => window.localStorage.clear());

describe("perfil", () => {
  it("converte a autoavaliação de 0–4 em porcentagem", () => {
    expect(ratingToPercent(0)).toBe(0);
    expect(ratingToPercent(2)).toBe(50);
    expect(ratingToPercent(4)).toBe(100);
  });

  it("calcula a média geral sobre todas as áreas", () => {
    const areas: Record<string, number> = {};
    AREAS.forEach((a) => (areas[a.id] = 50));
    expect(overallPercent(profileWith(areas))).toBe(50);
  });

  it("aponta as áreas mais fracas primeiro", () => {
    const areas: Record<string, number> = {};
    AREAS.forEach((a) => (areas[a.id] = 90));
    areas.devops = 0;
    areas.cloud = 10;
    const weak = weakestAreas(profileWith(areas), 2).map((a) => a.id);
    expect(weak).toEqual(["devops", "cloud"]);
  });

  it("separa o que já é dominado para não ser reensinado", () => {
    const areas: Record<string, number> = {};
    AREAS.forEach((a) => (areas[a.id] = 10));
    areas.logica = 100;
    expect(masteredAreas(profileWith(areas)).map((a) => a.id)).toEqual(["logica"]);
  });

  it("guarda e recupera o perfil", () => {
    const profile = profileWith({ logica: 75 });
    saveProfile(profile);
    expect(getProfile()?.areas.logica).toBe(75);
    expect(getProfile()?.name).toBe("Igor");
  });

  it("ignora perfil corrompido em vez de quebrar", () => {
    expect(parseProfile("{isso não é json")).toBeNull();
    expect(parseProfile(null)).toBeNull();
  });
});

describe("progresso", () => {
  it("dá XP ao concluir e não conta o mesmo item duas vezes", () => {
    completeItem("aula-1");
    completeItem("aula-1");
    const progress = getProgress();
    expect(progress.completed).toEqual(["aula-1"]);
    expect(progress.xp).toBe(50);
  });

  it("soma a sequência em dias seguidos e reinicia após um buraco", () => {
    const hoje = new Date("2026-08-15T10:00:00Z");
    const ontem = { completed: [], xp: 0, streak: 3, lastStudyDate: "2026-08-14" };
    expect(bumpStreak(ontem, hoje).streak).toBe(4);

    const semanaPassada = { completed: [], xp: 0, streak: 9, lastStudyDate: "2026-08-01" };
    expect(bumpStreak(semanaPassada, hoje).streak).toBe(1);
  });

  it("não infla a sequência estudando duas vezes no mesmo dia", () => {
    const hoje = new Date("2026-08-15T10:00:00Z");
    const jaEstudou = { completed: [], xp: 0, streak: 5, lastStudyDate: "2026-08-15" };
    expect(bumpStreak(jaEstudou, hoje).streak).toBe(5);
  });

  it("o dia é o do relógio do aluno: estudar às 20h e às 22h30 é o mesmo dia", () => {
    // Em UTC, 22h30 no Brasil já é "amanhã": a noite contava como dois dias.
    const cedo = bumpStreak({ completed: [], xp: 0, streak: 3, lastStudyDate: "2026-08-14" }, new Date(2026, 7, 15, 20, 0));
    expect(cedo).toMatchObject({ streak: 4, lastStudyDate: "2026-08-15" });
    const tarde = bumpStreak(cedo, new Date(2026, 7, 15, 22, 30));
    expect(tarde).toMatchObject({ streak: 4, lastStudyDate: "2026-08-15" });
    expect(diaLocal(new Date(2026, 7, 15, 23, 59))).toBe("2026-08-15");
  });

  it("dois dias seguidos de estudo à noite mantêm a sequência, e virar o mês não a quebra", () => {
    const segunda = bumpStreak({ completed: [], xp: 0, streak: 1, lastStudyDate: "2026-08-30" }, new Date(2026, 7, 31, 20, 0));
    const terca = bumpStreak(segunda, new Date(2026, 8, 1, 22, 30));
    expect(terca).toMatchObject({ streak: 3, lastStudyDate: "2026-09-01" });
  });

  it("calcula o nível a partir do XP", () => {
    expect(currentLevel(0)).toBe(1);
    expect(currentLevel(450)).toBe(3);
    expect(currentLevel(999999)).toBe(12);
  });
});

describe("domínio", () => {
  it("usa a mesma chave para o mesmo assunto, com ou sem acento", () => {
    expect(masteryKey("Recursão")).toBe(masteryKey("recursao"));
  });

  it("sobe de nível conforme a evidência e nunca desce sozinho", () => {
    const id = masteryKey("Transações");
    expect(recordEvidence(id, "leu")).toBe(2);
    expect(recordEvidence(id, "ensinou")).toBe(4);
    expect(recordEvidence(id, "leu")).toBe(4);
    expect(masteryLabel(getMastery(id))).toBe("Proficiente");
  });

  it("traduz a nota da avaliação em domínio", () => {
    expect(recordScore(masteryKey("a"), "ensinou", 90)).toBe(5);
    expect(recordScore(masteryKey("b"), "exercicio", 70)).toBe(3);
    expect(recordScore(masteryKey("c"), "exercicio", 20)).toBe(2);
  });
});

describe("contexto para a LIA", () => {
  it("fica vazio quando ainda não há diagnóstico", () => {
    expect(learnerContext()).toBe("");
  });

  it("resume objetivo, lacunas e o que não deve ser reensinado", () => {
    const areas: Record<string, number> = {};
    AREAS.forEach((a) => (areas[a.id] = 20));
    areas.logica = 100;
    areas.devops = 0;
    saveProfile(profileWith(areas));

    const context = learnerContext();
    expect(context).toContain("Igor");
    expect(context).toContain("primeiro emprego");
    expect(context).toContain("DevOps");
    expect(context).toContain("Lógica & Programação");
    expect(context).toContain("Python");
  });
});
