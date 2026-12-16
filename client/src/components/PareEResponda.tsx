import React, { useState } from "react";
import { BrainCircuit, Eye, RotateCcw } from "lucide-react";
import { RichText } from "./RichText";
import type { PerguntaAberta } from "../lib/generatedLesson";
import type { Checagem, NivelDaChecagem } from "../lib/pratica";

/**
 * "Pare e responda": a pergunta que interrompe a leitura.
 *
 * Ler um conceito bem explicado dá a sensação de ter entendido — e a sensação
 * engana. O que mostra (e fixa) é tentar responder de cabeça. Por isso a
 * resposta fica escondida até o aluno pedir, e depois é ele quem diz como foi:
 * sem nota, sem gastar a LIA, mas com o que não soube indo para o Cérebro.
 *
 * O campo de texto é opcional de propósito. Escrever ajuda a lembrar, mas
 * obrigar a digitar faria o aluno pular a pergunta.
 */

const NIVEIS: Array<{ nivel: NivelDaChecagem; rotulo: string; classe: string }> = [
  { nivel: 0, rotulo: "Não sabia", classe: "nao" },
  { nivel: 1, rotulo: "Em parte", classe: "parte" },
  { nivel: 2, rotulo: "Sabia", classe: "sim" },
];

const RESULTADO: Record<NivelDaChecagem, string> = {
  0: "Você não sabia — isto volta na sua revisão.",
  1: "Você sabia em parte — isto volta na sua revisão.",
  2: "Você sabia.",
};

export function PareEResponda({
  pergunta,
  salvo,
  onAvaliar,
  titulo = "Pare e responda",
  instrucao = "Responda de cabeça, sem voltar ao texto. Só depois confira.",
  id,
}: {
  /** Para a aula conseguir levar o aluno de volta à pergunta que ele pulou. */
  id?: string;
  pergunta: PerguntaAberta;
  /** O que o aluno marcou antes, se já respondeu. */
  salvo?: Checagem;
  onAvaliar: (nivel: NivelDaChecagem) => void;
  titulo?: string;
  instrucao?: string;
}) {
  const [tentativa, setTentativa] = useState("");
  // Já respondida: a resposta fica à mão para reler. Refazer esconde de novo.
  const [revelada, setRevelada] = useState(Boolean(salvo));
  const [refazendo, setRefazendo] = useState(false);
  const avaliada = Boolean(salvo) && !refazendo;

  return (
    <div id={id} className={`pare${avaliada ? ` feita n-${NIVEIS[salvo!.nivel]!.classe}` : ""}`}>
      <div className="pare-topo">
        <BrainCircuit size={14} aria-hidden="true" />
        <b>{titulo}</b>
        {!revelada && <span>{instrucao}</span>}
      </div>
      <RichText text={pergunta.question} />

      {!revelada && (
        <>
          <textarea
            className="pare-tentativa"
            value={tentativa}
            onChange={(e) => setTentativa(e.target.value)}
            rows={2}
            placeholder="Escreva sua resposta (opcional — é só para você)"
            aria-label="Sua resposta"
          />
          <button type="button" className="pare-conferir" onClick={() => setRevelada(true)}>
            <Eye size={13} aria-hidden="true" /> Conferir a resposta
          </button>
        </>
      )}

      {revelada && (
        <div className="pare-resposta">
          {tentativa.trim() && (
            <p className="pare-sua"><span>Você escreveu:</span> {tentativa}</p>
          )}
          <span className="pare-rotulo">Resposta</span>
          <RichText text={pergunta.answer} />
        </div>
      )}

      {revelada && !avaliada && (
        <div className="pare-avaliar" role="group" aria-label="Como você foi?">
          <span>Como você foi?</span>
          {NIVEIS.map(({ nivel, rotulo, classe }) => (
            <button
              key={nivel}
              type="button"
              className={classe}
              onClick={() => { onAvaliar(nivel); setRefazendo(false); }}
            >
              {rotulo}
            </button>
          ))}
        </div>
      )}

      {avaliada && (
        <div className="pare-resultado">
          <span>{RESULTADO[salvo!.nivel]}</span>
          <button type="button" onClick={() => { setRefazendo(true); setRevelada(false); setTentativa(""); }}>
            <RotateCcw size={12} aria-hidden="true" /> Tentar de novo
          </button>
        </div>
      )}
    </div>
  );
}
