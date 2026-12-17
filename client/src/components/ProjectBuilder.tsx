import React, { useEffect, useMemo, useState } from "react";
import { BookOpenCheck, Check, CheckCircle2, CircleAlert, Copy, Download, File, Folder, Hammer, ListChecks, LoaderCircle, Send, ShieldCheck, Sparkles, TriangleAlert } from "lucide-react";
import { buildWithProjectEngine } from "../lib/projectRuntime";
import { startJob } from "../lib/backgroundJobs";
import { useJob } from "../lib/useJob";
import { gerarCodigoDaPonteProjeto } from "../lib/projectBridge";
import { baixarZip, type EntradaDoZip } from "../lib/projectZip";
import { useMotores } from "../lib/motoresCatalogo";
import { MotoresDoAtlas } from "./CatalogoDeMotores";
import "../project-builder.css";

/**
 * O Construtor de projeto.
 *
 * Irmão do Atlas (`AtlasModuleBuilder.tsx`), com o mesmo fluxo — intenção →
 * especificação estruturada → conferência —, mas um objetivo diferente: o
 * Atlas desenha um MÓDULO para a LIA ensinar; aqui o resultado é um PROJETO
 * real, com árvore de pastas e arquivos que o aluno baixa e usa fora da
 * plataforma. As duas saídas convivem: o aluno pode baixar o .zip, levar o
 * projeto para a LIA explicar aula a aula, ou as duas coisas.
 */

export type ProjectArea = "engenharia" | "uefn";
export type ProjectIntent = { objective: string; context: string; area: ProjectArea; constraints: string[]; expectedResult: string };
export type ProjectStructureEntry = { path: string; kind: "pasta" | "arquivo"; description: string };
export type ProjectFileEntry = { path: string; content: string; description: string };
export type BuiltProject = {
  id: string;
  version: string;
  createdAt: number;
  status: "ready" | "needs-information";
  intent: ProjectIntent;
  identity: { name: string; purpose: string; description: string; area: ProjectArea; stack: string };
  structure: ProjectStructureEntry[];
  files: ProjectFileEntry[];
  setup: string[];
  risks: string[];
  validation: { completeStructure: boolean; filesMatchStructure: boolean; runnable: boolean; missingSteps: string[]; summary: string };
};

type Profile = { experience: string };
type Stage = "idle" | "construir" | "validate";

const STORAGE_KEY = "astraschool.construtor.projetos";

/**
 * A construção roda como trabalho em segundo plano (backgroundJobs), fora
 * desta tela — o mesmo caminho do Atlas: sair da página não interrompe,
 * voltar reencontra a etapa, o projeto pronto ou o erro, e clicar de novo
 * no meio não duplica a chamada nem a cota.
 */
const TRABALHO_PROJETO = "construtor:projeto";

const string = (value: unknown) => typeof value === "string" ? value.trim() : "";
const record = (value: unknown): Record<string, unknown> | null => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
const strings = (value: unknown) => Array.isArray(value) ? value.map(string).filter(Boolean) : [];
const kindOf = (value: unknown): "pasta" | "arquivo" => (value === "pasta" ? "pasta" : "arquivo");
const areaOf = (value: unknown): ProjectArea => (value === "uefn" ? "uefn" : "engenharia");

export function normalizeBuiltProject(raw: unknown, intent: ProjectIntent, createdAt = Date.now()): BuiltProject | null {
  const root = record(raw);
  const identity = record(root?.identity);
  const validation = record(root?.validation);
  const structure = Array.isArray(root?.structure) ? root.structure.map(record).filter(Boolean).map((item) => ({ path: string(item?.path), kind: kindOf(item?.kind), description: string(item?.description) })).filter((item) => item.path) : [];
  const files = Array.isArray(root?.files) ? root.files.map(record).filter(Boolean).map((item) => ({ path: string(item?.path), content: string(item?.content), description: string(item?.description) })).filter((item) => item.path) : [];
  if (!identity || !string(identity.name) || !string(identity.purpose) || !structure.length || !files.length) return null;
  const caminhosDaArvore = new Set(structure.map((item) => item.path));
  const filesMatch = files.every((item) => caminhosDaArvore.has(item.path));
  return {
    id: `projeto-${createdAt}-${string(identity.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 38) || "projeto"}`,
    version: "1.0.0",
    createdAt,
    status: Boolean(validation?.completeStructure) && filesMatch ? "ready" : "needs-information",
    intent,
    identity: { name: string(identity.name), purpose: string(identity.purpose), description: string(identity.description), area: areaOf(identity.area), stack: string(identity.stack) || "Não informado" },
    structure,
    files,
    setup: strings(root?.setup),
    risks: strings(root?.risks),
    validation: {
      completeStructure: Boolean(validation?.completeStructure),
      filesMatchStructure: filesMatch,
      runnable: Boolean(validation?.runnable),
      missingSteps: strings(validation?.missingSteps),
      summary: string(validation?.summary) || "Validação concluída.",
    },
  };
}

