import React, { useEffect, useState } from "react";
import { CheckCircle2, CircleDashed, CircleDot, CircleX, FlaskConical, Hammer, LoaderCircle, Send, Sparkles } from "lucide-react";
import { startJob } from "../lib/backgroundJobs";
import { useJob } from "../lib/useJob";
import type { Course } from "../lib/courseBuilder";
import {
  LIMITE_DA_ENTREGA,
  assinarProjetos,
  avaliarProjeto,
  entregaVazia,
  guardarEntrega,
  lerProjeto,
  marcarEntregavel,
  projetoAprovado,
  type ProjetoDoAluno,
  type SituacaoDoCriterio,
} from "../lib/projetoFinal";

/**
 * A tela do projeto final.
 *
 * - Os critérios de aceitação ficam à vista ANTES de o aluno começar: saber
 *   como vai ser cobrado muda o que ele constrói.
 * - Os entregáveis são marcados à mão; quem confere é a LIA, contra os
 *   critérios — e ela responde critério por critério, com o que viu.
 * - Dá para abrir a qualquer hora, não só no fim: ver para onde o módulo leva
 *   dá sentido a cada aula. O aviso diz quantas aulas faltam, sem trancar.
 *
 * A avaliação roda como trabalho de segundo plano: trocar de tela não perde a
 * nota, que fica salva quando chega.
 */

const SINAL: Record<SituacaoDoCriterio, { rotulo: string; icone: React.ReactNode }> = {
  atende: { rotulo: "Atende", icone: <CheckCircle2 size={15} aria-hidden="true" /> },
  parcial: { rotulo: "Em parte", icone: <CircleDot size={15} aria-hidden="true" /> },
  falta: { rotulo: "Falta", icone: <CircleX size={15} aria-hidden="true" /> },
  "sem-avaliacao": { rotulo: "Sem avaliação", icone: <CircleDashed size={15} aria-hidden="true" /> },
};

