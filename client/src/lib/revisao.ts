/**
 * Revisão espaçada dos cartões das aulas — sem gastar a LIA.
 *
 * Toda aula já vem com cartões de revisão, mas eles ficavam parados numa aba:
 * o aluno virava se lembrasse de abrir, e nada dizia QUANDO rever. O que fixa
 * memória é puxar a resposta de cabeça pouco antes de esquecer, em intervalos
 * que crescem. É isso que este arquivo agenda.
 *
 * - Cada cartão anda por caixas (sistema de Leitner): acertou, sobe de caixa e
 *   volta daqui a mais tempo; errou, desce para a primeira e volta amanhã.
 * - Só entra no baralho cartão de aula que o aluno já estudou: rever o que
 *   nunca foi visto não é revisão, é adivinhação.
 * - A sessão mistura aulas e módulos de propósito: alternar assuntos obriga a
 *   reconhecer QUAL conhecimento usar, que é metade do trabalho na vida real.
 *
 * Tudo aqui é conta pura e testável; a tela está em `RevisaoDeCartoes.tsx`.
 */
import type { Course, CourseLesson } from "./courseBuilder";
import type { GeneratedLessonPayload } from "./generatedLesson";
import { errosDaPratica, type ErrosDaAula, type PraticaDaAula } from "./pratica";
import { areaDoCurso, type AreaId } from "./areas";
import { mudarCerebro, registrarDesempenho } from "./cerebro";
import { talvezConsolidar } from "./cerebroLia";
import { awardXp } from "./learner";

export const REVISAO_KEY = "astraschool.revisao";

const DIA = 24 * 60 * 60 * 1000;
/** Em quantos dias o cartão volta, por caixa. A caixa 0 é o cartão novo. */
export const INTERVALOS_EM_DIAS = [0, 1, 3, 7, 16, 35, 90] as const;
const ULTIMA_CAIXA = INTERVALOS_EM_DIAS.length - 1;
/** Cartões novos por sessão: uma aula recém-lida não pode afogar o que está vencendo. */
export const NOVOS_POR_SESSAO = 8;
export const CARTOES_POR_SESSAO = 20;

export type NotaDoCartao = "errei" | "dificil" | "lembrei" | "facil";

export type EstadoDoCartao = {
  caixa: number;
  /** Quando volta a aparecer. */
  vence: number;
  vistas: number;
  erros: number;
  /** Última vez que foi respondido. */
  em: number;
};

export type Baralho = Record<string, EstadoDoCartao>;

/**
 * De onde o cartão veio. "aula" é o cartão que a LIA escreveu; os outros três
 * nascem do que o ALUNO errou — e são os que mais rendem na revisão.
 */
export type OrigemDoCartao = "aula" | "teste" | "checagem" | "previsao";

export type CartaoParaRever = {
  id: string;
  frente: string;
  verso: string;
  courseId: string;
  lessonId: string;
  curso: string;
  aula: string;
  area: AreaId;
  conceitos: string[];
  /** Ausente em cartão antigo: é da aula. */
  origem?: OrigemDoCartao;
};

export const ehCartaoDeErro = (cartao: Pick<CartaoParaRever, "origem">): boolean => Boolean(cartao.origem && cartao.origem !== "aula");

export const idDoCartao = (courseId: string, lessonId: string, indice: number) => `${courseId}::${lessonId}::${indice}`;
export const idDaAula = (courseId: string, lessonId: string) => `${courseId}::${lessonId}`;

/**
 * Os cartões que nascem dos erros do aluno numa aula — sem gastar a LIA.
 *
 * A aula já tem a pergunta e a resposta certa; o que faltava era trazê-las de
 * volta. Antes o erro só baixava um número no Cérebro, e rever aquele ponto
 * exato dependia de a LIA gerar pergunta nova (um pedido da cota por conceito).
 *
 * - Pergunta do teste errada: a frente traz a pergunta com as alternativas (há
 *   pergunta que não se entende sem elas); o verso, a certa e o porquê.
 * - "Pare e responda" que ele não soube: a pergunta e a resposta, só daquele
 *   conceito — é o domínio DELE que a revisão mede.
 * - Previsão errada do exemplo: o código vai junto, senão a pergunta fica no ar.
 */
