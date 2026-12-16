import React, { useEffect, useMemo, useState } from "react";
import { BookMarked, FilePlus2, Save, Search, Tag, Trash2 } from "lucide-react";
import { getSavedAdaptivePlan } from "./AdaptiveStudyPlan";
import { parseSavedLessons, SAVED_LESSONS_KEY } from "../lib/studyPersistence";
import { Resources } from "./Resources";
import { RichText } from "./RichText";
import { getProfile } from "../lib/learner";

export type NotebookDraft = { title: string; body: string; tags?: string[]; createdAt?: number };
export type NotebookEntry = Omit<NotebookDraft, "tags"> & { id: string; tags: string[]; createdAt: number; updatedAt: number };
const NOTEBOOK_KEY = "astraschool.notebook.entries";
const LEGACY_NOTES_KEY = "atlas-v2-notes";

export function readNotebookEntries(raw = localStorage.getItem(NOTEBOOK_KEY)): NotebookEntry[] {
  try { const data = JSON.parse(raw ?? "[]"); return Array.isArray(data) ? data.filter((item) => item && typeof item.title === "string" && typeof item.body === "string").map((item) => ({ id: typeof item.id === "string" ? item.id : crypto.randomUUID(), title: item.title, body: item.body, tags: Array.isArray(item.tags) ? item.tags.filter((tag: unknown) => typeof tag === "string") : [], createdAt: Number(item.createdAt) || Date.now(), updatedAt: Number(item.updatedAt) || Date.now() })) : []; } catch { return []; }
}

export function readLegacyAtlasNotes(raw = localStorage.getItem(LEGACY_NOTES_KEY)): NotebookEntry[] {
  try { const data = JSON.parse(raw ?? "{}"); if (!data || typeof data !== "object" || Array.isArray(data)) return []; return Object.entries(data).filter(([, body]) => typeof body === "string" && body.trim()).map(([key, body]) => ({ id: `atlas-${key}`, title: key === "scenario" ? "Roteiro de cenário defensivo" : `Anotação de aula · ${key.replace(/-/g, " ")}`, body: body as string, tags: key === "scenario" ? ["defesa", "cenário"] : ["anotação", "aula"], createdAt: 0, updatedAt: 0 })); } catch { return []; }
}

export function readLegacyPlanEntry(): NotebookEntry[] { const plan = getSavedAdaptivePlan(); if (!plan) return []; const body = [plan.focus, "", plan.rationale, "", ...plan.subjects.map((subject) => `# ${subject.title} — ${subject.priority}\n${subject.reason}\n${subject.modules.map((module) => `- ${module.title}: ${module.outcome}`).join("\n")}`)].join("\n"); return [{ id: "legacy-adaptive-plan", title: plan.title, body, tags: ["roteiro", "lia", "prioridades"], createdAt: plan.createdAt, updatedAt: plan.createdAt }]; }

export function readLegacyGeneratedLessons(raw = localStorage.getItem(SAVED_LESSONS_KEY)): NotebookEntry[] { return parseSavedLessons(raw).map((lesson) => ({ id: `legacy-lesson-${lesson.id}`, title: lesson.title, body: lesson.markdown, tags: ["aula", "lia", lesson.topic], createdAt: lesson.createdAt, updatedAt: lesson.createdAt })); }

function legacyCodeBody(raw: string | null): string | null { if (!raw?.trim()) return null; try { const parsed = JSON.parse(raw) as unknown; if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) { const item = parsed as Record<string, unknown>; if (typeof item.code === "string") return `${item.code}${typeof item.output === "string" ? `\n\nSaída registrada:\n${item.output}` : ""}`; } } catch { /* texto simples pode ser código legado */ } return /(?:function|const |let |var |def |class |console\.log|print\()/.test(raw) ? raw : null; }

export function readLegacyCodeEntries(storage: Pick<Storage, "length" | "key" | "getItem"> = localStorage): NotebookEntry[] { const entries: NotebookEntry[] = []; for (let index = 0; index < storage.length; index += 1) { const key = storage.key(index); if (!key || !/(?:code|workspace|practice|snippet|editor)/i.test(key) || key.startsWith("astraschool.notebook")) continue; const body = legacyCodeBody(storage.getItem(key)); if (!body) continue; entries.push({ id: `legacy-code-${key}`, title: `Prática recuperada · ${key.replace(/[._-]+/g, " ")}`, body, tags: ["código", "prática", "histórico"], createdAt: 0, updatedAt: 0 }); } return entries; }

export function readAllNotebookEntries(): NotebookEntry[] { const own = readNotebookEntries(); const ownIds = new Set(own.map((entry) => entry.id)); return [...own, ...[...readLegacyAtlasNotes(), ...readLegacyPlanEntry(), ...readLegacyGeneratedLessons(), ...readLegacyCodeEntries()].filter((entry) => !ownIds.has(entry.id))]; }

function persist(entries: NotebookEntry[]) { localStorage.setItem(NOTEBOOK_KEY, JSON.stringify(entries)); }

