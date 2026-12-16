// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const completeWithLia = vi.fn();
vi.mock("./liaRuntime", () => ({
  completeWithLia: (...args: unknown[]) => completeWithLia(...args),
  streamWithLia: (...args: unknown[]) => completeWithLia(...args),
}));

import {
  assinarPratica,
  aulasEstudadas,
  chaveDaPratica,
  corrigirExercicio,
  dependeDaOrdem,
  dominioDaAula,
  errosDaPratica,
  exerciciosParaDominar,
  guardarRascunho,
  lerPratica,
  normalizarCorrecao,
  ordemDasAlternativas,
  refazerQuiz,
  registrarChecagem,
  registrarPrevisao,
  respostaVazia,
  responderQuiz,
  resumoDaPratica,
} from "./pratica";
import { completeItem, getMastery, getProgress, masteryKey } from "./learner";
import { cerebroAtual, cerebroVazio, trocarCerebroParaTeste } from "./cerebro";
import type { Course } from "./courseBuilder";

const chave = chaveDaPratica("curso-1", "aula-1");
const exercicio = { kind: "codigo" as const, prompt: "Complete fatorial(n)", starterCode: "def fatorial(n):\n    # TODO", hint: "caso base", expected: "fatorial(5) == 120 e fatorial(0) == 1" };
const conteudo = {
  quiz: [
    { question: "a?", options: ["1", "2"], answer: 0, explanation: "" },
    { question: "b?", options: ["1", "2"], answer: 1, explanation: "" },
  ],
  exercises: [exercicio, { kind: "aberto" as const, prompt: "Explique a pilha", hint: "", expected: "" }],
};
const correcao = (nota: number) => ({ text: JSON.stringify({ nota, acertos: ["caso base certo"], ajustes: ["falta tratar negativo"], proximoPasso: "teste com -1" }), model: "m" });

beforeEach(() => {
  window.localStorage.clear();
  completeWithLia.mockReset();
});

describe("quiz", () => {
  it("a primeira resposta é a que vale — trocar depois de ver a correção seria acertar de graça", () => {
    responderQuiz(chave, 0, 1, false, { total: 2, aula: "Recursão" });
    responderQuiz(chave, 0, 0, true, { total: 2, aula: "Recursão" });
    expect(lerPratica(chave).quiz[0]).toMatchObject({ escolhida: 1, certa: false });
  });

  it("refazer o teste limpa as respostas", () => {
    responderQuiz(chave, 0, 1, false, { total: 2, aula: "Recursão" });
    refazerQuiz(chave);
    expect(lerPratica(chave).quiz).toEqual({});
  });

  it("fechar o quiz bem conta como evidência de domínio", () => {
    responderQuiz(chave, 0, 0, true, { total: 2, aula: "Recursão" });
    expect(getMastery(masteryKey("Recursão"))).toBe(0);
    responderQuiz(chave, 1, 1, true, { total: 2, aula: "Recursão" });
    expect(getMastery(masteryKey("Recursão"))).toBeGreaterThan(0);
  });
});