export function readBuiltProjects(raw = localStorage.getItem(STORAGE_KEY)): BuiltProject[] {
  try {
    const data = JSON.parse(raw ?? "[]");
    return Array.isArray(data) ? data.filter((item): item is BuiltProject => Boolean(record(item)?.identity && Array.isArray(record(item)?.structure))) : [];
  } catch { return []; }
}

function montarIntencao(request: string, details: string, area: ProjectArea, profile: Profile): ProjectIntent {
  return {
    objective: request.trim(),
    context: [details.trim(), `nível ${profile.experience || "em evolução"}`].filter(Boolean).join(". "),
    area,
    constraints: area === "uefn"
      ? ["Verse não roda fora do UEFN — arquivos .verse são código para colar no Verse Explorer", "passo a passo de montagem dentro do editor"]
      : ["código completo e executável, sem TODO escondido", "passo a passo real de instalação e execução"],
    expectedResult: "Um projeto real, com árvore de pastas e arquivos prontos, e o passo a passo para abrir ou montar.",
  };
}

function explainError(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (/não está disponível|503|configuração local/i.test(message)) return "A LIA ainda não foi encontrada nesta abertura. Tente novamente em alguns segundos; seu pedido continua preenchido e nada foi perdido.";
  if (/limite|429/i.test(message)) return "A LIA está ocupada agora. Aguarde um momento e tente de novo; seu pedido não foi apagado.";
  if (/incompleta|estrutura/i.test(message)) return "A LIA respondeu, mas não entregou uma estrutura aproveitável. Tente novamente: vou manter sua descrição e refazer apenas a construção.";
  return "Não foi possível finalizar este projeto agora. Revise se deseja acrescentar um objetivo ou detalhe.";
}

/** O LEIA-ME que vai sempre no zip, mesmo quando a LIA não escreveu um — o aluno nunca abre uma pasta muda. */
function gerarLeiaMe(projeto: BuiltProject): string {
  const linhas = [
    `# ${projeto.identity.name}`,
    ``,
    projeto.identity.description,
    ``,
    `**Área:** ${projeto.identity.area === "uefn" ? "UEFN · Verse" : "Engenharia"} · **Stack:** ${projeto.identity.stack}`,
    ``,
  ];
  if (projeto.identity.area === "uefn") {
    linhas.push(`> Verse não roda fora do UEFN. Os arquivos ".verse" aqui são o código para colar no Verse Explorer — isto não é um projeto para abrir direto.`, ``);
  }
  if (projeto.setup.length) linhas.push(`## Passo a passo`, ...projeto.setup.map((s, i) => `${i + 1}. ${s}`), ``);
  if (projeto.risks.length) linhas.push(`## Riscos`, ...projeto.risks.map((r) => `- ${r}`), ``);
  linhas.push(`## Gerado pela ASTRASCHOOL`, `Projeto desenhado no Construtor de projeto a partir do pedido: "${projeto.intent.objective}".`);
  return linhas.join("\n");
}

function entradasDoZip(projeto: BuiltProject): EntradaDoZip[] {
  return [
    { caminho: "LEIA-ME.md", conteudo: gerarLeiaMe(projeto) },
    ...projeto.files.map((arquivo) => ({ caminho: arquivo.path, conteudo: arquivo.content })),
  ];
}

function ArvoreDoProjeto({ structure }: { structure: ProjectStructureEntry[] }) {
  return (
    <ul className="projeto-arvore">
      {structure.map((item) => {
        const profundidade = item.path.split("/").length - 1;
        return (
          <li key={item.path} style={{ paddingLeft: `${profundidade * 18}px` }}>
            {item.kind === "pasta" ? <Folder size={14} /> : <File size={14} />}
            <b>{item.path.split("/").pop()}</b>
            {item.description && <small>{item.description}</small>}
          </li>
        );
      })}
    </ul>
  );
}

