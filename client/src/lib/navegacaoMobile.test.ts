import { describe, expect, it } from "vitest";
import { abaPorGesto, desempilhar, empilhar, TETO_DA_PILHA } from "./navegacaoMobile";

describe("gesto de trocar de aba", () => {
  it("deslizar para a esquerda avança e para a direita volta", () => {
    expect(abaPorGesto("inicio", -90, 10)).toBe("estudar");
    expect(abaPorGesto("lia", 90, -10)).toBe("estudar");
  });

  it("não passa das pontas", () => {
    expect(abaPorGesto("inicio", 90, 0)).toBeNull();
    expect(abaPorGesto("mais", -90, 0)).toBeNull();
  });

  it("deslize curto ou rolagem vertical não é gesto", () => {
    expect(abaPorGesto("inicio", -30, 0)).toBeNull();
    expect(abaPorGesto("inicio", -90, 120)).toBeNull();
  });
});

describe("pilha do voltar", () => {
  it("volta para onde a pessoa estava, na ordem inversa", () => {
    let pilha: string[] = [];
    pilha = empilhar(pilha, "hoje");
    pilha = empilhar(pilha, "engenharia");
    const um = desempilhar(pilha);
    expect(um.destino).toBe("engenharia");
    const dois = desempilhar(um.pilha);
    expect(dois.destino).toBe("hoje");
    expect(desempilhar(dois.pilha).destino).toBeNull();
  });

  it("não empilha a mesma tela seguida e respeita o teto", () => {
    expect(empilhar(["hoje"], "hoje")).toEqual(["hoje"]);
    let pilha: number[] = [];
    for (let i = 0; i < TETO_DA_PILHA + 10; i += 1) pilha = empilhar(pilha, i);
    expect(pilha).toHaveLength(TETO_DA_PILHA);
    expect(pilha[pilha.length - 1]).toBe(TETO_DA_PILHA + 9);
  });
});
