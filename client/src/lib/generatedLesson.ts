/**
 * O conteúdo de uma aula.
 *
 * Os campos novos são OPCIONAIS de propósito: aulas escritas antes desta
 * ampliação continuam salvas no navegador do aluno e precisam seguir abrindo
 * normalmente. Quem não tiver a parte nova simplesmente não mostra aquela aba.
 */
export type GeneratedLessonPayload = {
  summary: string;
  /**
   * `check` é o "pare e responda" do conceito: uma pergunta que o aluno
   * responde de cabeça antes de seguir, com a resposta para ele se conferir.
   * Ler e reler dá a sensação de saber; puxar da memória é o que fixa.
   */
  concepts: Array<{ name: string; explanation: string; check?: PerguntaAberta }>;
  /**
   * `predict` pede uma previsão ANTES do passo a passo ("o que este código
   * imprime?"). Errar a previsão e ver o porquê ensina mais que ler a resposta.
   */
  guidedExample: { scenario: string; code: string; walkthrough: string; predict?: PerguntaAberta };
  exercises: Array<ExercicioDaAula>;
  /**
   * Perguntas de múltipla escolha para conferir se o aluno entendeu.
   * Corrigidas na hora, sem gastar a LIA. Aula antiga não tem.
   */
  quiz?: Array<PerguntaDoQuiz>;
  reviewCards: Array<{ front: string; back: string }>;
  resources: Array<{ title: string; url: string; reason: string }>;

  /** Como a coisa funciona por dentro — o que separa saber usar de entender. */
  deepDive?: string;
  /** Erros que quase todo mundo comete, com o motivo e o conserto. */
  commonMistakes?: Array<{ mistake: string; why: string; fix: string }>;
  /** Onde isso aparece em software de verdade. */
  realWorld?: string;
  /** Vocabulário técnico da aula, para o aluno não travar num termo. */
  glossary?: Array<{ term: string; meaning: string }>;
  /** O que o aluno tem que saber fazer ao terminar. */
  checklist?: string[];
};

/**
 * Um exercício que o aluno FAZ dentro da aula.
 *
 * `kind` e `starterCode` nasceram com a prática interativa: aula antiga só
 * tem enunciado, dica e critério, e continua abrindo — a tela decide o tipo
 * pela linguagem do curso.
 */
export type ExercicioDaAula = {
  prompt: string;
  hint: string;
  expected: string;
  /** "codigo": responde com código num editor; "aberto": responde com texto. */
  kind?: "codigo" | "aberto";
  /** Esqueleto que o aluno completa — nunca a solução. */
  starterCode?: string;
};

/** Pergunta que o aluno responde de cabeça e confere sozinho. Aula antiga não tem. */
export type PerguntaAberta = { question: string; answer: string };

export type PerguntaDoQuiz = {
  question: string;
  options: string[];
  /** Índice da alternativa certa. */
  answer: number;
  /** Por que a certa é certa e a armadilha está errada. */
  explanation: string;
};

export function formatGeneratedLesson(content: GeneratedLessonPayload): string {
  return [
    "## Visão geral",
    content.summary,
    "## Conceitos para dominar",
    ...content.concepts.flatMap((item) => [`### ${item.name}`, item.explanation]),
    "## Exemplo guiado",
    `**Cenário:** ${content.guidedExample.scenario}`,
    content.guidedExample.code ? `\`\`\`\n${content.guidedExample.code}\n\`\`\`` : "",
    content.guidedExample.walkthrough,
    "## Exercícios",
    ...content.exercises.flatMap((item, index) => [`### ${index + 1}. ${item.prompt}`, `**Dica:** ${item.hint}`, `**Critério de conclusão:** ${item.expected}`]),
    ...(content.quiz?.length
      ? ["## Teste rápido", ...content.quiz.map((q, i) => `${i + 1}. ${q.question}\n${q.options.map((o, j) => `   ${String.fromCharCode(97 + j)}) ${o}`).join("\n")}\n\n   **Resposta:** ${String.fromCharCode(97 + q.answer)}) — ${q.explanation}`)]
      : []),
    "## Cartões de revisão",
    ...content.reviewCards.map((item) => `- **${item.front}** — ${item.back}`),
    // As partes novas só entram quando existem: caderno com título vazio embaixo
    // é pior que caderno sem a seção.
    ...(content.checklist?.length ? ["## Você tem que saber fazer", ...content.checklist.map((i) => `- ${i}`)] : []),
    ...(content.deepDive ? ["## Como funciona por dentro", content.deepDive] : []),
    ...(content.commonMistakes?.length
      ? ["## Erros comuns", ...content.commonMistakes.map((e) => `### ${e.mistake}\n\n**Por que acontece:** ${e.why}\n\n**Como consertar:** ${e.fix}`)]
      : []),
    ...(content.realWorld ? ["## Onde isso aparece de verdade", content.realWorld] : []),
    ...(content.glossary?.length ? ["## Glossário", ...content.glossary.map((g) => `- **${g.term}** — ${g.meaning}`)] : []),
    "## Links para aprofundar",
    ...content.resources.map((item) => `- [${item.title}](${item.url}) — ${item.reason}`),
  ].filter(Boolean).join("\n\n");
}
