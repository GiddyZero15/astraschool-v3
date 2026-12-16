// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./liaRuntime", () => ({ completeWithLia: vi.fn(), streamWithLia: vi.fn() }));

import {
  CARTOES_POR_SESSAO,
  INTERVALOS_EM_DIAS,
  NOVOS_POR_SESSAO,
  REVISAO_KEY,
  avaliarCartao,
  cartoesDeErro,
  cartoesEstudados,
  fecharSessaoDeRevisao,
  idDoCartao,
  lerBaralho,
  montarSessao,
  quandoVolta,
  responderCartao,
  resultadoPorAula,
  resumoDaRevisao,
  type Baralho,
  type CartaoParaRever,
} from "./revisao";
import type { Course } from "./courseBuilder";
import { cerebroAtual, cerebroVazio, trocarCerebroParaTeste } from "./cerebro";
import { getProgress } from "./learner";

const DIA = 24 * 60 * 60 * 1000;
const AGORA = 1_800_000_000_000;

const aula = (id: string, cartoes: number, status = "pronta") => ({
  id, title: `Aula ${id}`, objective: "", minutes: 20, status,
  content: status === "pronta" ? {
    summary: "", concepts: [{ name: `Conceito de ${id}`, explanation: "x" }], guidedExample: { scenario: "", code: "", walkthrough: "" },
    exercises: [], resources: [],
    reviewCards: Array.from({ length: cartoes }, (_, i) => ({ front: `Pergunta ${id}-${i}`, back: `Resposta ${id}-${i}` })),
  } : undefined,
});
const curso = (id: string, aulas: ReturnType<typeof aula>[], extra: Partial<Course> = {}) =>
  ({ id, title: `Curso ${id}`, topic: id, summary: "", language: "Python", level: "iniciante", createdAt: 1, units: [{ id: "u", title: "U", goal: "", lessons: aulas }], project: { title: "", brief: "", deliverables: [], acceptance: [] }, ...extra }) as unknown as Course;

const cartao = (courseId: string, lessonId: string, i: number): CartaoParaRever =>
  ({ id: idDoCartao(courseId, lessonId, i), frente: "f", verso: "v", courseId, lessonId, curso: courseId, aula: `Aula ${lessonId}`, area: "engenharia", conceitos: [`Conceito de ${lessonId}`] });

beforeEach(() => {
  localStorage.clear();
  trocarCerebroParaTeste(cerebroVazio(AGORA));
});

describe("quais cartões entram no baralho", () => {
  it("só de aula que o aluno já estudou — rever o que nunca viu é adivinhar", () => {
    const cursos = [curso("a", [aula("1", 2), aula("2", 3)])];
    const cartoes = cartoesEstudados(cursos, new Set(["a::1"]));
    expect(cartoes.map((c) => c.id)).toEqual(["a::1::0", "a::1::1"]);
    expect(cartoes[0]).toMatchObject({ frente: "Pergunta 1-0", verso: "Resposta 1-0", aula: "Aula 1", conceitos: ["Conceito de 1"] });
  });

  it("módulo arquivado, aula não escrita e cartão em branco ficam de fora", () => {
    const comBranco = aula("1", 1);
    comBranco.content!.reviewCards.push({ front: "  ", back: "resposta sem pergunta" });
    const cursos = [curso("a", [comBranco, aula("2", 2, "pendente")]), curso("velho", [aula("1", 2)], { arquivado: true } as Partial<Course>)];
    expect(cartoesEstudados(cursos, new Set(["a::1", "a::2", "velho::1"])).map((c) => c.id)).toEqual(["a::1::0"]);
  });
});

