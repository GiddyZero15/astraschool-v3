import { afterEach, describe, expect, it, vi } from "vitest";
import { carregarCatalogo, catalogoEmCache, esquecerCatalogo, lerModelosGratis, montarCatalogo, saudeDosEndpoints } from "./motoresCatalogo";
import { MOTOR_ESTRUTURADO, type MotorDoCatalogo } from "../shared/liaMotores";

const modelo = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  name: `${id} (free)`,
  context_length: 262144,
  supported_parameters: ["structured_outputs", "response_format"],
  architecture: { input_modalities: ["text"], output_modalities: ["text"] },
  expiration_date: null,
  reasoning: { mandatory: false },
  ...extra,
});

describe("lerModelosGratis", () => {
  it("fica só com o gratuito que lê e escreve texto", () => {
    const lidos = lerModelosGratis({
      data: [
        modelo("a/texto:free"),
        modelo("a/pago"),
        modelo("openrouter/free"),
        modelo("google/musica:free", { architecture: { input_modalities: ["text"], output_modalities: ["audio"] } }),
      ],
    });
    expect(lidos.map((m) => m.id)).toEqual(["a/texto:free"]);
    expect(lidos[0]!.nome).toBe("a/texto:free");
  });

  it("lê o que importa para escolher: JSON, raciocínio obrigatório e data de saída", () => {
    const [m] = lerModelosGratis({
      data: [modelo("x/y:free", { supported_parameters: ["response_format"], reasoning: { mandatory: true }, expiration_date: "2026-10-31" })],
    });
    expect(m).toMatchObject({ json: false, raciocinioObrigatorio: true, expiraEm: "2026-10-31", papel: null });
  });

  it("marca os motores medidos com o nome que eles têm aqui", () => {
    const [m] = lerModelosGratis({ data: [modelo(MOTOR_ESTRUTURADO)] });
    expect(m!.papel).toBe("Estruturado");
  });

  it("resposta estranha do OpenRouter não derruba nada", () => {
    expect(lerModelosGratis(null)).toEqual([]);
    expect(lerModelosGratis({ data: "x" })).toEqual([]);
  });
});

describe("saudeDosEndpoints", () => {
  it("usa o melhor provedor", () => {
    expect(saudeDosEndpoints([{ uptime_last_30m: 30 }, { uptime_last_30m: 99.4 }])).toEqual({ saude: "no-ar", uptime: 99 });
  });

  it("50% é instável — foi o Estruturado em 26/10/2026", () => {
    expect(saudeDosEndpoints([{ uptime_last_30m: 50, status: -5 }]).saude).toBe("instavel");
  });

  it("sem provedor está fora; sem medição, não dá para afirmar", () => {
    expect(saudeDosEndpoints([]).saude).toBe("fora");
    expect(saudeDosEndpoints([{ uptime_last_30m: null }]).saude).toBe("desconhecida");
    expect(saudeDosEndpoints([{ uptime_last_30m: 0 }]).saude).toBe("fora");
  });
});

describe("montarCatalogo", () => {
  const motor = (id: string, extra: Partial<MotorDoCatalogo> = {}): MotorDoCatalogo => ({
    id, nome: id, contexto: 262_144, json: true, raciocinioObrigatorio: false, expiraEm: null, saude: "no-ar", uptime: 100, papel: null, ...extra,
  });

  it("os medidos aparecem primeiro, e as filas já vêm calculadas", () => {
    const c = montarCatalogo([motor("z/qualquer:free"), motor(MOTOR_ESTRUTURADO, { papel: "Estruturado" })]);
    expect(c.motores[0]!.id).toBe(MOTOR_ESTRUTURADO);
    expect(c.filas.json[0]).toBe(MOTOR_ESTRUTURADO);
  });
});

describe("carregarCatalogo", () => {
  afterEach(() => esquecerCatalogo());
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);

  const resposta = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });

  function openRouterFalso(saude: Record<string, number | null>) {
    return vi.fn(async (url: string) => {
      if (url.endsWith("/models")) return resposta({ data: Object.keys(saude).map((id) => modelo(id)) });
      const id = decodeURIComponent(url.split("/models/")[1]!.replace("/endpoints", ""));
      const uptime = saude[id];
      return resposta({ data: { endpoints: uptime === undefined ? [] : [{ uptime_last_30m: uptime }] } });
    }) as unknown as typeof fetch;
  }

  it("junta a lista e a saúde de cada motor, e guarda", async () => {
    const c = await carregarCatalogo({ buscar: openRouterFalso({ [MOTOR_ESTRUTURADO]: 50, "b/bom:free": 100 }) });
    expect(c.motores.find((m) => m.id === MOTOR_ESTRUTURADO)!.saude).toBe("instavel");
    // O instável vai para o fim da fila; o motor bom do catálogo entra na frente.
    expect(c.filas.json[0]).toBe("b/bom:free");
    expect(catalogoEmCache()).toBe(c);
  });

  it("consulta de saúde que falha deixa o motor como desconhecido, sem perder os outros", async () => {
    const buscar = vi.fn(async (url: string) => {
      if (url.endsWith("/models")) return resposta({ data: [modelo("a/x:free"), modelo("b/y:free")] });
      if (url.includes("a/x")) throw new Error("rede");
      return resposta({ data: { endpoints: [{ uptime_last_30m: 100 }] } });
    }) as unknown as typeof fetch;
    const c = await carregarCatalogo({ buscar });
    expect(c.motores.map((m) => [m.id, m.saude])).toEqual(expect.arrayContaining([["a/x:free", "desconhecida"], ["b/y:free", "no-ar"]]));
  });

  it("se o OpenRouter cair, fica valendo a última lista, com o aviso", async () => {
    await carregarCatalogo({ buscar: openRouterFalso({ "b/bom:free": 100 }) });
    const caiu = vi.fn(async () => resposta({}, 503)) as unknown as typeof fetch;
    const c = await carregarCatalogo({ buscar: caiu });
    expect(c.motores).toHaveLength(1);
    expect(c.erro).toMatch(/última lista/);
  });

  it("sem lista anterior, a falha aparece", async () => {
    const caiu = vi.fn(async () => resposta({}, 503)) as unknown as typeof fetch;
    await expect(carregarCatalogo({ buscar: caiu })).rejects.toThrow(/503/);
  });

  it("dois pedidos ao mesmo tempo dividem a mesma consulta", async () => {
    const buscar = openRouterFalso({ "b/bom:free": 100 });
    await Promise.all([carregarCatalogo({ buscar }), carregarCatalogo({ buscar })]);
    expect((buscar as unknown as ReturnType<typeof vi.fn>).mock.calls.filter(([url]) => String(url).endsWith("/models"))).toHaveLength(1);
  });
});
