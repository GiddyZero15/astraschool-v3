import React, { useEffect, useState } from "react";
import { ArrowRight, BookMarked, BrainCircuit, CheckCircle2, Globe, Lightbulb, ListChecks, Microscope, Target, TriangleAlert } from "lucide-react";
import { RichText } from "./RichText";
import { PraticaDaAula } from "./PraticaDaAula";
import { PareEResponda } from "./PareEResponda";
import { isReadableLink, openReader } from "../lib/readerStore";
import { registrarChecagem, registrarPrevisao, type PraticaDaAula as Pratica } from "../lib/pratica";
import { usePratica } from "../lib/usePratica";
import type { GeneratedLessonPayload } from "../lib/generatedLesson";
import type { AreaId } from "../lib/areas";
import "./lesson-reader.css";

/**
 * Leitor de aula.
 *
 * Antes a aula inteira virava UM texto markdown e ia para o RichText: resumo,
 * conceito, exemplo, dica e critério saíam todos com o mesmo peso visual, um
 * atrás do outro. Dava para ler, mas não dava para achar nada.
 *
 * A LIA já devolve a aula ESTRUTURADA — cada parte com papel definido. Aqui
 * cada uma ganha o formato que combina com sua função:
 *
 * - A dica fica escondida atrás de um clique. Entregar a dica junto do
 *   enunciado é responder o exercício pelo aluno.
 * - O cartão de revisão só mostra a resposta quando o aluno pede. Um cartão
 *   com a resposta à mostra não testa nada.
 * - O botão do laboratório fica DENTRO do exercício. Antes os exercícios
 *   apareciam duas vezes na tela: no texto e numa lista separada embaixo.
 * - "Praticar" é onde o aluno FAZ: responde o quiz, escreve e roda o código,
 *   e a LIA corrige (ver PraticaDaAula). Antes a aba só listava enunciados.
 * - A leitura também pede resposta: cada conceito fecha com um "pare e
 *   responda", e o exemplo guiado pede uma previsão antes do passo a passo.
 *   Texto que só se lê dá a impressão de ter entendido; puxar da memória é o
 *   que mostra se entendeu.
 */
export type AbaDaAula = "aprender" | "praticar" | "revisar" | "aprofundar";
type Aba = AbaDaAula;

/** Onde fica, na página, o "pare e responda" de um conceito. */
const idDaChecagem = (indice: number) => `pare-e-responda-${indice}`;

