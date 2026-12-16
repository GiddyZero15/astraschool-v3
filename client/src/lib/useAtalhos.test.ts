// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { atalhoCorrespondente, type Atalho } from "./useAtalhos";

const atalhos: Atalho[] = [
  { tecla: "m", acao: vi.fn() },
  { tecla: "b", acao: vi.fn() },
];

const evento = (extra: Partial<Parameters<typeof atalhoCorrespondente>[0]>) => ({
  key: "m", ctrlKey: false, metaKey: false, altKey: false, target: null, ...extra,
});

describe("atalhos do painel", () => {
  it("responde a Ctrl e a Cmd — uma tecla só serve Windows e Mac", () => {
    expect(atalhoCorrespondente(evento({ ctrlKey: true }), atalhos)?.tecla).toBe("m");
    expect(atalhoCorrespondente(evento({ metaKey: true }), atalhos)?.tecla).toBe("m");
  });

  it("tecla sozinha não dispara nada", () => {
    expect(atalhoCorrespondente(evento({}), atalhos)).toBeNull();
  });

  it("não confunde maiúscula com outra tecla", () => {
    expect(atalhoCorrespondente(evento({ ctrlKey: true, key: "M" }), atalhos)?.tecla).toBe("m");
  });

  it("digitando num campo, a tecla é do campo", () => {
    // Ctrl+B dentro de um campo é do usuário, não do aplicativo.
    for (const tag of ["input", "textarea", "select"]) {
      const alvo = document.createElement(tag);
      expect(atalhoCorrespondente(evento({ ctrlKey: true, target: alvo }), atalhos)).toBeNull();
    }
    const editavel = document.createElement("div");
    editavel.contentEditable = "true";
    Object.defineProperty(editavel, "isContentEditable", { value: true });
    expect(atalhoCorrespondente(evento({ ctrlKey: true, target: editavel }), atalhos)).toBeNull();
  });

  it("fora de campo, o botão da tela continua respondendo ao atalho", () => {
    const botao = document.createElement("button");
    expect(atalhoCorrespondente(evento({ ctrlKey: true, target: botao }), atalhos)?.tecla).toBe("m");
  });

  it("com Alt junto é outro comando, não o nosso", () => {
    expect(atalhoCorrespondente(evento({ ctrlKey: true, altKey: true }), atalhos)).toBeNull();
  });

  it("tecla que não está na lista é ignorada", () => {
    expect(atalhoCorrespondente(evento({ ctrlKey: true, key: "z" }), atalhos)).toBeNull();
  });
});
