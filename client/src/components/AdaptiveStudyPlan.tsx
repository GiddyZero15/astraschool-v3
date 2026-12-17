import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, BookOpenCheck, CircleCheck, Clock3, ExternalLink, LoaderCircle, PlayCircle, Sparkles } from "lucide-react";
import { completeWithLia } from "../lib/liaRuntime";
import { startJob } from "../lib/backgroundJobs";
import { useJob } from "../lib/useJob";
import { extractJson } from "../lib/courseBuilder";

export type StudyMaterial = { kind: "Vídeo" | "Documento" | "Laboratório"; title: string; url: string; purpose: string };
export type AdaptiveModule = { id: string; title: string; outcome: string; minutes: number; activities: string[]; materials: StudyMaterial[] };
export type AdaptiveSubject = { id: string; title: string; priority: "Agora" | "Em seguida" | "Depois"; reason: string; modules: AdaptiveModule[] };
export type AdaptivePlan = { title: string; focus: string; rationale: string; totalWeeks: number; subjects: AdaptiveSubject[]; createdAt: number };

type Profile = { name: string; goal: string; minutes: number; experience: string; style: string; tracks: readonly string[] };
const PLAN_KEY = "astraschool.adaptive.study.plan";

/**
 * A montagem do plano roda como trabalho em segundo plano (backgroundJobs),
 * fora desta tela: sair da página não interrompe, voltar reencontra o
 * andamento, o plano pronto ou o erro, e clicar de novo no meio não duplica
 * a chamada nem a cota.
 */
const TRABALHO_PLANO = "plano-adaptativo";
const stages = ["Interpretando o que você quer construir", "Localizando pré-requisitos e lacunas", "Priorizando matérias por impacto", "Montando módulos, prática e fontes"];

const materialSchema = { type: "object", additionalProperties: false, required: ["kind", "title", "url", "purpose"], properties: { kind: { type: "string", enum: ["Vídeo", "Documento", "Laboratório"] }, title: { type: "string" }, url: { type: "string" }, purpose: { type: "string" } } };
const moduleSchema = { type: "object", additionalProperties: false, required: ["id", "title", "outcome", "minutes", "activities", "materials"], properties: { id: { type: "string" }, title: { type: "string" }, outcome: { type: "string" }, minutes: { type: "integer" }, activities: { type: "array", minItems: 3, maxItems: 5, items: { type: "string" } }, materials: { type: "array", minItems: 2, maxItems: 3, items: materialSchema } } };
const subjectSchema = { type: "object", additionalProperties: false, required: ["id", "title", "priority", "reason", "modules"], properties: { id: { type: "string" }, title: { type: "string" }, priority: { type: "string", enum: ["Agora", "Em seguida", "Depois"] }, reason: { type: "string" }, modules: { type: "array", minItems: 2, maxItems: 5, items: moduleSchema } } };
const planSchema = { name: "plano_de_estudo_real", strict: true, schema: { type: "object", additionalProperties: false, required: ["title", "focus", "rationale", "totalWeeks", "subjects"], properties: { title: { type: "string" }, focus: { type: "string" }, rationale: { type: "string" }, totalWeeks: { type: "integer" }, subjects: { type: "array", minItems: 3, maxItems: 6, items: subjectSchema } } } };

function asRecord(value: unknown): Record<string, unknown> | null { return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null; }
function text(value: unknown, fallback = ""): string { return typeof value === "string" ? value.trim() : fallback; }
function validUrl(value: unknown): string | null { try { const url = new URL(text(value)); return url.protocol === "https:" ? url.href : null; } catch { return null; } }

export function normalizeAdaptivePlan(value: unknown): AdaptivePlan | null {
  const root = asRecord(value); const rawSubjects = root?.subjects;
  if (!root || !Array.isArray(rawSubjects)) return null;
  const subjects = rawSubjects.map((subject, subjectIndex) => {
    const raw = asRecord(subject); const modules = Array.isArray(raw?.modules) ? raw.modules.map((module, moduleIndex) => {
      const item = asRecord(module); const materials = Array.isArray(item?.materials) ? item.materials.map((material) => { const source = asRecord(material); const url = validUrl(source?.url); const kind = text(source?.kind); return url && ["Vídeo", "Documento", "Laboratório"].includes(kind) ? { kind: kind as StudyMaterial["kind"], title: text(source?.title, "Material recomendado"), url, purpose: text(source?.purpose, "Aprofundar este módulo.") } : null; }).filter((material): material is StudyMaterial => Boolean(material)) : [];
      const activities = Array.isArray(item?.activities) ? item.activities.map((activity) => text(activity)).filter(Boolean).slice(0, 5) : [];
      return { id: text(item?.id, `modulo-${subjectIndex}-${moduleIndex}`), title: text(item?.title, "Módulo de estudo"), outcome: text(item?.outcome, "Construir domínio prático."), minutes: Math.min(180, Math.max(15, Number(item?.minutes) || 45)), activities, materials };
    }).filter((module) => module.activities.length >= 2 && module.materials.length >= 2) : [];
    const priority = text(raw?.priority);
    return { id: text(raw?.id, `materia-${subjectIndex}`), title: text(raw?.title, "Matéria prioritária"), priority: (["Agora", "Em seguida", "Depois"].includes(priority) ? priority : "Em seguida") as AdaptiveSubject["priority"], reason: text(raw?.reason, "Escolhida a partir do seu objetivo atual."), modules };
  }).filter((subject) => subject.modules.length >= 2);
  if (subjects.length < 2) return null;
  return { title: text(root.title, "Seu plano de estudo"), focus: text(root.focus, "Prioridades definidas para o seu objetivo."), rationale: text(root.rationale, "A rota foi organizada a partir do contexto informado."), totalWeeks: Math.min(24, Math.max(1, Number(root.totalWeeks) || 4)), subjects, createdAt: Date.now() };
}

