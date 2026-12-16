import React, { useRef, useState } from "react";
import { Brain, CircleAlert, Lightbulb, Loader2, Send, Trophy } from "lucide-react";
import { RichText } from "./RichText";
import { streamWithLia } from "../lib/liaRuntime";
import { startJob } from "../lib/backgroundJobs";
import { useJob } from "../lib/useJob";
import { learnerContext } from "../lib/learner";
import { AREAS_DE_ESTUDO, type AreaId } from "../lib/areas";
import { mudarCerebro, registrarEvento } from "../lib/cerebro";
import {
  HINT_LADDER,
  THINKING_MODE_INSTRUCTION,
  TOOLS,
  evaluateWork,
  hintPrompt,
  isEvaluated,
  toolPrompt,
  type EvaluatedTool,
  type Evaluation,
  type ToolId,
  type Turn,
} from "../lib/studyTools";

const VERDICT_LABEL: Record<Evaluation["verdict"], string> = {
  aprovado: "Aprovado",
  parcial: "Parcial",
  revisar: "Precisa revisar",
};

export function PracticePanel({ subject, language, area = "engenharia" }: { subject: string; language: string; area?: AreaId }) {
  const jobKey = `pratica:${subject}`;
  const job = useJob(jobKey);
  const busy = job?.status === "rodando";
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [activeTool, setActiveTool] = useState<ToolId | null>(null);
  const [hints, setHints] = useState(0);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  function systemPrompt(): string {
    return [
      // Quem a LIA é depende da área: mentora de engenharia não ensina Verse nem renda fixa direito.
      `${AREAS_DE_ESTUDO[area].persona} O aluno está estudando "${subject}". Exemplos em ${language}.`,
      AREAS_DE_ESTUDO[area].regras.join(" "),
      "Ensine com clareza, explicando o porquê. Seja exigente e construtiva. Escreva em português do Brasil.",
      "Nunca mencione provedores ou nomes de modelos de IA — você é a LIA, tecnologia da Equipe Zeros.",
      learnerContext({ area, assunto: subject }),
      thinking ? THINKING_MODE_INSTRUCTION : "",
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  /** A resposta roda em segundo plano: sair da aula não interrompe a LIA. */
  /** `doAluno`: escrito por ele, e não um comando de ferramenta ou de dica. */
  async function ask(text: string, doAluno = false) {
    if (busy || !text.trim()) return;
    setError(null);
    // O que o aluno pergunta diz muito do que ainda não ficou claro.
    if (doAluno) mudarCerebro((c) => registrarEvento(c, { tipo: "pergunta", area, aula: subject, detalhe: `Perguntou: ${text.trim()}` }));
    const history: Turn[] = [...turns, { role: "user", content: text }];
    setTurns([...history, { role: "assistant", content: "" }]);
    setInput("");

    const system = systemPrompt();
    const task = thinking ? "reasoning" : "chat";

    try {
      const answer = await startJob(jobKey, "Respondendo sobre " + subject, async (onDelta) => {
        const result = await streamWithLia({
          task,
          messages: [{ role: "system", content: system }, ...history.map((t) => ({ role: t.role, content: t.content }))],
          onDelta,
        });
        return result.text;
      });
      setTurns([...history, { role: "assistant", content: answer }]);
    } catch (e) {
      setTurns(history);
      setError(e instanceof Error ? e.message : "A LIA não conseguiu responder agora.");
    }
  }

  function startTool(tool: ToolId) {
    setActiveTool(tool);
    setEvaluation(null);
    setHints(0);
    void ask(toolPrompt(tool, subject, language));
  }

  function askHint() {
    const level = hints;
    setHints(level + 1);
    void ask(hintPrompt(level));
  }

  async function finish() {
    if (!activeTool || !isEvaluated(activeTool) || evaluating) return;
    setEvaluating(true);
    setError(null);
    try {
      const result = await evaluateWork({
        tool: activeTool as EvaluatedTool,
        subject,
        conversation: turns,
        hintsUsed: hints,
      });
      setEvaluation(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não consegui avaliar agora.");
    } finally {
      setEvaluating(false);
    }
  }

  const canEvaluate = activeTool && isEvaluated(activeTool) && turns.some((t) => t.role === "user") && !evaluation;

  return (
    <div className="practice">
      <div className="practice-head">
        <b>Praticar com a LIA</b>
        <button
          className={`practice-think ${thinking ? "on" : ""}`}
          onClick={() => setThinking((v) => !v)}
          title="No Modo Pensar a LIA conduz o raciocínio passo a passo, sem entregar a resposta"
        >
          <Brain size={14} /> Modo Pensar
        </button>
      </div>

      {thinking && (
        <p className="practice-note">
          A LIA vai te guiar um passo por vez e terminar sempre com uma pergunta — sem entregar a resposta de cara.
        </p>
      )}

      <div className="practice-tools">
        {TOOLS.map((tool) => (
          <button
            key={tool.id}
            className={`practice-tool ${activeTool === tool.id ? "active" : ""}`}
            onClick={() => startTool(tool.id)}
            disabled={busy}
            title={tool.hint}
          >
            {tool.label}
            {tool.evaluated && <i className="practice-badge" title="Gera nota e domínio">nota</i>}
          </button>
        ))}
      </div>

      {turns.length > 0 && (
        <div className="practice-thread">
          {turns.map((turn, index) => (
            <div key={index} className={`practice-turn ${turn.role}`}>
              {turn.role === "assistant" ? (
                // enquanto escreve, mostra o texto que já chegou (mesmo após voltar de outra aba)
                turn.content || (busy && index === turns.length - 1 ? job?.text : "") ? (
                  <RichText text={turn.content || job?.text || ""} />
                ) : (
                  <span className="practice-typing">escrevendo…</span>
                )
              ) : (
                turn.content
              )}
            </div>
          ))}
        </div>
      )}

      {error && <p className="course-error"><CircleAlert size={16} /> {error}</p>}

      {evaluation && (
        <div className={`practice-eval verdict-${evaluation.verdict}`}>
          <div className="practice-eval-head">
            <Trophy size={16} />
            <b>{evaluation.score}/100</b>
            <span>{VERDICT_LABEL[evaluation.verdict]}</span>
          </div>
          <p>{evaluation.summary}</p>
          {evaluation.strengths.length > 0 && (
            <div><b>Pontos fortes</b><ul>{evaluation.strengths.map((s, i) => <li key={i}>{s}</li>)}</ul></div>
          )}
          {evaluation.gaps.length > 0 && (
            <div><b>A melhorar</b><ul>{evaluation.gaps.map((s, i) => <li key={i}>{s}</li>)}</ul></div>
          )}
          <small>Seu domínio e seu XP foram atualizados{hints > 0 ? ` (${hints} dica(s) usada(s))` : ""}.</small>
        </div>
      )}

      <div className="practice-compose">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void ask(input, true);
            }
          }}
          rows={2}
          placeholder="Escreva sua resposta, dúvida ou código…"
          disabled={busy}
        />
        <div className="practice-actions">
          <button onClick={askHint} disabled={busy} title="Cada dica revela um pouco mais">
            <Lightbulb size={14} /> Dica {Math.min(hints + 1, HINT_LADDER.length)}
          </button>
          {canEvaluate && (
            <button className="practice-finish" onClick={() => void finish()} disabled={evaluating}>
              {evaluating ? <Loader2 size={14} className="spin" /> : <Trophy size={14} />} Avaliar
            </button>
          )}
          <button className="practice-send" onClick={() => void ask(input, true)} disabled={busy || !input.trim()}>
            {busy ? <Loader2 size={14} className="spin" /> : <Send size={14} />} Enviar
          </button>
        </div>
      </div>
    </div>
  );
}
