/**
 * Agenda de estudo — a semana do aluno.
 *
 * O plano diário responde "o que estudar hoje". A agenda responde "quando".
 * Cada compromisso guarda dia da semana, horário, duração e o assunto,
 * e pode ser marcado como cumprido — o que alimenta a sequência de dias.
 */
import { bumpStreak, diaLocal, getProgress } from "./learner";

export const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"] as const;
export const WEEKDAY_SHORT = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"] as const;

export type StudySlot = {
  id: string;
  weekday: number; // 0 = domingo
  start: string; // "19:30"
  minutes: number;
  subject: string;
  note?: string;
  /** Datas (YYYY-MM-DD) em que este compromisso foi cumprido. */
  done: string[];
};

export const AGENDA_KEY = "astraschool.agenda";

export function parseSlots(raw: string | null): StudySlot[] {
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((slot): slot is StudySlot =>
        Boolean(slot && typeof slot.id === "string" && typeof slot.subject === "string" && typeof slot.weekday === "number"),
      )
      .map((slot) => ({ ...slot, done: Array.isArray(slot.done) ? slot.done : [] }));
  } catch {
    return [];
  }
}

export function loadSlots(): StudySlot[] {
  if (typeof window === "undefined") return [];
  return parseSlots(window.localStorage.getItem(AGENDA_KEY));
}

function persist(slots: StudySlot[]): StudySlot[] {
  if (typeof window !== "undefined") window.localStorage.setItem(AGENDA_KEY, JSON.stringify(slots));
  return slots;
}

/** Ordena por dia e horário — a semana sempre lida na mesma sequência. */
export function sortSlots(slots: StudySlot[]): StudySlot[] {
  return [...slots].sort((a, b) => (a.weekday - b.weekday) || a.start.localeCompare(b.start));
}

export function addSlot(input: Omit<StudySlot, "id" | "done">): StudySlot[] {
  const slot: StudySlot = { ...input, id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, done: [] };
  return persist(sortSlots([...loadSlots(), slot]));
}

export function removeSlot(id: string): StudySlot[] {
  return persist(loadSlots().filter((slot) => slot.id !== id));
}

/** O dia no relógio do aluno (ver `diaLocal`): em UTC, o compromisso cumprido às 22h caía em amanhã. */
export function dateKey(date: Date): string {
  return diaLocal(date);
}

/** Marca (ou desmarca) o compromisso como cumprido hoje. */
export function toggleDone(id: string, today = new Date()): StudySlot[] {
  const key = dateKey(today);
  const slots = loadSlots().map((slot) => {
    if (slot.id !== id) return slot;
    const done = slot.done.includes(key) ? slot.done.filter((d) => d !== key) : [...slot.done, key];
    return { ...slot, done };
  });
  const target = slots.find((slot) => slot.id === id);
  if (target?.done.includes(key)) {
    // cumprir um compromisso conta como dia estudado
    const progress = bumpStreak(getProgress(), today);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("astraschool.learner.progress", JSON.stringify(progress));
    }
  }
  return persist(slots);
}

export function isDoneToday(slot: StudySlot, today = new Date()): boolean {
  return slot.done.includes(dateKey(today));
}

export function slotsOfDay(slots: StudySlot[], weekday: number): StudySlot[] {
  return sortSlots(slots.filter((slot) => slot.weekday === weekday));
}

/** Minutos por semana já reservados na agenda. */
export function weeklyMinutes(slots: StudySlot[]): number {
  return slots.reduce((total, slot) => total + slot.minutes, 0);
}

/** Compara o que foi reservado com a meta declarada no diagnóstico. */
export function agendaBalance(slots: StudySlot[], weeklyHoursGoal: number) {
  const planned = weeklyMinutes(slots);
  const goal = Math.round(weeklyHoursGoal * 60);
  return {
    planned,
    goal,
    diff: planned - goal,
    status: planned === 0 ? "vazia" : planned < goal * 0.8 ? "abaixo" : planned > goal * 1.25 ? "acima" : "no-alvo",
  } as const;
}

/** Quantos dos últimos 7 dias tiveram pelo menos um compromisso cumprido. */
export function daysKeptLastWeek(slots: StudySlot[], today = new Date()): number {
  let kept = 0;
  for (let back = 0; back < 7; back++) {
    const day = dateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - back));
    if (slots.some((slot) => slot.done.includes(day))) kept += 1;
  }
  return kept;
}
