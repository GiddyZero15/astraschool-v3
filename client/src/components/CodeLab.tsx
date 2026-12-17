import React, { useEffect, useState } from "react";
import { Check, Clipboard, Code2, Download, ExternalLink, FolderCode, LoaderCircle, Play, Save, Sparkles, TerminalSquare } from "lucide-react";
import { RichText } from "./RichText";
import { clearJob, startJob } from "../lib/backgroundJobs";
import { parseRuntimeError, type RuntimeIssue } from "../lib/runtimeError";
import { LAB_LANGUAGES, findLanguage, type LabEngine, type LabLanguageId } from "../lib/labLanguages";
import { executar, pythonIsWarm } from "../lib/labRunners";
import { useJob } from "../lib/useJob";
import { streamWithLia } from "../lib/liaRuntime";
import { learnerContext } from "../lib/learner";
import { MODO_INDEPENDENTE } from "../lib/runtimeMode";

type Language = LabLanguageId;
export type LabSeed = { code: string; language: Language; title?: string; brief?: string; createdAt: number };
type WorkspaceFile = { file: string; directory: string; command: string; vscodeUrl: string; vscodeFolderUrl: string };
const jsStarter = `function calcularMedia(notas) {\n  const total = notas.reduce((soma, nota) => soma + nota, 0);\n  return total / notas.length;\n}\n\nconst notas = [7, 8.5, 9];\nconsole.log(\"Média:\", calcularMedia(notas));`;
const pythonStarter = `def calcular_media(notas):\n    return sum(notas) / len(notas)\n\nnotas = [7, 8.5, 9]\nprint(\"Média:\", calcular_media(notas))`;

/** Mensagem de espera honesta: só o Python avisa sobre download. */
function waitingMessage(engine: LabEngine): string {
  if (engine === "python") return pythonIsWarm() ? "Executando Python…" : "Preparando o Python no navegador (≈10 MB, só nesta primeira vez)…";
  if (engine === "typescript") return "Compilando o TypeScript e executando…";
  if (engine === "sql") return "Abrindo um banco SQLite novo e executando…";
  return "Executando em ambiente isolado…";
}

/** Motor cuja gramática de erro se parece com a do que falhou. */
function errorDialect(engine: LabEngine): "javascript" | "python" | "sql" {
  if (engine === "python") return "python";
  if (engine === "sql") return "sql";
  return "javascript";
}

