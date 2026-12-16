import { describe, expect, it } from "vitest";
import { ATLAS_SHAPE_INSTRUCTION, ATLAS_SPEC_SCHEMA, normalizeAtlasSpec } from "./atlasSpec";
import { validateAtlasSpec } from "../server/atlasEngine";

/** A forma exata que o modelo devolveu no dia em que o Atlas parou de entregar. */
const respostaReal = {
  identity: {
    moduleId: "js-zero-to-script",
    title: "Aprender JavaScript do Zero e Escrever Próprios Scripts",
    description: "Módulo de estudo focado em iniciantes, com 2h/dia.",
  },
  inputs: [{ name: "objetivo", type: "texto", required: true, format: "livre", description: "aprender JS" }],
  processing: ["Mapear fundamentos", "Praticar com exercícios"],
  rules: [{ name: "progresso", condition: "concluir a prática", behavior: "liberar a próxima etapa" }],
  outputs: [{ name: "roteiro", type: "plano", format: "etapas", description: "sequência", condition: "após criar" }],
  flow: { input: "objetivo", processing: "explicar e praticar", rules: "domínio", result: "evidências" },
  dependencies: [],
  validation: { completeInputs: true, coherentProcessing: true, completeRules: true, matchingOutputs: true, missingDependencies: [], runnable: true, summary: "cobre o pedido" },
};

describe("normalizeAtlasSpec", () => {
  it("salva a resposta real que era descartada por usar title em vez de name", () => {
    const spec = normalizeAtlasSpec(respostaReal)!;
    const identity = spec.identity as Record<string, unknown>;
    expect(identity.name).toBe("Aprender JavaScript do Zero e Escrever Próprios Scripts");
    expect(validateAtlasSpec(spec).valid).toBe(true);
  });

  it("sem normalização, essa mesma resposta reprovava — é a regressão que travamos aqui", () => {
    expect(validateAtlasSpec(respostaReal).valid).toBe(false);
    expect(validateAtlasSpec(respostaReal).issues).toContain("identity");
  });

  it("usa a descrição como propósito quando o modelo não manda purpose", () => {
    const identity = normalizeAtlasSpec(respostaReal)!.identity as Record<string, unknown>;
    expect(identity.purpose).toBe("Módulo de estudo focado em iniciantes, com 2h/dia.");
  });

  it("preserva os campos quando o modelo já responde no formato canônico", () => {
    const canonico = { ...respostaReal, identity: { name: "Nome", purpose: "Proposito", description: "Descricao", category: "Programação" } };
    const identity = normalizeAtlasSpec(canonico)!.identity as Record<string, unknown>;
    expect(identity).toMatchObject({ name: "Nome", purpose: "Proposito", description: "Descricao", category: "Programação" });
  });

  it("aceita os sinônimos em português e o flow com nomes alternativos", () => {
    const spec = normalizeAtlasSpec({
      ...respostaReal,
      identity: { nome: "Meu módulo", objetivo: "dominar SQL", descricao: "curso de SQL", area: "Dados" },
      flow: { entrada: "pedido", processamento: "aulas", regras: "domínio", resultado: "projeto" },
    })!;
    expect(spec.identity).toMatchObject({ name: "Meu módulo", purpose: "dominar SQL", category: "Dados" });
    expect(spec.flow).toMatchObject({ input: "pedido", processing: "aulas", rules: "domínio", result: "projeto" });
    expect(validateAtlasSpec(spec).valid).toBe(true);
  });

  it("dá categoria padrão em vez de deixar a tela sem rótulo", () => {
    const identity = normalizeAtlasSpec(respostaReal)!.identity as Record<string, unknown>;
    expect(identity.category).toBe("Estudo personalizado");
  });

  it("não inventa módulo a partir de resposta que não é objeto", () => {
    // Normalizar não pode virar fábrica de conteúdo predefinido.
    expect(normalizeAtlasSpec(null)).toBeNull();
    expect(normalizeAtlasSpec("texto solto")).toBeNull();
    expect(normalizeAtlasSpec([1, 2])).toBeNull();
  });

  it("uma resposta vazia continua reprovando", () => {
    expect(validateAtlasSpec(normalizeAtlasSpec({})!).valid).toBe(false);
  });

  it("respeita missingDependencies apontadas pelo modelo", () => {
    const spec = normalizeAtlasSpec({ ...respostaReal, validation: { ...respostaReal.validation, missingDependencies: ["definir a linguagem"] } })!;
    expect(validateAtlasSpec(spec).missingDependencies).toEqual(["definir a linguagem"]);
    expect(validateAtlasSpec(spec).valid).toBe(false);
  });
});

