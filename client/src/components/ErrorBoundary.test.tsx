import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ErrorBoundary from "./ErrorBoundary";

let quebrada = true;
function TelaQueQuebra() {
  if (quebrada) throw new Error("aula sem conceitos");
  return <p>tela consertada</p>;
}

describe("a rede de erro de cada tela", () => {
  beforeEach(() => {
    quebrada = true;
    // O React e a própria rede escrevem o erro no console: é esperado aqui.
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it("a tela que quebra avisa em português e o que está em volta continua de pé", () => {
    render(
      <div>
        <nav>menu</nav>
        <ErrorBoundary tela="engenharia"><TelaQueQuebra /></ErrorBoundary>
      </div>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/esta tela encontrou um erro/i);
    expect(screen.getByRole("alert")).toHaveTextContent(/nada foi apagado/i);
    expect(screen.getByText("aula sem conceitos", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("menu")).toBeInTheDocument();
  });

  it("trocar de tela esquece o erro: o defeito de uma não acompanha a outra", () => {
    const { rerender } = render(<ErrorBoundary tela="engenharia"><TelaQueQuebra /></ErrorBoundary>);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    rerender(<ErrorBoundary tela="hoje"><p>sessão de hoje</p></ErrorBoundary>);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("sessão de hoje")).toBeInTheDocument();
  });

  it("'tentar de novo' monta a tela outra vez — e ela abre se a causa passou", async () => {
    render(<ErrorBoundary tela="engenharia"><TelaQueQuebra /></ErrorBoundary>);
    quebrada = false;
    await userEvent.click(screen.getByRole("button", { name: /tentar de novo/i }));
    expect(screen.getByText("tela consertada")).toBeInTheDocument();
  });

  it("sem tela é a rede de fora: não promete um menu que não existe", () => {
    render(<ErrorBoundary><TelaQueQuebra /></ErrorBoundary>);
    expect(screen.getByRole("alert")).toHaveTextContent(/o astraschool encontrou um erro/i);
    expect(screen.queryByRole("button", { name: /tentar de novo/i })).toBeNull();
    expect(screen.getByRole("button", { name: /recarregar o app/i })).toBeInTheDocument();
  });
});
