import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { completeWithLia } = vi.hoisted(() => ({ completeWithLia: vi.fn() }));
vi.mock("../lib/liaRuntime", () => ({ completeWithLia, streamWithLia: completeWithLia }));

import { LessonReader } from "./LessonReader";
import type { GeneratedLessonPayload } from "../lib/generatedLesson";

const aula: GeneratedLessonPayload = {
  summary: "Nesta aula você aprende funções com valor padrão.",
  concepts: [{ name: "Parâmetro padrão", explanation: "Entra em ação quando o argumento é `undefined`." }],
  guidedExample: { scenario: "Uma saudação que funciona sem nome.", code: "function ola(n = 'visitante') {}", walkthrough: "A linha 1 define o padrão." },
  exercises: [{ prompt: "Crie `somar(a, b)` com padrão 0.", hint: "Use `function somar(a = 0, b = 0)`.", expected: "somar() devolve 0" }],
  reviewCards: [{ front: "O que ativa o valor padrão?", back: "Passar undefined." }],
  resources: [{ title: "MDN — funções", url: "https://developer.mozilla.org/pt-BR/docs/Web/JavaScript", reason: "referência oficial" }],
  deepDive: "O motor cria o valor padrão **a cada chamada**, não uma vez só.",
  commonMistakes: [{ mistake: "Usar `null` esperando o padrão", why: "`null` é um valor válido.", fix: "Passe `undefined` ou omita." }],
  realWorld: "O React usa isso em quase todo componente.",
  glossary: [{ term: "Arity", meaning: "Quantidade de parâmetros de uma função." }],
  checklist: ["Escrever uma função com dois parâmetros padrão", "Explicar por que null não ativa o padrão"],
};

const abrir = async (nome: RegExp) => {
  const user = userEvent.setup();
  await user.click(screen.getByRole("tab", { name: nome }));
  return user;
};

