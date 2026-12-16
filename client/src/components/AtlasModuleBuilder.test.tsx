import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AtlasModuleBuilder, normalizeBuiltModule } from "./AtlasModuleBuilder";

const { completeWithLia } = vi.hoisted(() => ({ completeWithLia: vi.fn() }));
vi.mock("../lib/liaRuntime", () => ({ completeWithLia }));
const { buildWithAtlas } = vi.hoisted(() => ({ buildWithAtlas: vi.fn() }));
vi.mock("../lib/atlasRuntime", () => ({ buildWithAtlas }));

const intent = { objective: "Analisar queda de vendas", context: "CSV semanal", availableInputs: ["data", "produto", "receita"], constraints: ["8 semanas"], expectedResult: "Produtos em queda explicados", successCriteria: ["calcular tendência por produto"], missingInformation: [] };
const spec = { identity: { name: "Detector de queda de vendas", purpose: "Identificar produtos com desempenho negativo.", description: "Compara tendências de receita por produto nas últimas oito semanas.", category: "Análise de dados" }, inputs: [{ name: "vendas", type: "tabela", required: true, format: "CSV com data, produto, receita", description: "Histórico semanal de vendas.", defaultValue: null }], processing: ["Agrupa vendas por produto e semana.", "Calcula tendência de receita no período."], rules: [{ name: "Queda relevante", condition: "a tendência de receita é negativa acima de 15%", behavior: "marca o produto para investigação" }], outputs: [{ name: "produtos_em_queda", type: "lista", format: "JSON", description: "Produtos, variação e explicação da queda.", condition: "quando existir tendência negativa relevante" }], flow: { input: "CSV de vendas", processing: "agregação e tendência", rules: "limiar de queda", result: "lista priorizada" }, dependencies: [], validation: { completeInputs: true, coherentProcessing: true, completeRules: true, matchingOutputs: true, missingDependencies: [], runnable: true, summary: "A definição tem dados, processamento, regra e saída compatíveis." } };
const profile = { name: "Ana", goal: "Analisar vendas", minutes: 60, experience: "basico", style: "passo a passo", tracks: [] };
const requestLabel = /o que você quer aprender ou criar/i;
const createButton = /criar meu módulo de estudo/i;

describe("AtlasModuleBuilder", () => {
  afterEach(() => { localStorage.clear(); vi.clearAllMocks(); });

  it("constrói e salva um módulo inédito com a separação LIA → Atlas", async () => {
    completeWithLia.mockResolvedValueOnce({ text: JSON.stringify(intent) });
    buildWithAtlas.mockResolvedValueOnce(spec);
    const user = userEvent.setup();
    render(<AtlasModuleBuilder profile={profile} onSaveToNotebook={() => undefined} />);
    await user.type(screen.getByLabelText(requestLabel), "Analise vendas e identifique produtos perdendo desempenho.");
    await user.click(screen.getByRole("button", { name: createButton }));
    expect(await screen.findByRole("heading", { name: /detector de queda de vendas/i })).toBeInTheDocument();
    expect(screen.getByText(/processamento coerente/i)).toBeInTheDocument();
    expect(screen.getByText(/ver estrutura do módulo/i)).toBeInTheDocument();
    expect(localStorage.getItem("astraschool.atlas.dynamic.modules")).toContain("produtos_em_queda");
    expect(completeWithLia).toHaveBeenCalledTimes(1);
    expect(buildWithAtlas).toHaveBeenCalledWith(intent);
  });

  it("recusa salvar uma definição que não passa pela validação estrutural", () => {
    expect(normalizeBuiltModule({ identity: { name: "Vazio" } }, intent)).toBeNull();
  });

  it("mantém o pedido e explica uma falha de construção sem salvar um módulo vazio", async () => {
    completeWithLia.mockRejectedValueOnce(new Error("indisponível"));
    buildWithAtlas.mockRejectedValueOnce(new Error("sem conexão"));
    const user = userEvent.setup();
    render(<AtlasModuleBuilder profile={profile} onSaveToNotebook={() => undefined} />);
    await user.type(screen.getByLabelText(requestLabel), "Preciso analisar vendas.");
    await user.click(screen.getByRole("button", { name: createButton }));
    expect(await screen.findByText(/vamos resolver isso/i)).toBeInTheDocument();
    expect(localStorage.getItem("astraschool.atlas.dynamic.modules")).toBeNull();
  });

  it("constrói a partir da descrição do estudante quando a interpretação inicial falha", async () => {
    completeWithLia.mockRejectedValueOnce(new Error("LIA indisponível"));
    buildWithAtlas.mockResolvedValueOnce(spec);
    const user = userEvent.setup();
    render(<AtlasModuleBuilder profile={profile} onSaveToNotebook={() => undefined} />);
    await user.type(screen.getByLabelText(requestLabel), "Me ajudar com JavaScript profissional.");
    await user.click(screen.getByRole("button", { name: createButton }));
    expect(await screen.findByRole("heading", { name: /detector de queda de vendas/i })).toBeInTheDocument();
    expect(screen.getByText(/usei sua descrição diretamente/i)).toBeInTheDocument();
    expect(buildWithAtlas).toHaveBeenCalledWith(expect.objectContaining({ objective: "Me ajudar com JavaScript profissional." }));
  });

  it("mantém explícitas as dependências ausentes de um módulo provisório", async () => {
    const pending = { ...spec, validation: { ...spec.validation, runnable: false, missingDependencies: ["Definir o período de comparação"] } };
    completeWithLia.mockResolvedValueOnce({ text: JSON.stringify({ ...intent, missingInformation: ["Período de comparação"] }) });
    buildWithAtlas.mockResolvedValueOnce(pending);
    const user = userEvent.setup();
    render(<AtlasModuleBuilder profile={profile} onSaveToNotebook={() => undefined} />);
    await user.type(screen.getByLabelText(requestLabel), "Analise vendas sem período definido.");
    await user.click(screen.getByRole("button", { name: createButton }));
    expect(await screen.findByText(/falta uma informação/i)).toBeInTheDocument();
    expect(screen.getAllByText(/definir o período de comparação/i)).not.toHaveLength(0);
    expect(screen.getByText(/pode ser executado/i).closest("li")).toHaveClass("invalid");
  });

  it("preserva módulos existentes ao criar outro e também quando uma nova geração falha", async () => {
    const existing = normalizeBuiltModule(spec, intent, 1);
    expect(existing).not.toBeNull();
    localStorage.setItem("astraschool.atlas.dynamic.modules", JSON.stringify([existing]));
    completeWithLia.mockResolvedValueOnce({ text: JSON.stringify(intent) });
    buildWithAtlas.mockResolvedValueOnce(spec);
    const user = userEvent.setup();
    render(<AtlasModuleBuilder profile={profile} onSaveToNotebook={() => undefined} />);
    const request = screen.getByLabelText(requestLabel);
    await user.type(request, "Crie uma nova revisão de dados.");
    await user.click(screen.getByRole("button", { name: createButton }));
    expect(await screen.findByRole("heading", { name: /detector de queda de vendas/i })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("astraschool.atlas.dynamic.modules") ?? "[]")).toHaveLength(2);

    completeWithLia.mockRejectedValueOnce(new Error("indisponível"));
    buildWithAtlas.mockRejectedValueOnce(new Error("sem conexão"));
    await user.clear(request);
    await user.type(request, "Tente criar um módulo que falhará.");
    await user.click(screen.getByRole("button", { name: createButton }));
    expect(await screen.findByText(/vamos resolver isso/i)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("astraschool.atlas.dynamic.modules") ?? "[]")).toHaveLength(2);
  });
});
