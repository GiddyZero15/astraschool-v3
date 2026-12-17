import React, { useEffect, useState } from "react";
import { useActiveJobs } from "../lib/useJob";
import { desdeQuando, relogio } from "../lib/painel";
import { useTelemetria } from "./RightRail";
import { assinarCofre, estadoDoCofre, type EstadoDoCofre } from "../lib/cofre";

/**
 * Onde os dados do aluno estão agora. É a única informação da faixa que, se
 * estiver ruim, pede atitude — por isso diz com todas as letras.
 */
export function rotuloDoCofre(cofre: EstadoDoCofre): { texto: string; tom: "ok" | "alerta" | undefined } {
  if (cofre.independente) return { texto: "DADOS · NESTE APARELHO", tom: "ok" };
  if (!cofre.ligado) return { texto: "DADOS · SÓ NO NAVEGADOR", tom: "alerta" };
  if (cofre.pendentes > 0) return { texto: "DADOS · GRAVANDO…", tom: undefined };
  return { texto: "DADOS · SALVOS NO DISCO", tom: "ok" };
}

/**
 * A faixa de estado do rodapé.
 *
 * Diz três coisas: que horas são, o que a LIA fez por último e se o
 * diagnóstico já foi feito. Quando há trabalho em andamento, ele toma o lugar
 * do último evento — o que está acontecendo agora vale mais do que o que
 * acabou de acontecer.
 */
export function StatusStrip({ versao, temDiagnostico }: { versao: string; temDiagnostico: boolean }) {
  const [agora, setAgora] = useState(() => new Date());
  const telemetria = useTelemetria();
  const trabalhos = useActiveJobs();
  const [cofre, setCofre] = useState(estadoDoCofre);
  useEffect(() => assinarCofre(setCofre), []);
  const dados = rotuloDoCofre(cofre);

  useEffect(() => {
    // Um tique por segundo. O relógio é o único movimento constante aqui, e a
    // faixa inteira depende dele para não parecer congelada.
    const id = window.setInterval(() => setAgora(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const trabalhando = trabalhos[0];
  const ultima = telemetria.ultima;

  return (
    <div className="nx-status" role="status">
      <span className="sys">◇ SYS</span>
      <span className="nx-mono">{relogio(agora)}</span>
      <span aria-hidden="true">·</span>
      <span className="fade">
        {trabalhando
          ? trabalhando.label
          : ultima
            ? `LIA · ${ultima.rotulo} · ${(ultima.ms / 1000).toFixed(1)}s · ${desdeQuando(ultima.em, agora.getTime())}`
            : "LIA em repouso"}
      </span>
      <span aria-hidden="true">·</span>
      <span className={temDiagnostico ? "ok" : undefined}>
        {temDiagnostico ? "DIAGNÓSTICO SINCRONIZADO" : "DIAGNÓSTICO PENDENTE"}
      </span>
      <span aria-hidden="true">·</span>
      <span className={dados.tom} title={cofre.independente ? "Sem sincronização automática: baixe o backup para trocar de aparelho." : cofre.pasta ? `Cópia em ${cofre.pasta}` : "O servidor não respondeu na abertura: recarregue a página para tentar de novo."}>
        {dados.texto}
      </span>
      <span className="grow" />
      <span>V{versao}</span>
    </div>
  );
}