export function LessonReader({
  content,
  lessonTitle,
  language,
  onOpenLab,
  chavePratica,
  area = "engenharia",
  abaInicial = "aprender",
  pedidoDeAba = 0,
}: {
  content: GeneratedLessonPayload;
  lessonTitle: string;
  language: string;
  onOpenLab?: (exercise: { title: string; brief: string; language: string; code?: string }) => void;
  /** Onde a prática desta aula fica salva. Sem ela, a prática não é guardada. */
  chavePratica?: string;
  area?: AreaId;
  /** Em que aba abrir — "praticar" quando o aluno vem da tela de hoje para terminar a prática. */
  abaInicial?: AbaDaAula;
  /** Muda a cada pedido: pedir a mesma aba de novo tem que valer de novo. */
  pedidoDeAba?: number;
}) {
  const chave = chavePratica ?? `avulsa::${lessonTitle}`;
  const pratica = usePratica(chave);
  /**
   * As abas existem só quando têm conteúdo.
   *
   * Aula escrita antes desta ampliação não tem "aprofundar" — e aba vazia é
   * pior que aba ausente: promete algo e entrega tela em branco.
   */
  const temAprofundar = Boolean(
    content.deepDive || content.realWorld || content.commonMistakes?.length || content.glossary?.length || content.resources.length,
  );
  const temRevisar = Boolean(content.reviewCards.length || content.checklist?.length);
  const abas: Array<{ id: Aba; rotulo: string; icone: React.ReactNode; ativa: boolean }> = [
    { id: "aprender", rotulo: "Aprender", icone: <BookMarked size={14} />, ativa: true },
    { id: "praticar", rotulo: `Praticar · ${content.exercises.length + (content.quiz?.length ?? 0)}`, icone: <ListChecks size={14} />, ativa: content.exercises.length + (content.quiz?.length ?? 0) > 0 },
    { id: "revisar", rotulo: "Revisar", icone: <Lightbulb size={14} />, ativa: temRevisar },
    { id: "aprofundar", rotulo: "Aprofundar", icone: <Microscope size={14} />, ativa: temAprofundar },
  ];
  const visiveis = abas.filter((a) => a.ativa);
  const [aba, setAba] = useState<Aba>(abaInicial);
  // Trocou de aula: volta para o começo dela (ou para onde o chamador pediu).
  useEffect(() => { setAba(abaInicial); }, [chave, abaInicial, pedidoDeAba]);
  const atual = visiveis.some((a) => a.id === aba) ? aba : "aprender";

  // Os "pare e responda" pelos quais o aluno passou sem responder. Dá para rolar
  // a aula inteira sem tocar em nenhum — e é neles que a leitura vira memória.
  const puladas = content.concepts.flatMap((conceito, i) => (conceito.check && pratica.checagens?.[i] === undefined ? [i] : []));
  const voltarAPrimeira = () =>
    document.getElementById(idDaChecagem(puladas[0]!))?.scrollIntoView?.({ block: "center", behavior: "smooth" });

  return (
    <div className="aula">
      {visiveis.length > 1 && (
        <div className="aula-abas" role="tablist">
          {visiveis.map((a) => (
            <button
              key={a.id}
              role="tab"
              type="button"
              aria-selected={atual === a.id}
              className={atual === a.id ? "ativa" : undefined}
              onClick={() => setAba(a.id)}
            >
              {a.icone} {a.rotulo}
            </button>
          ))}
        </div>
      )}
      {atual === "praticar" ? (
        <PraticaDaAula
          content={content}
          lessonTitle={lessonTitle}
          language={language}
          onOpenLab={onOpenLab}
          chave={chave}
          area={area}
        />
      ) : (
        <ConteudoDaAba aba={atual} content={content} language={language} chave={chave} pratica={pratica} area={area} lessonTitle={lessonTitle} />
      )}
      {/* Antes de sair da leitura: o que ficou sem responder. Aviso, não trava —
          quem já sabe o assunto pode seguir, mas sabendo o que pulou. */}
      {atual === "aprender" && puladas.length > 0 && (
        <div className="aula-puladas" role="status">
          <BrainCircuit size={15} aria-hidden="true" />
          <span>
            <b>{puladas.length === 1 ? "Ficou 1 \"pare e responda\" sem resposta." : `Ficaram ${puladas.length} "pare e responda" sem resposta.`}</b>{" "}
            Cada um leva meio minuto, e é tentar lembrar — não reler — que fixa o conceito.
          </span>
          <button type="button" onClick={voltarAPrimeira}>{puladas.length === 1 ? "Responder" : "Ir para a primeira"}</button>
        </div>
      )}
      {/* Fim da leitura: o convite para fazer, em vez de a aula acabar no texto. */}
      {atual === "aprender" && visiveis.some((a) => a.id === "praticar") && (
        <button type="button" className="aula-ir-praticar" onClick={() => setAba("praticar")}>
          Agora é com você: ir para a prática <ArrowRight size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

function ConteudoDaAba({
  aba,
  content,
  language,
  chave,
  pratica,
  area,
  lessonTitle,
}: {
  aba: Exclude<Aba, "praticar">;
  content: GeneratedLessonPayload;
  language: string;
  chave: string;
  pratica: Pratica;
  area: AreaId;
  lessonTitle: string;
}) {
  if (aba === "revisar") {
    return (
      <div className="aula">
        {content.checklist?.length ? (
          <section className="aula-bloco">
            <h4><CheckCircle2 size={15} aria-hidden="true" /> Você tem que saber fazer</h4>
            <ul className="aula-checklist">
              {content.checklist.map((item, i) => <li key={i}>{item}</li>)}
            </ul>
          </section>
        ) : null}
        {content.reviewCards.length > 0 && (
          <section className="aula-bloco">
            <h4><Lightbulb size={15} aria-hidden="true" /> Revisão rápida</h4>
            <div className="aula-cartoes">
              {content.reviewCards.map((cartao, i) => <Cartao key={i} frente={cartao.front} verso={cartao.back} />)}
            </div>
          </section>
        )}
      </div>
    );
  }

  if (aba === "aprofundar") {
    return (
      <div className="aula">
        {content.deepDive && (
          <section className="aula-bloco">
            <h4><Microscope size={15} aria-hidden="true" /> Como funciona por dentro</h4>
            <div className="aula-aprofundar"><RichText text={content.deepDive} /></div>
          </section>
        )}
        {content.commonMistakes?.length ? (
          <section className="aula-bloco">
            <h4><TriangleAlert size={15} aria-hidden="true" /> Erros comuns</h4>
            <div className="aula-erros">
              {content.commonMistakes.map((erro, i) => (
                <article className="aula-erro" key={i}>
                  <b>{erro.mistake}</b>
                  {erro.why && <p className="aula-erro-porque"><span>Por que acontece:</span> {erro.why}</p>}
                  {erro.fix && <p className="aula-erro-conserto"><span>Como consertar:</span> {erro.fix}</p>}
                </article>
              ))}
            </div>
          </section>
        ) : null}
        {content.realWorld && (
          <section className="aula-bloco">
            <h4><Globe size={15} aria-hidden="true" /> Onde isso aparece de verdade</h4>
            <div className="aula-mundo"><RichText text={content.realWorld} /></div>
          </section>
        )}
        {content.glossary?.length ? (
          <section className="aula-bloco">
            <h4>Glossário</h4>
            <dl className="aula-glossario">
              {content.glossary.map((termo, i) => (
                <div key={i}>
                  <dt>{termo.term}</dt>
                  <dd>{termo.meaning}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}
        {content.resources.length > 0 && (
          <section className="aula-bloco">
            <h4>Para aprofundar</h4>
            <ul className="aula-links">
              {content.resources.map((link, i) => (
                <li key={i}>
                  <a
                    href={link.url}
                    onClick={(evento) => {
                      if (evento.metaKey || evento.ctrlKey || evento.shiftKey) return;
                      if (!isReadableLink(link.url)) return;
                      evento.preventDefault();
                      openReader(link.url, link.title);
                    }}
                  >
                    {link.title}
                  </a>
                  {link.reason && <span>{link.reason}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="aula">
      {content.summary && (
        <p className="aula-resumo">{content.summary}</p>
      )}

      {content.concepts.length > 0 && (
        <section className="aula-bloco">
          <h4><BookMarked size={15} aria-hidden="true" /> Conceitos para dominar</h4>
          <div className="aula-conceitos">
            {content.concepts.map((conceito, i) => (
              <article className="aula-conceito" key={`${conceito.name}-${i}`}>
                <b><span className="aula-conceito-n">{i + 1}</span>{conceito.name}</b>
                <RichText text={conceito.explanation} />
                {conceito.check && (
                  <PareEResponda
                    key={`${chave}-${i}`}
                    id={idDaChecagem(i)}
                    pergunta={conceito.check}
                    salvo={pratica.checagens?.[i]}
                    onAvaliar={(nivel) =>
                      registrarChecagem(chave, i, nivel, { aula: lessonTitle, area, conceito: conceito.name, pergunta: conceito.check!.question })
                    }
                  />
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      {(content.guidedExample?.scenario || content.guidedExample?.code) && (
        <section className="aula-bloco">
          <h4><Target size={15} aria-hidden="true" /> Exemplo guiado</h4>
          {content.guidedExample.scenario && <p className="aula-cenario">{content.guidedExample.scenario}</p>}
          {content.guidedExample.code && (
            <RichText text={`\`\`\`${language.toLowerCase()}\n${content.guidedExample.code}\n\`\`\``} />
          )}
          {content.guidedExample.predict && content.guidedExample.code && (
            <PareEResponda
              key={`${chave}-previsao`}
              titulo="Preveja antes de ler"
              instrucao="Olhe o código e diga o que vai acontecer. Errar aqui é o que mais ensina."
              pergunta={content.guidedExample.predict}
              salvo={pratica.previsao}
              onAvaliar={(nivel) => registrarPrevisao(chave, nivel)}
            />
          )}
          {/* O passo a passo só aparece depois da previsão: lido antes, ele responde a pergunta pelo aluno. */}
          {content.guidedExample.walkthrough && (!content.guidedExample.predict || !content.guidedExample.code || pratica.previsao) && (
            <div className="aula-passo-a-passo">
              <RichText text={content.guidedExample.walkthrough} />
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function Cartao({ frente, verso }: { frente: string; verso: string }) {
  const [revelado, setRevelado] = useState(false);
  return (
    <button type="button" className={`aula-cartao${revelado ? " revelado" : ""}`} onClick={() => setRevelado((v) => !v)}>
      <b>{frente}</b>
      {revelado ? <span>{verso}</span> : <small>clique para ver a resposta</small>}
    </button>
  );
}