export function cartoesDeErro(
  curso: Pick<Course, "id" | "title" | "language">,
  aula: Pick<CourseLesson, "id" | "title">,
  conteudo: GeneratedLessonPayload,
  erros: ErrosDaAula | undefined,
  area: AreaId,
): CartaoParaRever[] {
  if (!erros) return [];
  const base = { courseId: curso.id, lessonId: aula.id, curso: curso.title, aula: aula.title, area };
  const todos = conteudo.concepts.map((k) => k.name);
  const cartoes: CartaoParaRever[] = [];
  const indices = (marcas: Record<string, number> | undefined) =>
    Object.keys(marcas ?? {}).map(Number).filter((i) => Number.isInteger(i) && i >= 0).sort((a, b) => a - b);

  for (const i of indices(erros.quiz)) {
    const pergunta = conteudo.quiz?.[i];
    if (!pergunta || !pergunta.options[pergunta.answer]) continue;
    cartoes.push({
      ...base,
      id: `${idDaAula(curso.id, aula.id)}::q${i}`,
      frente: `${pergunta.question}\n\n${pergunta.options.map((opcao) => `- ${opcao}`).join("\n")}`,
      verso: `**${pergunta.options[pergunta.answer]}**${pergunta.explanation ? `\n\n${pergunta.explanation}` : ""}`,
      conceitos: todos,
      origem: "teste",
    });
  }
  for (const i of indices(erros.checagens)) {
    const conceito = conteudo.concepts[i];
    if (!conceito?.check) continue;
    cartoes.push({
      ...base,
      id: `${idDaAula(curso.id, aula.id)}::k${i}`,
      frente: conceito.check.question,
      verso: conceito.check.answer,
      conceitos: [conceito.name],
      origem: "checagem",
    });
  }
  const exemplo = conteudo.guidedExample;
  if (erros.previsao !== undefined && exemplo.predict && exemplo.code) {
    cartoes.push({
      ...base,
      id: `${idDaAula(curso.id, aula.id)}::p`,
      frente: `\`\`\`${curso.language.toLowerCase()}\n${exemplo.code}\n\`\`\`\n\n${exemplo.predict.question}`,
      verso: exemplo.predict.answer,
      conceitos: todos,
      origem: "previsao",
    });
  }
  return cartoes;
}

/**
 * Os cartões que podem ser revistos: de aula escrita, de módulo não arquivado,
 * e que o aluno já estudou (`estudadas` traz "idDoCurso::idDaAula").
 * Com `praticaDe`, entram também os cartões dos erros dele em cada aula.
 */
export function cartoesEstudados(
  cursos: Course[],
  estudadas: Set<string>,
  praticaDe?: (chave: string) => Partial<Pick<PraticaDaAula, "quiz" | "checagens" | "previsao" | "erros">>,
): CartaoParaRever[] {
  const cartoes: CartaoParaRever[] = [];
  for (const curso of cursos) {
    if (curso.arquivado) continue;
    for (const unidade of curso.units) {
      for (const aula of unidade.lessons) {
        if (aula.status !== "pronta" || !aula.content || !estudadas.has(idDaAula(curso.id, aula.id))) continue;
        const area = areaDoCurso(curso);
        if (praticaDe) cartoes.push(...cartoesDeErro(curso, aula, aula.content, errosDaPratica(praticaDe(idDaAula(curso.id, aula.id))), area));
        aula.content.reviewCards.forEach((cartao, i) => {
          if (!cartao.front.trim() || !cartao.back.trim()) return;
          cartoes.push({
            id: idDoCartao(curso.id, aula.id, i),
            frente: cartao.front,
            verso: cartao.back,
            courseId: curso.id,
            lessonId: aula.id,
            curso: curso.title,
            aula: aula.title,
            area,
            conceitos: aula.content!.concepts.map((k) => k.name),
            origem: "aula",
          });
        });
      }
    }
  }
  return cartoes;
}

/**
 * O novo estado do cartão depois de uma resposta.
 *
 * - errei: volta para a primeira caixa e reaparece amanhã.
 * - difícil: fica na caixa (lembrou, mas no limite: não merece intervalo maior).
 * - lembrei: sobe uma caixa.
 * - fácil: sobe duas — rever cedo demais o que está firme é tempo jogado fora.
 */