describe("os erros do aluno viram cartões", () => {
  const conteudo = {
    summary: "",
    concepts: [
      { name: "Declarar", explanation: "x", check: { question: "O que imprime?", answer: "Nada." } },
      { name: "Retorno", explanation: "x" },
      { name: "Escopo", explanation: "x", check: { question: "Onde vive?", answer: "Dentro da função." } },
    ],
    guidedExample: { scenario: "", code: "print(frete(4))", walkthrough: "", predict: { question: "O que sai?", answer: "18.0" } },
    exercises: [], resources: [], reviewCards: [{ front: "f", back: "b" }],
    quiz: [
      { question: "O que def faz?", options: ["Executa", "Cria a função"], answer: 1, explanation: "Só cria." },
      { question: "Sem return?", options: ["None", "0"], answer: 0, explanation: "" },
    ],
  };
  const doCurso = { id: "c", title: "Python", language: "Python" };
  const daAula = { id: "l", title: "Funções" };

  it("pergunta errada do teste: a frente leva as alternativas, o verso a certa e o porquê", () => {
    const [cartao] = cartoesDeErro(doCurso, daAula, conteudo, { quiz: { 0: 5 } }, "engenharia");
    expect(cartao).toMatchObject({
      id: "c::l::q0", origem: "teste", aula: "Funções", curso: "Python",
      frente: "O que def faz?\n\n- Executa\n- Cria a função",
      verso: "**Cria a função**\n\nSó cria.",
      conceitos: ["Declarar", "Retorno", "Escopo"],
    });
  });

  it("'pare e responda' não sabido mede só o conceito dele; a previsão errada leva o código junto", () => {
    const cartoes = cartoesDeErro(doCurso, daAula, conteudo, { checagens: { 2: 5 }, previsao: 9 }, "engenharia");
    expect(cartoes.map((c) => [c.id, c.origem, c.conceitos])).toEqual([
      ["c::l::k2", "checagem", ["Escopo"]],
      ["c::l::p", "previsao", ["Declarar", "Retorno", "Escopo"]],
    ]);
    expect(cartoes[0]).toMatchObject({ frente: "Onde vive?", verso: "Dentro da função." });
    expect(cartoes[1]!.frente).toBe("```python\nprint(frete(4))\n```\n\nO que sai?");
  });

  it("erro que aponta para o que a aula não tem (aula reescrita, registro antigo) não vira cartão quebrado", () => {
    // Pergunta 7 não existe; o conceito 1 não tem "pare e responda"; índice que não é número.
    expect(cartoesDeErro(doCurso, daAula, conteudo, { quiz: { 7: 1, x: 1 }, checagens: { 1: 1 } }, "engenharia")).toEqual([]);
    expect(cartoesDeErro(doCurso, daAula, { ...conteudo, guidedExample: { scenario: "", code: "", walkthrough: "" } }, { previsao: 1 }, "engenharia")).toEqual([]);
    expect(cartoesDeErro(doCurso, daAula, conteudo, undefined, "engenharia")).toEqual([]);
  });

  it("entram no baralho junto com os da aula — e só quando a prática é informada", () => {
    const cursos = [curso("c", [{ ...aula("l", 1), content: conteudo } as ReturnType<typeof aula>])];
    const estudadas = new Set(["c::l"]);
    expect(cartoesEstudados(cursos, estudadas).map((c) => c.id)).toEqual(["c::l::0"]);
    const comErros = cartoesEstudados(cursos, estudadas, () => ({ erros: { quiz: { 1: 5 } } }));
    expect(comErros.map((c) => c.id)).toEqual(["c::l::q1", "c::l::0"]);
    // Aula que o aluno não estudou não entra nem com erro registrado.
    expect(cartoesEstudados(cursos, new Set(), () => ({ erros: { quiz: { 1: 5 } } }))).toEqual([]);
  });

  it("entre os novos, o erro entra antes do cartão comum: o teto de novos não o deixa para depois", () => {
    const comuns = Array.from({ length: NOVOS_POR_SESSAO + 4 }, (_, i) => ({ ...cartao("a", "1", i), origem: "aula" as const }));
    const erro = { ...cartao("b", "9", 0), id: "b::9::q0", origem: "teste" as const };
    const sessao = montarSessao([...comuns, erro], {}, AGORA);
    expect(sessao).toHaveLength(NOVOS_POR_SESSAO);
    expect(sessao.map((c) => c.id)).toContain("b::9::q0");
  });

  it("no fechamento, o cartão de um conceito só mexe naquele conceito", () => {
    const daAulaToda = { ...cartao("a", "1", 0), conceitos: ["Declarar", "Escopo"] };
    const soEscopo = { ...cartao("a", "1", 1), id: "a::1::k1", conceitos: ["Escopo"], origem: "checagem" as const };
    fecharSessaoDeRevisao([{ cartao: daAulaToda, nota: "facil" }, { cartao: soEscopo, nota: "errei" }]);
    const dominio = (nome: string) => cerebroAtual().conceitos.find((k) => k.nome === nome)!.dominio;
    expect(dominio("Declarar")).toBe(95);
    // 95 da aula toda, depois 0 no cartão dele: 95 × 0,6.
    expect(dominio("Escopo")).toBe(57);
  });
});

