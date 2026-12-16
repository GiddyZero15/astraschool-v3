import React, { useState } from "react";
import { BarChart } from "./BarChart";
import { Planilha } from "./Planilha";
import { PLANILHA_FINANCAS_KEY, planilhaDeFinancas } from "../lib/planilha";
import { CalendarDays, Check, Plus, Trash2, Wallet } from "lucide-react";
import {
  WEEKDAYS,
  WEEKDAY_SHORT,
  addSlot,
  agendaBalance,
  daysKeptLastWeek,
  isDoneToday,
  loadSlots,
  removeSlot,
  slotsOfDay,
  toggleDone,
  weeklyMinutes,
  type StudySlot,
} from "../lib/agenda";
import {
  CATEGORIES,
  addEntry,
  formatMoney,
  loadEntries,
  parseAmount,
  removeEntry,
  studyShare,
  summarize,
  upcoming,
  type FinanceEntry,
} from "../lib/finance";
import { getProfile } from "../lib/learner";

type Tab = "estudo" | "financas";

export function AgendaView() {
  const [tab, setTab] = useState<Tab>("estudo");
  return (
    <section className="nova-view agenda">
      <header className="nova-page-head">
        <div>
          <span>ORGANIZAÇÃO</span>
          <h1>Sua agenda</h1>
          <p>Quando estudar e quanto isso custa — as duas coisas num lugar só.</p>
        </div>
        <CalendarDays size={28} />
      </header>

      <div className="agenda-tabs">
        <button className={tab === "estudo" ? "active" : ""} onClick={() => setTab("estudo")}>
          <CalendarDays size={15} /> Estudo
        </button>
        <button className={tab === "financas" ? "active" : ""} onClick={() => setTab("financas")}>
          <Wallet size={15} /> Finanças
        </button>
      </div>

      {tab === "estudo" ? <StudyAgenda /> : <FinanceAgenda />}
    </section>
  );
}

/* ================================ ESTUDO ================================== */