export function avaliarCartao(anterior: EstadoDoCartao | undefined, nota: NotaDoCartao, agora = Date.now()): EstadoDoCartao {
  const caixaAntes = anterior?.caixa ?? 0;
  const caixa =
    nota === "errei" ? 1
    : nota === "dificil" ? Math.max(1, caixaAntes)
    : Math.min(ULTIMA_CAIXA, caixaAntes + (nota === "facil" ? 2 : 1));
  return {
    caixa,
    vence: agora + INTERVALOS_EM_DIAS[caixa]! * DIA,
    vistas: (anterior?.vistas ?? 0) + 1,
    erros: (anterior?.erros ?? 0) + (nota === "errei" ? 1 : 0),
    em: agora,
  };
}

/** Intercala por aula: dois cartões seguidos da mesma aula se respondem um ao outro. */
function intercalar(cartoes: CartaoParaRever[]): CartaoParaRever[] {
  const filas = new Map<string, CartaoParaRever[]>();
  for (const cartao of cartoes) {
    const chave = idDaAula(cartao.courseId, cartao.lessonId);
    filas.set(chave, [...(filas.get(chave) ?? []), cartao]);
  }
  const grupos = Array.from(filas.values());
  const saida: CartaoParaRever[] = [];
  for (let volta = 0; saida.length < cartoes.length; volta++) {
    for (const grupo of grupos) if (grupo[volta]) saida.push(grupo[volta]!);
  }
  return saida;
}

/**
 * A sessão de agora: primeiro o que está vencido (o mais atrasado na frente),
 * depois os novos, com teto para os dois.
 */
export function montarSessao(cartoes: CartaoParaRever[], baralho: Baralho, agora = Date.now(), limite = CARTOES_POR_SESSAO): CartaoParaRever[] {
  const vencidos = cartoes
    .filter((c) => baralho[c.id] && baralho[c.id]!.vence <= agora)
    .sort((a, b) => baralho[a.id]!.vence - baralho[b.id]!.vence);
  // Entre os novos, o que o aluno errou entra antes do cartão comum da aula:
  // o teto de novos não pode deixar justamente o erro para depois.
  const semEstado = cartoes.filter((c) => !baralho[c.id]);
  const novos = [...semEstado.filter(ehCartaoDeErro), ...semEstado.filter((c) => !ehCartaoDeErro(c))].slice(0, NOVOS_POR_SESSAO);
  return intercalar([...vencidos, ...novos].slice(0, limite));
}

export type ResumoDaRevisao = {
  /** Vencidos + novos que cabem numa sessão de agora. */
  paraHoje: number;
  vencidos: number;
  novos: number;
  /** Cartões já no baralho, entre os que ainda existem. */
  acompanhados: number;
  /** Na caixa 4 ou acima: o intervalo já passa de duas semanas. */
  firmes: number;
  /** Quando vence o próximo, se nada vence agora. */
  proximoEm: number | null;
};

export function resumoDaRevisao(cartoes: CartaoParaRever[], baralho: Baralho, agora = Date.now()): ResumoDaRevisao {
  const estados = cartoes.map((c) => baralho[c.id]).filter((e): e is EstadoDoCartao => Boolean(e));
  const vencidos = estados.filter((e) => e.vence <= agora).length;
  const novos = cartoes.length - estados.length;
  const futuros = estados.filter((e) => e.vence > agora).map((e) => e.vence);
  return {
    paraHoje: Math.min(CARTOES_POR_SESSAO, vencidos + Math.min(novos, NOVOS_POR_SESSAO)),
    vencidos,
    novos,
    acompanhados: estados.length,
    firmes: estados.filter((e) => e.caixa >= 4).length,
    proximoEm: vencidos === 0 && futuros.length ? Math.min(...futuros) : null,
  };
}

/** "em 3 dias", "amanhã", "hoje" — para dizer quando o cartão volta. */
export function quandoVolta(vence: number, agora = Date.now()): string {
  const dias = Math.round((vence - agora) / DIA);
  if (dias <= 0) return "hoje";
  if (dias === 1) return "amanhã";
  if (dias < 30) return `em ${dias} dias`;
  const meses = Math.round(dias / 30);
  return meses === 1 ? "em 1 mês" : `em ${meses} meses`;
}

/* ------------------------------ persistência ------------------------------ */

