import React from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Sair da página não pode matar o que a IA está fazendo.
 *
 * Estes testes cobrem os fluxos que chamavam a IA direto no componente, com
 * o resultado só em estado local: ao desmontar a tela, a resposta se perdia
 * ou a tela voltava fingindo que nada estava acontecendo. Agora cada fluxo
 * roda como trabalho em segundo plano (backgroundJobs) e guarda o resultado
 * dentro do próprio trabalho. O roteiro de cada teste é o do aluno:
 * começar, sair da página, voltar — e encontrar andamento, resultado ou
 * erro, sem chamada duplicada.
 */

const { completeWithLia, gerarComGdz, buildWithAtlas, buildWithProjectEngine } = vi.hoisted(() => ({
  completeWithLia: vi.fn(),
  gerarComGdz: vi.fn(),
  buildWithAtlas: vi.fn(),
  buildWithProjectEngine: vi.fn(),
}));
vi.mock("../lib/liaRuntime", () => ({
  completeWithLia,
  getLiaSettings: () => ({}),
  modeloParaJson: () => undefined,
}));
vi.mock("../lib/gdzMotor", () => ({ gerarComGdz }));
vi.mock("../lib/atlasRuntime", () => ({ buildWithAtlas }));
vi.mock("../lib/projectRuntime", () => ({ buildWithProjectEngine }));

import { LiaChat } from "./LiaChat";
import { EspacoGdz } from "./Gdz";
import { AtlasModuleBuilder } from "./AtlasModuleBuilder";
import { ProjectBuilder } from "./ProjectBuilder";
import { AdaptiveStudyPlan } from "./AdaptiveStudyPlan";
import { Planilha } from "./Planilha";
import { clearJob } from "../lib/backgroundJobs";
import { lerCriacoes, novaCriacao } from "../lib/gdz";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const CHAVES = [
  "lia-chat",
  "gdz:gerar",
  "atlas:modulo",
  "construtor:projeto",
  "plano-adaptativo",
  "planilha:teste-segundo-plano",
];

beforeEach(() => {
  localStorage.clear();
  for (const chave of CHAVES) clearJob(chave);
  completeWithLia.mockReset();
  gerarComGdz.mockReset();
  buildWithAtlas.mockReset();
  buildWithProjectEngine.mockReset();
});

describe("chat da LIA em segundo plano", () => {
  it("sair da página no meio não perde a resposta", async () => {
    const gate = deferred<{ text: string }>();
    completeWithLia.mockReturnValue(gate.promise);
    const user = userEvent.setup();

    const primeira = render(<LiaChat nome="Igor" />);
    await user.type(screen.getByLabelText("Mensagem para a LIA"), "O que estudo hoje?");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(screen.getByLabelText("A LIA está digitando")).toBeInTheDocument();

    // Sai da página com a LIA ainda respondendo.
    primeira.unmount();
    await act(async () => gate.resolve({ text: "Resposta que sobreviveu à troca de página." }));

    // Volta: pergunta e resposta estão na conversa, sem nova chamada.
    render(<LiaChat nome="Igor" />);
    expect(screen.getByText("O que estudo hoje?")).toBeInTheDocument();
    expect(await screen.findByText(/Resposta que sobreviveu/)).toBeInTheDocument();
    expect(completeWithLia).toHaveBeenCalledTimes(1);
  });

  it("voltar no meio mostra a LIA digitando e não deixa enviar de novo", async () => {
    const gate = deferred<{ text: string }>();
    completeWithLia.mockReturnValue(gate.promise);
    const user = userEvent.setup();

    const primeira = render(<LiaChat />);
    await user.type(screen.getByLabelText("Mensagem para a LIA"), "Explica funções");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    primeira.unmount();

    render(<LiaChat />);
    expect(screen.getByLabelText("A LIA está digitando")).toBeInTheDocument();
    expect(screen.getByText(/digitando/)).toBeInTheDocument();

    await act(async () => gate.resolve({ text: "Funções guardam um passo a passo." }));
    expect(await screen.findByText(/Funções guardam/)).toBeInTheDocument();
    expect(completeWithLia).toHaveBeenCalledTimes(1);
  });

  it("erro que acontece fora da página aparece ao voltar", async () => {
    const gate = deferred<{ text: string }>();
    completeWithLia.mockReturnValue(gate.promise);
    const user = userEvent.setup();

    const primeira = render(<LiaChat />);
    await user.type(screen.getByLabelText("Mensagem para a LIA"), "Oi");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    primeira.unmount();
    await act(async () => gate.reject(new Error("limite de pedidos atingido")));

    render(<LiaChat />);
    expect(await screen.findByRole("alert")).toHaveTextContent("limite de pedidos atingido");
    // A pergunta continua lá para tentar de novo.
    expect(screen.getByText("Oi")).toBeInTheDocument();
  });
});

