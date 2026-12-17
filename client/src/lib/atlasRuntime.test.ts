import { afterEach, describe, expect, it, vi } from "vitest";

const { completeWithLia, getLiaSettings, pickLiaModel } = vi.hoisted(() => ({
  completeWithLia: vi.fn(),
  getLiaSettings: vi.fn(() => ({})),
  pickLiaModel: vi.fn(() => "modelo/escolhido:free"),
}));
vi.mock("./liaRuntime", () => ({ completeWithLia, getLiaSettings, pickLiaModel }));

import { buildWithAtlas } from "./atlasRuntime";

const intent = {
  objective: "Criar um módulo de revisão de TypeScript",
  context: "Aluno iniciante com 45 minutos por dia",
  availableInputs: ["objetivo", "nível"],
  constraints: ["foco em prática"],
  expectedResult: "Plano de revisão aplicável",
  successCriteria: ["conteúdo organizado"],
  missingInformation: [],
};

const specValida = (nome = "Revisão TypeScript") => ({
  identity: { name: nome, purpose: "Revisar com prática", description: "Módulo de revisão", category: "Estudo" },
  inputs: [{ name: "objetivo", type: "texto", required: true, format: "livre", description: "Meta" }],
  processing: ["diagnosticar", "praticar"],
  rules: [{ name: "ritmo", condition: "errou", behavior: "revisar" }],
  outputs: [{ name: "plano", type: "texto", format: "lista", description: "Plano", condition: "sempre" }],
  flow: { input: "objetivo", processing: "prática", rules: "ritmo", result: "plano" },
  dependencies: [],
  validation: { missingDependencies: [] },
});

describe("buildWithAtlas", () => {
  afterEach(() => {
    completeWithLia.mockReset();
    vi.unstubAllGlobals();
  });

  it("usa a especificação validada retornada pela rota local do Atlas", async () => {
    const spec = { identity: { name: "Revisão TypeScript" } };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ spec }) });
    vi.stubGlobal("fetch", fetchMock);

    await expect(buildWithAtlas(intent)).resolves.toEqual(spec);
    expect(fetchMock).toHaveBeenCalledWith("/api/atlas/build", expect.objectContaining({ method: "POST" }));
    expect(completeWithLia).not.toHaveBeenCalled();
  });

  it("manda o motor escolhido pelo aluno para a rota do Atlas", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ spec: { identity: { name: "x" } } }) });
    vi.stubGlobal("fetch", fetchMock);

    await buildWithAtlas(intent);
    const corpo = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(corpo.model).toBe("modelo/escolhido:free");
  });

  it("mantém a geração disponível pela LIA quando a rota local não responde", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("servidor indisponível")));
    completeWithLia.mockResolvedValue({ text: JSON.stringify(specValida("Revisão TypeScript via LIA")) });

    const spec = await buildWithAtlas(intent) as { identity: { name: string } };
    expect(spec.identity.name).toBe("Revisão TypeScript via LIA");
    expect(completeWithLia).toHaveBeenCalledWith(expect.objectContaining({ task: "plan" }));
  });

  it("normaliza a resposta da reserva em vez de descartá-la por causa do nome do campo", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: "tempo excedido" }) }));
    // Esta é a forma que fazia o Atlas falhar: "title" no lugar de "name".
    const alternativa = specValida("Plano alternativo") as unknown as { identity: Record<string, string> };
    alternativa.identity = { title: "Plano alternativo", description: "curso" };
    completeWithLia.mockResolvedValue({ text: JSON.stringify(alternativa) });

    const spec = await buildWithAtlas(intent) as { identity: { name: string; purpose: string } };
    expect(spec.identity.name).toBe("Plano alternativo");
    expect(spec.identity.purpose).toBe("curso");
    expect(completeWithLia).toHaveBeenCalledOnce();
  });

  it("pede o formato ao modelo em vez de torcer para ele acertar", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("sem servidor")));
    completeWithLia.mockResolvedValue({ text: JSON.stringify(specValida("n")) });

    await buildWithAtlas(intent);
    const pedido = completeWithLia.mock.calls[0][0];
    expect(pedido.responseFormat).toMatchObject({ type: "json_schema" });
    expect(pedido.messages[0].content).toContain("identity");
  });

  it("falha com franqueza quando a reserva devolve algo que não é um módulo", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("sem servidor")));
    completeWithLia.mockResolvedValue({ text: "[1,2,3]" });

    await expect(buildWithAtlas(intent)).rejects.toThrow(/incompleta/i);
  });
});