export function ProjetoFinal({
  curso,
  placar,
  onOpenLab,
}: {
  curso: Course;
  /** Aulas dominadas do módulo, de quantas — para dizer o quanto do caminho já foi andado. */
  placar: { dominadas: number; total: number };
  onOpenLab?: (exercicio: { title: string; brief: string; language: string; code?: string }) => void;
}) {
  const projeto = curso.project;
  const [salvo, setSalvo] = useState<ProjetoDoAluno>(() => lerProjeto(curso.id));
  const [entrega, setEntrega] = useState(salvo.entrega);
  const [erro, setErro] = useState<string | null>(null);
  const chaveDoTrabalho = `projeto:${curso.id}`;
  const trabalho = useJob(chaveDoTrabalho);
  const avaliando = trabalho?.status === "rodando";

  useEffect(() => {
    const atual = lerProjeto(curso.id);
    setSalvo(atual);
    setEntrega(atual.entrega);
    setErro(null);
    return assinarProjetos(() => setSalvo(lerProjeto(curso.id)));
  }, [curso.id]);

  function avaliar() {
    setErro(null);
    guardarEntrega(curso.id, entrega);
    void startJob(chaveDoTrabalho, `Avaliando o projeto de ${curso.title}`, async () => {
      const avaliacao = await avaliarProjeto({ curso, entrega });
      return `${avaliacao.nota}`;
    }).catch((e: unknown) => setErro(e instanceof Error ? e.message : "Não consegui avaliar agora."));
  }

  const avaliacao = salvo.avaliacao;
  const aprovado = projetoAprovado(avaliacao);
  const faltamAulas = placar.total - placar.dominadas;
  // Com avaliação, cada critério mostra o veredito dele; sem, só o texto.
  const criterios = projeto.acceptance.map((texto, i) => ({ texto, avaliado: avaliacao?.criterios[i]?.criterio === texto ? avaliacao.criterios[i] : undefined }));
  const semAvaliar = avaliacao?.criterios.filter((c) => c.situacao === "sem-avaliacao").length ?? 0;

  return (
    <div className={`projeto${aprovado ? " aprovado" : ""}`}>
      <header className="projeto-topo">
        <span className="nx-label on"><Hammer size={11} aria-hidden="true" /> PROJETO FINAL · {curso.title}</span>
        <h3>{projeto.title || "Projeto final"}</h3>
        {projeto.brief && <p>{projeto.brief}</p>}
      </header>

      {faltamAulas > 0 && (
        <p className="projeto-aviso">
          Você dominou <b>{placar.dominadas} de {placar.total}</b> aulas deste módulo. Dá para começar o projeto agora — ele mostra para que
          serve cada aula —, mas a avaliação cobra o módulo inteiro.
        </p>
      )}

      {projeto.deliverables.length > 0 && (
        <section className="projeto-bloco">
          <h4>O que entregar</h4>
          <ul className="projeto-entregaveis">
            {projeto.deliverables.map((item, i) => (
              <li key={i}>
                <label>
                  <input
                    type="checkbox"
                    checked={salvo.feitos.includes(i)}
                    onChange={(e) => setSalvo(marcarEntregavel(curso.id, i, e.target.checked))}
                  />
                  <span>{item}</span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}

      {criterios.length > 0 && (
        <section className="projeto-bloco">
          <h4>Como vai ser avaliado</h4>
          <ol className="projeto-criterios">
            {criterios.map(({ texto, avaliado }, i) => (
              <li key={i} className={avaliado ? `c-${avaliado.situacao}` : undefined}>
                <div>
                  <span className="projeto-criterio-n">{i + 1}</span>
                  <span>{texto}</span>
                  {avaliado && <em>{SINAL[avaliado.situacao].icone} {SINAL[avaliado.situacao].rotulo}</em>}
                </div>
                {avaliado?.porque && <p>{avaliado.porque}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="projeto-bloco">
        <h4>Sua entrega</h4>
        <textarea
          className="pratica-editor codigo"
          value={entrega}
          onChange={(e) => setEntrega(e.target.value)}
          onBlur={() => guardarEntrega(curso.id, entrega)}
          rows={Math.min(22, Math.max(9, entrega.split("\n").length + 1))}
          spellCheck={false}
          placeholder={`Cole aqui o que você fez: o código (ou os trechos principais) em ${curso.language} e como rodar.\nSe o projeto não é de código, descreva o que montou e os resultados que obteve.`}
          aria-label="Sua entrega do projeto"
          disabled={avaliando}
        />
        {entrega.length > LIMITE_DA_ENTREGA && (
          <small className="pratica-nota">
            A entrega passou de {LIMITE_DA_ENTREGA.toLocaleString("pt-BR")} caracteres: a LIA lê só o começo. Cole os trechos que provam cada critério.
          </small>
        )}
        <div className="aula-exercicio-acoes">
          <button type="button" className="pratica-corrigir" onClick={avaliar} disabled={avaliando || entregaVazia(entrega)} title="Gasta um pedido da cota diária da LIA">
            {avaliando
              ? <><LoaderCircle size={13} className="spin" /> A LIA está avaliando…</>
              : <><Send size={13} /> {avaliacao ? "Avaliar de novo" : "Enviar para a LIA avaliar"}</>}
          </button>
          {onOpenLab && (
            <button
              type="button"
              className="aula-lab-botao"
              onClick={() => onOpenLab({
                title: projeto.title || curso.title,
                brief: `${projeto.brief}${projeto.acceptance.length ? `\n\nCritérios: ${projeto.acceptance.join("; ")}` : ""}`,
                language: curso.language,
                code: entrega,
              })}
            >
              <FlaskConical size={13} aria-hidden="true" /> Construir no laboratório
            </button>
          )}
        </div>
        {erro && <p className="pratica-erro">{erro}</p>}
      </section>

      {avaliacao && !avaliando && (
        <section className={`projeto-resultado${aprovado ? " aprovado" : ""}`} aria-label="Avaliação do projeto">
          <header>
            <Sparkles size={15} aria-hidden="true" />
            <b>{aprovado ? "Projeto aprovado" : "Ainda não está aprovado"}</b>
            <span className="pratica-nota-final">{avaliacao.nota}<small>/100</small></span>
            {salvo.melhorNota > avaliacao.nota && <small>melhor nota: {salvo.melhorNota}</small>}
          </header>
          {!aprovado && (
            <p>
              {semAvaliar > 0
                ? `A LIA deixou ${semAvaliar === 1 ? "1 critério" : `${semAvaliar} critérios`} sem avaliar — a nota conta só os avaliados. Envie de novo.`
                : "Para aprovar: nota 80 ou mais e nenhum critério faltando. Veja acima o que a LIA disse de cada um."}
            </p>
          )}
          {avaliacao.acertos.length > 0 && (
            <div><span>O que está bem feito</span><ul>{avaliacao.acertos.map((t, k) => <li key={k}>{t}</li>)}</ul></div>
          )}
          {avaliacao.proximoPasso && <p className="pratica-proximo"><b>Próximo passo:</b> {avaliacao.proximoPasso}</p>}
        </section>
      )}
    </div>
  );
}
