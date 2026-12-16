import React, { useEffect, useRef, useState } from "react";
import { Brain, ChevronDown, LoaderCircle } from "lucide-react";
import type { Job } from "../lib/backgroundJobs";
import { fracaoDecorrida, formatarDuracao, textoDoTempo } from "../lib/liaTiming";
import "./lia-progress.css";

/**
 * O painel que mostra a LIA trabalhando.
 *
 * Três informações, todas verdadeiras:
 * 1. O que ela está fazendo agora (o rótulo muda conforme a etapa real).
 * 2. Quanto já levou e quanto costuma levar — medido neste computador, não um
 *    número inventado. Quando passa da estimativa, a tela admite em vez de
 *    fingir que está quase lá.
 * 3. O raciocínio do próprio modelo, quando ele expõe. Se não houver
 *    raciocínio, a seção simplesmente não aparece: melhor não ter do que
 *    encher a tela com frases de efeito que ninguém escreveu.
 *
 * As classes usam o prefixo `liawork` porque `lia-progress` JÁ EXISTE no
 * index.css como uma barrinha de 7px — a colisão deixava este painel espremido
 * e verde. Nome de classe novo se confere antes de usar.
 */
export function LiaProgress({ job, compact = false }: { job: Job | null; compact?: boolean }) {
  const [agora, setAgora] = useState(() => Date.now());
  const [pensamentoAberto, setPensamentoAberto] = useState(false);
  const fimDoPensamento = useRef<HTMLDivElement | null>(null);

  const rodando = job?.status === "rodando";

  // Um tique por segundo mantém o cronômetro vivo sem redesenhar à toa.
  useEffect(() => {
    if (!rodando) return;
    const id = window.setInterval(() => setAgora(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [rodando]);

  useEffect(() => {
    if (pensamentoAberto) fimDoPensamento.current?.scrollIntoView({ block: "end" });
  }, [job?.thinking, pensamentoAberto]);

  if (!job || !rodando) return null;

  const decorrido = agora - job.startedAt;
  const contavel = typeof job.done === "number" && typeof job.total === "number" && job.total > 0;
  const fracao = contavel ? job.done! / job.total! : fracaoDecorrida(decorrido, job.estimateMs ?? 0);
  const tempo = job.estimateMs ? textoDoTempo(decorrido, job.estimateMs) : formatarDuracao(decorrido);
  const pensamento = job.thinking?.trim() ?? "";

  return (
    <section className={`liawork${compact ? " liawork-compact" : ""}`} aria-live="polite">
      <header>
        <LoaderCircle className="spin" size={16} aria-hidden="true" />
        <div>
          <b>{job.label}</b>
          <small>{contavel ? `${job.done} de ${job.total} · ${tempo}` : tempo}</small>
        </div>
      </header>

      <div className="liawork-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fracao * 100)}>
        <span style={{ width: `${Math.round(fracao * 100)}%` }} />
      </div>

      {pensamento && (
        <div className="liawork-mente">
          <button type="button" onClick={() => setPensamentoAberto((v) => !v)} aria-expanded={pensamentoAberto}>
            <Brain size={14} aria-hidden="true" />
            <span>O que a LIA está pensando</span>
            <ChevronDown size={14} className={pensamentoAberto ? "girado" : undefined} aria-hidden="true" />
          </button>
          {pensamentoAberto && (
            <div className="liawork-mente-corpo">
              {/* Raciocínio bruto: não dá para escolher a língua em que o
                  modelo pensa, e traduzir seria inventar. Melhor avisar. */}
              <small className="liawork-mente-nota">Rascunho do modelo enquanto trabalha — costuma vir em inglês e sem revisão.</small>
              <p>{pensamento}</p>
              <div ref={fimDoPensamento} />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