export function CodeLab({ seed, onSaveToNotebook }: { seed: LabSeed | null; onSaveToNotebook: (entry: { title: string; body: string; tags: string[] }) => void }) {
  const [language, setLanguage] = useState<Language>("javascript"); const [code, setCode] = useState(jsStarter); const [output, setOutput] = useState("Pronto para executar seu código."); const [running, setRunning] = useState(false); const [saved, setSaved] = useState<WorkspaceFile | null>(null); const [saving, setSaving] = useState(false); const [opening, setOpening] = useState<"terminal" | "folder" | null>(null);
  const [issue, setIssue] = useState<RuntimeIssue | null>(null);
  const reviewKey = `lab-review:${seed?.title ?? "livre"}`;
  const reviewJob = useJob(reviewKey);
  const review = reviewJob?.status === "erro" ? `⚠ ${reviewJob.error ?? ""}` : reviewJob?.text ?? "";
  const reviewing = reviewJob?.status === "rodando";
  useEffect(() => { if (!seed) return; setLanguage(seed.language); setCode(seed.code); clearJob(`lab-review:${seed.title ?? "livre"}`); setOutput(seed.brief ? `Exercício aberto no laboratório:\n\n${seed.brief}\n\nEscreva sua solução e execute.` : "Exemplo aberto no laboratório. Leia, altere uma parte e execute para observar o resultado."); }, [seed?.createdAt]);

  /** Manda o código para a LIA revisar — sem reescrever tudo pelo aluno. */
  /** A revisão roda em segundo plano: trocar de aba não interrompe. */
  function analyzeWithLia() {
    if (reviewing || !code.trim()) return;
    const snapshot = { code, language, output, brief: seed?.brief };
    void startJob(reviewKey, "Revisando seu código", async (onDelta) => {
      const result = await streamWithLia({
        task: "code",
        messages: [
          { role: "system", content: `Você é a LIA, revisora de código da ASTRASCHOOL. Aponte problemas com franqueza e explique o porquê. NÃO reescreva a solução inteira: guie o aluno até a correção. Responda em português do Brasil, curto e direto.\n\n${learnerContext()}` },
          { role: "user", content: `${snapshot.brief ? `Exercício proposto: ${snapshot.brief}\n\n` : ""}Revise meu código em ${findLanguage(snapshot.language).name}. Diga se está correto, aponte bugs, clareza e complexidade, e o que melhorar.\n\n\`\`\`${snapshot.language}\n${snapshot.code}\n\`\`\`\n\nSaída da última execução:\n${snapshot.output}` },
        ],
        onDelta,
      });
      return result.text;
    });
  }
  function switchLanguage(next: Language) { const info = findLanguage(next); setLanguage(next); setCode(info.starter); setIssue(null); setSaved(null); setOutput(info.runnable ? `${info.name} executa aqui mesmo${info.runNote ? ` — ${info.runNote}` : ""}.\n\nExecute quando estiver pronto.` : `${info.name} não executa dentro do navegador. Escreva aqui, peça a análise da LIA e rode fora com:  ${info.howToRun}`); }
  async function run() { const info = findLanguage(language); const engine = info.engine; if (!info.runnable || !engine) { setOutput(MODO_INDEPENDENTE
        ? `${info.name} não roda dentro do celular. Baixe ou copie o arquivo e rode em um computador com:\n  ${info.howToRun}\n\nEnquanto isso, "Analisar com a LIA" revisa seu código normalmente.`
        : `${info.name} não roda dentro do navegador — precisaria do compilador de ${info.name} instalado neste computador.\n\nSalve o arquivo local e rode com:\n  ${info.howToRun}\n\nEnquanto isso, "Analisar com a LIA" revisa seu código normalmente.`); return; } setRunning(true); setIssue(null); setOutput(waitingMessage(engine)); const result = await executar(engine, code); setIssue(result.error ? (result.line != null ? { line: result.line, message: result.error, raw: result.error } : parseRuntimeError(result.error, errorDialect(engine))) : null); setOutput(result.error ? `${result.output ? `${result.output}\n` : ""}${result.error}` : result.output || "(sem saída)"); setRunning(false); }
  async function saveWorkspace() { if (MODO_INDEPENDENTE) { download(); return; } setSaving(true); try { const response = await fetch("/api/workspace/file", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ language, code, title: seed?.title || "pratica" }) }); if (!response.ok) throw new Error(); setSaved(await response.json() as WorkspaceFile); } catch { setOutput("Não foi possível salvar o arquivo local agora. Você ainda pode baixar ou copiar o código."); } finally { setSaving(false); } }
  function download() { const blob = new Blob([code], { type: "text/plain;charset=utf-8" }); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = `pratica.${findLanguage(language).extension}`; link.click(); URL.revokeObjectURL(url); }
  async function copyCommand() { if (saved) await navigator.clipboard?.writeText(saved.command); }
  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setOutput("Código copiado. Cole onde quiser guardar ou rodar.");
    } catch {
      setOutput("Este navegador não deixou copiar automaticamente. Selecione o código e copie manualmente, ou use Baixar.");
    }
  }
  async function openLocal(target: "terminal" | "folder") { if (MODO_INDEPENDENTE || !saved) return; setOpening(target); try { const response = await fetch("/api/workspace/open", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ file: saved.file, language, target }) }); if (!response.ok) throw new Error(); setOutput(target === "terminal" ? "Um terminal local foi aberto com o comando desta prática." : "A pasta do espaço de trabalho foi aberta no sistema."); } catch { setOutput("Não foi possível abrir este aplicativo local. Você ainda pode copiar o comando ou usar o atalho do VS Code."); } finally { setOpening(null); } }
  function saveToNotebook() { onSaveToNotebook({ title: `Prática em ${findLanguage(language).name}`, body: `\`\`\`${language}\n${code}\n\`\`\`\n\nSaída:\n${output}`, tags: ["código", language, "prática"] }); }
  return <section className="code-lab"><header><div><span className="studio-eyebrow"><TerminalSquare size={14} /> Laboratório de programação</span><h2>Escreva, execute e leve seu código para fora.</h2><p>{MODO_INDEPENDENTE ? "JavaScript, TypeScript, Python e SQL executam neste aparelho. Python baixa o motor na primeira vez e precisa de internet nessa estreia. As demais linguagens servem para escrever, baixar/copiar e pedir a análise da LIA." : "JavaScript, TypeScript, Python e SQL executam aqui dentro — sem instalar nada no seu computador. As demais abrem o editor para escrever, salvar e pedir a análise da LIA. Ao salvar, você pode abrir o arquivo no VS Code, a pasta ou um terminal local."}</p></div><div className="lab-language"><select value={language} onChange={(event) => switchLanguage(event.target.value as Language)} aria-label="Linguagem do laboratório"><optgroup label="Executa aqui">{LAB_LANGUAGES.filter((l) => l.runnable).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup><optgroup label="Escrever e analisar">{LAB_LANGUAGES.filter((l) => !l.runnable).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup></select></div></header><div className="lab-grid"><div className="lab-editor"><div className="code-caption"><span>pratica.{findLanguage(language).extension}</span><span title={findLanguage(language).runNote}>{findLanguage(language).runnable ? "Executa no navegador" : `Rode fora: ${findLanguage(language).howToRun}`}</span></div><div className="lab-code"><div className="lab-gutter" aria-hidden="true">{code.split("\n").map((_, index) => <span key={index} className={issue?.line === index + 1 ? "gutter-error" : undefined}>{index + 1}</span>)}</div><textarea spellCheck={false} value={code} onChange={(event) => { setCode(event.target.value); setSaved(null); setIssue(null); }} /></div>{issue && <div className="lab-issue"><b>{issue.line ? `Linha ${issue.line}` : "Erro"}</b><span>{issue.message}</span><button onClick={() => onSaveToNotebook({ title: `Erro em ${seed?.title || "prática"}`, body: `\`\`\`\n${issue.raw}\n\`\`\``, tags: ["erro", language] })}>guardar</button></div>}<div className="lab-actions"><button className="studio-primary" onClick={() => void run()} disabled={running}>{running ? <><LoaderCircle className="spin" size={16} /> Executando</> : <><Play size={16} /> Executar</>}</button>{MODO_INDEPENDENTE ? <button className="studio-secondary" onClick={() => void copyCode()}><Clipboard size={15} /> Copiar código</button> : <button className="studio-secondary" onClick={() => void saveWorkspace()} disabled={saving}>{saving ? <LoaderCircle className="spin" size={15} /> : <FolderCode size={15} />} Salvar arquivo local</button>}<button className="studio-secondary" onClick={download}><Download size={15} /> Baixar</button><button className="studio-secondary" onClick={analyzeWithLia} disabled={reviewing}>{reviewing ? <LoaderCircle className="spin" size={15} /> : <Sparkles size={15} />} Analisar com a LIA</button><button className="studio-secondary" onClick={saveToNotebook}><Save size={15} /> Caderno</button></div>{(review || reviewing) && <div className="lab-review"><div className="lab-review-head"><Sparkles size={14} /><b>Revisão da LIA</b>{review && <button onClick={() => onSaveToNotebook({ title: `Revisão: ${seed?.title || "meu código"}`, body: review, tags: ["revisão", language] })}><Save size={13} /> Guardar</button>}</div>{review ? <RichText text={review} /> : <p className="course-empty">analisando…</p>}</div>}</div><aside className="lab-output"><div><span>Terminal de estudo</span><b>Saída</b></div><pre>{output}</pre>{!MODO_INDEPENDENTE && saved && <section className="workspace-ready"><Check size={18} /><div><b>Arquivo salvo em seu espaço de trabalho</b><small>{saved.file}</small><code>{saved.command}</code><div><button onClick={() => void copyCommand()}><Clipboard size={14} /> Copiar comando</button><button onClick={() => void openLocal("terminal")} disabled={Boolean(opening)}><TerminalSquare size={14} /> {opening === "terminal" ? "Abrindo" : "Abrir terminal"}</button><button onClick={() => void openLocal("folder")} disabled={Boolean(opening)}><FolderCode size={14} /> Abrir pasta</button><a href={saved.vscodeUrl}><ExternalLink size={14} /> Abrir no VS Code</a><a href={saved.vscodeFolderUrl}><ExternalLink size={14} /> Pasta no VS Code</a></div></div></section>}</aside></div></section>;
}
