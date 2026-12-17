import { afterEach, describe, expect, it, vi } from "vitest";

const { completeWithLia } = vi.hoisted(() => ({ completeWithLia: vi.fn() }));
vi.mock("./runtimeMode", () => ({ MODO_INDEPENDENTE: true, BASE_DO_APP: "/astraschool-v3/" }));
vi.mock("./liaRuntime", () => ({
  completeWithLia,
  getLiaSettings: () => ({}),
  pickLiaModel: () => "modelo:free",
}));

import { buildWithProjectEngine } from "./projectRuntime";

const valida = {
  identity: { name: "Placar", purpose: "Marcar pontos", description: "Projeto web", area: "engenharia", stack: "TypeScript" },
  structure: [{ path: "src/main.ts", kind: "arquivo", description: "Entrada" }],
  files: [{ path: "src/main.ts", content: "console.log(1)", description: "Entrada" }],
  setup: ["npm install"], risks: [], validation: { missingSteps: [] },
};

describe("Construtor de projeto independente", () => {
  afterEach(() => { completeWithLia.mockReset(); vi.unstubAllGlobals(); });

  it("não chama /api e só aceita estrutura coerente", async () => {
    const buscar = vi.fn();
    vi.stubGlobal("fetch", buscar);
    completeWithLia.mockResolvedValue({ text: JSON.stringify(valida) });
    await expect(buildWithProjectEngine({} as never)).resolves.toMatchObject({ identity: { name: "Placar" } });
    expect(buscar).not.toHaveBeenCalled();
    const pedido = completeWithLia.mock.calls[0][0];
    expect(pedido.aceitar(JSON.stringify(valida))).toBe(true);
    expect(pedido.aceitar(JSON.stringify({ ...valida, files: [{ path: "outro.ts", content: "x", description: "x" }] }))).toBe(false);
  });
});