describe("a nota decide quando o cartão volta", () => {
  it("cartão novo lembrado volta amanhã; a cada acerto o intervalo cresce", () => {
    let estado = avaliarCartao(undefined, "lembrei", AGORA);
    expect(estado).toMatchObject({ caixa: 1, vence: AGORA + DIA, vistas: 1, erros: 0 });
    estado = avaliarCartao(estado, "lembrei", AGORA);
    expect(estado.vence).toBe(AGORA + 3 * DIA);
    estado = avaliarCartao(estado, "lembrei", AGORA);
    expect(estado.vence).toBe(AGORA + 7 * DIA);
  });

  it("errou: volta para a primeira caixa, por mais longe que estivesse", () => {
    const firme = { caixa: 5, vence: AGORA, vistas: 6, erros: 0, em: 0 };
    expect(avaliarCartao(firme, "errei", AGORA)).toMatchObject({ caixa: 1, vence: AGORA + DIA, erros: 1, vistas: 7 });
  });

  it("difícil não sobe de caixa; fácil sobe duas; e a última caixa é o teto", () => {
    const naTres = { caixa: 3, vence: AGORA, vistas: 3, erros: 0, em: 0 };
    expect(avaliarCartao(naTres, "dificil", AGORA).caixa).toBe(3);
    expect(avaliarCartao(naTres, "facil", AGORA).caixa).toBe(5);
    const noTopo = { ...naTres, caixa: INTERVALOS_EM_DIAS.length - 1 };
    expect(avaliarCartao(noTopo, "facil", AGORA).caixa).toBe(INTERVALOS_EM_DIAS.length - 1);
    // Cartão novo marcado "difícil" não fica na caixa 0, que venceria na hora para sempre.
    expect(avaliarCartao(undefined, "dificil", AGORA)).toMatchObject({ caixa: 1, vence: AGORA + DIA });
  });
});

describe("montar a sessão", () => {
  it("vencido vem antes de novo, o mais atrasado na frente, e o que ainda não venceu fica de fora", () => {
    const cartoes = [cartao("a", "1", 0), cartao("a", "2", 0), cartao("a", "3", 0), cartao("a", "4", 0)];
    const baralho: Baralho = {
      "a::1::0": { caixa: 2, vence: AGORA - DIA, vistas: 2, erros: 0, em: 0 },
      "a::2::0": { caixa: 2, vence: AGORA - 5 * DIA, vistas: 2, erros: 0, em: 0 },
      "a::3::0": { caixa: 3, vence: AGORA + 2 * DIA, vistas: 3, erros: 0, em: 0 },
    };
    expect(montarSessao(cartoes, baralho, AGORA).map((c) => c.id)).toEqual(["a::2::0", "a::1::0", "a::4::0"]);
  });

  it("intercala as aulas: dois cartões seguidos da mesma aula se respondem um ao outro", () => {
    const cartoes = [cartao("a", "1", 0), cartao("a", "1", 1), cartao("a", "1", 2), cartao("b", "9", 0), cartao("b", "9", 1)];
    expect(montarSessao(cartoes, {}, AGORA).map((c) => c.lessonId)).toEqual(["1", "9", "1", "9", "1"]);
  });

  it("aula recém-estudada não afoga a sessão: há teto de novos e teto total", () => {
    const novos = Array.from({ length: 30 }, (_, i) => cartao("a", "1", i));
    expect(montarSessao(novos, {}, AGORA)).toHaveLength(NOVOS_POR_SESSAO);
    const vencidos = Array.from({ length: 40 }, (_, i) => cartao("a", `${i}`, 0));
    const baralho: Baralho = Object.fromEntries(vencidos.map((c) => [c.id, { caixa: 1, vence: AGORA - 1, vistas: 1, erros: 0, em: 0 }]));
    expect(montarSessao(vencidos, baralho, AGORA)).toHaveLength(CARTOES_POR_SESSAO);
  });
});

