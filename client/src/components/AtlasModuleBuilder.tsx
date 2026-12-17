import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, BookOpenCheck, Boxes, Check, CheckCircle2, ChevronRight, CircleAlert, ClipboardList, Copy, Cpu, FileInput, FileOutput, Gauge, GitBranch, Layers, LoaderCircle, Network, Scale, Send, ShieldCheck, Sparkles, Wrench } from "lucide-react";
import { Diagram } from "./Diagram";
import { completeWithLia } from "../lib/liaRuntime";
import { buildWithAtlas } from "../lib/atlasRuntime";
import { startJob } from "../lib/backgroundJobs";
import { useJob } from "../lib/useJob";
import { extractJson } from "../lib/courseBuilder";
import { gerarCodigoDaPonte } from "../lib/atlasBridge";
import { useMotores } from "../lib/motoresCatalogo";
import { MotoresDoAtlas } from "./CatalogoDeMotores";
import "../atlas-builder.css";

export type AtlasIntent = {
  objective: string;
  context: string;
  availableInputs: string[];
  constraints: string[];
  expectedResult: string;
  successCriteria: string[];
  missingInformation: string[];
};
export type ModuleField = { name: string; type: string; required: boolean; format: string; description: string; defaultValue: string | null };
export type ModuleRule = { name: string; condition: string; behavior: string };
export type ModuleOutput = { name: string; type: string; format: string; description: string; condition: string };
export type BuiltModule = {
  id: string;
  version: string;
  createdAt: number;
  status: "ready" | "needs-information";
  intent: AtlasIntent;
  identity: { name: string; purpose: string; description: string; category: string };
  inputs: ModuleField[];
  processing: string[];
  rules: ModuleRule[];
  outputs: ModuleOutput[];
  flow: { input: string; processing: string; rules: string; result: string };
  dependencies: string[];
  validation: { completeInputs: boolean; coherentProcessing: boolean; completeRules: boolean; matchingOutputs: boolean; missingDependencies: string[]; runnable: boolean; summary: string };

  /**
   * As camadas técnicas — o que separa o Atlas do módulo da LIA.
   *
   * Opcionais porque módulo criado antes desta ampliação continua guardado no
   * navegador do aluno: sem isso, abrir um módulo antigo quebraria a tela.
   */
  architecture?: { diagram: string; explanation: string };
  flowDiagram?: string;
  layers?: Array<{ name: string; purpose: string; responsibilities: string[]; risks: string[] }>;
  decisions?: Array<{ decision: string; alternatives: string[]; tradeoff: string }>;
  metrics?: Array<{ name: string; how: string; target: string }>;
};

type Profile = { name: string; goal: string; minutes: number; experience: string; style: string; tracks: readonly string[] };
type Stage = "idle" | "lia" | "atlas" | "validate";

const STORAGE_KEY = "astraschool.atlas.dynamic.modules";

/**
 * A construção roda como trabalho em segundo plano (backgroundJobs), fora
 * desta tela: sair da página não interrompe nem deixa a tela fingindo que
 * nada acontece ao voltar — ela reencontra a etapa, o módulo pronto ou o
 * erro, e clicar de novo no meio não duplica a chamada nem a cota.
 */
const TRABALHO_ATLAS = "atlas:modulo";

const fieldSchema = { type: "object", additionalProperties: false, required: ["name", "type", "required", "format", "description", "defaultValue"], properties: { name: { type: "string" }, type: { type: "string" }, required: { type: "boolean" }, format: { type: "string" }, description: { type: "string" }, defaultValue: { type: ["string", "null"] } } };
const ruleSchema = { type: "object", additionalProperties: false, required: ["name", "condition", "behavior"], properties: { name: { type: "string" }, condition: { type: "string" }, behavior: { type: "string" } } };
const outputSchema = { type: "object", additionalProperties: false, required: ["name", "type", "format", "description", "condition"], properties: { name: { type: "string" }, type: { type: "string" }, format: { type: "string" }, description: { type: "string" }, condition: { type: "string" } } };
const intentSchema = { name: "lia_intencao_de_modulo", strict: true, schema: { type: "object", additionalProperties: false, required: ["objective", "context", "availableInputs", "constraints", "expectedResult", "successCriteria", "missingInformation"], properties: { objective: { type: "string" }, context: { type: "string" }, availableInputs: { type: "array", items: { type: "string" } }, constraints: { type: "array", items: { type: "string" } }, expectedResult: { type: "string" }, successCriteria: { type: "array", minItems: 1, items: { type: "string" } }, missingInformation: { type: "array", items: { type: "string" } } } } };

