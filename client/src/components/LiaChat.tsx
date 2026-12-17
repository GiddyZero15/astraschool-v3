import React, { useEffect, useRef, useState } from "react";
import { Send, Sparkles, Trash2 } from "lucide-react";
import { completeWithLia } from "../lib/liaRuntime";
import { cerebroAtual, contextoDoCerebro } from "../lib/cerebro";
import { RichText } from "./RichText";
import { InterruptorModoCriador } from "./ModoCriador";
import {
  INSTRUCAO_EXPLORACAO_MAXIMA,
  assinarModoCriador,
  contextoCompletoDoCerebro,
  modoCriadorLigado,
  motorMaisForte,
} from "../lib/modoCriador";
import { catalogoDeMotoresAtual } from "../lib/motoresCatalogo";

/**
 * Conversar com a LIA — chat de verdade, não simulação.
 *
 * Cada mensagem vai para o motor escolhido com a chave da própria pessoa
 * (o mesmo caminho das aulas) e leva junto o contexto do Cérebro, para a
 * LIA lembrar do que o aluno já estudou. A conversa fica neste aparelho,
 * fora dos prefixos do backup: é conversa, não dado de estudo exportável.
 */
export type MensagemDoChat = { de: "aluno" | "lia"; texto: string; em: number };

const CHAVE_DO_CHAT = "astra-lia-chat-v1";
const MAXIMO_GUARDADO = 60;

export function lerChat(valor: unknown): MensagemDoChat[] {
  if (!Array.isArray(valor)) return [];
  return valor
    .filter(
      (m): m is MensagemDoChat =>
        Boolean(m) &&
        typeof m === "object" &&
        ((m as MensagemDoChat).de === "aluno" || (m as MensagemDoChat).de === "lia") &&
        typeof (m as MensagemDoChat).texto === "string",
    )
    .slice(-MAXIMO_GUARDADO);
}

function carregarChat(): MensagemDoChat[] {
  try {
    return lerChat(JSON.parse(localStorage.getItem(CHAVE_DO_CHAT) ?? "[]"));
  } catch {
    return [];
  }
}

const SUGESTOES = [
  "O que eu deveria estudar hoje?",
  "Me explica o último conceito que eu vi",
  "Cria um plano curto para esta semana",
];

export function LiaChat({ nome }: { nome?: string }) {
  const [mensagens, setMensagens] = useState<MensagemDoChat[]>(carregarChat);
  const [rascunho, setRascunho] = useState("");
  const [pensando, setPensando] = useState(false);
  const [erro, setErro] = useState("");
  const [criador, setCriador] = useState(modoCriadorLigado);
  useEffect(() => assinarModoCriador(setCriador), []);
  const fimRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CHAVE_DO_CHAT, JSON.stringify(mensagens.slice(-MAXIMO_GUARDADO)));
    } catch {
      // Sem espaço, a conversa vive só nesta visita.
    }
    fimRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [mensagens, pensando]);

  async function enviar(textoBruto: string) {
    const texto = textoBruto.trim();
    if (!texto || pensando) return;
    const doAluno: MensagemDoChat = { de: "aluno", texto, em: Date.now() };
    const historico = [...mensagens, doAluno];
    setMensagens(historico);
    setRascunho("");
    setErro("");
    setPensando(true);
    try {
      const contexto = criador
        ? contextoCompletoDoCerebro(cerebroAtual())
        : contextoDoCerebro(cerebroAtual(), { assunto: texto });
      const resposta = await completeWithLia({
        task: criador ? "reasoning" : "chat",
        ...(criador
          ? { model: motorMaisForte(catalogoDeMotoresAtual()), maxTokens: 7000, temperature: 0.4 }
          : {}),
        messages: [
          {
            role: "system",
            content:
              "Você é a LIA, tutora do AstraSchool. Converse em português brasileiro, direto e concreto, como uma professora que conhece o aluno. " +
              "Use o que você lembra dele quando ajudar, sem fingir lembrar do que não está aqui. Se ele pedir um módulo novo, explique que pode criar em Construir módulo (Atlas) e ajude a desenhar o pedido. " +
              (nome ? `O nome do aluno é ${nome}. ` : "") +
              (criador ? `${INSTRUCAO_EXPLORACAO_MAXIMA} ` : "") +
              (contexto ? `\n\nO que você lembra deste aluno:\n${contexto}` : ""),
          },
          ...historico.slice(criador ? -30 : -12).map((m) => ({
            role: m.de === "aluno" ? ("user" as const) : ("assistant" as const),
            content: m.texto,
          })),
        ],
      });
      setMensagens((atual) => [...atual, { de: "lia", texto: resposta.text.trim(), em: Date.now() }]);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "A LIA não conseguiu responder agora. Tente de novo.");
    } finally {
      setPensando(false);
    }
  }

  return (
    <section className="lia-chat" aria-label="Conversar com a LIA">
      <header className="lia-chat-topo">
        <span className="lia-chat-avatar" aria-hidden="true"><Sparkles size={18} /></span>
        <div>
          <strong>LIA</strong>
          <small>{pensando ? "digitando…" : "sua tutora · lembra do que você estudou"}</small>
        </div>
        {mensagens.length > 0 && (
          <button
            className="lia-chat-limpar"
            onClick={() => { setMensagens([]); setErro(""); }}
            aria-label="Apagar a conversa"
            title="Apagar a conversa"
          >
            <Trash2 size={16} />
          </button>
        )}
      </header>

      <InterruptorModoCriador />
      <div className="lia-chat-corpo">
        {mensagens.length === 0 && (
          <div className="lia-chat-vazio">
            <p>{nome ? `Oi, ${nome}. ` : "Oi. "}Pergunta qualquer coisa dos seus estudos — eu lembro dos seus módulos, dos seus erros e do que está para revisar.</p>
            <div className="lia-chat-sugestoes">
              {SUGESTOES.map((sugestao) => (
                <button key={sugestao} onClick={() => void enviar(sugestao)}>{sugestao}</button>
              ))}
            </div>
          </div>
        )}
        {mensagens.map((mensagem, i) => (
          <div key={`${mensagem.em}-${i}`} className={`lia-balao ${mensagem.de}`}>
            {mensagem.de === "lia" ? <RichText text={mensagem.texto} /> : mensagem.texto}
          </div>
        ))}
        {pensando && (
          <div className="lia-balao lia digitando" aria-label="A LIA está digitando">
            <span /><span /><span />
          </div>
        )}
        {erro && <p className="lia-chat-erro" role="alert">{erro}</p>}
        <div ref={fimRef} />
      </div>

      <div className="lia-chat-compositor">
        <input
          value={rascunho}
          onChange={(e) => setRascunho(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") void enviar(rascunho); }}
          placeholder="Mensagem para a LIA…"
          aria-label="Mensagem para a LIA"
        />
        <button onClick={() => void enviar(rascunho)} disabled={pensando || !rascunho.trim()} aria-label="Enviar">
          <Send size={17} />
        </button>
      </div>
    </section>
  );
}
