/**
 * Modelo do aluno — portado da V1 e unificado para o V3.
 *
 * Três coisas vivem aqui, todas guardadas no navegador:
 *  - perfil       : o resultado do diagnóstico (nível por área, objetivo, tempo)
 *  - progresso    : XP, sequência de dias e itens concluídos
 *  - domínio      : quanto o aluno realmente domina cada assunto, por evidência
 */

import { cerebroAtual, contextoDoCerebro } from "./cerebro";
import type { AreaId } from "./areas";

/* ================================ ÁREAS ================================== */

export type Area = { id: string; label: string; short: string };

export const AREAS: Area[] = [
  { id: "logica", label: "Lógica & Programação", short: "Lógica" },
  { id: "algoritmos", label: "Algoritmos", short: "Algoritmos" },
  { id: "estruturas", label: "Estruturas de Dados", short: "Estruturas" },
  { id: "git", label: "Git & Colaboração", short: "Git" },
  { id: "linux", label: "Linux & Terminal", short: "Linux" },
  { id: "bancodados", label: "Banco de Dados", short: "Banco" },
  { id: "backend", label: "Backend & APIs", short: "Backend" },
  { id: "frontend", label: "Frontend", short: "Frontend" },
  { id: "testes", label: "Testes", short: "Testes" },
  { id: "arquitetura", label: "Arquitetura", short: "Arquitetura" },
  { id: "devops", label: "DevOps", short: "DevOps" },
  { id: "cloud", label: "Cloud", short: "Cloud" },
  { id: "distribuidos", label: "Sistemas Distribuídos", short: "Distribuídos" },
  { id: "seguranca", label: "Segurança", short: "Segurança" },
];

export const RATING_LABELS = ["Nunca vi", "Já vi", "Com ajuda", "Sozinho", "Domino"] as const;

export const GOALS = [
  { id: "primeiro-emprego", label: "Conseguir meu primeiro emprego" },
  { id: "mudar-carreira", label: "Mudar de carreira para tecnologia" },
  { id: "subir-nivel", label: "Subir de nível (júnior → sênior)" },
  { id: "produto-proprio", label: "Construir um produto meu" },
  { id: "faculdade", label: "Ir bem na faculdade" },
  { id: "curiosidade", label: "Aprender por curiosidade" },
] as const;

export const EXPERIENCE_LEVELS = [
  { id: "nunca", label: "Nunca programei" },
  { id: "pouco", label: "Já mexi um pouco" },
  { id: "intermediario", label: "Construo coisas sozinho" },
  { id: "avancado", label: "Programo profissionalmente" },
] as const;

export const CODE_LANGUAGES = [
  "Python", "JavaScript", "TypeScript", "Java", "Go", "Rust", "C#", "C++", "PHP", "Ruby",
] as const;

/* =============================== PERFIL ================================== */

export type LearnerProfile = {
  name?: string;
  goal: string;
  experience: string;
  language: string;
  weeklyHours: number;
  areas: Record<string, number>; // 0–100 por área
  createdAt: number;
};

export const PROFILE_KEY = "astraschool.learner.profile";

export function ratingToPercent(rating: number): number {
  return Math.max(0, Math.min(100, Math.round((rating / 4) * 100)));
}