const string = (value: unknown) => typeof value === "string" ? value.trim() : "";
const record = (value: unknown): Record<string, unknown> | null => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
const strings = (value: unknown) => Array.isArray(value) ? value.map(string).filter(Boolean) : [];

export function normalizeBuiltModule(raw: unknown, intent: AtlasIntent, createdAt = Date.now()): BuiltModule | null {
  const root = record(raw);
  const identity = record(root?.identity);
  const flow = record(root?.flow);
  const validation = record(root?.validation);
  const inputs = Array.isArray(root?.inputs) ? root.inputs.map(record).filter(Boolean).map((item) => ({ name: string(item?.name), type: string(item?.type), required: Boolean(item?.required), format: string(item?.format), description: string(item?.description), defaultValue: typeof item?.defaultValue === "string" ? item.defaultValue : null })).filter((item) => item.name && item.type && item.description) : [];
  const rules = Array.isArray(root?.rules) ? root.rules.map(record).filter(Boolean).map((item) => ({ name: string(item?.name), condition: string(item?.condition), behavior: string(item?.behavior) })).filter((item) => item.name && item.condition && item.behavior) : [];
  const outputs = Array.isArray(root?.outputs) ? root.outputs.map(record).filter(Boolean).map((item) => ({ name: string(item?.name), type: string(item?.type), format: string(item?.format), description: string(item?.description), condition: string(item?.condition) })).filter((item) => item.name && item.type && item.description) : [];
  const processing = strings(root?.processing);
  const dependencies = strings(root?.dependencies);
  const missingDependencies = strings(validation?.missingDependencies);
  if (!identity || !flow || !validation || !string(identity.name) || !string(identity.purpose) || !inputs.length || processing.length < 2 || !rules.length || !outputs.length || !string(flow.input) || !string(flow.processing) || !string(flow.rules) || !string(flow.result)) return null;
  const baseValid = Boolean(validation.completeInputs) && Boolean(validation.coherentProcessing) && Boolean(validation.completeRules) && Boolean(validation.matchingOutputs) && !missingDependencies.length;
  return {
    id: `atlas-${createdAt}-${string(identity.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 38) || "modulo"}`,
    version: "1.0.0",
    createdAt,
    status: baseValid && Boolean(validation.runnable) ? "ready" : "needs-information",
    intent,
    identity: { name: string(identity.name), purpose: string(identity.purpose), description: string(identity.description), category: string(identity.category) || "Personalizado" },
    inputs,
    processing,
    rules,
    outputs,
    flow: { input: string(flow.input), processing: string(flow.processing), rules: string(flow.rules), result: string(flow.result) },
    dependencies,
    validation: { completeInputs: Boolean(validation.completeInputs), coherentProcessing: Boolean(validation.coherentProcessing), completeRules: Boolean(validation.completeRules), matchingOutputs: Boolean(validation.matchingOutputs), missingDependencies, runnable: Boolean(validation.runnable), summary: string(validation.summary) || "Validação concluída." },

    // Camadas técnicas: cada uma só entra se veio de verdade. Um bloco vazio
    // guardado agora viraria seção vazia na tela para sempre.
    ...(() => {
      const arquitetura = record(root?.architecture);
      const diagrama = string(arquitetura?.diagram);
      return diagrama ? { architecture: { diagram: diagrama, explanation: string(arquitetura?.explanation) } } : {};
    })(),
    ...(string(root?.flowDiagram) ? { flowDiagram: string(root?.flowDiagram) } : {}),
    ...(() => {
      const camadas = (Array.isArray(root?.layers) ? root.layers : []).map(record).filter(Boolean)
        .map((c) => ({ name: string(c?.name), purpose: string(c?.purpose), responsibilities: strings(c?.responsibilities), risks: strings(c?.risks) }))
        .filter((c) => c.name);
      return camadas.length ? { layers: camadas } : {};
    })(),
    ...(() => {
      const decisoes = (Array.isArray(root?.decisions) ? root.decisions : []).map(record).filter(Boolean)
        .map((d) => ({ decision: string(d?.decision), alternatives: strings(d?.alternatives), tradeoff: string(d?.tradeoff) }))
        .filter((d) => d.decision);
      return decisoes.length ? { decisions: decisoes } : {};
    })(),
    ...(() => {
      const metricas = (Array.isArray(root?.metrics) ? root.metrics : []).map(record).filter(Boolean)
        .map((m) => ({ name: string(m?.name), how: string(m?.how), target: string(m?.target) }))
        .filter((m) => m.name);
      return metricas.length ? { metrics: metricas } : {};
    })(),
  };
}