describe("resumo da revisão", () => {
  it("conta vencidos, novos e firmes, e diz quando vence o próximo se nada vence agora", () => {
    const cartoes = [cartao("a", "1", 0), cartao("a", "1", 1), cartao("a", "1", 2)];
    const baralho: Baralho = {
      "a::1::0": { caixa: 4, vence: AGORA + 10 * DIA, vistas: 4, erros: 0, em: 0 },
      "a::1::1": { caixa: 1, vence: AGORA + 2 * DIA, vistas: 1, erros: 1, em: 0 },
      // Estado de cartão que não existe mais (a aula foi reescrita) não entra na conta.
      "a::1::9": { caixa: 1, vence: AGORA - DIA, vistas: 1, erros: 0, em: 0 },
    };
    const resumo = resumoDaRevisao(cartoes, baralho, AGORA);
    expect(resumo).toMatchObject({ vencidos: 0, novos: 1, acompanhados: 2, firmes: 1, paraHoje: 1, proximoEm: AGORA + 2 * DIA });
  });

  it("'quando volta' fala como gente", () => {
    expect(quandoVolta(AGORA - DIA, AGORA)).toBe("hoje");
    expect(quandoVolta(AGORA + DIA, AGORA)).toBe("amanhã");
    expect(quandoVolta(AGORA + 7 * DIA, AGORA)).toBe("em 7 dias");
    expect(quandoVolta(AGORA + 35 * DIA, AGORA)).toBe("em 1 mês");
    expect(quandoVolta(AGORA + 90 * DIA, AGORA)).toBe("em 3 meses");
  });
});

describe("guardar no navegador", () => {
  it("a resposta fica salva e a próxima parte dela", () => {
    responderCartao("a::1::0", "lembrei", AGORA);
    const depois = responderCartao("a::1::0", "lembrei", AGORA + DIA);
    expect(depois.caixa).toBe(2);
    expect(lerBaralho()["a::1::0"]).toEqual(depois);
  });

  it("estado estragado é ignorado em vez de sumir com o cartão para sempre", () => {
    localStorage.setItem(REVISAO_KEY, JSON.stringify({
      bom: { caixa: 2, vence: 10, vistas: 1, erros: 0, em: 1 },
      semData: { caixa: 2 },
      caixaAbsurda: { caixa: 99, vence: 10 },
      texto: "oi",
    }));
    const baralho = lerBaralho();
    expect(Object.keys(baralho).sort()).toEqual(["bom", "caixaAbsurda"]);
    expect(baralho.caixaAbsurda!.caixa).toBe(INTERVALOS_EM_DIAS.length - 1);
    localStorage.setItem(REVISAO_KEY, "{quebrado");
    expect(lerBaralho()).toEqual({});
  });
});

describe("fechar a sessão", () => {
  it("o resultado vai por aula — é a aula que tem conceitos no Cérebro", () => {
    const porAula = resultadoPorAula([
      { cartao: cartao("a", "1", 0), nota: "lembrei" },
      { cartao: cartao("a", "1", 1), nota: "errei" },
      { cartao: cartao("b", "9", 0), nota: "facil" },
    ]);
    expect(porAula).toEqual([
      { area: "engenharia", aula: "Aula 1", conceitos: ["Conceito de 1"], nota: 40, lembrados: 1, total: 2 },
      { area: "engenharia", aula: "Aula 9", conceitos: ["Conceito de 9"], nota: 95, lembrados: 1, total: 1 },
    ]);
  });

  it("ensina o Cérebro, dá um ponto por cartão e conta o estudo do dia", () => {
    const fechamento = fecharSessaoDeRevisao([
      { cartao: cartao("a", "1", 0), nota: "errei" },
      { cartao: cartao("a", "1", 1), nota: "errei" },
    ]);
    expect(fechamento).toEqual({ respondidos: 2, lembrados: 0, errados: 2 });
    const conceito = cerebroAtual().conceitos.find((k) => k.nome === "Conceito de 1")!;
    expect(conceito.dominio).toBe(0);
    expect(cerebroAtual().eventos.at(-1)).toMatchObject({ tipo: "revisao", detalhe: "Cartões de revisão: lembrou 0 de 2" });
    expect(getProgress()).toMatchObject({ xp: 2, streak: 1 });
  });

  it("sessão encerrada sem responder nada não mexe em nada", () => {
    expect(fecharSessaoDeRevisao([])).toEqual({ respondidos: 0, lembrados: 0, errados: 0 });
    expect(cerebroAtual().eventos).toHaveLength(0);
    expect(getProgress().xp).toBe(0);
  });
});
