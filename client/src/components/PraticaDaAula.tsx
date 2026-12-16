import React, { useMemo, useState } from "react";
import { CheckCircle2, CircleX, FlaskConical, Lightbulb, LoaderCircle, Play, RotateCcw, Send, Sparkles, Target } from "lucide-react";
import { RichText } from "./RichText";
import { startJob } from "../lib/backgroundJobs";
import { useJob } from "../lib/useJob";
import { executar } from "../lib/labRunners";
import { findLanguage, languageIdFromName } from "../lib/labLanguages";
import {
  corrigirExercicio,
  guardarRascunho,
  lerPratica,
  ordemDasAlternativas,
  refazerQuiz,
  responderQuiz,
  resumoDaPratica,
  type Correcao,
  type PraticaDaAula as Pratica,
} from "../lib/pratica";
import type { ExercicioDaAula, GeneratedLessonPayload, PerguntaDoQuiz } from "../lib/generatedLesson";
import type { AreaId } from "../lib/areas";

/**
 * A prática da aula: o aluno responde, executa e recebe correção ali mesmo.
 *
 * - Quiz: corrigido na hora, sem gastar a LIA. A primeira resposta vale.
 * - Exercício: editor com o esqueleto, botão de executar quando a linguagem
 *   roda no navegador, e a LIA corrige pelo critério da aula — com nota, o que
 *   acertou, o que ajustar e o próximo passo, sem entregar a solução.
 *
 * A correção roda como trabalho de segundo plano: trocar de aba não perde a
 * nota, que fica salva quando chega.
 */

type Props = {
  content: GeneratedLessonPayload;
  lessonTitle: string;
  language: string;
  chave: string;
  area: AreaId;
  onOpenLab?: (exercise: { title: string; brief: string; language: string; code?: string }) => void;
};