describe("GDZ em segundo plano", () => {
  async function comecarGeracao(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByLabelText(/O que você quer criar/), "um editor de código simples");
    await user.click(screen.getByRole("button", { name: "Gerar" }));
    await user.click(
      screen.getByRole("button", { name: /Confirmar gasto estimado \(1 a \d+ rodadas\) e gerar/ }),
    );
  }

  it("sair da página no meio não perde a criação gerada", async () => {
    const gate = deferred<unknown>();
    gerarComGdz.mockReturnValue(gate.promise);
    const user = userEvent.setup();

    const primeira = render(<EspacoGdz idioma="pt" />);
    await comecarGeracao(user);
    expect(gerarComGdz).toHaveBeenCalledTimes(1);
    primeira.unmount();

    await act(async () =>
      gate.resolve({
        criacao: novaCriacao({
          nome: "Editorzinho",
          tipo: "ferramenta",
          pedidoOriginal: "um editor de código simples",
          entrada: "index.html",
          arquivos: [{ caminho: "index.html", conteudo: "<h1>Editorzinho</h1>" }],
        }),
        pedidosUsados: 1,
        modelo: "modelo-de-teste",
        avisos: [],
      }),
    );

    render(<EspacoGdz idioma="pt" />);
    expect(await screen.findByText(/Criação pronta/)).toBeInTheDocument();
    expect(screen.getByTitle(/Prévia isolada de Editorzinho/)).toBeInTheDocument();
    expect(lerCriacoes().map((c) => c.nome)).toContain("Editorzinho");
    expect(gerarComGdz).toHaveBeenCalledTimes(1);
  });

  it("voltar no meio mostra a etapa e o cancelar continua funcionando", async () => {
    gerarComGdz.mockImplementation(
      ({ signal }: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => {
            const erro = new Error("abortado");
            erro.name = "AbortError";
            reject(erro);
          });
        }),
    );
    const user = userEvent.setup();

    const primeira = render(<EspacoGdz idioma="pt" />);
    await comecarGeracao(user);
    primeira.unmount();

    render(<EspacoGdz idioma="pt" />);
    expect(screen.getByText(/Gerando os arquivos/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancelar geração" }));
    expect(await screen.findByText(/Geração cancelada/)).toBeInTheDocument();
    expect(gerarComGdz).toHaveBeenCalledTimes(1);
    expect(lerCriacoes()).toHaveLength(0);
  });
});

