import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { completeWithLia } = vi.hoisted(() => ({ completeWithLia: vi.fn() }));
vi.mock("../lib/liaRuntime", () => ({ completeWithLia, streamWithLia: completeWithLia }));

import { Cerebro } from "./Cerebro";
import { cerebroAtual, cerebroVazio, registrarDesempenho, trocarCerebroParaTeste } from "../lib/cerebro";

describe("tela do Cérebro", () => {
  beforeEach(() => {
    localStorage.clear();
    completeWithLia.mockReset();
    trocarCerebroParaTeste(cerebroVazio(Date.now()));
  });

  it("começa vazio e explica como o cérebro aprende", () => {
    render(<Cerebro />);
    expect(screen.getByText(/o cérebro começa vazio/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /aprender agora/i })).toBeDisabled();
  });

  it("o aluno ensina algo e pode mandar esquecer", async () => {
    const user = userEvent.setup();
    render(<Cerebro />);
    await user.type(screen.getByLabelText(/conte algo para a lia lembrar/i), "Entendo melhor com exemplo de jogo");
    await user.click(screen.getByRole("button", { name: /guardar/i }));
    expect(screen.getByText("Entendo melhor com exemplo de jogo")).toBeInTheDocument();
    expect(cerebroAtual().lembrancas[0]!.fixa).toBe(true);
    await user.click(screen.getByRole("button", { name: /esquecer: entendo melhor/i }));
    expect(cerebroAtual().lembrancas).toHaveLength(0);
  });

  it("revisa um conceito vencido com 3 perguntas e atualiza o domínio", async () => {
    const ontem = Date.now() - 3 * 24 * 60 * 60 * 1000;
    trocarCerebroParaTeste(registrarDesempenho(cerebroVazio(ontem), { area: "uefn", aula: "Eventos", conceitos: ["Subscribe"], nota: 20, tipo: "quiz", detalhe: "" }, ontem));
    const q = { question: "Para que serve Subscribe?", options: ["ligar um evento a uma função", "apagar o dispositivo", "compilar", "publicar"], answer: 0, explanation: "Liga o evento ao tratador." };
    completeWithLia.mockResolvedValueOnce({ text: JSON.stringify({ quiz: [q] }), model: "m" });
    const user = userEvent.setup();
    render(<Cerebro />);
    await user.click(screen.getByRole("button", { name: /revisar/i }));
    await user.click(await screen.findByRole("button", { name: /ligar um evento a uma função/i }));
    expect(screen.getByText(/1 de 1\./)).toBeInTheDocument();
    expect(cerebroAtual().conceitos.find((k) => k.nome === "Subscribe")!.dominio).toBe(52);
  });
});
