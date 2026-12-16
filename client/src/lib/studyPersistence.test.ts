import { describe, expect, it } from "vitest";
import { friendlyLiaError, parseSavedLessons, selectSavedLesson, sessionStorageKey } from "./studyPersistence";

describe("persistência de estudo", () => {
  const lesson = { id: "a1", createdAt: 1, topic: "Funções", title: "Funções puras", estimatedMinutes: 30, markdown: "# Aula" };
  it("recupera aulas salvas válidas e ignora conteúdo inválido", () => {
    expect(parseSavedLessons(JSON.stringify([lesson, { id: 1 }]))).toEqual([lesson]);
    expect(parseSavedLessons("json quebrado")).toEqual([]);
  });
  it("localiza uma aula salva e produz uma chave estável para a sessão do módulo", () => {
    expect(selectSavedLesson([lesson], "a1")).toEqual(lesson);
    expect(selectSavedLesson([lesson], "outra")).toBeNull();
    expect(sessionStorageKey("Funções e decisão!")).toBe("astraschool.lia.lesson.funcoes-e-decisao");
  });
  it("mantém erros de sessão em linguagem de estudo", () => {
    expect(friendlyLiaError()).toBe("A LIA não conseguiu responder agora. Tente novamente em alguns instantes.");
  });
});
