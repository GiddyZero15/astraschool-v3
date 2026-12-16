/**
 * Quanto tempo a LIA costuma levar.
 *
 * A estimativa não é chute nem número fixo na tela: cada trabalho concluído
 * grava sua duração real, e a previsão é a MEDIANA das últimas execuções neste
 * computador. Mediana, e não média, porque uma única resposta que travou em
 * 90s não pode empurrar a expectativa de todas as outras.
 *
 * As sementes abaixo são medições reais feitas em 17/08/2026 e valem só até o
 * aluno ter o histórico dele — internet, modelo escolhido e horário mudam
 * bastante esse número.
 */

export type TrabalhoTipo = "modulo" | "aula" | "analise" | "revisao";

const CHAVE = "astraschool.lia.tempos";
const MAXIMO_GUARDADO = 8;

const SEMENTE: Record<TrabalhoTipo, number> = {
  modulo: 70_000,
  aula: 35_000,
  analise: 25_000,
  revisao: 20_000,
};

type Historico = Partial<Record<TrabalhoTipo, number[]>>;

function ler(): Historico {
  try {
    const bruto = window.localStorage.getItem(CHAVE);
    const dados = bruto ? (JSON.parse(bruto) as Historico) : {};
    return dados && typeof dados === "object" ? dados : {};
  } catch {
    return {};
  }
}

export function registrarDuracao(tipo: TrabalhoTipo, ms: number): void {
  // Descarta o absurdo: um trabalho de 0,2s não terminou de verdade, e um de
  // 10 minutos foi outra coisa (aba dormindo, máquina suspensa).
  if (!Number.isFinite(ms) || ms < 1_000 || ms > 600_000) return;
  try {
    const dados = ler();
    const lista = [...(dados[tipo] ?? []), Math.round(ms)].slice(-MAXIMO_GUARDADO);
    window.localStorage.setItem(CHAVE, JSON.stringify({ ...dados, [tipo]: lista }));
  } catch {
    /* sem espaço no navegador: seguir sem histórico é melhor que quebrar */
  }
}

export function mediana(valores: number[]): number | null {
  if (!valores.length) return null;
  const ordenado = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(ordenado.length / 2);
  return ordenado.length % 2 ? ordenado[meio]! : Math.round((ordenado[meio - 1]! + ordenado[meio]!) / 2);
}

/** Quanto este tipo de trabalho costuma levar, em milissegundos. */
export function estimativa(tipo: TrabalhoTipo): number {
  return mediana(ler()[tipo] ?? []) ?? SEMENTE[tipo];
}

/** Texto curto de duração: "45 s", "1 min 10 s". */
export function formatarDuracao(ms: number): string {
  const segundos = Math.max(0, Math.round(ms / 1000));
  if (segundos < 60) return `${segundos} s`;
  const minutos = Math.floor(segundos / 60);
  const resto = segundos % 60;
  return resto ? `${minutos} min ${resto} s` : `${minutos} min`;
}

/**
 * O que dizer ao aluno sobre o tempo que falta.
 *
 * Passar da estimativa não é erro — só quer dizer que hoje está mais devagar.
 * Nesse caso a tela para de prometer um número e passa a ser honesta.
 */
export function textoDoTempo(decorridoMs: number, estimadoMs: number): string {
  if (decorridoMs >= estimadoMs) return `${formatarDuracao(decorridoMs)} — está demorando mais que o normal`;
  return `${formatarDuracao(decorridoMs)} de cerca de ${formatarDuracao(estimadoMs)}`;
}

/** Fração de 0 a 1 para a barra; nunca chega a 1 antes de terminar de fato. */
export function fracaoDecorrida(decorridoMs: number, estimadoMs: number): number {
  if (estimadoMs <= 0) return 0;
  return Math.min(0.97, Math.max(0, decorridoMs / estimadoMs));
}