describe("LessonReader", () => {
  it("abre na aba de aprender, com resumo, conceitos e exemplo", () => {
    render(<LessonReader content={aula} lessonTitle="Funções" language="JavaScript" />);
    expect(screen.getByText(/aprende funções com valor padrão/i)).toBeTruthy();
    expect(screen.getByText("Parâmetro padrão")).toBeTruthy();
    expect(screen.getByText(/Uma saudação que funciona sem nome/i)).toBeTruthy();
  });

  it("separa o conteúdo em abas em vez de empilhar tudo", () => {
    render(<LessonReader content={aula} lessonTitle="Funções" language="JavaScript" />);
    expect(screen.getAllByRole("tab").map((t) => t.textContent?.trim())).toEqual([
      "Aprender", "Praticar · 1", "Revisar", "Aprofundar",
    ]);
  });

  it("esconde a dica até o aluno pedir", async () => {
    // Entregar a dica junto do enunciado é resolver o exercício por ele.
    render(<LessonReader content={aula} lessonTitle="Funções" language="JavaScript" />);
    const user = await abrir(/praticar/i);
    expect(screen.queryByText(/function somar\(a = 0/)).toBeNull();
    await user.click(screen.getByRole("button", { name: /preciso de uma dica/i }));
    expect(screen.getByText(/function somar\(a = 0/)).toBeTruthy();
  });

  it("o cartão de revisão só entrega a resposta quando clicado", async () => {
    render(<LessonReader content={aula} lessonTitle="Funções" language="JavaScript" />);
    const user = await abrir(/revisar/i);
    expect(screen.queryByText("Passar undefined.")).toBeNull();
    await user.click(screen.getByRole("button", { name: /o que ativa o valor padrão/i }));
    expect(screen.getByText("Passar undefined.")).toBeTruthy();
  });

  it("mostra o que o aluno tem que saber fazer", async () => {
    render(<LessonReader content={aula} lessonTitle="Funções" language="JavaScript" />);
    await abrir(/revisar/i);
    expect(screen.getByText(/Escrever uma função com dois parâmetros padrão/)).toBeTruthy();
  });

  it("reúne o material extra na aba de aprofundar", async () => {
    render(<LessonReader content={aula} lessonTitle="Funções" language="JavaScript" />);
    await abrir(/aprofundar/i);
    expect(screen.getByText(/a cada chamada/)).toBeTruthy();
    expect(screen.getByText(/Usar .*null.* esperando o padrão/)).toBeTruthy();
    expect(screen.getByText(/O React usa isso/)).toBeTruthy();
    expect(screen.getByText("Arity")).toBeTruthy();
  });

  it("leva o exercício para o laboratório com enunciado e critério", async () => {
    const abrirLab = vi.fn();
    render(<LessonReader content={aula} lessonTitle="Funções" language="JavaScript" onOpenLab={abrirLab} />);
    const user = await abrir(/praticar/i);
    await user.click(screen.getByRole("button", { name: /abrir no laborat/i }));
    expect(abrirLab).toHaveBeenCalledWith(expect.objectContaining({ title: "Funções", language: "JavaScript" }));
    expect(abrirLab.mock.calls[0][0].brief).toContain("Critério: somar() devolve 0");
  });

  it("não repete o exercício em dois lugares da tela", async () => {
    const { container } = render(
      <LessonReader content={aula} lessonTitle="Funções" language="JavaScript" onOpenLab={vi.fn()} />,
    );
    await abrir(/praticar/i);
    expect(container.querySelectorAll(".aula-exercicio")).toHaveLength(1);
  });

  /**
   * Aula escrita antes da ampliação continua salva no navegador do aluno.
   * Ela não pode abrir quebrada nem mostrar aba prometendo conteúdo que não há.
   */
  it("abre aula antiga, sem as partes novas, e esconde a aba vazia", () => {
    const antiga: GeneratedLessonPayload = {
      summary: aula.summary,
      concepts: aula.concepts,
      guidedExample: aula.guidedExample,
      exercises: aula.exercises,
      reviewCards: aula.reviewCards,
      resources: [],
    };
    render(<LessonReader content={antiga} lessonTitle="Funções" language="JavaScript" />);
    const abas = screen.getAllByRole("tab").map((t) => t.textContent?.trim());
    expect(abas).toContain("Aprender");
    expect(abas).not.toContain("Aprofundar");
    expect(screen.getByText(/aprende funções com valor padrão/i)).toBeTruthy();
  });

  it("não mostra barra de abas quando só há o que aprender", () => {
    const magra: GeneratedLessonPayload = {
      summary: aula.summary, concepts: aula.concepts, guidedExample: aula.guidedExample,
      exercises: [], reviewCards: [], resources: [],
    };
    render(<LessonReader content={magra} lessonTitle="Funções" language="JavaScript" />);
    expect(screen.queryAllByRole("tab")).toHaveLength(0);
  });
});

/**
 * Antes a aula só escrevia: o aluno não respondia nada dentro dela. Aqui o que
 * importa é que a resposta seja conferida — e que a conferência não minta.
 */
describe("prática dentro da aula", () => {
  beforeEach(() => {
    localStorage.clear();
    completeWithLia.mockReset();
  });

  const comQuiz: GeneratedLessonPayload = {
    ...aula,
    quiz: [{ question: "O que ativa o valor padrão?", options: ["null", "undefined", "0"], answer: 1, explanation: "Só undefined ativa o padrão." }],
    exercises: [{ kind: "codigo", prompt: "Crie somar(a, b) com padrão 0.", starterCode: "function somar(a, b) {\n  // TODO\n}", hint: "Use = 0.", expected: "somar() devolve 0" }],
  };

  it("o fim da leitura leva para a prática", async () => {
    const user = userEvent.setup();
    render(<LessonReader content={comQuiz} lessonTitle="Funções" language="JavaScript" chavePratica="c::a" />);
    await user.click(screen.getByRole("button", { name: /ir para a prática/i }));
    expect(screen.getByText("Teste rápido")).toBeTruthy();
  });

  it("o quiz corrige na hora, mostra a certa e a explicação, e trava a resposta", async () => {
    render(<LessonReader content={comQuiz} lessonTitle="Funções" language="JavaScript" chavePratica="c::a" />);
    const user = await abrir(/praticar/i);
    await user.click(screen.getByRole("radio", { name: /null/ }));
    expect(screen.getByText("Não é essa.")).toBeTruthy();
    expect(screen.getByText(/Só undefined ativa o padrão/)).toBeTruthy();
    expect(screen.getByRole("radio", { name: /undefined/ })).toBeDisabled();
    expect(completeWithLia).not.toHaveBeenCalled();
  });

  it("o exercício abre com o esqueleto no editor e não envia o esqueleto intacto", async () => {
    render(<LessonReader content={comQuiz} lessonTitle="Funções" language="JavaScript" chavePratica="c::a" />);
    const user = await abrir(/praticar/i);
    const editor = screen.getByLabelText(/resposta do exercício 1/i) as HTMLTextAreaElement;
    expect(editor.value).toContain("// TODO");
    await user.click(screen.getByRole("button", { name: /enviar para a lia corrigir/i }));
    expect(await screen.findByText(/escreva a sua resposta/i)).toBeTruthy();
    expect(completeWithLia).not.toHaveBeenCalled();
  });

  it("a LIA corrige e a nota aparece no exercício", async () => {
    completeWithLia.mockResolvedValueOnce({ text: JSON.stringify({ nota: 85, acertos: ["usa padrão"], ajustes: [], proximoPasso: "teste somar(2)" }), model: "m" });
    render(<LessonReader content={comQuiz} lessonTitle="Funções" language="JavaScript" chavePratica="c::a" />);
    const user = await abrir(/praticar/i);
    const editor = screen.getByLabelText(/resposta do exercício 1/i);
    await user.clear(editor);
    await user.type(editor, "function somar(a = 0, b = 0) {{ return a + b }");
    await user.click(screen.getByRole("button", { name: /enviar para a lia corrigir/i }));
    expect(await screen.findByText("Resolvido")).toBeTruthy();
    expect(screen.getByText("usa padrão")).toBeTruthy();
    expect(screen.getByText(/Exercícios resolvidos: 1\/1/)).toBeTruthy();
  });

  it("a resposta fica guardada ao voltar para a aula", async () => {
    const { unmount } = render(<LessonReader content={comQuiz} lessonTitle="Funções" language="JavaScript" chavePratica="c::a" />);
    let user = await abrir(/praticar/i);
    await user.click(screen.getByRole("radio", { name: /undefined/ }));
    unmount();
    render(<LessonReader content={comQuiz} lessonTitle="Funções" language="JavaScript" chavePratica="c::a" />);
    user = await abrir(/praticar/i);
    expect(screen.getByText("Certo.")).toBeTruthy();
  });

  it("exercício de aula antiga, sem tipo, vira editor de código em curso de programação", async () => {
    render(<LessonReader content={aula} lessonTitle="Funções" language="JavaScript" chavePratica="c::b" />);
    await abrir(/praticar/i);
    expect(screen.getByLabelText(/resposta do exercício 1/i).className).toContain("codigo");
    expect(screen.getByRole("button", { name: /executar/i })).toBeTruthy();
  });

  it("Verse não roda no navegador: sem botão de executar, e o aviso diz como testar", async () => {
    render(<LessonReader content={comQuiz} lessonTitle="Placar" language="Verse" chavePratica="c::v" area="uefn" />);
    await abrir(/praticar/i);
    expect(screen.queryByRole("button", { name: /executar/i })).toBeNull();
    expect(screen.getByText(/Verse não roda no navegador/)).toBeTruthy();
  });
});
