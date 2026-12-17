import { afterEach, describe, expect, it, vi } from "vitest";

const { completeWithLia } = vi.hoisted(() => ({ completeWithLia: vi.fn() }));
vi.mock("./runtimeMode", () => ({ MODO_INDEPENDENTE: true, BASE_DO_APP: "/astraschool-v3/" }));
vi.mock("./liaRuntime", () => ({
  completeWithLia,
  getLiaSettings: () => ({}),
  pickLiaModel: () => "modelo:free",
}));

import { buildWithAtlas } from "./atlasRuntime";

const intent = {
  objective: "Revisar TypeScript", context: "iniciante", availableInputs: ["objetivo"],
  constraints: [], expectedResult: "plano", successCriteria: ["prática"], missingInformation: [],
};
const valida = {
  identity: { name: "Revisão", purpose: "Praticar", description: "Módulo", category: "Estudo" },
  inputs: [{ name: "objetivo", type: "texto", required: true, format: "livre", description: "Meta" }],
  processing: ["diagnosticar", "praticar"],
  rules: [{ name: "ritmo", condition: "errou", behavior: "revisar" }],
  outputs: [{ name: "plano", type: "texto", format: "lista", description: "Plano", condition: "sempre" }],
  flow: { input: "objetivo", processing: "prática", rules: "ritmo", result: "plano" },
  validation: { missingDependencies: [] },
};

describe("Atlas independente", () => {
  afterEach(() => { completeWithLia.mockReset(); vi.unstubAllGlobals(); });

  it("não chama /api e valida a resposta antes de aceitar", async () => {
    const buscar = vi.fn();
    vi.stubGlobal("fetch", buscar);
    completeWithLia.mockResolvedValue({ text: JSON.stringify(valida) });
    await expect(buildWithAtlas(intent)).resolves.toMatchObject({ identity: { name: "Revisão" } });
    expect(buscar).not.toHaveBeenCalled();
    const pedido = completeWithLia.mock.calls[0][0];
    expect(pedido.aceitar(JSON.stringify(valida))).toBe(true);
    expect(pedido.aceitar(JSON.stringify({ identity: { name: "incompleto" } }))).toBe(false);
  });
});