export function Notebook({ seed }: { seed: NotebookDraft | null }) {
  const [entries, setEntries] = useState<NotebookEntry[]>(() => readAllNotebookEntries());
  const [selectedId, setSelectedId] = useState<string | null>(() => entries[0]?.id ?? null);
  const [title, setTitle] = useState(""); const [body, setBody] = useState(""); const [tags, setTags] = useState(""); const [query, setQuery] = useState("");
  // Aulas e revisões chegam em markdown: ler formatado é muito melhor que ver o texto cru.
  const [reading, setReading] = useState(true);
  const selected = entries.find((entry) => entry.id === selectedId) ?? null;
  const visible = useMemo(() => entries.filter((entry) => `${entry.title} ${entry.body} ${entry.tags.join(" ")}`.toLowerCase().includes(query.toLowerCase())), [entries, query]);

  // O que chega de outra tela ("Guardar no caderno") é GRAVADO na hora — antes
  // isto só preenchia o editor, e o conteúdo se perdia se o aluno saísse.
  useEffect(() => {
    if (!seed?.body && !seed?.title) return;
    const stamp = seed.createdAt ?? Date.now();
    const entry: NotebookEntry = {
      id: crypto.randomUUID(),
      title: seed.title?.trim() || "Nota sem título",
      body: seed.body ?? "",
      tags: (seed.tags ?? []).map((tag) => tag.trim()).filter(Boolean).slice(0, 8),
      createdAt: stamp,
      updatedAt: stamp,
    };
    setEntries((current) => {
      // evita duplicar se o mesmo envio for reprocessado
      if (current.some((item) => item.createdAt === stamp && item.title === entry.title)) return current;
      const next = [entry, ...current];
      persist(next);
      return next;
    });
    setSelectedId(entry.id);
    setTitle(entry.title);
    setBody(entry.body);
    setTags(entry.tags.join(", "));
  }, [seed?.createdAt]);
  useEffect(() => { if (!selected) return; setTitle(selected.title); setBody(selected.body); setTags(selected.tags.join(", ")); }, [selectedId]);

  function createNote() { setSelectedId(null); setTitle(""); setBody(""); setTags(""); }
  function saveNote() {
    if (!title.trim() && !body.trim()) return;
    const stamp = Date.now(); const nextTags = tags.split(",").map((tag) => tag.trim()).filter(Boolean).slice(0, 8);
    const entry: NotebookEntry = selected ? { ...selected, title: title.trim() || "Nota sem título", body, tags: nextTags, updatedAt: stamp } : { id: crypto.randomUUID(), title: title.trim() || "Nota sem título", body, tags: nextTags, createdAt: stamp, updatedAt: stamp };
    const next = selected ? entries.map((item) => item.id === entry.id ? entry : item) : [entry, ...entries]; setEntries(next); persist(next); setSelectedId(entry.id);
  }
  function deleteNote() { if (!selected) return; const next = entries.filter((entry) => entry.id !== selected.id); setEntries(next); persist(next); setSelectedId(next[0]?.id ?? null); if (!next.length) createNote(); }

  return <section className="notebook"><header><div><span className="studio-eyebrow"><BookMarked size={14} /> Caderno de estudo</span><h2>Guarde o que você descobriu.</h2><p>Roteiros, respostas, exemplos e códigos ficam reunidos aqui para você retomar sem depender de uma nova conversa.</p></div><button className="studio-primary" onClick={createNote}><FilePlus2 size={16} /> Nova página</button></header><div className="notebook-layout"><aside><label className="notebook-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar no caderno" /></label><div className="notebook-list">{visible.length ? visible.map((entry) => <button className={entry.id === selectedId ? "active" : ""} onClick={() => setSelectedId(entry.id)} key={entry.id}><b>{entry.title}</b><span>{new Date(entry.updatedAt).toLocaleDateString("pt-BR")}</span><small>{entry.tags.slice(0, 3).join(" · ") || "anotação"}</small></button>) : <p className="notebook-empty">Ainda não há uma página com esse termo.</p>}</div></aside><article><label><span>Título</span><input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ex.: O que entendi sobre funções" /></label><label><span>Conteúdo<button type="button" className="notebook-mode" onClick={() => setReading((v) => !v)}>{reading ? "editar" : "ler formatado"}</button></span>{reading && body.trim() ? <div className="notebook-reader"><RichText text={body} /></div> : <textarea value={body} onChange={(event) => setBody(event.target.value)} onFocus={() => setReading(false)} placeholder="Escreva com suas palavras. Use este espaço para guardar dúvidas, decisões, explicações e trechos de código." />}</label><label><span><Tag size={14} /> Etiquetas separadas por vírgula</span><input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="javascript, revisão, dúvida" /></label><footer><button className="studio-primary" onClick={saveNote}><Save size={16} /> Salvar no caderno</button>{selected && <button className="studio-danger" onClick={deleteNote}><Trash2 size={15} /> Excluir página</button>}</footer><Resources topic={title || "programação"} language={getProfile()?.language ?? "Python"} /></article></div></section>;
}