export function readBuiltModules(raw = localStorage.getItem(STORAGE_KEY)): BuiltModule[] {
  try {
    const data = JSON.parse(raw ?? "[]");
    return Array.isArray(data) ? data.filter((item): item is BuiltModule => Boolean(record(item)?.identity && Array.isArray(record(item)?.inputs))) : [];
  } catch { return []; }
}

function starterIntent(request: string, details: string, profile: Profile): AtlasIntent {
  const profileContext = [`nível ${profile.experience || "em evolução"}`, profile.minutes ? `${profile.minutes} minutos por dia` : "tempo ainda não definido", profile.goal && `objetivo pessoal: ${profile.goal}`].filter(Boolean).join("; ");
  return {
    objective: request.trim(),
    context: [details.trim(), profileContext].filter(Boolean).join(". "),
    availableInputs: ["descrição do estudante", profile.experience || "nível em evolução", profile.minutes ? `${profile.minutes} min/dia` : "ritmo flexível"],
    constraints: ["explicar com clareza", "incluir prática progressiva", "usar exemplos completos"],
    expectedResult: "Um módulo de estudo aprofundado, com sequência de aprendizagem, prática e critérios claros de evolução.",
    successCriteria: ["conceitos explicados em linguagem acessível", "exercícios práticos incluídos", "próximo passo definido"],
    missingInformation: [],
  };
}

export function intentMatchesRequest(intent: AtlasIntent, request: string) {
  const ignored = new Set(["me", "ajudar", "com", "quero", "aprender", "preciso", "para", "profissional", "forma", "sobre"]);
  const terms = request.toLocaleLowerCase("pt-BR").match(/[A-Za-zÀ-ÿ0-9]{3,}/g)?.filter((term) => !ignored.has(term)) ?? [];
  if (!terms.length) return true;
  const interpretedObjective = intent.objective.toLocaleLowerCase("pt-BR");
  return terms.some((term) => interpretedObjective.includes(term));
}

function explainError(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (/não está disponível|503|configuração local/i.test(message)) return "A LIA ainda não foi encontrada nesta abertura. Tente novamente em alguns segundos; seu pedido continua preenchido e nada foi perdido.";
  if (/limite|429/i.test(message)) return "A LIA está ocupada agora. Aguarde um momento e tente de novo; seu pedido não foi apagado.";
  if (/incompleta|estrutura/i.test(message)) return "A LIA respondeu, mas não entregou uma estrutura aproveitável. Tente novamente: vou manter sua descrição e refazer apenas a construção.";
  return "Não foi possível finalizar este módulo agora. Revise se deseja acrescentar um objetivo ou detalhe, mas você não precisa escrever termos técnicos.";
}

