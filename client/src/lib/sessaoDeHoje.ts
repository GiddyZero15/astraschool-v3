/**
 * A sessão de hoje — responde "o que eu estudo AGORA", não "que módulos eu tenho".
 *
 * O app tinha as peças (aulas, prática, cartões, Cérebro), mas a ordem ficava
 * por conta do aluno, e a ordem é metade do método:
 *
 * 1. AQUECER  — rever o que está para ser esquecido, antes de empilhar novo.
 * 2. APRENDER — uma aula só: a primeira ainda não dominada do módulo em que
 *               ele está. Terminar a que está pela metade vem antes de abrir outra.
 * 3. FIXAR    — os conceitos que o Cérebro marcou como fracos e vencidos.
 *
 * Determinístico e sem IA: dá para testar, e abrir a tela não gasta a cota.
 */
import type { Course, CourseLesson } from "./courseBuilder";
import { areaDoCurso, type AreaId } from "./areas";
import { paraRevisar, type Cerebro } from "./cerebro";
import { masteryKey } from "./learner";
import { chaveDaPratica, dominioDaAula, type DominioDaAula, type PraticaDaAula } from "./pratica";
import { cartoesEstudados, ehCartaoDeErro, montarSessao, resumoDaRevisao, type Baralho, type CartaoParaRever, type ResumoDaRevisao } from "./revisao";

export type AulaDeHoje = {
  curso: Course;
  aula: CourseLesson;
  area: AreaId;
  /** Posição da aula no módulo, a partir de 1. */
  numero: number;
  total: number;
  /** Em que pé o aluno está nela. Aula ainda não escrita é sempre "nova". */
  dominio: DominioDaAula;
  escrita: boolean;
};

export type SessaoDeHoje = {
  /** `deErros`: quantos cartões da sessão nasceram de erros do próprio aluno. */
  revisao: ResumoDaRevisao & { cartoes: CartaoParaRever[]; minutos: number; deErros: number };
  /** A aula principal de hoje; null quando não há módulo ou tudo está dominado. */
  aula: AulaDeHoje | null;
  /** A próxima aula dos outros módulos em andamento, para quem quiser trocar. */
  outras: AulaDeHoje[];
  /** Conceitos fracos com revisão vencida no Cérebro. */
  conceitos: Array<{ nome: string; dominio: number; area: AreaId }>;
  minutosAlvo: number;
  /** Quantas aulas dos módulos ativos já foram dominadas, de quantas existem. */
  placar: { dominadas: number; total: number };
  /** Não há módulo nenhum: a sessão é criar o primeiro. */
  semModulos: boolean;
  /** Tudo dominado e nada vencido. */
  emDia: boolean;
};

/** Minutos por sessão a partir das horas semanais (cinco dias de estudo), entre 20 e 120. */
export function minutosPorSessao(horasPorSemana: number): number {
  return Math.max(20, Math.min(120, Math.round((horasPorSemana * 60) / 5)));
}

const DOMINIO_DE_NAO_ESCRITA: DominioDaAula = { estado: "nova", porcento: 0, faltas: [] };

/** A primeira aula ainda não dominada de um módulo, na ordem dele. */
export function proximaAulaDoModulo(
  curso: Course,
  praticaDe: (chave: string) => PraticaDaAula,
  concluidas: Set<string>,
): AulaDeHoje | null {
  const aulas = curso.units.flatMap((u) => u.lessons);
  for (let i = 0; i < aulas.length; i++) {
    const aula = aulas[i]!;
    const escrita = aula.status === "pronta" && Boolean(aula.content);
    const dominio = escrita
      ? dominioDaAula(praticaDe(chaveDaPratica(curso.id, aula.id)), aula.content!, concluidas.has(masteryKey(aula.title)))
      : DOMINIO_DE_NAO_ESCRITA;
    if (dominio.estado !== "dominada") {
      return { curso, aula, area: areaDoCurso(curso), numero: i + 1, total: aulas.length, dominio, escrita };
    }
  }
  return null;
}