export function parseProfile(raw: string | null): LearnerProfile | null {
  try {
    const value = raw ? JSON.parse(raw) : null;
    if (!value || typeof value !== "object") return null;
    const profile = value as Partial<LearnerProfile>;
    if (!profile.areas || typeof profile.areas !== "object") return null;
    return {
      name: typeof profile.name === "string" ? profile.name : undefined,
      goal: typeof profile.goal === "string" ? profile.goal : "curiosidade",
      experience: typeof profile.experience === "string" ? profile.experience : "pouco",
      language: typeof profile.language === "string" ? profile.language : "Python",
      weeklyHours: typeof profile.weeklyHours === "number" ? profile.weeklyHours : 5,
      areas: profile.areas as Record<string, number>,
      createdAt: typeof profile.createdAt === "number" ? profile.createdAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function getProfile(): LearnerProfile | null {
  if (typeof window === "undefined") return null;
  return parseProfile(window.localStorage.getItem(PROFILE_KEY));
}

export function saveProfile(profile: LearnerProfile): void {
  if (typeof window !== "undefined") window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

export function overallPercent(profile: LearnerProfile): number {
  const values = AREAS.map((a) => profile.areas[a.id] ?? 0);
  return Math.round(values.reduce((sum, v) => sum + v, 0) / (values.length || 1));
}

/** As áreas mais fracas — é por onde o estudo deve começar. */
export function weakestAreas(profile: LearnerProfile, count = 4): Area[] {
  return [...AREAS]
    .sort((a, b) => (profile.areas[a.id] ?? 0) - (profile.areas[b.id] ?? 0))
    .slice(0, count);
}

/** As áreas já dominadas — a LIA não deve reensiná-las. */
export function masteredAreas(profile: LearnerProfile, threshold = 80): Area[] {
  return AREAS.filter((a) => (profile.areas[a.id] ?? 0) >= threshold);
}

/* ============================== PROGRESSO ================================ */

export type Progress = { completed: string[]; xp: number; streak: number; lastStudyDate: string | null };

export const PROGRESS_KEY = "astraschool.learner.progress";
export const XP_PER_LESSON = 50;
const EMPTY: Progress = { completed: [], xp: 0, streak: 0, lastStudyDate: null };

export function getProgress(): Progress {
  if (typeof window === "undefined") return { ...EMPTY };
  try {
    const parsed = JSON.parse(window.localStorage.getItem(PROGRESS_KEY) ?? "null");
    if (!parsed || typeof parsed !== "object") return { ...EMPTY };
    const p = parsed as Partial<Progress>;
    return {
      completed: Array.isArray(p.completed) ? p.completed.filter((x): x is string => typeof x === "string") : [],
      xp: typeof p.xp === "number" ? p.xp : 0,
      streak: typeof p.streak === "number" ? p.streak : 0,
      lastStudyDate: typeof p.lastStudyDate === "string" ? p.lastStudyDate : null,
    };
  } catch {
    return { ...EMPTY };
  }
}

function persist(progress: Progress): Progress {
  if (typeof window !== "undefined") window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  return progress;
}

/**
 * O dia de quem estuda, como AAAA-MM-DD — no relógio DELE, não em UTC.
 *
 * Antes isto era `toISOString()`: no Brasil o "dia" virava às 21h. Quem
 * estudava às 20h e de novo às 22h ganhava dois dias de sequência numa noite,
 * e quem estudava segunda às 20h e terça às 22h perdia a sequência com dois
 * dias seguidos de estudo. O painel da semana já lia esta data como local,
 * então depois das 21h ele acendia o dia de amanhã.
 */
export function diaLocal(date = new Date()): string {
  const dois = (n: number) => `${n}`.padStart(2, "0");
  return `${date.getFullYear()}-${dois(date.getMonth() + 1)}-${dois(date.getDate())}`;
}

/** Atualiza a sequência de dias: mesmo dia mantém, dia seguinte soma, buraco reinicia. */
export function bumpStreak(progress: Progress, today = new Date()): Progress {
  const key = diaLocal(today);
  if (progress.lastStudyDate === key) return progress;
  // Pelo calendário, e não "menos 24 horas": no dia em que o horário de verão
  // muda, 24 horas atrás pode cair no mesmo dia ou pular um.
  const yesterday = diaLocal(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1));
  return {
    ...progress,
    streak: progress.lastStudyDate === yesterday ? progress.streak + 1 : 1,
    lastStudyDate: key,
  };
}

export function completeItem(id: string, xp = XP_PER_LESSON): Progress {
  const current = getProgress();
  if (current.completed.includes(id)) return current;
  const bumped = bumpStreak(current);
  return persist({ ...bumped, completed: [...bumped.completed, id], xp: bumped.xp + xp });
}

export function awardXp(amount: number): Progress {
  const bumped = bumpStreak(getProgress());
  return persist({ ...bumped, xp: bumped.xp + Math.max(0, Math.round(amount)) });
}

export function currentLevel(xp: number): number {
  return Math.max(1, Math.min(12, Math.floor(xp / 200) + 1));
}

/* =============================== DOMÍNIO ================================= */

export const MASTERY_LABELS = [
  "Não iniciado", "Exposto", "Praticando", "Competente", "Proficiente", "Dominado", "Retenção confirmada",
] as const;

export type MasteryLevel = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type Evidence = "leu" | "exercicio" | "quiz" | "ensinou" | "dominou";

const EVIDENCE_LEVEL: Record<Evidence, MasteryLevel> = {
  leu: 2,
  quiz: 3,
  exercicio: 3,
  ensinou: 4,
  dominou: 5,
};

export const MASTERY_KEY = "astraschool.learner.mastery";

type MasteryMap = Record<string, { level: MasteryLevel; updatedAt: number }>;

function loadMastery(): MasteryMap {
  if (typeof window === "undefined") return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(MASTERY_KEY) ?? "{}");
    return parsed && typeof parsed === "object" ? (parsed as MasteryMap) : {};
  } catch {
    return {};
  }
}

export function masteryKey(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 56);
}