function StudyAgenda() {
  const [slots, setSlots] = useState<StudySlot[]>(() => loadSlots());
  const [weekday, setWeekday] = useState(1);
  const [start, setStart] = useState("19:00");
  const [minutes, setMinutes] = useState(60);
  const [subject, setSubject] = useState("");

  const goal = getProfile()?.weeklyHours ?? 5;
  const balance = agendaBalance(slots, goal);
  const kept = daysKeptLastWeek(slots);
  const today = new Date().getDay();

  const BALANCE_TEXT: Record<typeof balance.status, string> = {
    vazia: "Sua semana está vazia — reserve ao menos um horário para começar.",
    abaixo: `Você reservou menos do que sua meta de ${goal}h por semana.`,
    "no-alvo": "Sua semana está no tamanho da sua meta.",
    acima: "Você reservou bem mais que sua meta — cuidado para não abandonar na terceira semana.",
  };

  function create() {
    if (!subject.trim()) return;
    setSlots(addSlot({ weekday, start, minutes, subject: subject.trim() }));
    setSubject("");
  }

  return (
    <>
      <div className="agenda-summary">
        <div><b>{Math.round(weeklyMinutes(slots) / 6) / 10}h</b><span>reservadas na semana</span></div>
        <div><b>{goal}h</b><span>sua meta</span></div>
        <div><b>{kept}/7</b><span>dias cumpridos</span></div>
      </div>
      <p className={`agenda-hint status-${balance.status}`}>{BALANCE_TEXT[balance.status]}</p>

      {/* A semana desenhada: minutos reservados por dia, com hoje em destaque.
          Antes so havia o total da semana, que nao mostra onde esta o buraco. */}
      <div className="agenda-block agenda-grafico">
        <span className="nx-label on">MINUTOS RESERVADOS POR DIA</span>
        <BarChart
          barras={WEEKDAY_SHORT.map((dia, i) => ({
            rotulo: dia,
            valor: slotsOfDay(slots, i).reduce((soma, slot) => soma + slot.minutes, 0),
            destaque: i === new Date().getDay(),
          }))}
          unidade="min"
          vazio="Marque um horario para a semana aparecer aqui."
        />
      </div>

      <div className="agenda-form">
        <select value={weekday} onChange={(e) => setWeekday(Number(e.target.value))} aria-label="Dia da semana">
          {WEEKDAYS.map((day, index) => <option key={day} value={index}>{day}</option>)}
        </select>
        <input type="time" value={start} onChange={(e) => setStart(e.target.value)} aria-label="Horário" />
        <input
          type="number" min={10} max={300} step={5} value={minutes}
          onChange={(e) => setMinutes(Number(e.target.value))} aria-label="Duração em minutos"
        />
        <input
          value={subject} onChange={(e) => setSubject(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") create(); }}
          placeholder="O que vai estudar?" aria-label="Assunto"
        />
        <button onClick={create} disabled={!subject.trim()}><Plus size={15} /> Reservar</button>
      </div>

      <div className="agenda-week">
        {WEEKDAYS.map((day, index) => {
          const daySlots = slotsOfDay(slots, index);
          return (
            <div className={`agenda-day ${index === today ? "is-today" : ""}`} key={day}>
              <div className="agenda-day-head">
                <b>{WEEKDAY_SHORT[index]}</b>
                {index === today && <span>hoje</span>}
              </div>
              {daySlots.length === 0 && <p className="agenda-free">livre</p>}
              {daySlots.map((slot) => {
                const done = isDoneToday(slot);
                return (
                  <div className={`agenda-slot ${done ? "done" : ""}`} key={slot.id}>
                    <button
                      className={`agenda-check ${done ? "on" : ""}`}
                      onClick={() => setSlots(toggleDone(slot.id))}
                      title={done ? "Desmarcar" : "Marcar como cumprido hoje"}
                      aria-label={done ? "Desmarcar" : "Marcar como cumprido"}
                    >
                      <Check size={12} />
                    </button>
                    <div>
                      <b>{slot.subject}</b>
                      <small>{slot.start} · {slot.minutes}min</small>
                    </div>
                    <button className="agenda-remove" onClick={() => setSlots(removeSlot(slot.id))} aria-label="Remover">
                      <Trash2 size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </>
  );
}

/* =============================== FINANÇAS ================================= */

function FinanceAgenda() {
  const [entries, setEntries] = useState<FinanceEntry[]>(() => loadEntries());
  const [kind, setKind] = useState<"entrada" | "saida">("saida");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<string>("estudo");
  const [dueDay, setDueDay] = useState(10);
  const [recurring, setRecurring] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const summary = summarize(entries);
  const share = studyShare(entries);
  const next = upcoming(entries, 7);

  function create() {
    const cents = parseAmount(amount);
    if (!description.trim() || cents === null || cents === 0) {
      setError("Informe uma descrição e um valor válido.");
      return;
    }
    setError(null);
    setEntries(addEntry({ kind, description: description.trim(), cents, category, dueDay, recurring }));
    setDescription("");
    setAmount("");
  }

  return (
    <>
      <div className="agenda-summary">
        <div><b className="tone-green">{formatMoney(summary.income)}</b><span>entradas</span></div>
        <div><b className="tone-red">{formatMoney(summary.expense)}</b><span>saídas</span></div>
        <div><b className={summary.balance >= 0 ? "tone-steel" : "tone-red"}>{formatMoney(summary.balance)}</b><span>saldo</span></div>
        <div><b className="tone-violet">{formatMoney(summary.fixedExpense)}</b><span>fixo mensal</span></div>
      </div>

      {summary.expense > 0 && (
        <p className="agenda-hint status-no-alvo">
          {share.percent}% do que você gasta vai para estudo ({formatMoney(share.cents)}).
        </p>
      )}

      <div className="agenda-form finance">
        <select value={kind} onChange={(e) => setKind(e.target.value as "entrada" | "saida")} aria-label="Tipo">
          <option value="saida">Saída</option>
          <option value="entrada">Entrada</option>
        </select>
        <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Descrição" aria-label="Descrição" />
        <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="R$ 0,00" aria-label="Valor" inputMode="decimal" />
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Categoria">
          {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <input type="number" min={1} max={31} value={dueDay} onChange={(e) => setDueDay(Number(e.target.value))} aria-label="Dia do vencimento" />
        <label className="agenda-recurring">
          <input type="checkbox" checked={recurring} onChange={(e) => setRecurring(e.target.checked)} />
          <span>todo mês</span>
        </label>
        <button onClick={create}><Plus size={15} /> Lançar</button>
      </div>

      {error && <p className="course-error">{error}</p>}

      {/* A planilha das financas: mesma grade do mercado, semeada com os
          lancamentos do aluno e com a LIA podendo operar nela. */}
      <div className="agenda-block agenda-planilha">
        <Planilha
          precos={{}}
          posicoes={[]}
          chave={PLANILHA_FINANCAS_KEY}
          titulo="PLANILHA · FINANCAS"
          contexto="orcamento pessoal: entradas, saidas e o quanto do gasto vai para estudo"
          semente={() => planilhaDeFinancas(entries)}
        />
      </div>

      {next.length > 0 && (
        <div className="agenda-block">
          <div className="stats-block-head"><span>Próximos 7 dias</span><b>{next.length}</b></div>
          <div className="agenda-next">
            {next.map((entry) => (
              <div className="agenda-next-item" key={entry.id}>
                <span className={`agenda-when ${entry.inDays <= 1 ? "soon" : ""}`}>
                  {entry.inDays === 0 ? "hoje" : entry.inDays === 1 ? "amanhã" : `em ${entry.inDays}d`}
                </span>
                <b>{entry.description}</b>
                <span className={entry.kind === "entrada" ? "tone-green" : "tone-red"}>
                  {entry.kind === "entrada" ? "+" : "−"} {formatMoney(entry.cents)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {summary.byCategory.length > 0 && (
        <div className="agenda-block">
          <div className="stats-block-head"><span>Para onde vai o dinheiro</span><b>{formatMoney(summary.expense)}</b></div>
          <div className="stats-bars">
            {summary.byCategory.map((item) => (
              <div className="stats-bar" key={item.category}>
                <span className="stats-bar-label">{item.label}</span>
                <div className="stats-bar-track"><i style={{ width: `${Math.max(2, item.percent)}%` }} /></div>
                <span className="stats-bar-value">{item.percent}%</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {entries.length > 0 && (
        <div className="agenda-block">
          <div className="stats-block-head"><span>Lançamentos</span><b>{entries.length}</b></div>
          <div className="agenda-entries">
            {entries.map((entry) => (
              <div className="agenda-entry" key={entry.id}>
                <span className={`agenda-dot ${entry.kind}`} />
                <div>
                  <b>{entry.description}</b>
                  <small>
                    {CATEGORIES.find((c) => c.id === entry.category)?.label ?? entry.category} · dia {entry.dueDay}
                    {entry.recurring ? " · todo mês" : ""}
                  </small>
                </div>
                <span className={entry.kind === "entrada" ? "tone-green" : "tone-red"}>{formatMoney(entry.cents)}</span>
                <button className="agenda-remove" onClick={() => setEntries(removeEntry(entry.id))} aria-label="Remover">
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