describe("Atlas em segundo plano", () => {
  const intent = {
    objective: "Analisar queda de vendas",
    context: "CSV semanal",
    availableInputs: ["data", "produto", "receita"],
    constraints: ["8 semanas"],
    expectedResult: "Produtos em queda explicados",
    successCriteria: ["calcular tendência por produto"],
    missingInformation: [],
  };
  const spec = {
    identity: { name: "Detector de queda de vendas", purpose: "Identificar produtos com desempenho negativo.", description: "Compara tendências de receita por produto.", category: "Análise de dados" },
    inputs: [{ name: "vendas", type: "tabela", required: true, format: "CSV", description: "Histórico semanal.", defaultValue: null }],
    processing: ["Agrupa vendas por produto.", "Calcula tendência."],
    rules: [{ name: "Queda relevante", condition: "tendência negativa", behavior: "marca o produto" }],
    outputs: [{ name: "produtos_em_queda", type: "lista", format: "JSON", description: "Produtos em queda.", condition: "quando existir queda" }],
    flow: { input: "CSV", processing: "agregação", rules: "limiar", result: "lista" },
    dependencies: [],
    validation: { completeInputs: true, coherentProcessing: true, completeRules: true, matchingOutputs: true, missingDependencies: [], runnable: true, summary: "Estrutura compatível." },
  };
  const profile = { name: "Ana", goal: "Analisar vendas", minutes: 60, experience: "basico", style: "passo a passo", tracks: [] };

  it("sair no meio e voltar mostra o andamento e depois o módulo pronto, sem duplicar", async () => {
    const gateIntent = deferred<{ text: string }>();
    const gateSpec = deferred<unknown>();
    completeWithLia.mockReturnValue(gateIntent.promise);
    buildWithAtlas.mockReturnValue(gateSpec.promise);
    const user = userEvent.setup();

    const primeira = render(<AtlasModuleBuilder profile={profile} onSaveToNotebook={() => undefined} />);
    await user.type(
      screen.getByLabelText(/o que você quer aprender ou criar/i),
      "Analise vendas e identifique produtos perdendo desempenho.",
    );
    await user.click(screen.getByRole("button", { name: /criar meu módulo de estudo/i }));
    primeira.unmount();

    // Volta no meio: a etapa aparece e o botão não dispara outra construção.
    const segunda = render(<AtlasModuleBuilder profile={profile} onSaveToNotebook={() => undefined} />);
    expect(screen.getByText(/entende seu pedido/i)).toBeInTheDocument();
    segunda.unmount();

    await act(async () => gateIntent.resolve({ text: JSON.stringify(intent) }));
    await act(async () => gateSpec.resolve(spec));

    render(<AtlasModuleBuilder profile={profile} onSaveToNotebook={() => undefined} />);
    expect(await screen.findByRole("heading", { name: /detector de queda de vendas/i })).toBeInTheDocument();
    expect(localStorage.getItem("astraschool.atlas.dynamic.modules")).toContain("produtos_em_queda");
    expect(completeWithLia).toHaveBeenCalledTimes(1);
    expect(buildWithAtlas).toHaveBeenCalledTimes(1);
  });
});

describe("Construtor de projeto em segundo plano", () => {
  it("sair da página no meio não perde o projeto construído", async () => {
    const gate = deferred<unknown>();
    buildWithProjectEngine.mockReturnValue(gate.promise);
    const user = userEvent.setup();

    const primeira = render(
      <ProjectBuilder profile={{ experience: "basico" }} onSaveToNotebook={() => undefined} />,
    );
    await user.type(
      screen.getByLabelText(/que projeto você quer construir/i),
      "Uma API de tarefas com Node e Express, com testes.",
    );
    await user.click(screen.getByRole("button", { name: /construir meu projeto/i }));
    primeira.unmount();

    await act(async () =>
      gate.resolve({
        identity: { name: "API de tarefas", purpose: "Gerenciar tarefas.", description: "API com testes.", area: "engenharia", stack: "Node" },
        structure: [{ path: "src/index.js", kind: "arquivo", description: "Entrada da API" }],
        files: [{ path: "src/index.js", content: "console.log('oi')", description: "Entrada da API" }],
        setup: ["npm install", "npm start"],
        risks: [],
        validation: { completeStructure: true, filesMatchStructure: true, runnable: true, missingSteps: [], summary: "Projeto coerente." },
      }),
    );

    render(<ProjectBuilder profile={{ experience: "basico" }} onSaveToNotebook={() => undefined} />);
    expect(await screen.findByRole("heading", { name: /api de tarefas/i })).toBeInTheDocument();
    expect(screen.getByText(/Projeto pronto/)).toBeInTheDocument();
    expect(localStorage.getItem("astraschool.construtor.projetos")).toContain("API de tarefas");
    expect(buildWithProjectEngine).toHaveBeenCalledTimes(1);
  });
});