function readPlan(): AdaptivePlan | null { try { return normalizeAdaptivePlan(JSON.parse(localStorage.getItem(PLAN_KEY) ?? "")); } catch { return null; } }
export function getSavedAdaptivePlan(): AdaptivePlan | null { return readPlan(); }

export function AdaptiveStudyPlan({ profile, onSaveToNotebook, onPlanReady, onOpenModule, compact = false }: { profile: Profile; onSaveToNotebook: (entry: { title: string; body: string; tags: string[] }) => void; onPlanReady?: (plan: AdaptivePlan) => void; onOpenModule?: (id: string) => void; compact?: boolean }) {
  const [plan, setPlan] = useState<AdaptivePlan | null>(() => readPlan()); const [intent, setIntent] = useState(profile.goal); const [details, setDetails] = useState(""); const [stage, setStage] = useState(0); const [error, setError] = useState("");
  const summary = useMemo(() => plan ? plan.subjects.flatMap((subject) => subject.modules).length : 0, [plan]);
  // Andamento e erro da montagem vêm do trabalho em segundo plano: eles
  // sobrevivem à troca de página. O erro local é só a validação da meta
  // vazia, feita nesta tela antes de qualquer chamada.
  const trabalho = useJob(TRABALHO_PLANO);
  const running = trabalho?.status === "rodando";
  const errorMostrado = error || (trabalho?.status === "erro" ? (trabalho.error ?? "") : "");
  useEffect(() => { if (!running) return; setStage(0); const timers = stages.slice(1).map((_, index) => window.setTimeout(() => setStage(index + 1), (index + 1) * 900)); return () => timers.forEach(window.clearTimeout); }, [running]);
  useEffect(() => {
    if (trabalho?.status !== "pronto" && trabalho?.status !== "erro") return;
    setError("");
    if (trabalho.status !== "pronto") return;
    // O plano já foi guardado dentro do trabalho; aqui a tela relê e entrega
    // — tenha ele terminado nesta tela ou com a pessoa em outra página. Sem
    // isto, sair no meio fazia o onPlanReady nunca disparar.
    const guardado = readPlan();
    if (guardado) { setPlan(guardado); onPlanReady?.(guardado); }
    // onPlanReady é do pai e pode mudar a cada desenho; o que importa é o
    // trabalho ter terminado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trabalho?.status, trabalho?.finishedAt]);
  function buildPlan() {
    if (!intent.trim()) { setError("Conte o que você quer construir ou aprender para a LIA decidir as matérias necessárias."); return; }
    if (running) return;
    setError("");
    const request = `Você deve montar um CURSO pessoal completo, não sugerir uma trilha genérica. Meta do estudante: ${intent.trim()}. Detalhes adicionais: ${details.trim() || "não informou"}. Tempo diário: ${profile.minutes} minutos. Nível: ${profile.experience}. Preferência: ${profile.style}. Primeiro deduza as competências e pré-requisitos necessários para a meta, mesmo que não tenham sido citados. Em seguida produza de 3 a 6 matérias em ordem de impacto, cada uma com 2 a 5 módulos progressivos. Todo módulo precisa ter: resultado verificável, 3 a 5 ações concretas, pelo menos 2 links HTTPS públicos que funcionem (documentação oficial, vídeo educativo de canal reconhecido ou laboratório seguro), com explicação do porquê de cada fonte. Não use títulos vagos como "Introdução" ou "Conceitos básicos". Inclua vídeos apenas quando ajudarem a demonstrar, e laboratório quando a prática puder ser segura. Para segurança, mantenha somente orientação defensiva, ética e autorizada.`;
    // O trabalho vive fora do React e o plano é guardado dentro dele: sair
    // da página no meio não perde a montagem nem deixa a tela parada ao
    // voltar.
    void startJob(TRABALHO_PLANO, "A LIA está montando seu plano", async () => {
      try {
        const response = await completeWithLia({ task: "plan", temperature: 0.15, maxTokens: 7600, responseFormat: { type: "json_schema", json_schema: planSchema }, messages: [{ role: "system", content: "Você é a LIA, arquiteta pedagógica da ASTRASCHOOL. Responda somente JSON rigorosamente conforme o esquema. Você cria matérias e módulos novos a partir da meta, com fontes reais e atividades específicas." }, { role: "user", content: request }] });
        const parsed = normalizeAdaptivePlan(extractJson(response.text));
        if (!parsed) throw new Error("Plano incompleto");
        localStorage.setItem(PLAN_KEY, JSON.stringify(parsed));
        return parsed.title;
      } catch {
        // A mensagem já vai pronta no erro do trabalho.
        throw new Error("A LIA não conseguiu fechar um plano completo agora. Nenhuma grade vazia foi salva; tente novamente em alguns instantes.");
      }
    }).catch(() => undefined);
  }
  function savePlanToNotebook() { if (!plan) return; const body = [plan.focus, "", ...plan.subjects.map((subject) => `# ${subject.title} — ${subject.priority}\n${subject.reason}\n${subject.modules.map((module) => `- ${module.title}: ${module.outcome}`).join("\n")}`)].join("\n\n"); onSaveToNotebook({ title: plan.title, body, tags: ["roteiro", "prioridades", "lia"] }); }
  return <section className={`lia-builder ${compact ? "compact" : ""}`} aria-live="polite"><div className="lia-builder-intro"><span><Sparkles size={15} /> CRIAR COM A LIA</span><h2>{plan ? "Mude a meta. A LIA refaz a estrutura." : "O que você quer conseguir construir?"}</h2><p>A LIA parte da sua meta, encontra o que realmente vem antes e cria as matérias, módulos, prática e fontes que faltam.</p></div><div className="lia-brief"><label><span>Sua meta</span><textarea value={intent} onChange={(event) => setIntent(event.target.value)} placeholder="Ex.: Quero aprender a criar um sistema de estoque com Python e banco de dados para a faculdade." /></label><label><span>Contexto que ajuda a LIA (opcional)</span><input value={details} onChange={(event) => setDetails(event.target.value)} placeholder="Ex.: tenho prova em 6 semanas, já sei variáveis e consigo estudar 1h/dia." /></label><div className="lia-brief-meta"><small>{profile.minutes} min/dia · {profile.experience} · {profile.style}</small><button className="lia-create-button" onClick={buildPlan} disabled={running}>{running ? <><LoaderCircle className="spin" size={18} /> Construindo sua estrutura</> : <><Sparkles size={18} /> Criar matérias e módulos</>}</button></div></div>{running && <div className="lia-research"><header><span>A LIA está preparando seu curso</span><b>{stage + 1}/{stages.length}</b></header><div><i style={{ width: `${((stage + 1) / stages.length) * 100}%` }} /></div><ol>{stages.map((item, index) => <li className={index <= stage ? "active" : ""} key={item}>{index < stage ? <CircleCheck size={15} /> : <b>{index + 1}</b>}{item}</li>)}</ol><small>Você vê o raciocínio pedagógico da preparação, não detalhes técnicos da IA.</small></div>}{errorMostrado && <p className="lia-builder-error">{errorMostrado}</p>}{plan && <div className="lia-blueprint"><header><div><span>PLANO PRONTO · {summary} MÓDULOS</span><h3>{plan.title}</h3><p>{plan.focus}</p></div><button onClick={savePlanToNotebook}><BookOpenCheck size={16} /> Salvar no caderno</button></header><p className="lia-blueprint-rationale">{plan.rationale}</p><div className="lia-subject-grid">{plan.subjects.map((subject) => <article key={subject.id}><header><span className={`priority ${subject.priority.toLowerCase().replace(" ", "-")}`}>{subject.priority}</span><h4>{subject.title}</h4><p>{subject.reason}</p></header>{subject.modules.map((module, index) => <section key={module.id}><div><small>M{String(index + 1).padStart(2, "0")} · <Clock3 size={12} /> {module.minutes} min</small><b>{module.title}</b><p>{module.outcome}</p></div><button onClick={() => onOpenModule?.(module.id)}><ArrowRight size={16} /> Estudar módulo</button><div className="lia-material-count">{module.materials.some((material) => material.kind === "Vídeo") && <span><PlayCircle size={13} /> vídeo</span>}<span><ExternalLink size={13} /> {module.materials.length} fontes</span></div></section>)}</article>)}</div></div>}</section>;
}
