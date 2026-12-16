// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const completeWithLia = vi.fn();
vi.mock("./liaRuntime", () => ({
  completeWithLia: (...args: unknown[]) => completeWithLia(...args),
  streamWithLia: (...args: unknown[]) => completeWithLia(...args),
}));

import { chaveDaPratica, corrigirExercicio, responderQuiz } from "./pratica";
import { aplicarConsolidacao, cerebroAtual, cerebroVazio, trocarCerebroParaTeste } from "./cerebro";
import { learnerContext } from "./learner";

/**
 * O cérebro só serve se aprender com o que o aluno FAZ e se a LIA usar o que
 * ele aprendeu. Estes testes atravessam as duas pontas.
 */
const chave = chaveDaPratica("c1", "a1");
const conceitos = ["Caso base", "Pilha de chamadas"];

beforeEach(() => {
  localStorage.clear();
  completeWithLia.mockReset();
  trocarCerebroParaTeste(cerebroVazio(Date.now()));
});

describe("o cérebro aprende com a prática", () => {
  it("o erro no teste vira evento com a pergunta e a resposta marcada", () => {
    responderQuiz(chave, 0, 2, false, { total: 3, aula: "Recursão", area: "engenharia", conceitos, pergunta: "O que para a recursão?", respostaDada: "Um laço" });
    const evento = cerebroAtual().eventos.at(-1)!;
    expect(evento).toMatchObject({ tipo: "quiz", area: "engenharia", aula: "Recursão" });
    expect(evento.detalhe).toContain('"O que para a recursão?" — marcou "Um laço"');
  });

  it("acerto solto não vira evento; fechar o teste mede os conceitos da aula", () => {
    responderQuiz(chave, 0, 0, true, { total: 2, aula: "Recursão", area: "engenharia", conceitos, pergunta: "a" });
    expect(cerebroAtual().eventos).toHaveLength(0);
    responderQuiz(chave, 1, 0, false, { total: 2, aula: "Recursão", area: "engenharia", conceitos, pergunta: "b", respostaDada: "x" });
    const k = cerebroAtual().conceitos.find((c) => c.nome === "Caso base")!;
    expect(k.dominio).toBe(50);
    expect(k.ligacoes).toContain("pilha-de-chamadas");
  });

  it("a correção mede o conceito e guarda os ajustes para a LIA reler depois", async () => {
    completeWithLia.mockResolvedValueOnce({ text: JSON.stringify({ nota: 40, acertos: [], ajustes: ["não tem caso base"], proximoPasso: "x" }), model: "m" });
    await corrigirExercicio({
      chave, indice: 0, exercicio: { prompt: "Fatorial recursivo", hint: "", expected: "", kind: "codigo" },
      resposta: "def f(n): return n * f(n - 1)", linguagem: "Python", area: "engenharia", aula: "Recursão", conceitos,
    });
    const c = cerebroAtual();
    expect(c.conceitos.find((k) => k.nome === "Caso base")!.dominio).toBe(40);
    expect(c.eventos.at(-1)!.detalhe).toContain("Ajustes: não tem caso base");
  });
});

describe("a LIA usa o que o cérebro aprendeu", () => {
  it("a lembrança da área chega no contexto do aluno", () => {
    trocarCerebroParaTeste(aplicarConsolidacao(cerebroVazio(Date.now()), [{ acao: "criar", tipo: "erro", texto: "Esquece o caso base", area: "engenharia" }], ""));
    expect(learnerContext({ area: "engenharia" })).toContain("erro que se repete: Esquece o caso base");
    expect(learnerContext({ area: "uefn" })).not.toContain("caso base");
  });

  it("a correção recebe a memória do aluno", async () => {
    trocarCerebroParaTeste(aplicarConsolidacao(cerebroVazio(Date.now()), [{ acao: "criar", tipo: "erro", texto: "Esquece o caso base", area: "engenharia" }], ""));
    completeWithLia.mockResolvedValueOnce({ text: JSON.stringify({ nota: 90, acertos: [], ajustes: [], proximoPasso: "" }), model: "m" });
    await corrigirExercicio({
      chave, indice: 1, exercicio: { prompt: "Fatorial", hint: "", expected: "" },
      resposta: "def f(n): return 1 if n == 0 else n * f(n - 1)", linguagem: "Python", area: "engenharia", aula: "Recursão",
    });
    expect(completeWithLia.mock.calls[0]![0].messages[1].content).toContain("Esquece o caso base");
  });
});