describe("o que o aluno errou fica registrado para virar cartão", () => {
  it("pergunta errada no teste continua marcada mesmo depois de refazer e acertar", () => {
    responderQuiz(chave, 0, 1, false, { total: 2, aula: "Recursão" });
    responderQuiz(chave, 1, 1, true, { total: 2, aula: "Recursão" });
    expect(Object.keys(lerPratica(chave).erros!.quiz!)).toEqual(["0"]);
    refazerQuiz(chave);
    responderQuiz(chave, 0, 0, true, { total: 2, aula: "Recursão" });
    // Acertar segundos depois de ver a resposta não é ter aprendido: o cartão fica.
    expect(Object.keys(lerPratica(chave).erros!.quiz!)).toEqual(["0"]);
    expect(lerPratica(chave).quiz[0]).toMatchObject({ certa: true });
  });

  it("'pare e responda' não sabido e previsão errada entram; 'sabia' não cria erro nem apaga o que já existia", () => {
    const contexto = { aula: "Recursão", area: "engenharia" as const, conceito: "Caso base", pergunta: "?" };
    registrarChecagem(chave, 0, 2, contexto);
    registrarPrevisao(chave, 2);
    expect(lerPratica(chave).erros).toBeUndefined();
    registrarChecagem(chave, 1, 1, contexto);
    registrarPrevisao(chave, 0);
    registrarChecagem(chave, 1, 2, contexto);
    const { erros } = lerPratica(chave);
    expect(Object.keys(erros!.checagens!)).toEqual(["1"]);
    expect(typeof erros!.previsao).toBe("number");
  });

  it("prática de antes do registro existir: o que está errado nas respostas também conta", () => {
    const antiga = {
      quiz: { 0: { escolhida: 0, certa: true, em: 10 }, 3: { escolhida: 1, certa: false, em: 20 } },
      checagens: { 0: { nivel: 2 as const, em: 30 }, 2: { nivel: 1 as const, em: 40 } },
      previsao: { nivel: 0 as const, em: 50 },
    };
    expect(errosDaPratica(antiga)).toEqual({ quiz: { 3: 20 }, checagens: { 2: 40 }, previsao: 50 });
    // O registro permanente soma com as respostas de agora, sem perder nenhum dos dois.
    expect(errosDaPratica({ ...antiga, erros: { quiz: { 1: 5 } } })!.quiz).toEqual({ 1: 5, 3: 20 });
    expect(errosDaPratica({ quiz: { 0: { escolhida: 0, certa: true, em: 1 } } })).toBeUndefined();
  });

  it("refazer o teste de uma prática antiga fixa os erros antes de limpar as respostas", () => {
    // Prática gravada por uma versão sem o registro: só as respostas.
    window.localStorage.setItem("astraschool.pratica", JSON.stringify({ [chave]: {
      quiz: { 0: { escolhida: 0, certa: true, em: 1 }, 1: { escolhida: 0, certa: false, em: 2 } },
      exercicios: {},
      checagens: { 4: { nivel: 0, em: 3 } },
    } }));
    const depois = refazerQuiz(chave);
    expect(depois.quiz).toEqual({});
    expect(depois.erros).toEqual({ quiz: { 1: 2 }, checagens: { 4: 3 } });
    // "Tentar de novo" e marcar "sabia" troca a checagem, mas o cartão dela fica.
    registrarChecagem(chave, 4, 2, { aula: "Recursão", conceito: "x", pergunta: "?" });
    expect(lerPratica(chave).erros!.checagens).toEqual({ 4: 3 });
  });

  it("registro de erro torto no armazenamento é descartado sem levar a prática junto", () => {
    window.localStorage.setItem("astraschool.pratica", JSON.stringify({ [chave]: { quiz: {}, exercicios: {}, erros: { quiz: { 0: "ontem", 2: 5 }, checagens: "x", previsao: null }, rodadaDoQuiz: "3" } }));
    expect(lerPratica(chave)).toEqual({ quiz: {}, exercicios: {}, erros: { quiz: { 2: 5 } } });
  });
});

