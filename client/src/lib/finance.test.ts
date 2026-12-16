// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  addEntry,
  formatMoney,
  loadEntries,
  parseAmount,
  parseEntries,
  removeEntry,
  studyShare,
  summarize,
  upcoming,
} from "./finance";

beforeEach(() => window.localStorage.clear());

describe("dinheiro", () => {
  it("entende o formato brasileiro", () => {
    expect(parseAmount("R$ 1.234,56")).toBe(123456);
    expect(parseAmount("89,90")).toBe(8990);
  });

  it("entende o formato com ponto decimal", () => {
    expect(parseAmount("89.90")).toBe(8990);
    expect(parseAmount("100")).toBe(10000);
  });

  it("recusa o que não é número", () => {
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
  });

  it("guarda em centavos para não somar errado", () => {
    // 0.1 + 0.2 em ponto flutuante daria 0.30000000000000004
    expect(parseAmount("0,10")! + parseAmount("0,20")!).toBe(30);
  });

  it("formata em reais", () => {
    expect(formatMoney(123456).replace(/ /g, " ")).toBe("R$ 1.234,56");
  });
});

describe("lançamentos", () => {
  const gasto = { kind: "saida" as const, description: "Curso", cents: 5000, category: "estudo", dueDay: 10, recurring: false };

  it("guarda, lista e remove", () => {
    const list = addEntry(gasto);
    expect(loadEntries()).toHaveLength(1);
    expect(removeEntry(list[0]!.id)).toHaveLength(0);
  });

  it("ignora dados corrompidos", () => {
    expect(parseEntries("{quebrado")).toEqual([]);
  });
});

describe("resumo do mês", () => {
  beforeEach(() => {
    addEntry({ kind: "entrada", description: "Salário", cents: 300000, category: "renda", dueDay: 5, recurring: true });
    addEntry({ kind: "saida", description: "Aluguel", cents: 120000, category: "moradia", dueDay: 10, recurring: true });
    addEntry({ kind: "saida", description: "Curso de Go", cents: 9000, category: "estudo", dueDay: 15, recurring: false });
    addEntry({ kind: "saida", description: "IA", cents: 3000, category: "assinatura", dueDay: 20, recurring: true });
  });

  it("calcula entradas, saídas e saldo", () => {
    const summary = summarize(loadEntries());
    expect(summary.income).toBe(300000);
    expect(summary.expense).toBe(132000);
    expect(summary.balance).toBe(168000);
  });

  it("separa quanto é gasto fixo", () => {
    expect(summarize(loadEntries()).fixedExpense).toBe(123000);
  });

  it("agrupa por categoria, da maior para a menor", () => {
    const { byCategory } = summarize(loadEntries());
    expect(byCategory[0]!.label).toBe("Moradia");
    expect(byCategory[0]!.percent).toBe(91);
  });

  it("mostra quanto do gasto é investimento em estudo", () => {
    const share = studyShare(loadEntries());
    expect(share.cents).toBe(12000); // curso + assinatura
    expect(share.percent).toBe(9);
  });

  it("não divide por zero quando não há gastos", () => {
    window.localStorage.clear();
    expect(summarize([]).byCategory).toEqual([]);
    expect(studyShare([]).percent).toBe(0);
  });
});

describe("próximos vencimentos", () => {
  const hoje = new Date(2026, 7, 15); // 15 de agosto

  it("mostra o que vence nos próximos dias, do mais perto", () => {
    addEntry({ kind: "saida", description: "Internet", cents: 10000, category: "outro", dueDay: 18, recurring: true });
    addEntry({ kind: "saida", description: "Luz", cents: 20000, category: "moradia", dueDay: 16, recurring: true });
    const next = upcoming(loadEntries(), 7, hoje);
    expect(next.map((e) => e.description)).toEqual(["Luz", "Internet"]);
    expect(next[0]!.inDays).toBe(1);
  });

  it("entende que o que já passou vence no mês seguinte", () => {
    addEntry({ kind: "saida", description: "Passada", cents: 1000, category: "outro", dueDay: 10, recurring: true });
    expect(upcoming(loadEntries(), 7, hoje)).toHaveLength(0);
    expect(upcoming(loadEntries(), 40, hoje)[0]!.inDays).toBe(26);
  });

  it("não quebra com dia 31 em mês de 30 dias", () => {
    addEntry({ kind: "saida", description: "Fim do mês", cents: 1000, category: "outro", dueDay: 31, recurring: true });
    const emSetembro = new Date(2026, 8, 29); // setembro tem 30 dias
    expect(upcoming(loadEntries(), 7, emSetembro)[0]!.inDays).toBe(1);
  });
});
