import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdaptiveStudyPlan } from "./AdaptiveStudyPlan";

const { completeWithLia } = vi.hoisted(() => ({ completeWithLia: vi.fn() }));
vi.mock("../lib/liaRuntime", () => ({ completeWithLia }));

function plan() {
  const module = (id: string, title: string) => ({ id, title, outcome: `Aplicar ${title} em um projeto pequeno.`, minutes: 45, activities: ["Estudar a referência", "Modificar um exemplo", "Registrar a evidência"], materials: [{ kind: "Documento", title: "MDN", url: "https://developer.mozilla.org/", purpose: "Consultar a referência." }, { kind: "Laboratório", title: "Exercism", url: "https://exercism.org/", purpose: "Praticar." }] });
  return { title: "Plano para sistema de estoque", focus: "Construir um sistema de estoque para a faculdade.", rationale: "A base vem antes da integração.", totalWeeks: 6, subjects: [{ id: "logica", title: "Lógica aplicada", priority: "Agora", reason: "Sustenta as regras do sistema.", modules: [module("funcoes", "Funções para regras"), module("dados", "Dados de estoque")] }, { id: "python", title: "Python para projeto", priority: "Em seguida", reason: "Implementa o sistema.", modules: [module("arquivos", "Arquivos"), module("listas", "Listas e dicionários")] }, { id: "banco", title: "Banco de dados", priority: "Depois", reason: "Persistirá o sistema.", modules: [module("sql", "Consultas SQL"), module("schema", "Modelagem de tabelas")] }] };
}
const profile = { name: "Ana", goal: "Criar projetos", minutes: 60, experience: "basico", style: "passo a passo", tracks: [] };

describe("AdaptiveStudyPlan", () => {
  afterEach(() => { localStorage.clear(); vi.clearAllMocks(); });
  it("cria, persiste e entrega um conjunto concreto de matérias e módulos", async () => {
    completeWithLia.mockResolvedValue({ text: JSON.stringify(plan()), model: "lia" });
    const onPlanReady = vi.fn(); const user = userEvent.setup();
    render(<AdaptiveStudyPlan profile={profile} onSaveToNotebook={() => undefined} onPlanReady={onPlanReady} />);
    await user.clear(screen.getByLabelText(/sua meta/i));
    await user.type(screen.getByLabelText(/sua meta/i), "Quero construir um sistema de estoque.");
    await user.click(screen.getByRole("button", { name: /criar matérias e módulos/i }));
    expect(await screen.findByText(/plano para sistema de estoque/i)).toBeInTheDocument();
    expect(screen.getAllByText(/funções para regras/i).length).toBeGreaterThan(0);
    await waitFor(() => expect(onPlanReady).toHaveBeenCalled());
    expect(localStorage.getItem("astraschool.adaptive.study.plan")).toContain("Python para projeto");
  });
  it("informa a falha sem salvar uma estrutura vazia", async () => {
    completeWithLia.mockRejectedValue(new Error("indisponível"));
    const user = userEvent.setup();
    render(<AdaptiveStudyPlan profile={profile} onSaveToNotebook={() => undefined} />);
    await user.click(screen.getByRole("button", { name: /criar matérias e módulos/i }));
    expect(await screen.findByText(/nenhuma grade vazia foi salva/i)).toBeInTheDocument();
    expect(localStorage.getItem("astraschool.adaptive.study.plan")).toBeNull();
  });
});