export function PraticaDaAula({ content, lessonTitle, language, chave, area, onOpenLab }: Props) {
  const [pratica, setPratica] = useState<Pratica>(() => lerPratica(chave));
  const [chaveAtual, setChaveAtual] = useState(chave);
  // Trocou de aula: a prática mostrada é a da aula nova.
  if (chave !== chaveAtual) {
    setChaveAtual(chave);
    setPratica(lerPratica(chave));
  }
  const recarregar = () => setPratica(lerPratica(chave));
  const resumo = useMemo(() => resumoDaPratica(pratica, content), [pratica, content]);
  const quiz = content.quiz ?? [];
  const feitos = resumo.quizRespondidas + Object.values(pratica.exercicios).filter((t) => t.melhorNota > 0).length;
  const total = quiz.length + content.exercises.length;

  return (
    <div className="aula pratica">
      <div className={`pratica-placar${resumo.completa ? " completa" : ""}`} role="status">
        <div>
          <b>{resumo.completa ? "Prática concluída" : "Sua prática"}</b>
          <span>
            {quiz.length > 0 && <>Teste: {resumo.quizCertas}/{quiz.length} certas · </>}
            Exercícios resolvidos: {resumo.exerciciosResolvidos}/{content.exercises.length}
            {resumo.nota !== null && <> · nota {resumo.nota}</>}
          </span>
        </div>
        <div className="pratica-barra" aria-hidden="true"><i style={{ width: `${total ? Math.round((feitos / total) * 100) : 0}%` }} /></div>
      </div>

      {quiz.length > 0 && (
        <section className="aula-bloco">
          <h4><Target size={15} aria-hidden="true" /> Teste rápido</h4>
          <ol className="pratica-quiz">
            {quiz.map((pergunta, i) => (
              <PerguntaInterativa
                key={i}
                numero={i + 1}
                pergunta={pergunta}
                resposta={pratica.quiz[i]?.escolhida}
                ordem={ordemDasAlternativas(pergunta, `${chave}::${i}`, pratica.rodadaDoQuiz ?? 0)}
                onResponder={(escolhida) =>
                  setPratica(responderQuiz(chave, i, escolhida, escolhida === pergunta.answer, {
                    total: quiz.length,
                    aula: lessonTitle,
                    area,
                    conceitos: content.concepts.map((k) => k.name),
                    pergunta: pergunta.question,
                    respostaDada: pergunta.options[escolhida],
                  }))
                }
              />
            ))}
          </ol>
          {resumo.quizRespondidas === quiz.length && (
            <div className="pratica-quiz-fim">
              <span>
                Você acertou <b>{resumo.quizCertas} de {quiz.length}</b>.
                {resumo.quizCertas < quiz.length && " Releia a explicação das que errou antes de refazer — elas também voltam na sua revisão."}
              </span>
              <button type="button" onClick={() => setPratica(refazerQuiz(chave))} title="As alternativas voltam em outra ordem: vale saber a resposta, não a letra">
                <RotateCcw size={13} /> Refazer o teste
              </button>
            </div>
          )}
        </section>
      )}

      {content.exercises.length > 0 && (
        <section className="aula-bloco">
          <h4><FlaskConical size={15} aria-hidden="true" /> Exercícios</h4>
          <ol className="aula-exercicios">
            {content.exercises.map((exercicio, i) => (
              <ExercicioInterativo
                key={`${chave}-${i}`}
                numero={i + 1}
                indice={i}
                exercicio={exercicio}
                chave={chave}
                pratica={pratica}
                language={language}
                area={area}
                lessonTitle={lessonTitle}
                aoMudar={recarregar}
                conceitos={content.concepts.map((k) => k.name)}
                aoAbrirLab={
                  onOpenLab
                    ? (codigo) =>
                        onOpenLab({
                          title: lessonTitle,
                          brief: `${exercicio.prompt}${exercicio.expected ? `\n\nCritério: ${exercicio.expected}` : ""}`,
                          language,
                          // O que o aluno já escreveu vai junto: recomeçar do zero no laboratório desanima.
                          code: codigo,
                        })
                    : undefined
                }
              />
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

function PerguntaInterativa({
  numero,
  pergunta,
  resposta,
  ordem,
  onResponder,
}: {
  numero: number;
  pergunta: PerguntaDoQuiz;
  /** O índice ORIGINAL da alternativa escolhida — é ele que fica guardado. */
  resposta?: number;
  /** Os índices originais na ordem em que aparecem nesta rodada (ver `ordemDasAlternativas`). */
  ordem: number[];
  onResponder: (escolhida: number) => void;
}) {
  const respondida = resposta !== undefined;
  const acertou = resposta === pergunta.answer;
  return (
    <li className={`pratica-pergunta${respondida ? (acertou ? " certa" : " errada") : ""}`}>
      <div className="pratica-pergunta-topo">
        <span className="aula-numero">{numero}</span>
        <RichText text={pergunta.question} />
      </div>
      <div className="pratica-alternativas" role="radiogroup" aria-label={`Pergunta ${numero}`}>
        {ordem.map((j, posicao) => {
          const opcao = pergunta.options[j]!;
          const estado = !respondida ? "" : j === pergunta.answer ? " correta" : j === resposta ? " escolhida-errada" : " apagada";
          return (
            <button
              key={j}
              type="button"
              role="radio"
              aria-checked={resposta === j}
              className={`pratica-alternativa${estado}`}
              disabled={respondida}
              onClick={() => onResponder(j)}
            >
              {/* A letra é a da posição na tela; o que se guarda é o índice original. */}
              <i>{String.fromCharCode(65 + posicao)}</i>
              <span>{opcao}</span>
              {respondida && j === pergunta.answer && <CheckCircle2 size={15} aria-label="resposta certa" />}
              {respondida && j === resposta && j !== pergunta.answer && <CircleX size={15} aria-label="sua resposta" />}
            </button>
          );
        })}
      </div>
      {respondida && (
        <div className="pratica-explicacao">
          <b>{acertou ? "Certo." : "Não é essa."}</b> {pergunta.explanation && <RichText text={pergunta.explanation} />}
        </div>
      )}
    </li>
  );
}

const ROTULO_DO_VEREDITO: Record<Correcao["veredito"], string> = { certo: "Resolvido", quase: "Quase lá", refazer: "Refazer" };

function ExercicioInterativo({
  numero,
  indice,
  exercicio,
  chave,
  pratica,
  language,
  area,
  lessonTitle,
  aoMudar,
  aoAbrirLab,
  conceitos,
}: {
  numero: number;
  indice: number;
  exercicio: ExercicioDaAula;
  chave: string;
  pratica: Pratica;
  language: string;
  area: AreaId;
  lessonTitle: string;
  aoMudar: () => void;
  aoAbrirLab?: (codigo: string) => void;
  /** Conceitos da aula, para a nota entrar no Cérebro. */
  conceitos: string[];
}) {
  const salvo = pratica.exercicios[indice];
  const linguagem = findLanguage(languageIdFromName(language));
  // Exercício de aula antiga não diz o tipo: em curso de programação, é código.
  const deCodigo = exercicio.kind ? exercicio.kind === "codigo" : Boolean(exercicio.starterCode) || linguagem.name.toLowerCase() === language.toLowerCase();
  const [resposta, setResposta] = useState(() => salvo?.resposta ?? (deCodigo ? exercicio.starterCode ?? "" : ""));
  const [saida, setSaida] = useState<string | null>(salvo?.saida ?? null);
  const [rodando, setRodando] = useState(false);
  const [dica, setDica] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const chaveDoTrabalho = `pratica:${chave}:${indice}`;
  const trabalho = useJob(chaveDoTrabalho);
  const corrigindo = trabalho?.status === "rodando";
  const correcao = salvo?.correcao;
  const podeRodar = deCodigo && linguagem.runnable && Boolean(linguagem.engine);

  async function rodar() {
    if (!linguagem.engine) return;
    setRodando(true);
    setErro(null);
    const resultado = await executar(linguagem.engine, resposta);
    const texto = resultado.error ? `${resultado.output ? `${resultado.output}\n` : ""}${resultado.error}` : resultado.output || "(sem saída)";
    setSaida(texto);
    guardarRascunho(chave, indice, resposta, texto);
    setRodando(false);
  }

  function corrigir() {
    setErro(null);
    guardarRascunho(chave, indice, resposta, saida ?? undefined);
    void startJob(chaveDoTrabalho, `Corrigindo o exercício ${numero}`, async () => {
      const nova = await corrigirExercicio({ chave, indice, exercicio, resposta, saida: saida ?? undefined, linguagem: language, area, aula: lessonTitle, conceitos });
      return `${nova.nota}`;
    })
      .then(aoMudar)
      .catch((e: unknown) => {
        setErro(e instanceof Error ? e.message : "Não consegui corrigir agora.");
        aoMudar();
      });
  }

  return (
    <li className={`aula-exercicio pratica-exercicio${correcao ? ` v-${correcao.veredito}` : ""}`}>
      <div className="aula-exercicio-topo">
        <span className="aula-numero">{numero}</span>
        <RichText text={exercicio.prompt} />
      </div>
      {exercicio.expected && <p className="aula-criterio"><b>Está certo quando:</b> {exercicio.expected}</p>}

      <textarea
        className={`pratica-editor${deCodigo ? " codigo" : ""}`}
        value={resposta}
        onChange={(e) => setResposta(e.target.value)}
        onBlur={() => guardarRascunho(chave, indice, resposta, saida ?? undefined)}
        spellCheck={!deCodigo}
        rows={Math.min(18, Math.max(deCodigo ? 8 : 4, resposta.split("\n").length + 1))}
        placeholder={deCodigo ? `Escreva seu código em ${language}` : "Escreva sua resposta com as suas palavras"}
        aria-label={`Resposta do exercício ${numero}`}
        disabled={corrigindo}
      />

      {deCodigo && !podeRodar && (
        <small className="pratica-nota">{linguagem.name} não roda no navegador{linguagem.howToRun ? ` — para testar: ${linguagem.howToRun}` : ""}. A LIA corrige o código mesmo assim.</small>
      )}

      <div className="aula-exercicio-acoes">
        {podeRodar && (
          <button type="button" className="pratica-rodar" onClick={() => void rodar()} disabled={rodando || corrigindo}>
            {rodando ? <LoaderCircle size={13} className="spin" /> : <Play size={13} />} Executar
          </button>
        )}
        <button type="button" className="pratica-corrigir" onClick={corrigir} disabled={corrigindo || !resposta.trim()}>
          {corrigindo ? <><LoaderCircle size={13} className="spin" /> A LIA está corrigindo…</> : <><Send size={13} /> {correcao ? "Corrigir de novo" : "Enviar para a LIA corrigir"}</>}
        </button>
        {exercicio.hint && (
          <button type="button" className="aula-dica-botao" onClick={() => setDica((v) => !v)} aria-expanded={dica}>
            <Lightbulb size={13} aria-hidden="true" /> {dica ? "Esconder a dica" : "Preciso de uma dica"}
          </button>
        )}
        {aoAbrirLab && (
          <button type="button" className="aula-lab-botao" onClick={() => aoAbrirLab(deCodigo ? resposta : "")}>
            <FlaskConical size={13} aria-hidden="true" /> Abrir no laboratório
          </button>
        )}
      </div>

      {dica && exercicio.hint && <div className="aula-dica"><RichText text={exercicio.hint} /></div>}
      {saida !== null && <pre className="pratica-saida" aria-label="Saída da execução">{saida}</pre>}
      {erro && <p className="pratica-erro">{erro}</p>}

      {correcao && !corrigindo && (
        <div className={`pratica-correcao v-${correcao.veredito}`}>
          <header>
            <Sparkles size={14} aria-hidden="true" />
            <b>{ROTULO_DO_VEREDITO[correcao.veredito]}</b>
            <span className="pratica-nota-final">{correcao.nota}<small>/100</small></span>
            {salvo && salvo.melhorNota > correcao.nota && <small>melhor nota: {salvo.melhorNota}</small>}
          </header>
          {correcao.acertos.length > 0 && (
            <div><span>O que está certo</span><ul>{correcao.acertos.map((t, k) => <li key={k}>{t}</li>)}</ul></div>
          )}
          {correcao.ajustes.length > 0 && (
            <div><span>O que ajustar</span><ul>{correcao.ajustes.map((t, k) => <li key={k}>{t}</li>)}</ul></div>
          )}
          {correcao.proximoPasso && <p className="pratica-proximo"><b>Próximo passo:</b> {correcao.proximoPasso}</p>}
        </div>
      )}
    </li>
  );
}
