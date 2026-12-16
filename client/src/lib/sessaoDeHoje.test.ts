// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

vi.mock("./liaRuntime", () => ({ completeWithLia: vi.fn(), streamWithLia: vi.fn() }));

import { chamadaDaAula, minutosPorSessao, montarSessaoDeHoje, proximaAulaDoModulo } from "./sessaoDeHoje";
import type { Course } from "./courseBuilder";
import { cerebroVazio, registrarDesempenho } from "./cerebro";
import { masteryKey } from "./learner";
import type { PraticaDaAula } from "./pratica";

const AGORA = 1_800_000_000_000;
const DIA = 24 * 60 * 60 * 1000;

const conteudo = {
  summary: "", concepts: [{ name: "Conceito", explanation: "x" }], guidedExample: { scenario: "", code: "", walkthrough: "" },
  exercises: [{ prompt: "faça", hint: "", expected: "" }, { prompt: "faça 2", hint: "", expected: "" }],
  quiz: Array.from({ length: 5 }, (_, i) => ({ question: `p${i}`, options: ["a", "b"], answer: 0, explanation: "" })),
  reviewCards: [{ front: "f", back: "v" }, { front: "f2", back: "v2" }], resources: [],
};
const aula = (id: string, status = "pronta") => ({ id, title: `Aula ${id}`, objective: "", minutes: 20, status, content: status === "pronta" ? conteudo : undefined });
const curso = (id: string, aulas: ReturnType<typeof aula>[], extra: Record<string, unknown> = {}) =>
  ({ id, title: `Curso ${id}`, topic: id, summary: "", language: "Python", level: "iniciante", createdAt: 1, units: [{ id: "u", title: "U", goal: "", lessons: aulas }], project: { title: "", brief: "", deliverables: [], acceptance: [] }, ...extra }) as unknown as Course;

const vazia: PraticaDaAula = { quiz: {}, exercicios: {} };
/** Prática de quem dominou: 5 de 5 no teste e um exercício (metade de dois) com nota boa. */
const dominada = (em = AGORA): PraticaDaAula => ({
  quiz: Object.fromEntries(Array.from({ length: 5 }, (_, i) => [i, { escolhida: 0, certa: true, em }])),
  exercicios: { 0: { resposta: "x", melhorNota: 90, em } },
});
const praticas = (mapa: Record<string, PraticaDaAula>) => (chave: string) => mapa[chave] ?? vazia;

const base = { baralho: {}, estudadas: new Set<string>(), concluidas: new Set<string>(), cerebro: cerebroVazio(AGORA), horasPorSemana: 5, agora: AGORA };

describe("a aula de hoje", () => {
  it("é a primeira ainda não dominada, na ordem do módulo — não a primeira não lida", () => {
    const c = curso("a", [aula("1"), aula("2"), aula("3")]);
    const proxima = proximaAulaDoModulo(c, praticas({ "a::1": dominada() }), new Set())!;
    expect(proxima.aula.id).toBe("2");
    expect(proxima).toMatchObject({ numero: 2, total: 3, escrita: true });
    expect(proxima.dominio.estado).toBe("nova");
  });

  it("aula lida mas sem prática continua sendo a de hoje: ler não é dominar", () => {
    const c = curso("a", [aula("1"), aula("2")]);
    const proxima = proximaAulaDoModulo(c, praticas({}), new Set([masteryKey("Aula 1")]))!;
    expect(proxima.aula.id).toBe("1");
    expect(proxima.dominio.estado).toBe("lida");
    expect(chamadaDaAula(proxima)).toMatchObject({ aba: "praticar", botao: "Ir para a prática" });
  });

  it("aula ainda não escrita é aula nova, e o botão avisa que a LIA vai escrever", () => {
    const c = curso("a", [aula("1"), aula("2", "pendente")]);
    const proxima = proximaAulaDoModulo(c, praticas({ "a::1": dominada() }), new Set())!;
    expect(proxima).toMatchObject({ escrita: false, numero: 2 });
    expect(chamadaDaAula(proxima).botao).toMatch(/LIA escreve/);
  });

  it("módulo inteiro dominado não tem aula de hoje", () => {
    const c = curso("a", [aula("1")]);
    expect(proximaAulaDoModulo(c, praticas({ "a::1": dominada() }), new Set())).toBeNull();
  });
});

