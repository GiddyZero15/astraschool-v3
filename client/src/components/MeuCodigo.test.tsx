import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { completeWithLia } = vi.hoisted(() => ({ completeWithLia: vi.fn() }));
vi.mock("../lib/liaRuntime", () => ({ completeWithLia, streamWithLia: completeWithLia }));

import { MeuCodigo } from "./MeuCodigo";
import { definirProjeto } from "../lib/meuCodigo";
import { cerebroVazio, trocarCerebroParaTeste } from "../lib/cerebro";

const visao = {
  resumo: "Calcula a média das notas.", tecnologias: ["Python"], estrutura: [], comoRodar: ["python media.py"],
  problemas: [{ arquivo: "media.py", linha: 2, gravidade: "erro", titulo: "Divisão por zero com lista vazia", explicacao: "len([]) é 0", comoCorrigir: "trate a lista vazia antes" }],
  proximosPassos: [], conceitos: ["Listas"],
};

describe("Meu código", () => {
  beforeEach(() => {
    localStorage.clear();
    completeWithLia.mockReset();
    trocarCerebroParaTeste(cerebroVazio(Date.now()));
    definirProjeto(null);
  });

  it("carrega o arquivo do computador, sem ler o segredo", async () => {
    const user = userEvent.setup();
    const { container } = render(<MeuCodigo />);
    const entrada = container.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(entrada, [new File(["def media(n):\n    return sum(n) / len(n)"], "media.py"), new File(["SENHA=1"], ".env")]);
    expect(await screen.findByText("media.py", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText(/Não li 1 arquivo\(s\) com cara de segredo/)).toBeInTheDocument();
  });

  it("analisa, mostra o erro com a linha, e o clique leva ao arquivo marcado", async () => {
    const user = userEvent.setup();
    const { container } = render(<MeuCodigo />);
    await user.upload(container.querySelector('input[type="file"]') as HTMLInputElement, [new File(["def media(n):\n    return sum(n) / len(n)"], "media.py")]);
    completeWithLia.mockResolvedValueOnce({ text: JSON.stringify(visao), model: "m" });
    await user.click(await screen.findByRole("button", { name: /analisar o projeto/i }));
    expect(await screen.findByText("Divisão por zero com lista vazia")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "media.py:2" }));
    const linha = container.querySelector('[data-linha="2"]')!;
    expect(linha.className).toContain("marcada");
    expect(linha.className).toContain("alvo");
  });

  it("arquivo enviado pelo navegador não promete abrir no VS Code", async () => {
    const user = userEvent.setup();
    const { container } = render(<MeuCodigo />);
    await user.upload(container.querySelector('input[type="file"]') as HTMLInputElement, [new File(["x = 1"], "a.py")]);
    await screen.findByText("a.py", { selector: "span" });
    expect(screen.queryByText(/abrir no vs code/i)).toBeNull();
  });
});