describe("refazer o teste embaralha as alternativas", () => {
  const pergunta = { options: ["um", "dois", "três", "quatro"], answer: 1 };

  it("na primeira rodada, a ordem em que a aula foi escrita", () => {
    expect(ordemDasAlternativas(pergunta, "c::a::0", 0)).toEqual([0, 1, 2, 3]);
  });

  it("refazendo, a certa nunca fica onde estava na rodada anterior — decorar a letra não passa", () => {
    for (let semente = 0; semente < 40; semente++) {
      let anterior = ordemDasAlternativas(pergunta, `s${semente}`, 0);
      for (let rodada = 1; rodada <= 8; rodada++) {
        const ordem = ordemDasAlternativas(pergunta, `s${semente}`, rodada);
        // Continua sendo as mesmas quatro alternativas, cada uma uma vez.
        expect([...ordem].sort()).toEqual([0, 1, 2, 3]);
        expect(ordem.indexOf(pergunta.answer)).not.toBe(anterior.indexOf(pergunta.answer));
        anterior = ordem;
      }
    }
  });

  it("a mesma rodada dá sempre a mesma ordem: recarregar a página não troca as letras no meio do teste", () => {
    expect(ordemDasAlternativas(pergunta, "c::a::2", 3)).toEqual(ordemDasAlternativas(pergunta, "c::a::2", 3));
  });

  it("verdadeiro ou falso também troca de lado", () => {
    const vf = { options: ["Verdadeiro", "Falso"], answer: 0 };
    expect(ordemDasAlternativas(vf, "x", 1)).toEqual([1, 0]);
    expect(ordemDasAlternativas(vf, "x", 2)).toEqual([0, 1]);
  });

  it("alternativa que cita as outras trava a ordem — embaralhar deixaria a pergunta sem resposta", () => {
    for (const ultima of ["Todas as anteriores", "Nenhuma das alternativas", "A e C", "As alternativas acima estão certas", "Ambas estão corretas", "a letra b", "Só a alternativa B"]) {
      expect(dependeDaOrdem(ultima), ultima).toBe(true);
      expect(ordemDasAlternativas({ options: ["um", "dois", "três", ultima], answer: 3 }, "s", 4)).toEqual([0, 1, 2, 3]);
    }
    // Frases comuns de alternativa não podem travar o embaralhamento à toa.
    for (const comum of ["Soma a e b e devolve o total", "Valores acima de 200 pagam frete", "A função devolve None", "Cria a função e associa ao nome", "Todas as chamadas criam um frame", "A opção a seguir cria um frame", "Devolve as respostas a quem chamou"]) {
      expect(dependeDaOrdem(comum), comum).toBe(false);
    }
  });

  it("refazer conta a rodada e a aula segue como estudada com o teste em branco", () => {
    responderQuiz(chave, 0, 0, true, { total: 2, aula: "Recursão" });
    expect(refazerQuiz(chave).rodadaDoQuiz).toBe(1);
    expect(refazerQuiz(chave).rodadaDoQuiz).toBe(2);
    expect(dominioDaAula(lerPratica(chave), { ...conteudo, concepts: [] }, false).estado).toBe("lida");
  });
});

describe("respostaVazia", () => {
  it("branco ou esqueleto intacto não vão para a LIA", () => {
    expect(respostaVazia("   ", exercicio)).toBe(true);
    expect(respostaVazia("def fatorial(n):\n    # TODO\n", exercicio)).toBe(true);
    expect(respostaVazia("def fatorial(n):\n    return 1 if n == 0 else n * fatorial(n - 1)", exercicio)).toBe(false);
  });
});

describe("normalizarCorrecao", () => {
  it("o veredito segue a nota, não o que o modelo disse", () => {
    expect(normalizarCorrecao({ nota: 30, veredito: "certo", acertos: [], ajustes: [], proximoPasso: "" })?.veredito).toBe("refazer");
    expect(normalizarCorrecao({ nota: 85 })?.veredito).toBe("certo");
    expect(normalizarCorrecao({ nota: 60 })?.veredito).toBe("quase");
  });

  it("nota fora da escala é trazida para 0–100; sem nota, não há correção", () => {
    expect(normalizarCorrecao({ nota: 140 })?.nota).toBe(100);
    expect(normalizarCorrecao({ nota: -5 })?.nota).toBe(0);
    expect(normalizarCorrecao({ acertos: ["x"] })).toBeNull();
    expect(normalizarCorrecao("texto")).toBeNull();
  });
});

