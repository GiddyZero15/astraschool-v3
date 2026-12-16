import { describe, expect, it } from "vitest";
import { limparDiagrama } from "./Diagram";

/**
 * O conserto nasceu de uma resposta REAL: o modelo mandou
 * `"graph TDn    A[Estudante] --> B[Interface]n    B --> C[...]"`.
 * As quebras de linha viraram a letra "n" solta, e sem quebra de linha o
 * Mermaid não desenha nada — a tela mostrava um boneco de bomba.
 */
describe("limparDiagrama", () => {
  it("recupera as quebras de linha que viraram a letra n (caso real)", () => {
    const bruto = "graph TDn    A[Estudante] --> B[Interface]n    B --> C[Conteudo]";
    const limpo = limparDiagrama(bruto);
    expect(limpo.split("\n")[0]).toBe("graph TD");
    expect(limpo).toContain("A[Estudante] --> B[Interface]");
    expect(limpo).toContain("B --> C[Conteudo]");
    expect(limpo).not.toMatch(/TDn/);
  });

  it("entende flowchart do mesmo jeito", () => {
    const limpo = limparDiagrama("flowchart TDn    S[Inicio] --> I[Receber]n    I --> P[Processar]");
    expect(limpo.split("\n")[0]).toBe("flowchart TD");
    expect(limpo).toContain("S[Inicio] --> I[Receber]");
  });

  it("converte barra-n literal em quebra de verdade", () => {
    expect(limparDiagrama("graph LR\\n  A --> B")).toBe("graph LR\n  A --> B");
  });

  it("tira a cerca de markdown que o modelo insiste em colocar", () => {
    expect(limparDiagrama("```mermaid\ngraph TD\n  A --> B\n```")).toBe("graph TD\n  A --> B");
    expect(limparDiagrama("```\ngraph TD\n  A --> B\n```")).toBe("graph TD\n  A --> B");
  });

  it("não estraga um diagrama que já veio certo", () => {
    // Aqui existe um "n" no meio de palavras; mexer nele quebraria o diagrama.
    const certo = "graph TD\n  Aluno[Aluno] --> Interface[Interface]\n  Interface --> Nota[Nota final]";
    expect(limparDiagrama(certo)).toBe(certo);
  });

  it("separa ligação com rótulo, que é como o fluxograma escreve decisão", () => {
    // `D -- Sim --> A` quase escapou: o padrão só conhecia "-->" e "---".
    const limpo = limparDiagrama("flowchart TDn    P --> D{Acertou?}n    D -- Sim --> A[Avancar]n    D -- Nao --> R[Revisar]");
    const linhas = limpo.split("\n").map((l) => l.trim());
    expect(linhas).toContain("D -- Sim --> A[Avancar]");
    expect(linhas).toContain("D -- Nao --> R[Revisar]");
  });

  it("preserva rótulos com acento e decisões entre chaves", () => {
    const limpo = limparDiagrama("flowchart TDn    A[Início] --> D{Acertou?}n    D -- Sim --> F[Fim]");
    expect(limpo).toContain("A[Início] --> D{Acertou?}");
    expect(limpo).toContain("D -- Sim --> F[Fim]");
  });
});