/** Quando o aluno mexeu por último na prática deste módulo (0 se nunca). */
function ultimaAtividade(curso: Course, praticaDe: (chave: string) => PraticaDaAula): number {
  let ultima = 0;
  for (const aula of curso.units.flatMap((u) => u.lessons)) {
    const pratica = praticaDe(chaveDaPratica(curso.id, aula.id));
    for (const r of Object.values(pratica.quiz)) ultima = Math.max(ultima, r.em);
    for (const t of Object.values(pratica.exercicios)) ultima = Math.max(ultima, t.em);
    for (const k of Object.values(pratica.checagens ?? {})) ultima = Math.max(ultima, k.em);
  }
  return ultima;
}

export function montarSessaoDeHoje(entrada: {
  cursos: Course[];
  baralho: Baralho;
  /** "idDoCurso::idDaAula" das aulas que o aluno já estudou. */
  estudadas: Set<string>;
  praticaDe: (chave: string) => PraticaDaAula;
  /** Chaves de domínio (`masteryKey`) das aulas marcadas como concluídas. */
  concluidas: Set<string>;
  cerebro: Cerebro;
  horasPorSemana: number;
  agora?: number;
}): SessaoDeHoje {
  const agora = entrada.agora ?? Date.now();
  const ativos = entrada.cursos.filter((c) => !c.arquivado);

  // Com a prática na mão, os erros do aluno em cada aula entram como cartões.
  const cartoes = cartoesEstudados(ativos, entrada.estudadas, entrada.praticaDe);
  const resumo = resumoDaRevisao(cartoes, entrada.baralho, agora);
  const daSessao = montarSessao(cartoes, entrada.baralho, agora);

  // Uma aula por módulo; na frente, o módulo em que o aluno mexeu por último.
  // Empate (nunca mexeu em nenhum) fica na ordem da biblioteca: o mais novo.
  const proximas = ativos
    .map((curso, ordem) => ({ proxima: proximaAulaDoModulo(curso, entrada.praticaDe, entrada.concluidas), ordem, mexeu: ultimaAtividade(curso, entrada.praticaDe) }))
    .filter((p): p is { proxima: AulaDeHoje; ordem: number; mexeu: number } => p.proxima !== null)
    .sort((a, b) => b.mexeu - a.mexeu || a.ordem - b.ordem)
    .map((p) => p.proxima);

  const conceitos = paraRevisar(entrada.cerebro, agora)
    // Conceito que nunca foi medido não é "fraco": só não foi praticado ainda, e a aula cuida disso.
    .filter((k) => k.vezes > 0)
    .slice(0, 5)
    .map((k) => ({ nome: k.nome, dominio: k.dominio, area: k.area }));

  const todas = ativos.flatMap((curso) => curso.units.flatMap((u) => u.lessons.map((aula) => ({ curso, aula }))));
  const dominadas = todas.filter(({ curso, aula }) =>
    aula.status === "pronta" && aula.content
    && dominioDaAula(entrada.praticaDe(chaveDaPratica(curso.id, aula.id)), aula.content, entrada.concluidas.has(masteryKey(aula.title))).estado === "dominada",
  ).length;

  return {
    placar: { dominadas, total: todas.length },
    revisao: { ...resumo, cartoes: daSessao, minutos: Math.max(1, Math.ceil(daSessao.length * 0.5)), deErros: daSessao.filter(ehCartaoDeErro).length },
    aula: proximas[0] ?? null,
    outras: proximas.slice(1, 4),
    conceitos,
    minutosAlvo: minutosPorSessao(entrada.horasPorSemana),
    semModulos: ativos.length === 0,
    emDia: ativos.length > 0 && proximas.length === 0 && daSessao.length === 0 && conceitos.length === 0,
  };
}

/** O verbo do passo "aprender", conforme o pé em que a aula está. */
export function chamadaDaAula(aula: AulaDeHoje): { titulo: string; botao: string; aba: "aprender" | "praticar" } {
  if (!aula.escrita) return { titulo: "Aula nova", botao: "Abrir — a LIA escreve na hora", aba: "aprender" };
  if (aula.dominio.estado === "nova") return { titulo: "Aula nova", botao: "Começar a aula", aba: "aprender" };
  if (aula.dominio.estado === "lida") return { titulo: "Você leu, falta praticar", botao: "Ir para a prática", aba: "praticar" };
  return { titulo: "Falta pouco para dominar", botao: "Continuar a prática", aba: "praticar" };
}
