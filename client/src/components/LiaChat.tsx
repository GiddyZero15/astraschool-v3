import React, { useEffect, useRef, useState } from "react";
import { Send, Sparkles, Trash2 } from "lucide-react";
import { completeWithLia } from "../lib/liaRuntime";
import { startJob } from "../lib/backgroundJobs";
import { useJob } from "../lib/useJob";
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

function guardarChat(mensagens: MensagemDoChat[]): void {
  try {
    localStorage.setItem(CHAVE_DO_CHAT, JSON.stringify(mensagens.slice(-MAXIMO_GUARDADO)));
  } catch {
    // Sem espaço, a conversa vive só nesta visita.
  }
}

/**
 * A chave do trabalho da conversa. É uma só porque a conversa é uma só:
 * sair da página não pode matar a resposta, e voltar reencontra a LIA
 * digitando ou a resposta já guardada na conversa.
 */
const TRABALHO_DO_CHAT = "lia-chat";

const SUGESTOES = [
  "O que eu deveria estudar hoje?",
  "Me explica o último conceito que eu vi",
  "Cria um plano curto para esta semana",
];

export function LiaChat({ nome }: { nome?: string }) {
  const [mensagens, setMensagens] = useState<MensagemDoChat[]>(carregarChat);
  const [rascunho, setRascunho] = useState("");
  const [criador, setCriador] = useState(modoCriadorLigado);
  useEffect(() => assinarModoCriador(setCriador), []);
  const fimRef = useRef<HTMLDivElement | null>(null);

  // A resposta roda como trabalho em segundo plano (backgroundJobs), fora
  // desta tela: trocar de aba não interrompe, e ao voltar a tela reencontra
  // a LIA digitando, a resposta pronta ou o erro — nunca um vazio fingindo
  // que nada foi pedido.
  const trabalho = useJob(TRABALHO_DO_CHAT);
  const pensando = trabalho?.status === "rodando";
  const erro = trabalho?.status === "erro" ? (trabalho.error ?? "") : "";

  useEffect(() => {
    guardarChat(mensagens);
  }, [mensagens]);

  useEffect(() => {
    fimRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [mensagens, pensando]);

  // Quando a resposta termina — nesta tela ou com o aluno em outra aba — ela
  // já foi guardada na conversa dentro do próprio trabalho; aqui a tela só
  // relê a conversa para mostrar o que chegou.
  useEffect(() => {
    if (trabalho?.status === "pronto") setMensagens(carregarChat());
  }, [trabalho?.status, trabalho?.finishedAt]);

  function enviar(textoBruto: string) {
    const texto = textoBruto.trim();
    if (!texto || pensando) return;
    const doAluno: MensagemDoChat = { de: "aluno", texto, em: Date.now() };
    const historico = [...mensagens, doAluno];
    setMensagens(historico);
    // A pergunta do aluno é guardada na hora, não no efeito: se ele sair da
    // página logo depois de enviar, a pergunta continua na conversa.
    guardarChat(historico);
    setRascunho("");
    const contexto = criador
      ? contextoCompletoDoCerebro(cerebroAtual())
      : contextoDoCerebro(cerebroAtual(), { assunto: texto });
    const mensagensDoPedido = [
      {
        role: "system" as const,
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
    ];
    // O trabalho vive fora do React. A resposta é guardada na conversa
    // dentro dele — se a tela já tiver sido desmontada quando ela chegar,
    // nada se perde: ao voltar, a conversa relida já traz a resposta.
    void startJob(TRABALHO_DO_CHAT, "A LIA está respondendo", async () => {
      const resposta = await completeWithLia({
        task: criador ? "reasoning" : "chat",
        ...(criador
          ? { model: motorMaisForte(catalogoDeMotoresAtual()), maxTokens: 7000, temperature: 0.4 }
          : {}),
        messages: mensagensDoPedido,
      }).catch((e: unknown) => {
        throw new Error(
          e instanceof Error ? e.message : "A LIA não conseguiu responder agora. Tente de novo.",
        );
      });
      const textoDaLia = resposta.text.trim();
      guardarChat([...carregarChat(), { de: "lia", texto: textoDaLia, em: Date.now() }]);
      return textoDaLia;
    }).catch(() => undefined);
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
            onClick={() => setMensagens([])}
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
                <button key={sugestao} onClick={() => enviar(sugestao)}>{sugestao}</button>
              ))}
            </div>
          </div>
        )}
        {mensagens.map((mensagem, i) => (
          <div key={`${mensagem.em}-${i}`} className={`lia-balao ${mensagem.de}`}>
            {mensagem.de === "lia" ? <RichText text={mensagem.texto} /> : mensagem.texto}
          </div>
        ))}
        {trabalho?.status === "pronto" && trabalho.text &&
          mensagens[mensagens.length - 1]?.de === "aluno" && (
            <div className="lia-balao lia">
              <RichText text={trabalho.text} />
            </div>
          )}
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
          onKeyDown={(e) => { if (e.key === "Enter") enviar(rascunho); }}
          placeholder="Mensagem para a LIA…"
          aria-label="Mensagem para a LIA"
        />
        <button onClick={() => enviar(rascunho)} disabled={pensando || !rascunho.trim()} aria-label="Enviar">
          <Send size={17} />
        </button>
      </div>
    </section>
  );
}