describe("corrigirExercicio", () => {
  const entrada = { chave, indice: 0, exercicio, resposta: "def fatorial(n):\n    return 1", linguagem: "Python", area: "engenharia" as const, aula: "Recursão" };

  it("não gasta a LIA com resposta vazia", async () => {
    await expect(corrigirExercicio({ ...entrada, resposta: exercicio.starterCode })).rejects.toThrow(/escreva/i);
    expect(completeWithLia).not.toHaveBeenCalled();
  });

  it("manda o critério, a resposta e a saída, e pede JSON", async () => {
    completeWithLia.mockResolvedValueOnce(correcao(60));
    await corrigirExercicio({ ...entrada, saida: "1" });
    const pedido = completeWithLia.mock.calls[0]![0];
    expect(pedido.responseFormat?.type).toBe("json_schema");
    expect(pedido.messages[1].content).toContain("fatorial(5) == 120");
    expect(pedido.messages[1].content).toContain("return 1");
    expect(pedido.messages[1].content).toContain("Saída quando o aluno executou");
  });

  it("guarda a correção e a melhor nota", async () => {
    completeWithLia.mockResolvedValueOnce(correcao(90)).mockResolvedValueOnce(correcao(40));
    await corrigirExercicio(entrada);
    await corrigirExercicio(entrada);
    const tentativa = lerPratica(chave).exercicios[0]!;
    expect(tentativa.correcao?.nota).toBe(40);
    expect(tentativa.melhorNota).toBe(90);
  });

  it("reenviar a mesma resposta não rende XP; só a melhora rende", async () => {
    completeWithLia.mockResolvedValue(correcao(80));
    await corrigirExercicio(entrada);
    const depoisDaPrimeira = getProgress().xp;
    await corrigirExercicio(entrada);
    expect(getProgress().xp).toBe(depoisDaPrimeira);
  });

  it("correção ilegível vira mensagem que o aluno entende", async () => {
    completeWithLia.mockResolvedValueOnce({ text: "não sei", model: "m" });
    await expect(corrigirExercicio(entrada)).rejects.toThrow(/não conseguiu corrigir/);
  });
});

describe("guardarRascunho", () => {
  it("guarda o que foi escrito sem apagar a correção anterior", async () => {
    completeWithLia.mockResolvedValueOnce(correcao(70));
    await corrigirExercicio({ chave, indice: 0, exercicio, resposta: "v1", linguagem: "Python", area: "engenharia", aula: "Recursão" });
    guardarRascunho(chave, 0, "v2", "saída");
    const t = lerPratica(chave).exercicios[0]!;
    expect(t.resposta).toBe("v2");
    expect(t.correcao?.nota).toBe(70);
  });
});

describe("resumoDaPratica", () => {
  it("nada feito: sem nota", () => {
    expect(resumoDaPratica(lerPratica(chave), conteudo)).toMatchObject({ quizRespondidas: 0, exerciciosResolvidos: 0, nota: null, completa: false });
  });

  it("junta o quiz fechado e as notas dos exercícios", async () => {
    responderQuiz(chave, 0, 0, true, { total: 2, aula: "Recursão" });
    responderQuiz(chave, 1, 0, false, { total: 2, aula: "Recursão" });
    completeWithLia.mockResolvedValueOnce(correcao(90));
    await corrigirExercicio({ chave, indice: 0, exercicio, resposta: "x", linguagem: "Python", area: "engenharia", aula: "Recursão" });
    const resumo = resumoDaPratica(lerPratica(chave), conteudo);
    expect(resumo).toMatchObject({ quizCertas: 1, exerciciosResolvidos: 1, nota: 70, completa: false });
  });

  it("aula antiga sem quiz não fica 'incompleta' para sempre por causa dele", async () => {
    completeWithLia.mockResolvedValue(correcao(85));
    for (const [i, ex] of conteudo.exercises.entries()) {
      await corrigirExercicio({ chave, indice: i, exercicio: ex, resposta: "resposta", linguagem: "Python", area: "engenharia", aula: "Recursão" });
    }
    expect(resumoDaPratica(lerPratica(chave), { exercises: conteudo.exercises }).completa).toBe(true);
  });
});