describe("plano adaptativo em segundo plano", () => {
  function plano() {
    const modulo = (id: string, title: string) => ({
      id,
      title,
      outcome: `Aplicar ${title}.`,
      minutes: 45,
      activities: ["Estudar", "Modificar um exemplo", "Registrar"],
      materials: [
        { kind: "Documento", title: "MDN", url: "https://developer.mozilla.org/", purpose: "Referência." },
        { kind: "Laboratório", title: "Exercism", url: "https://exercism.org/", purpose: "Praticar." },
      ],
    });
    return {
      title: "Plano para sistema de estoque",
      focus: "Construir um sistema de estoque.",
      rationale: "A base vem antes.",
      totalWeeks: 6,
      subjects: [
        { id: "logica", title: "Lógica aplicada", priority: "Agora", reason: "Sustenta as regras.", modules: [modulo("funcoes", "Funções para regras"), modulo("dados", "Dados de estoque")] },
        { id: "python", title: "Python para projeto", priority: "Em seguida", reason: "Implementa.", modules: [modulo("arquivos", "Arquivos"), modulo("listas", "Listas")] },
        { id: "banco", title: "Banco de dados", priority: "Depois", reason: "Persiste.", modules: [modulo("sql", "Consultas SQL"), modulo("schema", "Modelagem")] },
      ],
    };
  }
  const profile = { name: "Ana", goal: "Criar projetos", minutes: 60, experience: "basico", style: "passo a passo", tracks: [] };

  it("sair no meio não perde o plano e o onPlanReady dispara ao voltar", async () => {
    const gate = deferred<{ text: string }>();
    completeWithLia.mockReturnValue(gate.promise);
    const onPlanReady = vi.fn();
    const user = userEvent.setup();

    const primeira = render(
      <AdaptiveStudyPlan profile={profile} onSaveToNotebook={() => undefined} onPlanReady={onPlanReady} />,
    );
    await user.click(screen.getByRole("button", { name: /criar matérias e módulos/i }));
    primeira.unmount();

    // Volta no meio: andamento visível, botão ocupado.
    const segunda = render(
      <AdaptiveStudyPlan profile={profile} onSaveToNotebook={() => undefined} onPlanReady={onPlanReady} />,
    );
    expect(screen.getByRole("button", { name: /construindo sua estrutura/i })).toBeDisabled();
    segunda.unmount();

    await act(async () => gate.resolve({ text: JSON.stringify(plano()) }));

    render(
      <AdaptiveStudyPlan profile={profile} onSaveToNotebook={() => undefined} onPlanReady={onPlanReady} />,
    );
    expect(await screen.findByText(/plano para sistema de estoque/i)).toBeInTheDocument();
    expect(onPlanReady).toHaveBeenCalledWith(expect.objectContaining({ title: "Plano para sistema de estoque" }));
    expect(completeWithLia).toHaveBeenCalledTimes(1);
  });
});

describe("planilha em segundo plano", () => {
  it("sair da página no meio não perde as células que a LIA escreveu", async () => {
    const gate = deferred<{ text: string }>();
    completeWithLia.mockReturnValue(gate.promise);
    const user = userEvent.setup();
    const props = { precos: {}, posicoes: [], chave: "teste-segundo-plano" };

    const primeira = render(<Planilha {...props} />);
    await user.type(screen.getByLabelText("Pedido para a LIA"), "some tudo na H1");
    await user.click(screen.getByRole("button", { name: /pedir a lia/i }));
    expect(screen.getByRole("button", { name: /pensando/i })).toBeDisabled();
    primeira.unmount();

    await act(async () =>
      gate.resolve({
        text: JSON.stringify({
          leitura: "Somei tudo e escrevi o total em H1.",
          celulas: [{ endereco: "H1", conteudo: "12345" }],
        }),
      }),
    );

    render(<Planilha {...props} />);
    expect(await screen.findByText(/Somei tudo e escrevi o total em H1/)).toBeInTheDocument();
    expect(screen.getByText(/12\.345|12345/)).toBeInTheDocument();
    expect(localStorage.getItem("teste-segundo-plano")).toContain("12345");
    expect(completeWithLia).toHaveBeenCalledTimes(1);
  });
});