function ArquivoDoProjeto({ arquivo }: { arquivo: ProjectFileEntry }) {
  const [copiado, setCopiado] = useState(false);
  async function copiar() {
    try { await navigator.clipboard.writeText(arquivo.content); } catch { /* sem permissão de área de transferência */ }
    setCopiado(true);
    window.setTimeout(() => setCopiado(false), 2000);
  }
  return (
    <details className="projeto-arquivo">
      <summary><File size={13} /> {arquivo.path}{arquivo.description && <small>{arquivo.description}</small>}</summary>
      <pre><code>{arquivo.content || "(sem conteúdo — a descrição explica o que vai aqui)"}</code></pre>
      <button type="button" onClick={() => void copiar()}>{copiado ? <><Check size={13} /> Copiado</> : <><Copy size={13} /> Copiar</>}</button>
    </details>
  );
}

function PonteParaLiaDoProjeto({ project }: { project: BuiltProject }) {
  const codigo = useMemo(() => gerarCodigoDaPonteProjeto(project), [project]);
  const [copiado, setCopiado] = useState(false);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(codigo);
    } catch {
      const campo = document.getElementById(`ponte-projeto-${project.id}`) as HTMLTextAreaElement | null;
      campo?.select();
    }
    setCopiado(true);
    window.setTimeout(() => setCopiado(false), 2400);
  }
  return (
    <section className="projeto-ponte">
      <h3><Send size={17} /> Levar este projeto para a LIA explicar aula a aula</h3>
      <p>
        Copie o código abaixo e cole no campo de assunto da aba <b>Módulos</b>. A LIA reconhece o
        projeto e ensina a construir esta árvore, pasta por pasta — você escreve o código, ela explica o porquê.
      </p>
      <textarea id={`ponte-projeto-${project.id}`} className="projeto-ponte-codigo" readOnly value={codigo} rows={3} spellCheck={false} aria-label="Código do projeto para a LIA" />
      <button type="button" onClick={() => void copiar()}>
        {copiado ? <><Check size={16} /> Código copiado</> : <><Copy size={16} /> Copiar código</>}
      </button>
    </section>
  );
}

function ProjectDetail({ project, onSave }: { project: BuiltProject; onSave: (entry: { title: string; body: string; tags: string[] }) => void }) {
  const validationItems: Array<[string, boolean]> = [
    ["Árvore completa", project.validation.completeStructure],
    ["Arquivos batem com a árvore", project.validation.filesMatchStructure],
    ["Roda sem passo manual fora daqui", project.validation.runnable],
  ];
  const body = `# ${project.identity.name}\n\n${project.identity.description}\n\n## Árvore\n${project.structure.map((item) => `- [${item.kind}] ${item.path}`).join("\n")}\n\n## Passo a passo\n${project.setup.map((s, i) => `${i + 1}. ${s}`).join("\n")}`;
  return (
    <section className="projeto-detalhe">
      <header>
        <div>
          <span>PROJETO CRIADO · v{project.version}</span>
          <h2>{project.identity.name}</h2>
          <p>{project.identity.description}</p>
          <small>{project.identity.area === "uefn" ? "UEFN · Verse" : "Engenharia"} · {project.identity.stack}</small>
        </div>
        <div className={`projeto-status ${project.status}`}><ShieldCheck size={17} />{project.status === "ready" ? "Pronto para baixar" : "Falta uma informação"}</div>
      </header>

      {project.identity.area === "uefn" && (
        <p className="projeto-aviso-uefn"><TriangleAlert size={15} /> Verse não roda fora do UEFN: os arquivos ".verse" são código para colar no Verse Explorer, não um projeto para abrir direto.</p>
      )}

      <div className="projeto-grid">
        <article>
          <h3><Folder size={17} /> Árvore do projeto</h3>
          <ArvoreDoProjeto structure={project.structure} />
        </article>
        <article>
          <h3><File size={17} /> Arquivos</h3>
          {project.files.map((arquivo) => <ArquivoDoProjeto key={arquivo.path} arquivo={arquivo} />)}
        </article>
      </div>

      <section className="projeto-setup">
        <h3><ListChecks size={17} /> Passo a passo</h3>
        <ol>{project.setup.map((passo, i) => <li key={i}>{passo}</li>)}</ol>
      </section>

      {project.risks.length > 0 && (
        <section className="projeto-riscos">
          <h3><TriangleAlert size={17} /> Riscos</h3>
          <ul>{project.risks.map((risco, i) => <li key={i}>{risco}</li>)}</ul>
        </section>
      )}

      <section className="projeto-validacao">
        <div><h3><CheckCircle2 size={17} /> Conferência do Construtor</h3><p>{project.validation.summary}</p></div>
        <ul>{validationItems.map(([label, valid]) => <li className={valid ? "valid" : "invalid"} key={label}>{valid ? <CheckCircle2 size={15} /> : <CircleAlert size={15} />}{label}</li>)}</ul>
        {project.validation.missingSteps.length > 0 && <p className="projeto-faltando">Para completar: {project.validation.missingSteps.join(" · ")}</p>}
      </section>

      <div className="projeto-acoes">
        <button type="button" className="projeto-baixar" onClick={() => baixarZip(`${project.identity.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "projeto"}.zip`, entradasDoZip(project))}>
          <Download size={16} /> Baixar projeto (.zip)
        </button>
        <button type="button" className="projeto-salvar" onClick={() => onSave({ title: project.identity.name, body, tags: ["construtor-de-projeto", "projeto", project.identity.area] })}>
          <BookOpenCheck size={16} /> Salvar no caderno
        </button>
      </div>

      <PonteParaLiaDoProjeto project={project} />

      <details className="projeto-json"><summary>Ver estrutura do projeto</summary><pre>{JSON.stringify(project, null, 2)}</pre></details>
    </section>
  );
}

