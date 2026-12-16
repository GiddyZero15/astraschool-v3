/**
 * Ferramentas de estudo da LIA — portadas da V1 e agora AVALIADAS.
 *
 * Teach-Back, Bug Hunt e Refactoring deixam de ser só um pedido no chat:
 * ao final, a LIA dá uma nota estruturada que alimenta o domínio e o XP.
 * Também vivem aqui as dicas escalonadas e o Modo Pensar de verdade.
 */
import { completeWithLia } from "./liaRuntime";
import { awardXp, learnerContext, masteryKey, recordScore } from "./learner";

export type ToolId = "socratico" | "ensinar" | "cacaBugs" | "refatorar" | "flashcards" | "visualizar";
export type EvaluatedTool = Extract<ToolId, "ensinar" | "cacaBugs" | "refatorar">;

export const TOOLS: Array<{ id: ToolId; label: string; hint: string; evaluated: boolean }> = [
  { id: "ensinar", label: "Explicar de volta", hint: "Você ensina, a LIA avalia", evaluated: true },
  { id: "cacaBugs", label: "Caça-bugs", hint: "Encontre o erro escondido", evaluated: true },
  { id: "refatorar", label: "Refatorar", hint: "Melhore um código ruim", evaluated: true },
  { id: "socratico", label: "Modo socrático", hint: "A LIA responde perguntando", evaluated: false },
  { id: "flashcards", label: "Flashcards", hint: "Revisão rápida", evaluated: false },
  { id: "visualizar", label: "Visualizar", hint: "Um diagrama do conceito", evaluated: false },
];

export function isEvaluated(tool: ToolId): tool is EvaluatedTool {
  return tool === "ensinar" || tool === "cacaBugs" || tool === "refatorar";
}

/** O Modo Pensar muda a METODOLOGIA — não é só um aviso na tela. */
export const THINKING_MODE_INSTRUCTION = `MODO PENSAR ATIVO — MUDE SUA METODOLOGIA: não entregue a solução pronta. Conduza o aluno pelo processo, avançando no máximo 1 ou 2 passos por mensagem e SEMPRE terminando com uma pergunta que o faça pensar; espere a resposta antes de seguir. Percurso: entender o problema → decompor → levantar hipóteses → testar → comparar alternativas → decidir → implementar → validar. Só entregue a solução completa se o aluno pedir claramente.`;

export function toolPrompt(tool: ToolId, subject: string, language: string): string {
  const prompts: Record<ToolId, string> = {
    socratico: `Sobre "${subject}": a partir de agora responda principalmente com perguntas que me levem a descobrir a resposta sozinho, em vez de entregar direto.`,
    ensinar: `Sobre "${subject}": peça para EU te explicar o conceito, como se eu estivesse ensinando outro desenvolvedor. Faça uma pergunta clara e espere minha explicação — não explique você.`,
    cacaBugs: `Crie um exercício de caça-bugs em ${language} sobre "${subject}": mostre um trecho de código com UM erro plausível. Não revele onde está: me guie a investigar (executar, observar, levantar hipótese, testar).`,
    refatorar: `Mostre um código em ${language} sobre "${subject}" que funciona mas está mal escrito (nomes ruins, repetição, acoplamento alto). Peça para eu refatorar. Não refatore você.`,
    flashcards: `Faça 4 flashcards curtos sobre "${subject}" — pergunta e resposta — para eu revisar agora.`,
    visualizar: `Explique "${subject}" com um diagrama em texto (ASCII ou passo a passo visual), além de uma explicação curta.`,
  };
  return prompts[tool];
}

/* ------------------------------ dicas em degraus --------------------------- */

export const HINT_LADDER = [
  "Me dê a Dica 1: uma orientação pequena para eu destravar. NÃO dê a resposta.",
  "Me dê a Dica 2: uma orientação mais específica. Ainda sem a resposta.",
  "Me dê a Dica 3: explique o conceito que eu preciso entender aqui, sem resolver por mim.",
  "Me dê a Dica 4: mostre um exemplo SEMELHANTE (não o mesmo problema).",
  "Me dê uma solução guiada: os passos para eu chegar lá, mas deixe eu escrever o código.",
  "Agora pode mostrar a solução completa e explicar cada parte.",
] as const;

export function hintPrompt(level: number): string {
  return HINT_LADDER[Math.min(level, HINT_LADDER.length - 1)] ?? HINT_LADDER[0];
}

