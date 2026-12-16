import { describe, expect, it } from "vitest";
import { formatGeneratedLesson } from "./generatedLesson";

describe("formatGeneratedLesson", () => {
  it("organiza conteúdo, prática, revisão e links em um material reutilizável", () => {
    const markdown = formatGeneratedLesson({
      summary: "Funções agrupam uma regra reutilizável.",
      concepts: [{ name: "Parâmetro", explanation: "Entrada recebida pela função." }],
      guidedExample: { scenario: "Calcular média", code: "const media = (a + b) / 2;", walkthrough: "A expressão recebe duas notas e devolve a média." },
      exercises: [{ prompt: "Crie uma função de desconto.", hint: "Receba preço e percentual.", expected: "Retorne o valor final." }],
      reviewCards: [{ front: "O que é um parâmetro?", back: "Uma entrada da função." }],
      resources: [{ title: "MDN", url: "https://developer.mozilla.org/", reason: "Referência de linguagem." }],
    });

    expect(markdown).toContain("## Visão geral");
    expect(markdown).toContain("## Exercícios");
    expect(markdown).toContain("const media");
    expect(markdown).toContain("[MDN](https://developer.mozilla.org/)");
  });
});
