import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { gerarComGdz } = vi.hoisted(() => ({ gerarComGdz: vi.fn() }));
vi.mock("../lib/gdzMotor", () => ({ gerarComGdz }));

import { EspacoGdz } from "./Gdz";
import { novaCriacao } from "../lib/gdz";

describe("GDZ — gerador vivo", () => {
  beforeEach(() => {
    localStorage.clear();
    gerarComGdz.mockReset();
  });

  it("mostra título, honestidade e custo antes de gerar, sem chamar a rede", () => {
    render(<EspacoGdz idioma="pt" />);
    expect(screen.getByRole("heading", { name: /GDZ — gerador vivo/ })).toBeInTheDocument();
    expect(screen.getByText(/Não é o VS Code da Microsoft/)).toBeInTheDocument();
    expect(screen.getByText(/Não instala nada no seu aparelho/)).toBeInTheDocument();
    expect(screen.getByText(/nada roda fora da caixa/)).toBeInTheDocument();
    expect(screen.getByText(/Custo estimado:.*rodadas de geração/)).toBeInTheDocument();
    expect(gerarComGdz).not.toHaveBeenCalled();
  });

  it("gerar pede confirmação do gasto em dois passos antes de chamar o motor", async () => {
    const user = userEvent.setup();
    gerarComGdz.mockResolvedValue({
      criacao: novaCriacao({
        nome: "Editorzinho",
        tipo: "ferramenta",
        pedidoOriginal: "um editor de código simples",
        entrada: "index.html",
        arquivos: [{ caminho: "index.html", conteudo: "<h1>Editorzinho</h1>" }],
      }),
      pedidosUsados: 2,
      modelo: "modelo-de-teste",
      avisos: [],
    });
    render(<EspacoGdz idioma="pt" />);
    await user.type(screen.getByLabelText(/O que você quer criar/), "um editor de código simples");
    await user.click(screen.getByRole("button", { name: "Gerar" }));
    expect(gerarComGdz).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole("button", { name: /Confirmar gasto estimado \(1 a \d+ rodadas\) e gerar/ }),
    );
    expect(gerarComGdz).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/Criação pronta/)).toBeInTheDocument();
    expect(screen.getByTitle(/Prévia isolada de Editorzinho/)).toBeInTheDocument();
  });

  it("modelos iniciais só entram no clique e a prévia é iframe sandbox sem allow-same-origin", async () => {
    const user = userEvent.setup();
    const { container } = render(<EspacoGdz idioma="pt" />);
    expect(container.querySelector("iframe")).toBeNull();
    await user.click(screen.getByRole("button", { name: /Adicionar modelos iniciais/ }));
    expect(gerarComGdz).not.toHaveBeenCalled();
    let iframe = container.querySelector("iframe");
    if (!iframe) {
      for (const botao of screen.getAllByRole("button", { name: /^Abrir / })) {
        await user.click(botao);
        iframe = container.querySelector("iframe");
        if (iframe) break;
      }
    }
    expect(iframe).not.toBeNull();
    expect(iframe!.getAttribute("sandbox")).toBe("allow-scripts");
    expect(iframe!.getAttribute("sandbox")).not.toContain("allow-same-origin");
    expect(iframe!.getAttribute("title")).toMatch(/Prévia isolada de/);
  });

  it("apagar pede confirmação e não apaga no primeiro clique", async () => {
    const user = userEvent.setup();
    render(<EspacoGdz idioma="pt" />);
    await user.click(screen.getByRole("button", { name: /Adicionar modelos iniciais/ }));
    const antes = screen.getAllByRole("button", { name: /^Abrir / }).length;
    expect(antes).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "Apagar" }));
    expect(screen.getByText(/Apagar .* de vez\? Não tem desfazer\./)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Abrir / })).toHaveLength(antes);
    await user.click(screen.getByRole("button", { name: "Não apagar" }));
    expect(screen.queryByRole("button", { name: "Confirmar apagar" })).toBeNull();
    expect(screen.getAllByRole("button", { name: /^Abrir / })).toHaveLength(antes);
    await user.click(screen.getByRole("button", { name: "Apagar" }));
    await user.click(screen.getByRole("button", { name: "Confirmar apagar" }));
    expect(screen.getAllByRole("button", { name: /^Abrir / })).toHaveLength(antes - 1);
  });

  it("modelos iniciais continuam oferecidos mesmo já havendo criação", async () => {
    const user = userEvent.setup();
    render(<EspacoGdz idioma="pt" />);
    await user.type(screen.getByLabelText(/Nome da criação em branco/), "minha ferramenta");
    await user.click(screen.getByRole("button", { name: /Criar em branco/ }));
    // Antes, com qualquer criação na biblioteca, o botão sumia para sempre.
    expect(screen.getByRole("button", { name: /Adicionar modelos iniciais/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Adicionar modelos iniciais/ }));
    expect(screen.getByRole("button", { name: /Abrir Editor quase VS Code/ })).toBeInTheDocument();
  });

  it("em inglês, título e honestidade acompanham o idioma", () => {
    render(<EspacoGdz idioma="en" />);
    expect(screen.getByRole("heading", { name: /GDZ — living generator/ })).toBeInTheDocument();
    expect(screen.getByText(/It is not Microsoft's VS Code/)).toBeInTheDocument();
    expect(screen.getByText(/Estimated cost:/)).toBeInTheDocument();
  });
});
