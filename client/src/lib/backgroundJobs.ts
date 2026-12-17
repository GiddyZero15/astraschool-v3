/**
 * Trabalhos em segundo plano.
 *
 * Nada que a LIA está escrevendo pode morrer porque o aluno trocou de aba.
 * Os trabalhos vivem fora do React: continuam rodando, acumulam o texto que
 * chega e ficam guardados. Quando a tela volta, ela reencontra o trabalho no
 * ponto em que estava — terminado ou ainda escrevendo.
 */

import { estimativa, registrarDuracao, type TrabalhoTipo } from "./liaTiming";

export type JobStatus = "rodando" | "pronto" | "erro";

export type Job = {
  key: string;
  status: JobStatus;
  /** Texto acumulado até agora (para trabalhos em fluxo). */
  text: string;
  /** Raciocínio do modelo, quando ele expõe — é o "o que a LIA está pensando". */
  thinking?: string;
  error?: string;
  startedAt: number;
  finishedAt?: number;
  /** Rótulo curto para a interface mostrar o que está acontecendo. */
  label: string;
  /** Tipo do trabalho, para estimar o tempo a partir do histórico. */
  kind?: TrabalhoTipo;
  /** Quanto este trabalho deve levar, em ms. */
  estimateMs?: number;
  /** Etapas concluídas e total, quando dá para contar (ex.: aulas escritas). */
  done?: number;
  total?: number;
};

type Listener = (job: Job) => void;

const jobs = new Map<string, Job>();
const listeners = new Map<string, Set<Listener>>();
/** Guarda a promessa para não iniciar o mesmo trabalho duas vezes. */
const running = new Map<string, Promise<unknown>>();

/**
 * Avisa quem observa este trabalho.
 *
 * Os observadores globais (o selo "a LIA está trabalhando") só são avisados
 * quando o ESTADO muda — antes eram acordados a cada pedaço de texto que
 * chegava, o que travava a página inteira durante uma resposta longa.
 */
function emit(job: Job, statusChanged = true) {
  jobs.set(job.key, job);
  listeners.get(job.key)?.forEach((listener) => listener(job));
  if (statusChanged) listeners.get("*")?.forEach((listener) => listener(job));
}

export function getJob(key: string): Job | null {
  return jobs.get(key) ?? null;
}

export function isRunning(key: string): boolean {
  return jobs.get(key)?.status === "rodando";
}

/** Trabalhos ativos agora — usado pelo aviso global de "a LIA está trabalhando". */
export function activeJobs(): Job[] {
  return Array.from(jobs.values()).filter((job) => job.status === "rodando");
}

export function subscribe(key: string, listener: Listener): () => void {
  const set = listeners.get(key) ?? new Set<Listener>();
  set.add(listener);
  listeners.set(key, set);
  return () => {
    set.delete(listener);
    if (set.size === 0) listeners.delete(key);
  };
}

export function clearJob(key: string): void {
  if (running.has(key)) return; // não apaga o que ainda está rodando
  jobs.delete(key);
}

/**
 * Inicia um trabalho. Se já houver um com a mesma chave rodando, apenas
 * devolve o existente — clicar duas vezes não duplica a chamada à LIA.
 *
 * `run` recebe `onDelta` para ir empurrando texto conforme chega.
 */
/** Ferramentas que o trabalho recebe para contar o que está acontecendo. */
export type JobReporter = {
  /** Texto da resposta chegando. */
  onDelta: (chunk: string) => void;
  /** Raciocínio do modelo chegando. */
  onThinking: (chunk: string) => void;
  /** Troca o rótulo quando o trabalho muda de etapa. */
  setLabel: (label: string) => void;
  /** Informa progresso contável (ex.: 3 de 15 aulas). */
  setProgress: (done: number, total: number) => void;
};

export function startJob(
  key: string,
  label: string,
  run: (onDelta: (chunk: string) => void, reporter: JobReporter) => Promise<string>,
  options: { kind?: TrabalhoTipo; total?: number } = {},
): Promise<string> {
  const existing = running.get(key);
  if (existing) return existing as Promise<string>;

  emit({
    key,
    label,
    status: "rodando",
    text: "",
    startedAt: Date.now(),
    kind: options.kind,
    estimateMs: options.kind ? estimativa(options.kind) : undefined,
    total: options.total,
    done: options.total ? 0 : undefined,
  });

  const promise = (async () => {
    /**
     * O texto chega palavra por palavra, mas quem desenha precisa reprocessar
     * TUDO a cada aviso. Avisar a cada pedaço travava a página em respostas
     * longas. Acumulamos e avisamos em lotes: a leitura continua fluida e o
     * trabalho de desenho cai de milhares de vezes para poucas por segundo.
     */
    let pending = "";
    let pendingThinking = "";
    let lastEmit = 0;
    const FLUSH_MS = 120;

    const flush = () => {
      if (!pending && !pendingThinking) return;
      const current = jobs.get(key);
      if (!current || current.status !== "rodando") return;
      emit({
        ...current,
        text: current.text + pending,
        thinking: pendingThinking ? (current.thinking ?? "") + pendingThinking : current.thinking,
      }, false);
      pending = "";
      pendingThinking = "";
      lastEmit = Date.now();
    };

    /** Muda um campo do trabalho sem esperar o próximo lote de texto. */
    const patch = (mudanca: Partial<Job>) => {
      const current = jobs.get(key);
      if (!current || current.status !== "rodando") return;
      emit({ ...current, ...mudanca }, false);
    };

    const onDelta = (chunk: string) => {
      pending += chunk;
      if (Date.now() - lastEmit >= FLUSH_MS) flush();
    };

    try {
      const finalText = await run(onDelta, {
        onDelta,
        onThinking: (chunk) => {
          pendingThinking += chunk;
          if (Date.now() - lastEmit >= FLUSH_MS) flush();
        },
        setLabel: (novo) => patch({ label: novo }),
        setProgress: (done, total) => patch({ done, total }),
      });
      flush();
      const current = jobs.get(key);
      const comecou = current?.startedAt ?? Date.now();
      // Só um trabalho que terminou bem entra no histórico de tempo — incluir
      // falhas envenenaria a estimativa mostrada ao aluno.
      if (options.kind) registrarDuracao(options.kind, Date.now() - comecou);
      emit({
        ...current,
        key,
        label: current?.label ?? label,
        status: "pronto",
        text: finalText || current?.text || "",
        startedAt: comecou,
        finishedAt: Date.now(),
      });
      return finalText;
    } catch (error) {
      // O texto que chegou antes da falha também é resultado: sem descarregar
      // o lote pendente, o aviso parcial sumia junto com o erro e quem voltava
      // para a página lia só a falha, sem o que já tinha sido produzido.
      flush();
      const current = jobs.get(key);
      emit({
        ...current,
        key,
        label: current?.label ?? label,
        status: "erro",
        text: current?.text ?? "",
        error: error instanceof Error ? error.message : "Algo deu errado.",
        startedAt: current?.startedAt ?? Date.now(),
        finishedAt: Date.now(),
      });
      throw error;
    } finally {
      running.delete(key);
    }
  })();

  running.set(key, promise);
  // impede "unhandled rejection" quando ninguém está observando no momento
  promise.catch(() => undefined);
  return promise;
}
