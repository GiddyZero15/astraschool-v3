import { describe, expect, it } from "vitest";
import { extractJson, isAtlasIntent, motoresDoAtlas, validateAtlasSpec } from "./atlasEngine";
import { MOTOR_ESTRUTURADO } from "../shared/liaMotores";

const intent = { objective: "Analisar vendas", context: "CSV", availableInputs: ["receita"], constraints: [], expectedResult: "Alertas", successCriteria: ["calcular queda"], missingInformation: [] };
const spec = { identity: { name: "Queda de vendas", purpose: "Analisar", description: "Compara receita.", category: "Análise" }, inputs: [{ name: "vendas" }], processing: ["Agrupar", "Comparar"], rules: [{ name: "queda" }], outputs: [{ name: "alerta" }], flow: { input: "CSV", processing: "agrupar", rules: "queda", result: "alerta" }, validation: { missingDependencies: [] } };
describe("camada Atlas", () => { it("aceita uma intenção aberta e valida uma definição completa", () => { expect(isAtlasIntent(intent)).toBe(true); expect(validateAtlasSpec(spec)).toEqual({ valid: true, issues: [], missingDependencies: [] }); }); it("marca dependências ausentes sem declarar o módulo pronto", () => { expect(validateAtlasSpec({ ...spec, validation: { missingDependencies: ["janela de análise"] } })).toEqual({ valid: false, issues: [], missingDependencies: ["janela de análise"] }); }); });

describe("leitura da resposta do modelo", () => {
  it("aceita JSON puro", () => {
    expect(extractJson('{"identity":{"name":"x"}}')).toEqual({ identity: { name: "x" } });
  });

  it("tira a cerca de markdown que os modelos gostam de colocar", () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  it("ignora a frase de abertura antes do JSON", () => {
    // Isto derrubava a leitura com "Unexpected end of JSON input".
    expect(extractJson('Claro! Aqui está o módulo:\n{"a":1}\nEspero que ajude.')).toEqual({ a: 1 });
  });

  it("aproveita o que veio inteiro quando o modelo cortou no meio", () => {
    // Modelo grátis trunca com frequência; jogar tudo fora era o que dava
    // "Unexpected end of JSON input" no log e o aluno via a construção falhar.
    const cortado = '{"identity":{"name":"JavaScript","purpose":"aprender"},"processing":["mapear","praticar"],"rules":[{"name":"corta';
    const salvo = extractJson(cortado) as { identity: { name: string }; processing: string[] };
    expect(salvo.identity.name).toBe("JavaScript");
    expect(salvo.processing).toEqual(["mapear", "praticar"]);
  });

  it("o que sobra do conserto ainda passa pelo validador", () => {
    // Consertar não pode virar passe livre: sem inputs/outputs, continua inválido.
    const magro = extractJson('{"identity":{"name":"x","purpose":"y","description":"z"},"processing":["a","b"');
    expect(validateAtlasSpec(magro).valid).toBe(false);
  });
});

describe("escolha do motor", () => {
  it("tenta primeiro o motor que o aluno escolheu em Motor da LIA", () => {
    expect(motoresDoAtlas("dots-studio/dots-3-note-preview:free")[0]).toBe("dots-studio/dots-3-note-preview:free");
  });

  it("sempre tem reserva: um motor só era o Atlas inteiro parado quando ele saía do ar", () => {
    expect(motoresDoAtlas(undefined).length).toBeGreaterThan(1);
    expect(motoresDoAtlas(undefined)[0]).toBe(MOTOR_ESTRUTURADO);
  });

  it("pula motor aposentado e motor que não sabe fazer JSON", () => {
    // O padrão antigo responde 404 desde 21/10/2026; o ultra ignora o schema.
    expect(motoresDoAtlas("nvidia/nemotron-3-super-120b-a12b:free")).not.toContain("nvidia/nemotron-3-super-120b-a12b:free");
    expect(motoresDoAtlas("nvidia/nemotron-3-ultra-550b-a55b:free")).not.toContain("nvidia/nemotron-3-ultra-550b-a55b:free");
  });

  it("cai no padrão quando vem lixo", () => {
    for (const lixo of [undefined, "   ", 42, "x".repeat(200)]) expect(motoresDoAtlas(lixo)[0]).toBe(MOTOR_ESTRUTURADO);
  });
});