describe("pare e responda", () => {
  const contexto = { aula: "Recursão", area: "engenharia" as const, conceito: "Caso base", pergunta: "O que acontece sem caso base?" };

  it("o que o aluno NÃO soube vai para o Cérebro, no conceito certo; 'sabia' por conta própria não sobe domínio", () => {
    trocarCerebroParaTeste(cerebroVazio(Date.now()));
    registrarChecagem(chave, 0, 2, contexto);
    expect(cerebroAtual().conceitos).toHaveLength(0);
    registrarChecagem(chave, 1, 0, { ...contexto, conceito: "Pilha de chamadas", pergunta: "Onde ficam as chamadas?" });
    const conceito = cerebroAtual().conceitos.find((k) => k.nome === "Pilha de chamadas")!;
    expect(conceito.dominio).toBe(15);
    expect(cerebroAtual().eventos.at(-1)!.detalhe).toContain("Pare e responda (não sabia)");
    expect(lerPratica(chave).checagens).toMatchObject({ 0: { nivel: 2 }, 1: { nivel: 0 } });
  });

  it("refazer troca a resposta, mas o ponto pela tentativa é um só", () => {
    registrarChecagem(chave, 0, 0, contexto);
    registrarChecagem(chave, 0, 2, contexto);
    expect(lerPratica(chave).checagens![0]!.nivel).toBe(2);
    expect(getProgress().xp).toBe(1);
  });

  it("a previsão do exemplo fica guardada na aula", () => {
    registrarPrevisao(chave, 1);
    expect(lerPratica(chave).previsao).toMatchObject({ nivel: 1 });
  });

  it("quem assina a prática fica sabendo de cada mudança", () => {
    const ouvinte = vi.fn();
    const sair = assinarPratica(ouvinte);
    registrarPrevisao(chave, 2);
    responderQuiz(chave, 0, 0, true, { total: 2, aula: "Recursão" });
    expect(ouvinte).toHaveBeenCalledTimes(2);
    sair();
    refazerQuiz(chave);
    expect(ouvinte).toHaveBeenCalledTimes(2);
  });
});

