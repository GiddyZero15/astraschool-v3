/**
 * Agenda financeira.
 *
 * Serve tanto para o custo do estudo (cursos, assinaturas, IA) quanto para
 * contas do mês em geral. Cada lançamento é entrada ou saída, pode ser fixo
 * mensal, e tem um dia de vencimento — é isso que transforma a lista numa
 * agenda: dá para ver o que vence nos próximos dias.
 */

export type EntryKind = "entrada" | "saida";

export const CATEGORIES = [
  { id: "estudo", label: "Estudo", tone: "steel" },
  { id: "assinatura", label: "Assinatura", tone: "violet" },
  { id: "moradia", label: "Moradia", tone: "amber" },
  { id: "alimentacao", label: "Alimentação", tone: "green" },
  { id: "transporte", label: "Transporte", tone: "violet" },
  { id: "lazer", label: "Lazer", tone: "amber" },
  { id: "renda", label: "Renda", tone: "green" },
  { id: "outro", label: "Outro", tone: "steel" },
] as const;

export type FinanceEntry = {
  id: string;
  kind: EntryKind;
  description: string;
  /** Valor em centavos — dinheiro nunca deve virar número quebrado. */
  cents: number;
  category: string;
  /** Dia do mês em que vence/entra (1–31). */
  dueDay: number;
  recurring: boolean;
  createdAt: number;
};

export const FINANCE_KEY = "astraschool.finance";

/* --------------------------------- dinheiro ------------------------------- */

/** Converte o que a pessoa digita ("R$ 1.234,56", "89.90") em centavos. */
export function parseAmount(input: string): number | null {
  const cleaned = input.replace(/[^\d,.-]/g, "").trim();
  if (!cleaned) return null;
  // formato brasileiro: ponto separa milhar, vírgula separa centavos
  const normalized = cleaned.includes(",") ? cleaned.replace(/\./g, "").replace(",", ".") : cleaned;
  const value = Number(normalized);
  if (!Number.isFinite(value)) return null;
  return Math.round(Math.abs(value) * 100);
}

export function formatMoney(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/* ------------------------------- persistência ----------------------------- */

export function parseEntries(raw: string | null): FinanceEntry[] {
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is FinanceEntry =>
        Boolean(entry && typeof entry.id === "string" && typeof entry.cents === "number" && (entry.kind === "entrada" || entry.kind === "saida")),
    );
  } catch {
    return [];
  }
}

export function loadEntries(): FinanceEntry[] {
  if (typeof window === "undefined") return [];
  return parseEntries(window.localStorage.getItem(FINANCE_KEY));
}

function persist(entries: FinanceEntry[]): FinanceEntry[] {
  if (typeof window !== "undefined") window.localStorage.setItem(FINANCE_KEY, JSON.stringify(entries));
  return entries;
}

export function addEntry(input: Omit<FinanceEntry, "id" | "createdAt">): FinanceEntry[] {
  const entry: FinanceEntry = { ...input, id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, createdAt: Date.now() };
  return persist([entry, ...loadEntries()]);
}

export function removeEntry(id: string): FinanceEntry[] {
  return persist(loadEntries().filter((entry) => entry.id !== id));
}

/* --------------------------------- resumo --------------------------------- */

export type Summary = {
  income: number;
  expense: number;
  balance: number;
  fixedExpense: number;
  byCategory: Array<{ category: string; label: string; cents: number; percent: number }>;
};

export function summarize(entries: FinanceEntry[]): Summary {
  const income = entries.filter((e) => e.kind === "entrada").reduce((sum, e) => sum + e.cents, 0);
  const expense = entries.filter((e) => e.kind === "saida").reduce((sum, e) => sum + e.cents, 0);
  const fixedExpense = entries.filter((e) => e.kind === "saida" && e.recurring).reduce((sum, e) => sum + e.cents, 0);

  const totals = new Map<string, number>();
  for (const entry of entries) {
    if (entry.kind !== "saida") continue;
    totals.set(entry.category, (totals.get(entry.category) ?? 0) + entry.cents);
  }

  const byCategory = Array.from(totals.entries())
    .map(([category, cents]) => ({
      category,
      label: CATEGORIES.find((c) => c.id === category)?.label ?? category,
      cents,
      percent: expense > 0 ? Math.round((cents / expense) * 100) : 0,
    }))
    .sort((a, b) => b.cents - a.cents);

  return { income, expense, balance: income - expense, fixedExpense, byCategory };
}

/** O que vence nos próximos dias — é o que faz disto uma agenda. */
export function upcoming(entries: FinanceEntry[], days = 7, today = new Date()): Array<FinanceEntry & { inDays: number }> {
  const currentDay = today.getDate();
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();

  return entries
    .map((entry) => {
      const due = Math.min(entry.dueDay, daysInMonth);
      // se já passou neste mês, o próximo vencimento é no mês que vem
      const inDays = due >= currentDay ? due - currentDay : daysInMonth - currentDay + due;
      return { ...entry, inDays };
    })
    .filter((entry) => entry.inDays <= days)
    .sort((a, b) => a.inDays - b.inDays);
}

/** Quanto do gasto do mês é estudo — conecta as duas agendas. */
export function studyShare(entries: FinanceEntry[]): { cents: number; percent: number } {
  const expense = entries.filter((e) => e.kind === "saida").reduce((sum, e) => sum + e.cents, 0);
  const study = entries
    .filter((e) => e.kind === "saida" && (e.category === "estudo" || e.category === "assinatura"))
    .reduce((sum, e) => sum + e.cents, 0);
  return { cents: study, percent: expense > 0 ? Math.round((study / expense) * 100) : 0 };
}
