import React from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

vi.mock("./components/AtlasModuleBuilder", () => ({ AtlasModuleBuilder: () => <div>Motor Atlas aberto</div> }));
vi.mock("./components/Notebook", () => ({ Notebook: () => <div>Caderno novo</div> }));
vi.mock("./components/CodeLab", () => ({ CodeLab: () => <div>Laboratório novo</div> }));
vi.mock("./components/Alb5", () => ({ Alb5: () => <div>Mercado ao vivo</div> }));

describe("fluxos recriados da ASTRASCHOOL", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("atlas-v2-profile", JSON.stringify({ name: "Ana", goal: "Estudar", minutes: 60, experience: "basico", style: "passo a passo", tracks: ["fundamentos", "web"] }));
  });
  it("recebe quem ainda não se avaliou pelo diagnóstico", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: /onde você está agora/i })).toBeInTheDocument();
  });

  const comPerfil = () =>
    localStorage.setItem(
      "astraschool.learner.profile",
      JSON.stringify({ goal: "primeiro-emprego", experience: "pouco", language: "Python", weeklyHours: 6, areas: { logica: 50 }, createdAt: Date.now() }),
    );

  /** O botão do menu lateral — a tela de hoje também tem botões com o nome das áreas. */
  const noMenu = (nome: RegExp) => within(screen.getByRole("navigation")).getByRole("button", { name: nome });

  it("quem já tem perfil cai na sessão de hoje, que sem módulo nenhum manda criar o primeiro", () => {
    comPerfil();
    render(<App />);
    expect(screen.getByText(/sessão de hoje ·/i)).toBeInTheDocument();
    expect(screen.getByText(/sua sessão começa com o primeiro módulo/i)).toBeInTheDocument();
  });

  it("a biblioteca de engenharia fica a um clique e, vazia, já oferece por onde começar", async () => {
    comPerfil();
    render(<App />);
    await userEvent.click(noMenu(/engenharia de software/i));
    expect(screen.getByRole("heading", { name: /engenharia de software/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /estruturas de dados na prática/i })).toBeInTheDocument();
  });

  it("a sessão de hoje aponta a próxima aula do módulo e abre direto nela", async () => {
    comPerfil();
    const aula = {
      summary: "Resumo.", concepts: [{ name: "Rota", explanation: "Caminho de um pedido." }], guidedExample: { scenario: "", code: "", walkthrough: "" },
      exercises: [], quiz: [{ question: "O que é rota?", options: ["Caminho", "Banco"], answer: 0, explanation: "" }],
      reviewCards: [{ front: "Rota?", back: "Caminho do pedido." }], resources: [],
    };
    localStorage.setItem("astraschool.courses", JSON.stringify([{
      id: "api", title: "APIs em Go", topic: "APIs", summary: "", language: "Go", level: "iniciante", createdAt: 1,
      units: [{ id: "u1", title: "U1", goal: "", lessons: [{ id: "u1-l1", title: "Rotas e verbos", objective: "", minutes: 20, status: "pronta", content: aula }] }],
      project: { title: "", brief: "", deliverables: [], acceptance: [] },
    }]));
    render(<App />);
    expect(screen.getByText(/aula nova: rotas e verbos/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /começar a aula/i }));
    expect(screen.getByRole("heading", { name: "Rotas e verbos" })).toBeInTheDocument();
    // Sem prática feita, o fim da aula diz o que falta — não basta ler.
    expect(screen.getByText(/responder o teste \(0 de 1 respondidas\)/i)).toBeInTheDocument();
  });

  it("cada área tem a sua biblioteca, e um curso não aparece na área dos outros", async () => {
    comPerfil();
    const curso = (id: string, title: string, area?: string) => ({
      id, title, topic: title, summary: "", language: "Verse", level: "iniciante", createdAt: 1, ...(area ? { area } : {}),
      units: [{ id: "u1", title: "U1", goal: "", lessons: [{ id: "u1-l1", title: "Aula", objective: "", minutes: 20, status: "pendente" }] }],
      project: { title: "", brief: "", deliverables: [], acceptance: [] },
    });
    localStorage.setItem("astraschool.courses", JSON.stringify([curso("a", "Placar com Verse", "uefn"), curso("b", "APIs em Go")]));
    render(<App />);
    await userEvent.click(noMenu(/engenharia de software/i));
    expect(screen.getAllByText("APIs em Go").length).toBeGreaterThan(0);
    expect(screen.queryByText("Placar com Verse")).toBeNull();
    await userEvent.click(noMenu(/fortnite · uefn/i));
    expect(screen.getByRole("heading", { name: /fortnite · uefn/i })).toBeInTheDocument();
    expect(screen.getAllByText("Placar com Verse").length).toBeGreaterThan(0);
    expect(screen.queryByText("APIs em Go")).toBeNull();
  });

  it("investimentos junta os módulos e o mercado ao vivo", async () => {
    comPerfil();
    render(<App />);
    await userEvent.click(noMenu(/^investimentos/i));
    expect(screen.getByRole("heading", { name: /^investimentos$/i })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: /mercado e carteira/i }));
    expect(screen.getByText(/mercado ao vivo/i)).toBeInTheDocument();
  });

  it("mantém o motor Atlas a um clique de distância", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /construir módulo/i }));
    expect(screen.getByText(/motor atlas aberto/i)).toBeInTheDocument();
  });
});