describe("domínio da aula", () => {
  const aula = {
    concepts: [{ name: "A", explanation: "", check: { question: "?", answer: "!" } }, { name: "B", explanation: "", check: { question: "?", answer: "!" } }],
    quiz: Array.from({ length: 5 }, (_, i) => ({ question: `p${i}`, options: ["a", "b"], answer: 0, explanation: "" })),
    exercises: Array.from({ length: 4 }, (_, i) => ({ prompt: `e${i}`, hint: "", expected: "" })),
  };
  const quiz = (certas: number, respondidas = 5) =>
    Object.fromEntries(Array.from({ length: respondidas }, (_, i) => [i, { escolhida: 0, certa: i < certas, em: 1 }]));
  const exercicios = (...notas: number[]) => Object.fromEntries(notas.map((n, i) => [i, { resposta: "x", melhorNota: n, em: 1 }]));

  it("nada feito: aula nova; só marcada como concluída: lida — e diz o que falta", () => {
    expect(dominioDaAula({ quiz: {}, exercicios: {} }, aula, false)).toMatchObject({ estado: "nova", porcento: 0 });
    const lida = dominioDaAula({ quiz: {}, exercicios: {} }, aula, true);
    expect(lida.estado).toBe("lida");
    expect(lida.faltas).toEqual([
      "Responder o teste (0 de 5 respondidas).",
      "Resolver mais 2 exercícios com nota 70 ou mais (0 de 2).",
    ]);
  });

  it("dominar pede 80% do teste E metade dos exercícios com 70+ — clicar em concluir não basta", () => {
    expect(dominioDaAula({ quiz: quiz(5), exercicios: exercicios(90) }, aula, true).estado).toBe("praticando");
    expect(dominioDaAula({ quiz: quiz(3), exercicios: exercicios(90, 80) }, aula, true).estado).toBe("praticando");
    expect(dominioDaAula({ quiz: quiz(4), exercicios: exercicios(90, 70) }, aula, false)).toEqual({ estado: "dominada", porcento: 100, faltas: [] });
  });

  it("teste fechado abaixo da nota manda refazer, com a conta na frase", () => {
    const d = dominioDaAula({ quiz: quiz(3), exercicios: exercicios(90, 80) }, aula, true);
    expect(d.faltas).toEqual(["Acertar 4 de 5 no teste — você fez 3. Releia o que errou e refaça."]);
  });

  it("exercício com nota baixa não conta, e a frase diz quanto falta", () => {
    const d = dominioDaAula({ quiz: quiz(5), exercicios: exercicios(90, 65) }, aula, true);
    expect(d.faltas).toEqual(["Resolver mais 1 exercício com nota 70 ou mais (1 de 2)."]);
    // Quase lá não é 100: o número só fecha quando o estado fecha.
    expect(d.porcento).toBeLessThan(100);
    expect(d.porcento).toBeGreaterThan(50);
  });

  it("metade dos exercícios, arredondada para cima, e nunca zero", () => {
    expect([0, 1, 2, 3, 4, 5].map(exerciciosParaDominar)).toEqual([0, 1, 1, 2, 2, 3]);
  });

  it("aula antiga, sem teste nem exercício, é dominada quando concluída — não há prova a pedir", () => {
    const antiga = { concepts: [{ name: "A", explanation: "" }], exercises: [] };
    expect(dominioDaAula({ quiz: {}, exercicios: {} }, antiga, false)).toMatchObject({ estado: "nova", faltas: ["Ler a aula e marcar como concluída."] });
    expect(dominioDaAula({ quiz: {}, exercicios: {} }, antiga, true).estado).toBe("dominada");
  });

  it("resposta de pergunta que a aula não tem mais (aula reescrita) não conta", () => {
    const curta = { ...aula, quiz: aula.quiz.slice(0, 2) };
    // Cinco respostas guardadas, três de perguntas que sumiram: o teste de 2 está fechado com 2 certas.
    expect(dominioDaAula({ quiz: quiz(2), exercicios: exercicios(90, 90) }, curta, false).estado).toBe("dominada");
  });
});

describe("aulas estudadas", () => {
  it("concluir ou responder qualquer coisa conta; aula intocada não", () => {
    const curso = {
      id: "c", title: "C", topic: "c", summary: "", language: "Python", level: "iniciante", createdAt: 1,
      units: [{ id: "u", title: "U", goal: "", lessons: [
        { id: "l1", title: "Concluída", objective: "", minutes: 10, status: "pronta" },
        { id: "l2", title: "Com checagem", objective: "", minutes: 10, status: "pronta" },
        { id: "l3", title: "Intocada", objective: "", minutes: 10, status: "pronta" },
        { id: "l4", title: "Só rascunho", objective: "", minutes: 10, status: "pronta" },
      ] }],
      project: { title: "", brief: "", deliverables: [], acceptance: [] },
    } as unknown as Course;
    completeItem(masteryKey("Concluída"));
    registrarChecagem(chaveDaPratica("c", "l2"), 0, 2, { aula: "Com checagem", conceito: "x", pergunta: "?" });
    // Rascunho sem correção não é estudo: o esqueleto do exercício é gravado só de sair do campo.
    guardarRascunho(chaveDaPratica("c", "l4"), 0, "def f(): pass");
    expect(Array.from(aulasEstudadas([curso])).sort()).toEqual(["c::l1", "c::l2"]);
  });
});
