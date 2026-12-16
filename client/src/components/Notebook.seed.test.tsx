import React from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { Notebook, readAllNotebookEntries } from "./Notebook";

/**
 * Regressão: "Guardar no caderno" antes só preenchia o editor. Quem saía da
 * tela sem clicar em salvar perdia a anotação.
 */
describe("Notebook — conteúdo vindo de outra tela", () => {
  beforeEach(() => window.localStorage.clear());

  it("grava na hora o que chega de uma aula ou do laboratório", () => {
    render(
      <Notebook
        seed={{ title: "Revisão: Recursão", body: "caso base primeiro", tags: ["aula"], createdAt: 111 }}
      />,
    );

    const saved = readAllNotebookEntries();
    expect(saved).toHaveLength(1);
    expect(saved[0]!.title).toBe("Revisão: Recursão");
    expect(saved[0]!.body).toBe("caso base primeiro");
    expect(saved[0]!.tags).toEqual(["aula"]);
  });

  it("mostra a página recém-guardada já selecionada", () => {
    render(<Notebook seed={{ title: "Minha prática", body: "console.log(1)", createdAt: 222 }} />);
    expect(screen.getByDisplayValue("Minha prática")).toBeInTheDocument();
  });

  it("não duplica quando o mesmo envio é reprocessado", () => {
    const seed = { title: "Igual", body: "mesmo conteúdo", createdAt: 333 };
    const { rerender } = render(<Notebook seed={seed} />);
    rerender(<Notebook seed={{ ...seed }} />);
    expect(readAllNotebookEntries()).toHaveLength(1);
  });

  it("não cria página vazia quando não veio nada", () => {
    render(<Notebook seed={null} />);
    expect(readAllNotebookEntries()).toHaveLength(0);
  });
});
