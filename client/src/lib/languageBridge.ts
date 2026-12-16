/**
 * Ponte entre linguagens.
 *
 * Trocar de linguagem não pode significar recomeçar. Conceito dominado é
 * diferente de implementação dominada: quem entende recursão em Python não
 * precisa reaprender recursão em Rust — precisa aprender o que MUDA.
 *
 * Esta ponte lista, para cada conceito que o aluno já domina, apenas a
 * diferença entre a linguagem antiga e a nova.
 */
import { completeWithLia } from "./liaRuntime";
import { loadCourses } from "./courseBuilder";
import { getMastery, getProfile, masteryKey, saveProfile } from "./learner";

export type BridgeItem = {
  concept: string;
  from: string;
  to: string;
  whatChanges: string;
  example: string;
};

export type LanguageBridge = {
  fromLanguage: string;
  toLanguage: string;
  createdAt: number;
  summary: string;
  items: BridgeItem[];
  newTopics: string[];
};

export const BRIDGE_KEY = "astraschool.language.bridge";

/** Nível a partir do qual consideramos o conceito realmente aprendido. */
export const KNOWN_LEVEL = 3;

/** Conceitos que o aluno já domina — vindos das aulas que ele estudou. */
export function knownConcepts(): string[] {
  const titles = loadCourses().flatMap((course) =>
    course.units.flatMap((unit) => unit.lessons.filter((l) => l.status === "pronta").map((l) => l.title)),
  );
  const unique = Array.from(new Set(titles));
  return unique.filter((title) => getMastery(masteryKey(title)) >= KNOWN_LEVEL);
}

const bridgeSchema = {
  name: "ponte",
  strict: true,
  schema: {
    type: "object",
    properties: {
      summary: { type: "string" },
      items: {
        type: "array",
        items: {
          type: "object",
          properties: {
            concept: { type: "string" },
            whatChanges: { type: "string" },
            example: { type: "string" },
          },
          required: ["concept", "whatChanges", "example"],
          additionalProperties: false,
        },
      },
      newTopics: { type: "array", items: { type: "string" } },
    },
    required: ["summary", "items", "newTopics"],
    additionalProperties: false,
  },
} as const;

function extractJson(raw: string): unknown {
  let text = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) text = text.slice(start, end + 1);
  return JSON.parse(text);
}

export function normalizeBridge(value: unknown, from: string, to: string): LanguageBridge | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const items = Array.isArray(raw.items)
    ? raw.items.flatMap((entry) => {
        if (!entry || typeof entry !== "object") return [];
        const item = entry as Record<string, unknown>;
        if (typeof item.concept !== "string" || typeof item.whatChanges !== "string") return [];
        return [{
          concept: item.concept,
          from,
          to,
          whatChanges: item.whatChanges,
          example: typeof item.example === "string" ? item.example : "",
        }];
      })
    : [];

  return {
    fromLanguage: from,
    toLanguage: to,
    createdAt: Date.now(),
    summary: typeof raw.summary === "string" ? raw.summary : "",
    items,
    newTopics: Array.isArray(raw.newTopics) ? raw.newTopics.filter((t): t is string => typeof t === "string") : [],
  };
}

export function getBridge(): LanguageBridge | null {
  if (typeof window === "undefined") return null;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(BRIDGE_KEY) ?? "null");
    return parsed && typeof parsed === "object" ? (parsed as LanguageBridge) : null;
  } catch {
    return null;
  }
}

export function saveBridge(bridge: LanguageBridge): void {
  if (typeof window !== "undefined") window.localStorage.setItem(BRIDGE_KEY, JSON.stringify(bridge));
}

/**
 * Troca a linguagem do aluno e devolve a ponte: o que muda no que ele já sabe.
 * O domínio dos conceitos é PRESERVADO — só a implementação é nova.
 */
export async function switchLanguage(toLanguage: string): Promise<LanguageBridge> {
  const profile = getProfile();
  if (!profile) throw new Error("Faça o diagnóstico antes de trocar de linguagem.");
  const from = profile.language;
  if (from === toLanguage) throw new Error(`Você já está estudando em ${toLanguage}.`);

  const known = knownConcepts();

  // Sem nada dominado ainda, a troca é simples: não há ponte a construir.
  if (known.length === 0) {
    saveProfile({ ...profile, language: toLanguage });
    const empty: LanguageBridge = {
      fromLanguage: from,
      toLanguage,
      createdAt: Date.now(),
      summary: `Linguagem trocada para ${toLanguage}. Como você ainda não consolidou conceitos, seguimos direto — sem conteúdo de transição.`,
      items: [],
      newTopics: [],
    };
    saveBridge(empty);
    return empty;
  }

  const response = await completeWithLia({
    task: "reasoning",
    temperature: 0.3,
    maxTokens: 2400,
    responseFormat: { type: "json_schema", json_schema: bridgeSchema },
    messages: [
      {
        role: "system",
        content: "Você é a LIA, especialista em transição entre linguagens de programação. Responda SOMENTE com JSON válido.",
      },
      {
        role: "user",
        content: `O aluno estudava em ${from} e vai passar a estudar em ${toLanguage}.
Ele JÁ DOMINA estes conceitos (não reensine nenhum deles do zero):
${known.map((c) => `- ${c}`).join("\n")}

Monte o conteúdo de transição:
- Para cada conceito acima, diga APENAS o que muda em ${toLanguage} (sintaxe, idioma da linguagem, armadilhas). Se algo é praticamente igual, diga isso em uma linha.
- Dê um exemplo curto em ${toLanguage} para cada.
- Em "newTopics", liste o que é específico de ${toLanguage} e ele ainda não viu (ex.: ownership em Rust, goroutines em Go).
Escreva em português do Brasil, direto ao ponto.`,
      },
    ],
  });

  const bridge = normalizeBridge(extractJson(response.text), from, toLanguage);
  if (!bridge) throw new Error("Não consegui montar a transição agora. Tente novamente.");

  saveProfile({ ...profile, language: toLanguage });
  saveBridge(bridge);
  return bridge;
}
