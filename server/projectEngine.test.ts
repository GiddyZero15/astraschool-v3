import { describe, expect, it } from "vitest";
import { isProjectIntent, motoresDoProjeto, validateProjectSpec } from "./projectEngine";
import { MOTOR_ESTRUTURADO } from "../shared/liaMotores";

const intent = { objective: "Montar uma API de tarefas", context: "estudo", area: "engenharia", constraints: [], expectedResult: "API rodando" };
const spec = {
  identity: { name: "API de tarefas", purpose: "Ensinar REST", description: "CRUD simples", area: "engenharia", stack: "Node" },
  structure: [{ path: "src", kind: "pasta", description: "código" }, { path: "src/index.js", kind: "arquivo", description: "entrada" }],
  files: [{ path: "src/index.js", content: "console.log(1)", description: "entrada" }],
  validation: { missingSteps: [] },
};

describe("intenção e validação do Construtor de projeto", () => {
  it("aceita intenção completa e valida um projeto completo", () => {
    expect(isProjectIntent(intent)).toBe(true);
    expect(validateProjectSpec(spec)).toEqual({ valid: true, issues: [], missingSteps: [] });
  });

  it("recusa intenção sem área reconhecida (nem engenharia, nem uefn)", () => {
    expect(isProjectIntent({ ...intent, area: "investimentos" })).toBe(false);
    expect(isProjectIntent({ ...intent, area: undefined })).toBe(false);
  });

  it("marca inconsistência quando um arquivo não está na árvore da estrutura", () => {
    // Sem isto, o aluno extrai o zip e vê um arquivo que o "setup" nunca
    // explicou de onde vem — a árvore prometia uma coisa e o zip entrega outra.
    const semArvore = { ...spec, structure: [{ path: "src", kind: "pasta", description: "código" }] };
    const resultado = validateProjectSpec(semArvore);
    expect(resultado.valid).toBe(false);
    expect(resultado.issues).toContain("filesMatchStructure");
  });

  it("marca passos faltando sem declarar o projeto pronto", () => {
    expect(validateProjectSpec({ ...spec, validation: { missingSteps: ["instalar dependências"] } }))
      .toEqual({ valid: false, issues: [], missingSteps: ["instalar dependências"] });
  });
});

describe("escolha do motor do Construtor de projeto", () => {
  it("tenta primeiro o motor escolhido em Motor da LIA", () => {
    expect(motoresDoProjeto("dots-studio/dots-3-note-preview:free")[0]).toBe("dots-studio/dots-3-note-preview:free");
  });

  it("sempre tem reserva e cai no padrão quando vem lixo", () => {
    expect(motoresDoProjeto(undefined).length).toBeGreaterThan(1);
    expect(motoresDoProjeto(undefined)[0]).toBe(MOTOR_ESTRUTURADO);
    for (const lixo of [undefined, "   ", 42]) expect(motoresDoProjeto(lixo)[0]).toBe(MOTOR_ESTRUTURADO);
  });
});