export function lerBaralho(): Baralho {
  if (typeof window === "undefined") return {};
  try {
    const dados = JSON.parse(window.localStorage.getItem(REVISAO_KEY) ?? "{}") as unknown;
    if (!dados || typeof dados !== "object" || Array.isArray(dados)) return {};
    const baralho: Baralho = {};
    for (const [id, bruto] of Object.entries(dados as Record<string, Partial<EstadoDoCartao>>)) {
      // Estado torto (caixa fora da faixa, data que não é número) faria o cartão sumir para sempre.
      if (!bruto || typeof bruto.caixa !== "number" || typeof bruto.vence !== "number" || !Number.isFinite(bruto.vence)) continue;
      baralho[id] = {
        caixa: Math.max(0, Math.min(ULTIMA_CAIXA, Math.round(bruto.caixa))),
        vence: bruto.vence,
        vistas: typeof bruto.vistas === "number" ? bruto.vistas : 1,
        erros: typeof bruto.erros === "number" ? bruto.erros : 0,
        em: typeof bruto.em === "number" ? bruto.em : 0,
      };
    }
    return baralho;
  } catch {
    return {};
  }
}

/** Registra a resposta de um cartão e devolve o estado novo dele. */
export function responderCartao(id: string, nota: NotaDoCartao, agora = Date.now()): EstadoDoCartao {
  const baralho = lerBaralho();
  const novo = avaliarCartao(baralho[id], nota, agora);
  if (typeof window !== "undefined") window.localStorage.setItem(REVISAO_KEY, JSON.stringify({ ...baralho, [id]: novo }));
  return novo;
}

/* --------------------------- fechar uma sessão ---------------------------- */

/** Quanto cada resposta vale como medida de domínio. É o aluno que se avalia: "fácil" não é 100. */
const NOTA_DA_RESPOSTA: Record<NotaDoCartao, number> = { errei: 0, dificil: 55, lembrei: 80, facil: 95 };

export type RespostaDaSessao = { cartao: CartaoParaRever; nota: NotaDoCartao };
export type FechamentoDaSessao = { respondidos: number; lembrados: number; errados: number };

/**
 * O resultado por aula: é a aula que tem conceitos no Cérebro, não o cartão.
 *
 * Cartão de um conceito só (o "pare e responda" que o aluno não soube) fica
 * num grupo à parte: a nota dele é daquele conceito, não da aula inteira.
 */
export function resultadoPorAula(respostas: RespostaDaSessao[]): Array<{ area: AreaId; aula: string; conceitos: string[]; nota: number; lembrados: number; total: number }> {
  const porAula = new Map<string, RespostaDaSessao[]>();
  for (const resposta of respostas) {
    const chave = `${idDaAula(resposta.cartao.courseId, resposta.cartao.lessonId)}::${resposta.cartao.conceitos.join("¦")}`;
    porAula.set(chave, [...(porAula.get(chave) ?? []), resposta]);
  }
  return Array.from(porAula.values()).map((grupo) => ({
    area: grupo[0]!.cartao.area,
    aula: grupo[0]!.cartao.aula,
    conceitos: grupo[0]!.cartao.conceitos,
    nota: Math.round(grupo.reduce((s, r) => s + NOTA_DA_RESPOSTA[r.nota], 0) / grupo.length),
    lembrados: grupo.filter((r) => r.nota !== "errei").length,
    total: grupo.length,
  }));
}

/**
 * Fecha a sessão: o resultado de cada aula entra no domínio dos conceitos dela
 * no Cérebro, e o aluno ganha um ponto por cartão respondido.
 * Só a primeira resposta de cada cartão conta — o que voltou no fim da fila
 * porque foi errado é treino, não medida.
 */
export function fecharSessaoDeRevisao(respostas: RespostaDaSessao[]): FechamentoDaSessao {
  const fechamento = {
    respondidos: respostas.length,
    lembrados: respostas.filter((r) => r.nota !== "errei").length,
    errados: respostas.filter((r) => r.nota === "errei").length,
  };
  if (respostas.length === 0) return fechamento;
  for (const aula of resultadoPorAula(respostas)) {
    mudarCerebro((c) => registrarDesempenho(c, {
      area: aula.area, aula: aula.aula, conceitos: aula.conceitos, nota: aula.nota, tipo: "revisao",
      detalhe: `Cartões de revisão: lembrou ${aula.lembrados} de ${aula.total}`,
    }));
  }
  awardXp(respostas.length);
  talvezConsolidar();
  return fechamento;
}
