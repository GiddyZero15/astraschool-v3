import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RichText } from "./RichText";

describe("RichText", () => {
  it("renderiza tabela como tabela de verdade, não texto cru", () => {
    render(<RichText text={"| Conceito | Uso |\n| --- | --- |\n| Índice | Busca rápida |"} />);
    expect(screen.getByRole("table")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Conceito" })).toBeTruthy();
    expect(screen.getByRole("cell", { name: "Busca rápida" })).toBeTruthy();
  });

  /**
   * Estes casos travavam a aba INTEIRA num laço infinito, sem erro no console.
   * O limite de tempo é de propósito: se o laço voltar, o teste falha em
   * segundos em vez de pendurar a suíte para sempre.
   */
  describe("linha que parece tabela mas não é (congelava a aba)", () => {
    it("não trava com linha de tabela sem a linha divisora", () => {
      render(<RichText text={"Análise do BTC:\n| Indicador | Valor |\n| Risco | alto |"} />);
      expect(screen.getByText(/Indicador/)).toBeTruthy();
    }, 5000);

    it("não trava com tabela cortada no meio do streaming", () => {
      // O cabeçalho chega antes do divisor: acontecia a cada resposta em fluxo.
      render(<RichText text={"Resumo\n| Indicador | Valor |"} />);
      expect(screen.getByText(/Resumo/)).toBeTruthy();
    }, 5000);

    it("não trava quando o texto termina numa única barra vertical", () => {
      render(<RichText text={"Comparação\n|"} />);
      expect(screen.getByText(/Comparação/)).toBeTruthy();
    }, 5000);

    it("continua montando a tabela de verdade quando o divisor chega", () => {
      render(<RichText text={"| Indicador | Valor |\n| --- | --- |\n| Risco | alto |"} />);
      expect(screen.getByRole("table")).toBeTruthy();
      expect(screen.getByRole("cell", { name: "alto" })).toBeTruthy();
    }, 5000);
  });

  it("transforma links em links clicáveis com endereço real", () => {
    render(<RichText text="Veja a [documentação](https://developer.mozilla.org) oficial." />);
    // o clique abre o leitor interno (coberto em RichText.links.test.tsx)
    expect(screen.getByRole("link", { name: "documentação" }).getAttribute("href")).toBe("https://developer.mozilla.org");
  });

  it("não cria link para endereços que não são http", () => {
    render(<RichText text="perigo [clique](javascript:alert(1)) aqui" />);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("mostra bloco de código com a linguagem e botão de copiar", () => {
    render(<RichText text={"```python\nprint(1)\n```"} />);
    expect(screen.getByText("python")).toBeTruthy();
    expect(screen.getByRole("button", { name: "copiar" })).toBeTruthy();
  });

  it("aplica negrito, itálico e código inline", () => {
    const { container } = render(<RichText text="isto é **forte**, isto é *suave* e isto é `código`" />);
    expect(container.querySelector("strong")?.textContent).toBe("forte");
    expect(container.querySelector("em")?.textContent).toBe("suave");
    expect(container.querySelector("code")?.textContent).toBe("código");
  });

  it("monta listas e citações", () => {
    const { container } = render(<RichText text={"- um\n- dois\n\n> atenção aqui"} />);
    expect(container.querySelectorAll("li")).toHaveLength(2);
    expect(container.querySelector("blockquote")?.textContent).toContain("atenção");
  });

  it("não deixa markdown cru escapar para a tela", () => {
    const { container } = render(<RichText text="### Título da aula" />);
    expect(container.textContent).toBe("Título da aula");
  });
});
