import { beforeEach, describe, expect, it } from "vitest";
import { buscarNosModulos, progressoDaArea } from "./InterfaceMobile";
import { lerChat } from "./LiaChat";

const curso = {
  id: "c1",
  topic: "JavaScript",
  title: "JavaScript do zero",
  summary: "",
  language: "JavaScript",
  level: "iniciante",
  createdAt: 1,
  area: "engenharia",
  units: [
    {
      id: "u1",
      title: "Base",
      goal: "",
      lessons: [
        { id: "a1", title: "Variáveis e tipos", objective: "", minutes: 20, status: "pronta" },
        { id: "a2", title: "Funções", objective: "", minutes: 20, status: "pendente" },
      ],
    },
  ],
  project: { title: "", brief: "", deliverables: [], acceptance: [] },
};

describe("interface mobile sobre dados reais", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("astraschool.courses", JSON.stringify([curso]));
    localStorage.setItem(
      "astraschool.learner.progress",
      JSON.stringify({ completed: ["a1"], xp: 50, streak: 2, lastStudyDate: null }),
    );
  });

  it("a busca acha aula de verdade e aponta para ela", () => {
    const achados = buscarNosModulos("variáveis");
    expect(achados).toHaveLength(1);
    expect(achados[0].destino).toEqual({
      area: "engenharia",
      courseId: "c1",
      lessonId: "a1",
      aba: "aprender",
    });
    expect(buscarNosModulos("x")).toEqual([]);
    expect(buscarNosModulos("não existe isso")).toEqual([]);
  });

  it("o anel da área usa aulas concluídas reais", () => {
    expect(progressoDaArea("engenharia")).toEqual({ feitas: 1, total: 2, fracao: 0.5 });
    expect(progressoDaArea("uefn")).toEqual({ feitas: 0, total: 0, fracao: 0 });
  });

  it("o chat guardado só aceita mensagem válida", () => {
    expect(lerChat("lixo")).toEqual([]);
    expect(
      lerChat([
        { de: "aluno", texto: "oi", em: 1 },
        { de: "outro", texto: "x", em: 2 },
        { de: "lia", texto: 42, em: 3 },
        null,
      ]),
    ).toEqual([{ de: "aluno", texto: "oi", em: 1 }]);
  });
});