export function ProjectBuilder({ profile, onSaveToNotebook }: { profile: Profile; onSaveToNotebook: (entry: { title: string; body: string; tags: string[] }) => void }) {
  const [request, setRequest] = useState("");
  const [details, setDetails] = useState("");
  const [area, setArea] = useState<ProjectArea>("engenharia");
  const motores = useMotores();
  const [projects, setProjects] = useState<BuiltProject[]>(() => readBuiltProjects());
  const [selectedId, setSelectedId] = useState<string | null>(() => readBuiltProjects()[0]?.id ?? null);
  const [error, setError] = useState("");
  const selected = useMemo(() => projects.find((item) => item.id === selectedId) ?? projects[0] ?? null, [projects, selectedId]);

  // Etapa, aviso e erro da construção vêm do trabalho em segundo plano:
  // eles sobrevivem à troca de página. O erro local é só a validação do
  // pedido vazio, feita nesta tela antes de qualquer chamada.
  const trabalho = useJob(TRABALHO_PROJETO);
  const stage: Stage =
    trabalho?.status !== "rodando"
      ? "idle"
      : (trabalho.done ?? 0) >= 2
        ? "validate"
        : "construir";
  const notice = trabalho?.status === "pronto" ? trabalho.text : "";
  const errorMostrado =
    error || (trabalho?.status === "erro" ? (trabalho.error ?? "") : "");

  useEffect(() => {
    if (trabalho?.status !== "pronto" && trabalho?.status !== "erro") return;
    setError("");
    if (trabalho.status !== "pronto") return;
    // O projeto já foi guardado dentro do trabalho; aqui a tela relê a lista
    // e abre o resultado — tenha ele terminado nesta tela ou em outra aba.
    const guardados = readBuiltProjects();
    setProjects(guardados);
    if (guardados[0]) setSelectedId(guardados[0].id);
  }, [trabalho?.status, trabalho?.finishedAt]);

  function build() {
    if (!request.trim()) { setError("Conte que projeto você quer construir. Uma frase curta já basta."); return; }
    if (stage !== "idle") return;
    setError("");
    const intent = montarIntencao(request, details, area, profile);
    // O trabalho vive fora do React: a construção e o salvamento acontecem
    // dentro dele, relendo os projetos guardados na hora de salvar para não
    // apagar o que entrou na lista enquanto a pessoa esperava (ou estava em
    // outra página).
    void startJob(
      TRABALHO_PROJETO,
      "Montando seu projeto",
      async (_onDelta, reporter) => {
        reporter.setProgress(1, 2);
        try {
          const spec = await buildWithProjectEngine(intent);
          reporter.setLabel("Conferindo a estrutura");
          reporter.setProgress(2, 2);
          const built = normalizeBuiltProject(spec, intent);
          if (!built) throw new Error("O Construtor recusou uma estrutura incompleta.");
          const next = [built, ...readBuiltProjects().filter((item) => item.id !== built.id)].slice(0, 30);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
          return "Projeto pronto. Baixe o .zip, ou leve para a LIA explicar aula a aula — ou as duas coisas.";
        } catch (buildError) {
          // A mensagem já vai pronta no erro do trabalho.
          throw new Error(explainError(buildError));
        }
      },
      { total: 2 },
    ).catch(() => undefined);
  }

  const stageLabel = stage === "construir" ? "Montando seu projeto" : "Conferindo a estrutura";
  return (
    <section className="projeto-builder">
      <div className="projeto-builder-head">
        <div>
          <span><Hammer size={15} /> CONSTRUTOR DE PROJETO · PROJETO REAL PARA USAR FORA DAQUI</span>
          <h1>Descreva o projeto que você quer construir.</h1>
          <p>Diferente do Atlas, que desenha um módulo para a LIA ensinar, aqui a saída é a árvore de pastas e os arquivos de um projeto de verdade — para baixar e usar fora da plataforma.</p>
        </div>
        <div className="projeto-count"><b>{projects.length}</b><span>projetos<br />construídos</span></div>
      </div>

      <div className="projeto-request">
        <div className="projeto-area-escolha" role="radiogroup" aria-label="Área do projeto">
          <button type="button" role="radio" aria-checked={area === "engenharia"} className={area === "engenharia" ? "on" : ""} onClick={() => setArea("engenharia")}>Engenharia</button>
          <button type="button" role="radio" aria-checked={area === "uefn"} className={area === "uefn" ? "on" : ""} onClick={() => setArea("uefn")}>UEFN · Verse</button>
        </div>
        <label><span>Que projeto você quer construir?</span><textarea value={request} onChange={(event) => setRequest(event.target.value)} placeholder={area === "uefn" ? "Ex.: Um dispositivo Verse de placar com times e rodada." : "Ex.: Uma API de tarefas com Node e Express, com testes."} /></label>
        <label><span>Tem algum detalhe importante? <em>Opcional</em></span><textarea value={details} onChange={(event) => setDetails(event.target.value)} placeholder="Ex.: Quero usar SQLite, sem framework de UI." /></label>
        <button onClick={build} disabled={stage !== "idle"}>{stage === "idle" ? <><Sparkles size={18} /> Construir meu projeto</> : <><LoaderCircle className="spin" size={18} /> {stageLabel}</>}</button>
      </div>

      <MotoresDoAtlas catalogo={motores.catalogo} carregando={motores.carregando} erro={motores.erro} onAtualizar={motores.atualizar} rotulo="MOTORES DO CONSTRUTOR AGORA" />

      {notice && <p className="projeto-notice" role="status"><CheckCircle2 size={17} /> {notice}</p>}
      {errorMostrado && <div className="projeto-error" role="alert"><CircleAlert size={18} /><div><b>Vamos resolver isso.</b><p>{errorMostrado}</p></div><button type="button" onClick={build}>Tentar novamente</button></div>}

      <div className="projeto-workspace">
        <aside>
          <header><ListChecks size={17} /><b>Seus projetos</b></header>
          {projects.length ? projects.map((item) => (
            <button className={item.id === selected?.id ? "selected" : ""} onClick={() => setSelectedId(item.id)} key={item.id}>
              <span className={item.status} />
              <div><b>{item.identity.name}</b><small>{item.identity.area === "uefn" ? "UEFN" : "Engenharia"} · {item.status === "ready" ? "pronto" : "aguarda dados"}</small></div>
            </button>
          )) : <p>Quando seu primeiro projeto estiver pronto, ele ficará salvo aqui para você continuar depois.</p>}
        </aside>
        <main>
          {selected ? <ProjectDetail project={selected} onSave={onSaveToNotebook} /> : (
            <div className="projeto-vazio">
              <Folder size={32} />
              <h2>Seu próximo projeto começa aqui.</h2>
              <p>Descreva o que você quer construir. A árvore de pastas, os arquivos e o passo a passo aparecem neste espaço.</p>
            </div>
          )}
        </main>
      </div>
    </section>
  );
}
