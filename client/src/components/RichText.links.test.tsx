import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { RichText } from "./RichText";
import { closeReader, getReader } from "../lib/readerStore";

/**
 * Regressão: os links das aulas abriam numa aba nova e tiravam o aluno do app.
 * Agora todo link do conteúdo abre no leitor interno.
 */
describe("links dentro do conteúdo", () => {
  beforeEach(() => closeReader());

  it("clicar num link da aula abre o leitor interno, não outra aba", async () => {
    render(<RichText text="Veja a [documentação](https://developer.mozilla.org/pt-BR/docs/Web/HTTP) oficial." />);
    await userEvent.click(screen.getByRole("link", { name: "documentação" }));

    expect(getReader()?.url).toBe("https://developer.mozilla.org/pt-BR/docs/Web/HTTP");
    expect(getReader()?.title).toBe("documentação");
  });

  it("não força o leitor quando o aluno pede nova aba (Ctrl+clique)", () => {
    render(<RichText text="[MDN](https://developer.mozilla.org)" />);
    fireEvent.click(screen.getByRole("link", { name: "MDN" }), { ctrlKey: true });
    expect(getReader()).toBeNull();
  });

  it("o link continua tendo endereço de verdade (acessível e copiável)", () => {
    render(<RichText text="[MDN](https://developer.mozilla.org)" />);
    expect(screen.getByRole("link", { name: "MDN" }).getAttribute("href")).toBe("https://developer.mozilla.org");
  });

  it("endereço que não é página web não vira link", () => {
    render(<RichText text="[perigo](javascript:alert(1))" />);
    expect(screen.queryByRole("link")).toBeNull();
  });
});