/**
 * As camadas técnicas são o que separa o Atlas do módulo da LIA: a LIA ensina
 * o assunto, o Atlas disseca o sistema.
 */
describe("camadas técnicas do Atlas", () => {
  const comCamadas = {
    ...respostaReal,
    architecture: { diagram: "graph TD\n A[Aluno] --> B[App]", explanation: "Duas partes." },
    flowDiagram: "flowchart TD\n A --> B",
    layers: [{ name: "Interface", purpose: "Falar com o aluno", responsibilities: ["mostrar aula"], risks: ["travar em tela lenta"] }],
    decisions: [{ decision: "Guardar no navegador", alternatives: ["banco no servidor"], tradeoff: "não sincroniza entre máquinas" }],
    metrics: [{ name: "Aulas concluídas", how: "contar no perfil", target: "3 por semana" }],
  };

  it("lê arquitetura, fluxo, camadas, decisões e métricas", () => {
    const spec = normalizeAtlasSpec(comCamadas)!;
    expect((spec.architecture as { diagram: string }).diagram).toContain("graph TD");
    expect(spec.flowDiagram).toContain("flowchart");
    expect((spec.layers as unknown[])).toHaveLength(1);
    expect((spec.decisions as Array<{ tradeoff: string }>)[0]!.tradeoff).toBe("não sincroniza entre máquinas");
    expect((spec.metrics as Array<{ target: string }>)[0]!.target).toBe("3 por semana");
  });

  it("aceita os mesmos campos escritos em português", () => {
    const spec = normalizeAtlasSpec({
      ...respostaReal,
      arquitetura: { diagram: "graph LR\n A --> B", explanation: "x" },
      camadas: [{ nome: "Dados", proposito: "guardar", responsabilidades: ["salvar"], riscos: ["perder"] }],
      decisoes: [{ decisao: "usar JSON", alternativas: ["binário"], tradeoff: "ocupa mais espaço" }],
      metricas: [{ nome: "erros", como: "contar", alvo: "zero" }],
    })!;
    expect((spec.layers as Array<{ name: string }>)[0]!.name).toBe("Dados");
    expect((spec.decisions as Array<{ decision: string }>)[0]!.decision).toBe("usar JSON");
    expect((spec.metrics as Array<{ name: string }>)[0]!.name).toBe("erros");
  });

  it("módulo sem as camadas continua válido — os antigos não podem quebrar", () => {
    const spec = normalizeAtlasSpec(respostaReal)!;
    expect(validateAtlasSpec(spec).valid).toBe(true);
    expect(spec.architecture).toBeUndefined();
    expect(spec.layers).toEqual([]);
  });

  it("o pedido explica o formato do diagrama, senão o modelo inventa", () => {
    expect(ATLAS_SHAPE_INSTRUCTION).toContain("MERMAID");
    expect(ATLAS_SHAPE_INSTRUCTION).toContain("graph TD");
    expect(ATLAS_SHAPE_INSTRUCTION).toContain("SEM cercas de markdown");
  });
});

describe("contrato enviado ao modelo", () => {
  it("o schema exige exatamente os campos que o validador cobra", () => {
    const identity = ATLAS_SPEC_SCHEMA.schema.properties.identity;
    expect(identity.required).toEqual(["name", "purpose", "description", "category"]);
    expect(ATLAS_SPEC_SCHEMA.schema.required).toContain("validation");
  });

  it("a instrução em texto proíbe os nomes que quebraram o Atlas", () => {
    expect(ATLAS_SHAPE_INSTRUCTION).toContain('não use "title" nem "moduleId"');
  });
});