export function getMastery(id: string): MasteryLevel {
  return loadMastery()[id]?.level ?? 0;
}

export function masteryLabel(level: MasteryLevel): string {
  return MASTERY_LABELS[level] ?? MASTERY_LABELS[0];
}

/** O domínio sobe pela melhor evidência já apresentada — nunca desce sozinho. */
export function recordEvidence(id: string, evidence: Evidence): MasteryLevel {
  const map = loadMastery();
  const next = Math.max(map[id]?.level ?? 0, EVIDENCE_LEVEL[evidence]) as MasteryLevel;
  map[id] = { level: next, updatedAt: Date.now() };
  if (typeof window !== "undefined") window.localStorage.setItem(MASTERY_KEY, JSON.stringify(map));
  return next;
}

/** Converte a nota de uma avaliação em evidência de domínio. */
export function recordScore(id: string, kind: "ensinou" | "exercicio", score: number): MasteryLevel {
  if (score >= 85) return recordEvidence(id, "dominou");
  if (score >= 60) return recordEvidence(id, kind);
  return recordEvidence(id, "leu");
}

/* ========================= CONTEXTO PARA A LIA =========================== */

/** Resumo enxuto do aluno para injetar nos prompts (não manda o histórico todo). */
/**
 * O que a LIA sabe do aluno, para ir em todo pedido: o diagnóstico e a
 * memória do Cérebro (o que ela aprendeu com as aulas, testes e correções).
 * Com área e assunto, a memória vem filtrada para o que importa ali.
 */
export function learnerContext(opcoes: { area?: AreaId; assunto?: string } = {}): string {
  const memoria = contextoDoCerebro(cerebroAtual(), opcoes);
  const profile = getProfile();
  if (!profile) return memoria;
  const progress = getProgress();
  const gaps = weakestAreas(profile).map((a) => a.label).join(", ");
  const strong = masteredAreas(profile).map((a) => a.label).join(", ");
  return [
    `Aluno: ${profile.name || "estudante"}`,
    `Objetivo: ${GOALS.find((g) => g.id === profile.goal)?.label ?? profile.goal}`,
    `Experiência: ${EXPERIENCE_LEVELS.find((e) => e.id === profile.experience)?.label ?? profile.experience}`,
    `Tempo por semana: ${profile.weeklyHours}h`,
    `Linguagem de exemplos: ${profile.language}`,
    gaps ? `Lacunas prioritárias: ${gaps}` : "",
    strong ? `Já domina (não reensinar do zero, foque nas diferenças): ${strong}` : "",
    `Progresso: ${progress.completed.length} itens concluídos, sequência de ${progress.streak} dia(s).`,
    memoria ? `\n${memoria}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
