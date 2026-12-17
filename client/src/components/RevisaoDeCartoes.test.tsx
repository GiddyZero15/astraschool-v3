import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../lib/liaRuntime", () => ({ completeWithLia: vi.fn(), streamWithLia: vi.fn() }));

import { RevisaoDeCartoes } from "./RevisaoDeCartoes";
import { nomeDoBackup } from "./SeusDados";
import { rotuloDoCofre } from "./StatusStrip";
import { idDoCartao, lerBaralho, type CartaoParaRever } from "../lib/revisao";
import { cerebroAtual, cerebroVazio, trocarCerebroParaTeste } from "../lib/cerebro";
import { getProgress } from "../lib/learner";

const cartao = (i: number): CartaoParaRever => ({
  id: idDoCartao("c", "l", i), frente: `Pergunta ${i}`, verso: `Resposta ${i}`,
  courseId: "c", lessonId: "l", curso: "Curso", aula: "Aula", area: "engenharia", conceitos: ["Conceito"],
});

describe("sessão de revisão", () => {
  beforeEach(() => {
    localStorage.clear();
    trocarCerebroParaTeste(cerebroVazio(Date.now()));
  });

  it("a resposta fica escondida até o aluno pedir — cartão com a resposta à mostra não testa nada", async () => {
    const user = userEvent.setup();
    render(<RevisaoDeCartoes cartoes={[cartao(0)]} onFechar={() => undefined} />);
    expect(screen.getByText("Pergunta 0")).toBeInTheDocument();
    expect(screen.queryByText("Resposta 0")).toBeNull();
    expect(screen.queryByRole("button", { name: /lembrei/i })).toBeNull();
    await user.keyboard(" ");
    expect(screen.getByText("Resposta 0")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /lembrei/i })).toHaveTextContent("volta amanhã");
  });

  it("o cartão errado volta uma vez no fim, e só a PRIMEIRA resposta dele vale", async () => {
    const user = userEvent.setup();
    const aoFechar = vi.fn();
    render(<RevisaoDeCartoes cartoes={[cartao(0), cartao(1)]} onFechar={aoFechar} />);
    await user.keyboard(" 1"); // erra o primeiro
    await user.keyboard(" 3"); // lembra o segundo
    // O primeiro voltou.
    expect(screen.getByText("Pergunta 0")).toBeInTheDocument();
    expect(screen.getByText(/de novo, para fixar/i)).toBeInTheDocument();
    await user.keyboard(" 4"); // na repetição marca "fácil": é treino, não muda a nota
    expect(screen.getByText(/você lembrou/i)).toHaveTextContent("Você lembrou 1 de 2. O que você errou volta amanhã.");
    const baralho = lerBaralho();
    expect(baralho[idDoCartao("c", "l", 0)]).toMatchObject({ caixa: 1, erros: 1, vistas: 1 });
    expect(baralho[idDoCartao("c", "l", 1)]).toMatchObject({ caixa: 1, erros: 0 });
    expect(getProgress().xp).toBe(2);
    await user.click(screen.getByRole("button", { name: /continuar/i }));
    expect(aoFechar).toHaveBeenCalledWith({ respondidos: 2, lembrados: 1, errados: 1 });
  });

  it("encerrar no meio guarda o que já foi respondido e não conta duas vezes", async () => {
    const user = userEvent.setup();
    const aoFechar = vi.fn();
    render(<RevisaoDeCartoes cartoes={[cartao(0), cartao(1), cartao(2)]} onFechar={aoFechar} />);
    await user.keyboard(" 3");
    await user.click(screen.getByRole("button", { name: /encerrar/i }));
    expect(aoFechar).toHaveBeenCalledWith({ respondidos: 1, lembrados: 1, errados: 0 });
    expect(Object.keys(lerBaralho())).toEqual([idDoCartao("c", "l", 0)]);
    expect(cerebroAtual().eventos.filter((e) => e.tipo === "revisao")).toHaveLength(1);
  });

  it("número fora de hora não dá nota: sem ver a resposta não há o que avaliar", async () => {
    const user = userEvent.setup();
    render(<RevisaoDeCartoes cartoes={[cartao(0), cartao(1)]} onFechar={() => undefined} />);
    await user.keyboard("3");
    expect(screen.getByText("Pergunta 0")).toBeInTheDocument();
    expect(lerBaralho()).toEqual({});
  });
});

describe("textos de estado dos dados", () => {
  it("a faixa de baixo diz onde os dados estão", () => {
    const base = { independente: false, pendentes: 0, ultimaGravacao: null, navegadorCheio: false, restauradas: 0, pasta: null, backups: [] };
    expect(rotuloDoCofre({ ...base, ligado: false })).toEqual({ texto: "DADOS · SÓ NO NAVEGADOR", tom: "alerta" });
    expect(rotuloDoCofre({ ...base, ligado: true, pendentes: 2 }).texto).toBe("DADOS · GRAVANDO…");
    expect(rotuloDoCofre({ ...base, ligado: true })).toEqual({ texto: "DADOS · SALVOS NO DISCO", tom: "ok" });
    expect(rotuloDoCofre({ ...base, ligado: false, independente: true })).toEqual({ texto: "DADOS · NESTE APARELHO", tom: "ok" });
  });

  it("o nome do backup vira data de gente, com o motivo da cópia de emergência", () => {
    expect(nomeDoBackup("2026-11-15")).toBe("15/11/2026 — como estava no começo do dia");
    expect(nomeDoBackup("2026-11-15T09-15-30-antes-de-encolher")).toBe("15/11/2026 às 09:15 — antes de um dado encolher muito");
    expect(nomeDoBackup("2026-11-15T18-30-05-antes-de-restaurar")).toBe("15/11/2026 às 18:30 — antes de uma restauração");
  });
});
