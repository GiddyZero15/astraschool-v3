import React, { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Eye, X } from "lucide-react";
import { RichText } from "./RichText";
import {
  avaliarCartao,
  fecharSessaoDeRevisao,
  lerBaralho,
  quandoVolta,
  responderCartao,
  type CartaoParaRever,
  type FechamentoDaSessao,
  type NotaDoCartao,
  type OrigemDoCartao,
  type RespostaDaSessao,
} from "../lib/revisao";

/**
 * Uma sessão de revisão espaçada.
 *
 * Um cartão por vez: a pergunta, o aluno tenta lembrar, pede a resposta e diz
 * como foi. A nota decide quando o cartão volta (ver `revisao.ts`).
 *
 * - O cartão errado volta UMA vez no fim da fila: ver a resposta certa de novo
 *   na mesma sessão é o que impede o erro de se repetir amanhã.
 * - Cada botão já diz quando o cartão volta. O aluno escolhe sabendo a
 *   consequência — e para de marcar "fácil" no que mal lembrou.
 * - Teclado: espaço mostra a resposta, 1 a 4 dão a nota. Revisão é repetição;
 *   ir ao mouse a cada cartão cansa antes da hora.
 */

/**
 * O cartão que nasceu de um erro do aluno se anuncia: saber que "esta eu errei"
 * muda a atenção com que ele tenta lembrar. Cartão comum da aula não leva etiqueta.
 */
const ROTULO_DA_ORIGEM: Record<OrigemDoCartao, string | null> = {
  aula: null,
  teste: "Você errou esta no teste",
  checagem: "Você não soube esta na aula",
  previsao: "Sua previsão não bateu",
};

const NOTAS: Array<{ nota: NotaDoCartao; rotulo: string; classe: string }> = [
  { nota: "errei", rotulo: "Errei", classe: "errei" },
  { nota: "dificil", rotulo: "Difícil", classe: "dificil" },
  { nota: "lembrei", rotulo: "Lembrei", classe: "lembrei" },
  { nota: "facil", rotulo: "Fácil", classe: "facil" },
];

export function RevisaoDeCartoes({
  cartoes,
  onFechar,
}: {
  /** A sessão já montada (vencidos e novos, intercalados). */
  cartoes: CartaoParaRever[];
  /** Fim da sessão, ou o aluno encerrou antes. */
  onFechar: (fechamento: FechamentoDaSessao) => void;
}) {
  const [fila, setFila] = useState(cartoes);
  const [posicao, setPosicao] = useState(0);
  const [revelado, setRevelado] = useState(false);
  const [fechamento, setFechamento] = useState<FechamentoDaSessao | null>(null);
  // Só a primeira resposta de cada cartão é medida; a repetição no fim é treino.
  const respostas = useRef<RespostaDaSessao[]>([]);
  const repetidos = useRef(new Set<string>());
  const baralho = useMemo(() => lerBaralho(), []);
  const atual = fila[posicao];

  function fechar() {
    const resultado = fecharSessaoDeRevisao(respostas.current);
    respostas.current = [];
    setFechamento(resultado);
    return resultado;
  }

  function responder(nota: NotaDoCartao) {
    if (!atual || !revelado) return;
    const primeiraVez = !repetidos.current.has(atual.id);
    if (primeiraVez) {
      responderCartao(atual.id, nota);
      respostas.current.push({ cartao: atual, nota });
    }
    let proximaFila = fila;
    if (nota === "errei" && primeiraVez) {
      repetidos.current.add(atual.id);
      proximaFila = [...fila, atual];
      setFila(proximaFila);
    }
    setRevelado(false);
    if (posicao + 1 >= proximaFila.length) fechar();
    else setPosicao(posicao + 1);
  }

  useEffect(() => {
    function tecla(evento: KeyboardEvent) {
      // Quem está digitando em outro campo não está respondendo cartão.
      const alvo = evento.target as HTMLElement | null;
      if (alvo && (alvo.tagName === "INPUT" || alvo.tagName === "TEXTAREA" || alvo.isContentEditable)) return;
      if (fechamento || !atual) return;
      if (!revelado && (evento.key === " " || evento.key === "Enter")) {
        evento.preventDefault();
        setRevelado(true);
        return;
      }
      const indice = ["1", "2", "3", "4"].indexOf(evento.key);
      if (revelado && indice >= 0) {
        evento.preventDefault();
        responder(NOTAS[indice]!.nota);
      }
    }
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });

  if (fechamento) {
    return (
      <div className="revisao fim" role="status">
        <CheckCircle2 size={22} aria-hidden="true" />
        <b>Revisão feita</b>
        <p>
          Você lembrou <strong>{fechamento.lembrados} de {fechamento.respondidos}</strong>.
          {fechamento.errados > 0
            ? ` ${fechamento.errados === 1 ? "O que você errou volta" : `Os ${fechamento.errados} que você errou voltam`} amanhã.`
            : " Cada cartão volta daqui a mais tempo — é assim que ele vai parar na memória de longo prazo."}
        </p>
        <button type="button" className="nx-btn primary" onClick={() => onFechar(fechamento)}>Continuar</button>
      </div>
    );
  }

  if (!atual) return null;
  const feitos = Math.min(posicao, cartoes.length);

  return (
    <div className="revisao">
      <header className="revisao-topo">
        <span className="nx-label on">REVISÃO · {Math.min(posicao + 1, fila.length)} DE {fila.length}</span>
        <div className="revisao-barra" aria-hidden="true"><i style={{ width: `${Math.round((feitos / cartoes.length) * 100)}%` }} /></div>
        <button type="button" className="revisao-sair" onClick={() => onFechar(fechar())} title="Encerrar agora — o que você já respondeu fica guardado">
          <X size={13} aria-hidden="true" /> Encerrar
        </button>
      </header>

      <div className="revisao-origem">
        {ROTULO_DA_ORIGEM[atual.origem ?? "aula"] && <span className="revisao-erro">{ROTULO_DA_ORIGEM[atual.origem ?? "aula"]}</span>}
        {atual.curso} · {atual.aula}{repetidos.current.has(atual.id) && posicao >= cartoes.length ? " · de novo, para fixar" : ""}
      </div>

      <div className="revisao-cartao">
        <div className="revisao-frente"><RichText text={atual.frente} /></div>
        {revelado ? (
          <div className="revisao-verso"><RichText text={atual.verso} /></div>
        ) : (
          <button type="button" className="revisao-mostrar" onClick={() => setRevelado(true)}>
            <Eye size={14} aria-hidden="true" /> Tente lembrar, depois mostre a resposta <kbd>espaço</kbd>
          </button>
        )}
      </div>

      {revelado && (
        <div className="revisao-notas" role="group" aria-label="Como você foi?">
          {NOTAS.map(({ nota, rotulo, classe }, i) => (
            <button key={nota} type="button" className={classe} onClick={() => responder(nota)}>
              <kbd>{i + 1}</kbd>
              <b>{rotulo}</b>
              <small>volta {quandoVolta(avaliarCartao(baralho[atual.id], nota).vence)}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
