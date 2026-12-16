import { describe, expect, it } from "vitest";
import { normalizeAdaptivePlan } from "./AdaptiveStudyPlan";

const validPlan = {
  title: "Roteiro de JavaScript", focus: "Aprender base para projetos web.", rationale: "Começar pela lógica evita lacunas.", totalWeeks: 5,
  subjects: [
    { id: "base", title: "Fundamentos", priority: "Agora", reason: "É o pré-requisito mais importante.", modules: [
      { id: "variaveis", title: "Variáveis", outcome: "Usar dados com clareza.", minutes: 45, activities: ["Ler", "Praticar"], materials: [{ kind: "Documento", title: "MDN", url: "https://developer.mozilla.org/", purpose: "Consultar a referência." }, { kind: "Laboratório", title: "Exercism", url: "https://exercism.org/", purpose: "Praticar." }] },
      { id: "funcoes", title: "Funções", outcome: "Organizar regras.", minutes: 45, activities: ["Ler", "Modificar"], materials: [{ kind: "Documento", title: "MDN", url: "https://developer.mozilla.org/", purpose: "Consultar a referência." }, { kind: "Vídeo", title: "Curso em Vídeo", url: "https://www.youtube.com/", purpose: "Ver a demonstração." }] },
    ] },
    { id: "web", title: "Web", priority: "Em seguida", reason: "Aplica a base em projetos.", modules: [
      { id: "html", title: "HTML", outcome: "Estruturar páginas.", minutes: 45, activities: ["Ler", "Criar"], materials: [{ kind: "Documento", title: "MDN", url: "https://developer.mozilla.org/", purpose: "Consultar a referência." }, { kind: "Laboratório", title: "CodePen", url: "https://codepen.io/", purpose: "Praticar." }] },
      { id: "css", title: "CSS", outcome: "Organizar layout.", minutes: 45, activities: ["Ler", "Modificar"], materials: [{ kind: "Documento", title: "MDN", url: "https://developer.mozilla.org/", purpose: "Consultar a referência." }, { kind: "Vídeo", title: "Curso em Vídeo", url: "https://www.youtube.com/", purpose: "Ver a demonstração." }] },
    ] },
  ],
};

describe("normalizeAdaptivePlan", () => {
  it("aceita um roteiro estruturado e preserva módulos, prioridades e links públicos", () => {
    const result = normalizeAdaptivePlan(validPlan);
    expect(result?.title).toBe("Roteiro de JavaScript");
    expect(result?.subjects[0]?.priority).toBe("Agora");
    expect(result?.subjects[0]?.modules[0]?.materials[0]?.url).toBe("https://developer.mozilla.org/");
  });
  it("rejeita um roteiro sem módulos aproveitáveis", () => {
    expect(normalizeAdaptivePlan({ ...validPlan, subjects: [{ ...validPlan.subjects[0], modules: [] }] })).toBeNull();
  });
});