function ModuleDetail({ module, onSave }: { module: BuiltModule; onSave: (entry: { title: string; body: string; tags: string[] }) => void }) {
  const validationItems = [["Entradas definidas", module.validation.completeInputs], ["Processamento coerente", module.validation.coherentProcessing], ["Regras completas", module.validation.completeRules], ["Saídas correspondem ao objetivo", module.validation.matchingOutputs], ["Pode ser executado", module.validation.runnable]];
  const body = `# ${module.identity.name}\n\n${module.identity.description}\n\n## Entradas\n${module.inputs.map((item) => `- ${item.name} (${item.type}): ${item.description}`).join("\n")}\n\n## Processamento\n${module.processing.map((item, index) => `${index + 1}. ${item}`).join("\n")}\n\n## Regras\n${module.rules.map((item) => `- ${item.name}: ${item.behavior}`).join("\n")}\n\n## Saídas\n${module.outputs.map((item) => `- ${item.name}: ${item.description}`).join("\n")}`;
  return <section className="atlas-detail">
    <header>
      <div><span>MÓDULO CRIADO · v{module.version}</span><h2>{module.identity.name}</h2><p>{module.identity.description}</p><small>{module.identity.category} · {module.identity.purpose}</small></div>
      <div className={`atlas-status ${module.status}`}><ShieldCheck size={17} />{module.status === "ready" ? "Pronto para estudar" : "Falta uma informação"}</div>
    </header>
    <div className="atlas-intent"><Sparkles size={18} /><div><b>O que a LIA entendeu</b><p>{module.intent.objective}</p><small>Resultado esperado: {module.intent.expectedResult}</small></div></div>
    <div className="atlas-detail-grid">
      <article><h3><FileInput size={17} /> O que será usado</h3><div className="atlas-table">{module.inputs.map((item) => <div key={item.name}><b>{item.name}</b><span>{item.type} · {item.required ? "necessário" : "opcional"}</span><p>{item.description}</p><small>Formato: {item.format}{item.defaultValue ? ` · padrão: ${item.defaultValue}` : ""}</small></div>)}</div></article>
      <article><h3><Cpu size={17} /> Como você vai avançar</h3><ol>{module.processing.map((item) => <li key={item}>{item}</li>)}</ol><h3><Wrench size={17} /> Regras de progresso</h3>{module.rules.map((item) => <section className="atlas-rule" key={item.name}><b>{item.name}</b><p>Se {item.condition}</p><small>{item.behavior}</small></section>)}</article>
      <article><h3><FileOutput size={17} /> O que você terá ao final</h3>{module.outputs.map((item) => <section className="atlas-output" key={item.name}><b>{item.name}</b><span>{item.type} · {item.format}</span><p>{item.description}</p><small>Quando: {item.condition}</small></section>)}</article>
    </div>
    <section className="atlas-flow"><h3><GitBranch size={17} /> Caminho do módulo</h3><div><span>{module.flow.input}</span><ChevronRight /><span>{module.flow.processing}</span><ChevronRight /><span>{module.flow.rules}</span><ChevronRight /><span>{module.flow.result}</span></div></section>
    <section className="atlas-validation"><div><h3><CheckCircle2 size={17} /> Conferência do Atlas</h3><p>{module.validation.summary}</p></div><ul>{validationItems.map(([label, valid]) => <li className={valid ? "valid" : "invalid"} key={String(label)}>{valid ? <CheckCircle2 size={15} /> : <CircleAlert size={15} />}{label}</li>)}</ul>{module.validation.missingDependencies.length > 0 && <p className="atlas-missing">Para completar: {module.validation.missingDependencies.join(" · ")}</p>}</section>
    {/* As camadas técnicas. Cada bloco só aparece se a LIA entregou aquela
        parte — módulo antigo, criado antes desta ampliação, simplesmente não
        mostra a seção em vez de exibir uma caixa vazia. */}
    {module.architecture?.diagram && (
      <section className="atlas-camada">
        <h3><Network size={17} /> Arquitetura</h3>
        {module.architecture.explanation && <p className="atlas-camada-nota">{module.architecture.explanation}</p>}
        <Diagram code={module.architecture.diagram} title="Como as partes se ligam" />
      </section>
    )}

    {module.flowDiagram && (
      <section className="atlas-camada">
        <h3><GitBranch size={17} /> Fluxo de uso</h3>
        <Diagram code={module.flowDiagram} title="Do início ao fim" />
      </section>
    )}

    {module.layers && module.layers.length > 0 && (
      <section className="atlas-camada">
        <h3><Layers size={17} /> Camadas do sistema</h3>
        <div className="atlas-camadas">
          {module.layers.map((camada, i) => (
            <article key={i}>
              <b>{camada.name}</b>
              <p>{camada.purpose}</p>
              {camada.responsibilities.length > 0 && (
                <ul>{camada.responsibilities.map((r, ri) => <li key={ri}>{r}</li>)}</ul>
              )}
              {camada.risks.length > 0 && (
                <div className="atlas-riscos">
                  <span>Risco</span>
                  <ul>{camada.risks.map((r, ri) => <li key={ri}>{r}</li>)}</ul>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>
    )}

    {module.decisions && module.decisions.length > 0 && (
      <section className="atlas-camada">
        <h3><Scale size={17} /> Decisões técnicas</h3>
        <div className="atlas-decisoes">
          {module.decisions.map((decisao, i) => (
            <article key={i}>
              <b>{decisao.decision}</b>
              {decisao.alternatives.length > 0 && (
                <p className="atlas-alternativas"><span>Também dava para:</span> {decisao.alternatives.join(" · ")}</p>
              )}
              {/* O trade-off é o que torna a decisão honesta: toda escolha
                  técnica perde alguma coisa, e esconder isso vira propaganda. */}
              {decisao.tradeoff && <p className="atlas-tradeoff"><span>O que se perde:</span> {decisao.tradeoff}</p>}
            </article>
          ))}
        </div>
      </section>
    )}

    {module.metrics && module.metrics.length > 0 && (
      <section className="atlas-camada">
        <h3><Gauge size={17} /> Como medir se está funcionando</h3>
        <table className="atlas-metricas">
          <thead><tr><th>Métrica</th><th>Como medir</th><th>Alvo</th></tr></thead>
          <tbody>
            {module.metrics.map((metrica, i) => (
              <tr key={i}><td><b>{metrica.name}</b></td><td>{metrica.how}</td><td className="alvo">{metrica.target}</td></tr>
            ))}
          </tbody>
        </table>
      </section>
    )}

    <PonteParaLia module={module} />

    <details className="atlas-json"><summary>Ver estrutura do módulo</summary><pre>{JSON.stringify(module, null, 2)}</pre></details>
    <button className="atlas-save" onClick={() => onSave({ title: module.identity.name, body, tags: ["atlas", "módulo", module.identity.category.toLowerCase()] })}><BookOpenCheck size={16} /> Salvar no caderno</button>
  </section>;
}

/**
 * O código que leva este módulo para a LIA.
 *
 * O Atlas projeta o sistema; a LIA ensina. Sem esta ponte o aluno teria que
 * redigitar na LIA tudo o que o Atlas descobriu — e ela acabaria escrevendo um
 * curso genérico do assunto, não o curso DESTE sistema.
 */
function PonteParaLia({ module }: { module: BuiltModule }) {
  const codigo = useMemo(() => gerarCodigoDaPonte(module), [module]);
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(codigo);
    } catch {
      // Navegador pode recusar a área de transferência sem gesto reconhecido.
      // Selecionar o texto deixa o Ctrl+C funcionar mesmo assim — melhor que
      // um botão que não faz nada e não explica.
      const campo = document.getElementById(`ponte-${module.id}`) as HTMLTextAreaElement | null;
      campo?.select();
    }
    setCopiado(true);
    window.setTimeout(() => setCopiado(false), 2400);
  }

  return <section className="atlas-ponte">
    <h3><Send size={17} /> Levar este módulo para a LIA</h3>
    <p>
      Copie o código abaixo e cole no campo de assunto da aba <b>Módulos</b>. A LIA reconhece o
      módulo e escreve o curso completo em cima dele — as camadas, as decisões e as métricas
      daqui viram unidades e aulas, e o projeto final vira este sistema funcionando.
    </p>
    <textarea id={`ponte-${module.id}`} className="atlas-ponte-codigo" readOnly value={codigo} rows={3} spellCheck={false} aria-label="Código do módulo para a LIA" />
    <button type="button" onClick={() => void copiar()}>
      {copiado ? <><Check size={16} /> Código copiado</> : <><Copy size={16} /> Copiar código</>}
    </button>
  </section>;
}

export function AtlasModuleBuilder({ profile, onSaveToNotebook }: { profile: Profile; onSaveToNotebook: (entry: { title: string; body: string; tags: string[] }) => void }) {
  const [request, setRequest] = useState("");
  // Quais motores o Atlas vai tentar agora — o erro mais comum aqui era motor fora do ar.
  const motores = useMotores();
  const [details, setDetails] = useState("");
  const [modules, setModules] = useState<BuiltModule[]>(() => readBuiltModules());
  const [selectedId, setSelectedId] = useState<string | null>(() => readBuiltModules()[0]?.id ?? null);
  const [error, setError] = useState("");
  const selected = useMemo(() => modules.find((item) => item.id === selectedId) ?? modules[0] ?? null, [modules, selectedId]);

  // Etapa, aviso e erro da construção vêm do trabalho em segundo plano:
  // eles sobrevivem à troca de página. O erro local é só a validação do
  // pedido vazio, feita nesta tela antes de qualquer chamada.
  const trabalho = useJob(TRABALHO_ATLAS);
  const stage: Stage =
    trabalho?.status !== "rodando"
      ? "idle"
      : (trabalho.done ?? 0) >= 3
        ? "validate"
        : (trabalho.done ?? 0) >= 2
          ? "atlas"
          : "lia";
  const notice =
    trabalho?.status === "pronto" || trabalho?.status === "erro" ? trabalho.text : "";
  const errorMostrado =
    error || (trabalho?.status === "erro" ? (trabalho.error ?? "") : "");

  useEffect(() => {
    if (trabalho?.status !== "pronto" && trabalho?.status !== "erro") return;
    setError("");
    if (trabalho.status !== "pronto") return;
    // O módulo já foi guardado dentro do trabalho; aqui a tela relê a lista
    // e abre o resultado — tenha ele terminado nesta tela ou em outra aba.
    const guardados = readBuiltModules();
    setModules(guardados);
    if (guardados[0]) setSelectedId(guardados[0].id);
  }, [trabalho?.status, trabalho?.finishedAt]);

  function build() {
    if (!request.trim()) { setError("Conte o que você quer aprender ou construir. Uma frase curta já basta."); return; }
    if (stage !== "idle") return;
    setError("");
    const pedido = request;
    const detalhes = details;
    // O trabalho vive fora do React: a interpretação, a construção e o
    // salvamento acontecem dentro dele, relendo os módulos guardados na
    // hora de salvar para não apagar o que entrou na lista enquanto a
    // pessoa esperava (ou estava em outra página).
    void startJob(
      TRABALHO_ATLAS,
      "Entendendo seu pedido",
      async (onDelta, reporter) => {
        reporter.setProgress(1, 3);
        let intent: AtlasIntent;
        let aviso = "";
        try {
          const intentResponse = await completeWithLia({ task: "reasoning", temperature: 0.15, maxTokens: 2200, responseFormat: { type: "json_schema", json_schema: intentSchema }, messages: [{ role: "system", content: "Você é a LIA da ASTRASCHOOL. Transforme um pedido livre de estudo em uma intenção de módulo. O estudante pode escrever de modo informal ou curto. Infira um contexto razoável, mantenha a proposta profissional e retorne somente JSON estruturado." }, { role: "user", content: `Pedido: ${pedido}\nDetalhes opcionais: ${detalhes || "nenhum"}\nPerfil: nível ${profile.experience || "em evolução"}; ${profile.minutes || 45} min/dia; objetivo ${profile.goal || "não informado"}.` }] });
          // Tolerante a cerca de markdown e corte no fim: com JSON.parse cru, uma
          // interpretação boa embrulhada em ```json era descartada e o aluno
          // recebia a versão genérica feita a partir da frase dele.
          const interpreted = extractJson(intentResponse.text) as AtlasIntent;
          if (!intentMatchesRequest(interpreted, pedido)) throw new Error("A interpretação não corresponde ao tema pedido.");
          intent = interpreted;
        } catch {
          intent = starterIntent(pedido, detalhes, profile);
          aviso = "Usei sua descrição diretamente para estruturar o pedido. O Atlas vai completar o módulo agora.";
          // O aviso entra no texto do trabalho já aqui: se a construção
          // falhar depois, quem voltar para a página ainda lê o aviso
          // junto do erro, como lia antes.
          onDelta(aviso);
        }
        try {
          reporter.setLabel("Montando seu módulo");
          reporter.setProgress(2, 3);
          const spec = await buildWithAtlas(intent);
          reporter.setLabel("Conferindo a estrutura");
          reporter.setProgress(3, 3);
          const built = normalizeBuiltModule(spec, intent);
          if (!built) throw new Error("O Atlas recusou uma estrutura incompleta.");
          const next = [built, ...readBuiltModules().filter((item) => item.id !== built.id)].slice(0, 30);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
          return aviso || "Módulo pronto. Você pode estudar agora ou salvar a definição no caderno.";
        } catch (buildError) {
          // A mensagem já vai pronta no erro do trabalho.
          throw new Error(explainError(buildError));
        }
      },
      { total: 3 },
    ).catch(() => undefined);
  }

  const stageLabel = stage === "lia" ? "Entendendo seu pedido" : stage === "atlas" ? "Montando seu módulo" : "Conferindo a estrutura";
  return <section className="atlas-builder">
    <div className="atlas-builder-head"><div><span><Boxes size={15} /> ATLAS · CONSTRUÇÃO PERSONALIZADA</span><h1>Comece pelo que você quer aprender.</h1><p>Escreva do seu jeito. A LIA organiza a ideia e o Atlas transforma em um módulo completo para você estudar e guardar.</p></div><div className="atlas-count"><b>{modules.length}</b><span>módulos<br />construídos</span></div></div>
    <div className="atlas-request">
      <label><span>O que você quer aprender ou criar?</span><textarea value={request} onChange={(event) => setRequest(event.target.value)} placeholder="Ex.: Quero aprender JavaScript de forma profissional, com prática e projetos." /></label>
      <label><span>Tem algum detalhe importante? <em>Opcional</em></span><textarea value={details} onChange={(event) => setDetails(event.target.value)} placeholder="Ex.: Tenho 45 minutos por dia, já sei um pouco de lógica e quero me preparar para estágio." /></label>
      <button onClick={build} disabled={stage !== "idle"}>{stage === "idle" ? <><Sparkles size={18} /> Criar meu módulo de estudo</> : <><LoaderCircle className="spin" size={18} /> {stageLabel}</>}</button>
    </div>
    <MotoresDoAtlas catalogo={motores.catalogo} carregando={motores.carregando} erro={motores.erro} onAtualizar={motores.atualizar} />
    {stage !== "idle" && <div className="atlas-stages" aria-live="polite"><span className={stage === "lia" ? "active" : "done"}>1 · entende seu pedido</span><ArrowRight /><span className={stage === "atlas" ? "active" : stage === "validate" ? "done" : ""}>2 · organiza o módulo</span><ArrowRight /><span className={stage === "validate" ? "active" : ""}>3 · confere tudo</span></div>}
    {notice && <p className="atlas-notice" role="status"><CheckCircle2 size={17} /> {notice}</p>}
    {errorMostrado && <div className="atlas-error" role="alert"><CircleAlert size={18} /><div><b>Vamos resolver isso.</b><p>{errorMostrado}</p></div><button type="button" onClick={build}>Tentar novamente</button></div>}
    <div className="atlas-workspace"><aside><header><ClipboardList size={17} /><b>Seus módulos</b></header>{modules.length ? modules.map((item) => <button className={item.id === selected?.id ? "selected" : ""} onClick={() => setSelectedId(item.id)} key={item.id}><span className={item.status} /><div><b>{item.identity.name}</b><small>{item.identity.category} · {item.status === "ready" ? "pronto" : "aguarda dados"}</small></div><ChevronRight size={15} /></button>) : <p>Quando seu primeiro módulo estiver pronto, ele ficará salvo aqui para você continuar depois.</p>}</aside><main>{selected ? <ModuleDetail module={selected} onSave={onSaveToNotebook} /> : <div className="atlas-empty"><Network size={32} /><h2>Seu próximo módulo começa aqui.</h2><p>Descreva o que você quer aprender. A estrutura com conteúdo, prática e progresso aparecerá neste espaço.</p></div>}</main></div>
  </section>;
}
