// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  addSlot,
  agendaBalance,
  daysKeptLastWeek,
  isDoneToday,
  loadSlots,
  parseSlots,
  removeSlot,
  slotsOfDay,
  sortSlots,
  toggleDone,
  weeklyMinutes,
} from "./agenda";
import { getProgress } from "./learner";

beforeEach(() => window.localStorage.clear());

const base = { subject: "Recursão", minutes: 60, start: "19:00" };

describe("agenda de estudo", () => {
  it("guarda e recupera compromissos", () => {
    addSlot({ ...base, weekday: 1 });
    expect(loadSlots()).toHaveLength(1);
    expect(loadSlots()[0]!.subject).toBe("Recursão");
  });

  it("mostra a semana sempre na mesma ordem", () => {
    addSlot({ ...base, weekday: 3, start: "20:00" });
    addSlot({ ...base, weekday: 1, start: "21:00" });
    addSlot({ ...base, weekday: 1, start: "08:00" });
    const order = sortSlots(loadSlots()).map((slot) => `${slot.weekday}-${slot.start}`);
    expect(order).toEqual(["1-08:00", "1-21:00", "3-20:00"]);
  });

  it("separa os compromissos de um dia", () => {
    addSlot({ ...base, weekday: 2 });
    addSlot({ ...base, weekday: 5 });
    expect(slotsOfDay(loadSlots(), 2)).toHaveLength(1);
  });

  it("soma os minutos reservados na semana", () => {
    addSlot({ ...base, weekday: 1, minutes: 60 });
    addSlot({ ...base, weekday: 3, minutes: 45 });
    expect(weeklyMinutes(loadSlots())).toBe(105);
  });

  it("remove um compromisso", () => {
    const slots = addSlot({ ...base, weekday: 1 });
    expect(removeSlot(slots[0]!.id)).toHaveLength(0);
  });

  it("ignora agenda corrompida em vez de quebrar", () => {
    expect(parseSlots("{quebrado")).toEqual([]);
  });
});

describe("cumprir compromisso", () => {
  it("marca e desmarca no dia de hoje", () => {
    const slots = addSlot({ ...base, weekday: 1 });
    const id = slots[0]!.id;
    toggleDone(id);
    expect(isDoneToday(loadSlots()[0]!)).toBe(true);
    toggleDone(id);
    expect(isDoneToday(loadSlots()[0]!)).toBe(false);
  });

  it("cumprir conta como dia estudado na sequência", () => {
    const slots = addSlot({ ...base, weekday: 1 });
    expect(getProgress().streak).toBe(0);
    toggleDone(slots[0]!.id);
    expect(getProgress().streak).toBe(1);
  });

  it("compromisso cumprido às 22h é de hoje, não de amanhã", () => {
    const noite = new Date(2026, 7, 15, 22, 30);
    const slots = addSlot({ ...base, weekday: 6 });
    toggleDone(slots[0]!.id, noite);
    expect(loadSlots()[0]!.done).toEqual(["2026-08-15"]);
    // Na manhã seguinte o compromisso tem que aparecer por cumprir.
    expect(isDoneToday(loadSlots()[0]!, new Date(2026, 7, 16, 8, 0))).toBe(false);
  });

  it("conta quantos dos últimos sete dias foram cumpridos", () => {
    const hoje = new Date("2026-08-15T12:00:00Z");
    const slots = addSlot({ ...base, weekday: 1 });
    toggleDone(slots[0]!.id, hoje);
    toggleDone(slots[0]!.id, new Date("2026-08-13T12:00:00Z"));
    expect(daysKeptLastWeek(loadSlots(), hoje)).toBe(2);
  });
});

describe("comparação com a meta", () => {
  it("avisa quando a agenda está vazia", () => {
    expect(agendaBalance([], 5).status).toBe("vazia");
  });

  it("avisa quando o reservado fica abaixo da meta", () => {
    addSlot({ ...base, weekday: 1, minutes: 60 });
    expect(agendaBalance(loadSlots(), 5).status).toBe("abaixo"); // 60min de 300min
  });

  it("reconhece quando a agenda bate com a meta", () => {
    addSlot({ ...base, weekday: 1, minutes: 150 });
    addSlot({ ...base, weekday: 3, minutes: 150 });
    const balance = agendaBalance(loadSlots(), 5);
    expect(balance.status).toBe("no-alvo");
    expect(balance.diff).toBe(0);
  });

  it("avisa quando a pessoa se sobrecarregou", () => {
    addSlot({ ...base, weekday: 1, minutes: 600 });
    expect(agendaBalance(loadSlots(), 5).status).toBe("acima");
  });
});