/** Quanto mais dicas foram precisas, menor a evidência de domínio. */
export function hintPenalty(hintsUsed: number): number {
  return Math.max(0, Math.min(30, hintsUsed * 6));
}

/* -------------------------------- avaliação -------------------------------- */

export type Evaluation = {
  score: number;
  verdict: "aprovado" | "parcial" | "revisar";
  strengths: string[];
  gaps: string[];
  summary: string;
};

const CRITERIA: Record<EvaluatedTool, string> = {
  ensinar: "precisão, completude, erros conceituais, clareza e capacidade de aplicar o conceito",
  cacaBugs: "se encontrou o erro, a qualidade do raciocínio de investigação (hipótese → teste) e a explicação da causa",
  refatorar: "ganho de legibilidade, acoplamento, coesão e se o comportamento foi preservado",
};

const LABEL: Record<EvaluatedTool, string> = {
  ensinar: "Explicar de volta",
  cacaBugs: "Caça-bugs",
  refatorar: "Refatoração",
};

/**
 * Resposta que não é JSON vira `null`, não exceção: antes o `JSON.parse`
 * estourava e o aluno lia o erro cru do navegador, em inglês ("Unexpected
 * token…"), em vez de "não consegui avaliar agora".
 */
function extractJson(raw: string): unknown {
  let text = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) text = text.slice(start, end + 1);
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function normalizeEvaluation(value: unknown): Evaluation | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const score = typeof raw.score === "number" ? Math.max(0, Math.min(100, Math.round(raw.score))) : null;
  if (score === null) return null;
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  const verdict =
    raw.verdict === "aprovado" || raw.verdict === "parcial" || raw.verdict === "revisar"
      ? raw.verdict
      : score >= 80
        ? "aprovado"
        : score >= 50
          ? "parcial"
          : "revisar";
  return {
    score,
    verdict,
    strengths: strings(raw.strengths),
    gaps: strings(raw.gaps),
    summary: typeof raw.summary === "string" ? raw.summary : "",
  };
}

export type Turn = { role: "user" | "assistant"; content: string };

/**
 * Pede à LIA uma avaliação estruturada do que o ALUNO produziu e registra o
 * resultado no domínio e no XP.
 */
export async function evaluateWork(input: {
  tool: EvaluatedTool;
  subject: string;
  conversation: Turn[];
  hintsUsed?: number;
}): Promise<Evaluation> {
  const transcript = input.conversation
    .map((turn) => `${turn.role === "user" ? "ALUNO" : "LIA"}: ${turn.content}`)
    .join("\n")
    .slice(-6000);

  const response = await completeWithLia({
    task: "reasoning",
    temperature: 0.25,
    maxTokens: 900,
    // Avisa o servidor que a resposta é JSON: assim ela vai para um motor que
    // sabe fazer JSON e, se vier em prosa, a reserva é chamada.
    responseFormat: { type: "json_object" },
    messages: [
      {
        role: "system",
        content: "Você é a LIA avaliando o desempenho de um aluno com rigor e justiça. Responda SOMENTE com JSON válido.",
      },
      {
        role: "user",
        content: `Avalie o desempenho do aluno na atividade de ${LABEL[input.tool]} sobre "${input.subject}".
Critérios: ${CRITERIA[input.tool]}.
Avalie o que o ALUNO produziu — não o que a LIA já havia explicado.
${input.hintsUsed ? `O aluno precisou de ${input.hintsUsed} dica(s); considere isso.` : ""}
${learnerContext()}

Conversa:
${transcript}

Responda SOMENTE com JSON:
{"score": <0-100>, "verdict": "aprovado" | "parcial" | "revisar", "strengths": ["..."], "gaps": ["..."], "summary": "1-2 frases diretas"}`,
      },
    ],
  });

  const evaluation = normalizeEvaluation(extractJson(response.text));
  if (!evaluation) throw new Error("Não consegui avaliar agora. Tente novamente em instantes.");

  const penalty = hintPenalty(input.hintsUsed ?? 0);
  const adjusted = Math.max(0, evaluation.score - penalty);
  recordScore(masteryKey(input.subject), input.tool === "ensinar" ? "ensinou" : "exercicio", adjusted);
  awardXp(Math.round(adjusted / 3));

  return evaluation;
}