describe("montar a sessão de hoje", () => {
  it("sem módulo nenhum: a sessão é criar o primeiro", () => {
    const sessao = montarSessaoDeHoje({ ...base, cursos: [], praticaDe: praticas({}) });
    expect(sessao).toMatchObject({ semModulos: true, aula: null, emDia: false });
    expect(sessao.revisao.cartoes).toEqual([]);
  });

  it("o módulo em que o aluno mexeu por último vem na frente; os outros ficam como alternativa", () => {
    const cursos = [curso("novo", [aula("1")]), curso("antigo", [aula("1"), aula("2")])];
    const sessao = montarSessaoDeHoje({
      ...base, cursos,
      praticaDe: praticas({ "antigo::1": { quiz: { 0: { escolhida: 1, certa: false, em: AGORA - DIA } }, exercicios: {} } }),
    });
    expect(sessao.aula!.curso.id).toBe("antigo");
    expect(sessao.aula!.dominio.estado).toBe("praticando");
    expect(sessao.outras.map((o) => o.curso.id)).toEqual(["novo"]);
  });

  it("módulo arquivado não entra em nada", () => {
    const cursos = [curso("guardado", [aula("1")], { arquivado: true })];
    const sessao = montarSessaoDeHoje({ ...base, cursos, estudadas: new Set(["guardado::1"]), praticaDe: praticas({}) });
    expect(sessao).toMatchObject({ semModulos: true, aula: null });
    expect(sessao.revisao.cartoes).toEqual([]);
  });

  it("os cartões da revisão vêm só das aulas estudadas, e o placar conta as dominadas", () => {
    const cursos = [curso("a", [aula("1"), aula("2"), aula("3", "pendente")])];
    const sessao = montarSessaoDeHoje({ ...base, cursos, estudadas: new Set(["a::1"]), praticaDe: praticas({ "a::1": dominada() }) });
    expect(sessao.revisao.cartoes.map((c) => c.id)).toEqual(["a::1::0", "a::1::1"]);
    expect(sessao.revisao.minutos).toBe(1);
    expect(sessao.placar).toEqual({ dominadas: 1, total: 3 });
    expect(sessao.aula!.aula.id).toBe("2");
  });

  it("o que o aluno errou no teste entra na revisão de hoje, e a tela sabe dizer quantos são", () => {
    const cursos = [curso("a", [aula("1")])];
    const comErro: PraticaDaAula = { ...dominada(), erros: { quiz: { 3: AGORA - DIA } } };
    const sessao = montarSessaoDeHoje({ ...base, cursos, estudadas: new Set(["a::1"]), praticaDe: praticas({ "a::1": comErro }) });
    expect(sessao.revisao.cartoes.map((c) => c.id).sort()).toEqual(["a::1::0", "a::1::1", "a::1::q3"]);
    expect(sessao.revisao.deErros).toBe(1);
    // Sem erro registrado, nada muda: são só os cartões da aula.
    const semErro = montarSessaoDeHoje({ ...base, cursos, estudadas: new Set(["a::1"]), praticaDe: praticas({ "a::1": dominada() }) });
    expect(semErro.revisao.deErros).toBe(0);
  });

  it("conceito fraco só aparece quando já foi medido e a revisão venceu", () => {
    let cerebro = cerebroVazio(AGORA - 10 * DIA);
    cerebro = registrarDesempenho(cerebro, { area: "engenharia", aula: "Aula 1", conceitos: ["Recursão"], nota: 20, tipo: "quiz", detalhe: "errou" }, AGORA - 10 * DIA);
    const sessao = montarSessaoDeHoje({ ...base, cerebro, cursos: [curso("a", [aula("1")])], praticaDe: praticas({}) });
    expect(sessao.conceitos).toEqual([{ nome: "Recursão", dominio: 20, area: "engenharia" }]);
    // No mesmo instante da medida, a data de rever ainda não chegou.
    const cedo = montarSessaoDeHoje({ ...base, cerebro, agora: AGORA - 10 * DIA, cursos: [curso("a", [aula("1")])], praticaDe: praticas({}) });
    expect(cedo.conceitos).toEqual([]);
  });

  it("tudo dominado e nada vencido: em dia", () => {
    const cursos = [curso("a", [aula("1")])];
    const baralho = { "a::1::0": { caixa: 3, vence: AGORA + DIA, vistas: 3, erros: 0, em: 0 }, "a::1::1": { caixa: 3, vence: AGORA + DIA, vistas: 3, erros: 0, em: 0 } };
    const sessao = montarSessaoDeHoje({ ...base, cursos, baralho, estudadas: new Set(["a::1"]), praticaDe: praticas({ "a::1": dominada() }) });
    expect(sessao).toMatchObject({ emDia: true, aula: null, semModulos: false });
    expect(sessao.revisao.proximoEm).toBe(AGORA + DIA);
  });
});

describe("meta de tempo", () => {
  it("vem das horas por semana, com piso e teto", () => {
    expect(minutosPorSessao(5)).toBe(60);
    expect(minutosPorSessao(1)).toBe(20);
    expect(minutosPorSessao(40)).toBe(120);
  });
});
