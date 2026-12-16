/**
 * A prática dentro da aula.
 *
 * Antes a aula só ESCREVIA: os exercícios eram texto com um botão que levava
 * para o laboratório, e nada voltava — o aluno não respondia nada dentro da
 * aula e ninguém conferia. Agora o aluno responde ali mesmo: o quiz é
 * corrigido na hora, sem gastar a LIA, e cada exercício é corrigido por ela,
 * com nota, o que acertou e o que ajustar.
 *
 * Fica numa chave própria, separada do curso: o curso é regravado quando uma
 * aula termina de ser escrita, e a resposta do aluno não pode depender disso.
 */
import { completeWithLia } from "./liaRuntime";
import { awardXp, getProgress, masteryKey, recordEvidence, recordScore } from "./learner";
import { extractJson, type Course } from "./courseBuilder";
import { AREAS_DE_ESTUDO, type AreaId } from "./areas";
import { cerebroAtual, contextoDoCerebro, mudarCerebro, registrarDesempenho, registrarEvento } from "./cerebro";
import { talvezConsolidar } from "./cerebroLia";
import type { ExercicioDaAula, GeneratedLessonPayload } from "./generatedLesson";

export type Veredito = "certo" | "quase" | "refazer";

export type Correcao = {
  nota: number;
  veredito: Veredito;
  acertos: string[];
  ajustes: string[];
  /** O próximo passo concreto — sem entregar a solução. */
  proximoPasso: string;
};

export type RespostaDoQuiz = { escolhida: number; certa: boolean; em: number };
export type TentativaDeExercicio = { resposta: string; saida?: string; correcao?: Correcao; melhorNota: number; em: number };

/** Como o aluno se saiu numa pergunta que ele mesmo confere: 0 não sabia, 1 mais ou menos, 2 sabia. */
export type NivelDaChecagem = 0 | 1 | 2;
export type Checagem = { nivel: NivelDaChecagem; em: number };

/**
 * O que o aluno errou ou não soube nesta aula — a matéria-prima dos cartões
 * de erro da revisão (ver `revisao.ts`). Cada entrada guarda quando foi.
 *
 * Fica à parte das respostas de propósito: "refazer o teste" limpa `quiz`, e
 * "tentar de novo" troca a checagem. Se o registro do erro morasse lá, ele
 * sumia justamente quando o aluno acerta logo depois de ver a resposta — que
 * é ter a resposta na memória de curto prazo, não ter aprendido.
 */
export type ErrosDaAula = {
  /** Perguntas do teste erradas, pelo índice da pergunta. */
  quiz?: Record<string, number>;
  /** "Pare e responda" marcado como "não sabia" ou "em parte", pelo índice do conceito. */
  checagens?: Record<string, number>;
  /** A previsão do exemplo guiado, quando não saiu certa. */
  previsao?: number;
};

export type PraticaDaAula = {
  quiz: Record<string, RespostaDoQuiz>;
  exercicios: Record<string, TentativaDeExercicio>;
  /** "Pare e responda" de cada conceito, pelo índice do conceito. Prática antiga não tem. */
  checagens?: Record<string, Checagem>;
  /** A previsão do exemplo guiado. */
  previsao?: Checagem;
  /** Quantas vezes o teste foi refeito: muda a ordem das alternativas a cada rodada. */
  rodadaDoQuiz?: number;
  erros?: ErrosDaAula;
};

export const PRATICA_KEY = "astraschool.pratica";

export function chaveDaPratica(courseId: string, lessonId: string): string {
  return `${courseId}::${lessonId}`;
}

const vazia = (): PraticaDaAula => ({ quiz: {}, exercicios: {} });

function lerTudo(): Record<string, PraticaDaAula> {
  if (typeof window === "undefined") return {};
  try {
    const dados = JSON.parse(window.localStorage.getItem(PRATICA_KEY) ?? "{}") as unknown;
    return dados && typeof dados === "object" && !Array.isArray(dados) ? (dados as Record<string, PraticaDaAula>) : {};
  } catch {
    return {};
  }
}

/** Só entradas "índice → quando": o resto de um registro torto é descartado. */
function marcasDeErro(valor: unknown): Record<string, number> | undefined {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return undefined;
  const marcas = Object.fromEntries(Object.entries(valor as Record<string, unknown>).filter((par): par is [string, number] => typeof par[1] === "number" && Number.isFinite(par[1])));
  return Object.keys(marcas).length ? marcas : undefined;
}

function conferirErros(valor: unknown): ErrosDaAula | undefined {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return undefined;
  const bruto = valor as Record<string, unknown>;
  const quiz = marcasDeErro(bruto.quiz);
  const checagens = marcasDeErro(bruto.checagens);
  const previsao = typeof bruto.previsao === "number" && Number.isFinite(bruto.previsao) ? bruto.previsao : undefined;
  if (!quiz && !checagens && previsao === undefined) return undefined;
  return { ...(quiz ? { quiz } : {}), ...(checagens ? { checagens } : {}), ...(previsao !== undefined ? { previsao } : {}) };
}

function conferir(salva: PraticaDaAula | undefined): PraticaDaAula {
  const erros = conferirErros(salva?.erros);
  return {
    quiz: salva?.quiz && typeof salva.quiz === "object" ? salva.quiz : {},
    exercicios: salva?.exercicios && typeof salva.exercicios === "object" ? salva.exercicios : {},
    ...(salva?.checagens && typeof salva.checagens === "object" ? { checagens: salva.checagens } : {}),
    ...(salva?.previsao && typeof salva.previsao === "object" ? { previsao: salva.previsao } : {}),
    ...(typeof salva?.rodadaDoQuiz === "number" && salva.rodadaDoQuiz > 0 ? { rodadaDoQuiz: Math.floor(salva.rodadaDoQuiz) } : {}),
    ...(erros ? { erros } : {}),
  };
}

export function lerPratica(chave: string): PraticaDaAula {
  return conferir(lerTudo()[chave]);
}

/** O aluno já pôs a mão nesta aula? Qualquer resposta conta. */
export function temAtividade(pratica: PraticaDaAula): boolean {
  return (
    Object.keys(pratica.quiz).length > 0 ||
    Object.values(pratica.exercicios).some((t) => t.melhorNota > 0 || Boolean(t.correcao)) ||
    Object.keys(pratica.checagens ?? {}).length > 0 ||
    Boolean(pratica.previsao) ||
    // Teste refeito fica sem respostas por um instante, mas o aluno já passou por ele.
    (pratica.rodadaDoQuiz ?? 0) > 0
  );
}

/**
 * Tudo o que o aluno errou nesta aula: o registro permanente (`erros`) mais o
 * que está errado AGORA nas respostas.
 *
 * A segunda parte existe por causa de quem já usava o app: a prática de antes
 * do registro só tem as respostas. Sem olhar para elas, os erros que o aluno
 * já cometeu nunca virariam cartão — só os de hoje em diante.
 */
export function errosDaPratica(pratica: Partial<Pick<PraticaDaAula, "quiz" | "checagens" | "previsao" | "erros">>): ErrosDaAula | undefined {
  const marcas = <T extends { em: number }>(respostas: Record<string, T> | undefined, errou: (r: T) => boolean) =>
    Object.fromEntries(Object.entries(respostas ?? {}).filter(([, r]) => Boolean(r) && errou(r)).map(([i, r]) => [i, typeof r.em === "number" ? r.em : 0]));
  const quiz = { ...marcas(pratica.quiz, (r) => r.certa === false), ...pratica.erros?.quiz };
  const checagens = { ...marcas(pratica.checagens, (k) => k.nivel < 2), ...pratica.erros?.checagens };
  const previsao = pratica.erros?.previsao ?? (pratica.previsao && pratica.previsao.nivel < 2 ? pratica.previsao.em : undefined);
  const temQuiz = Object.keys(quiz).length > 0;
  const temChecagens = Object.keys(checagens).length > 0;
  if (!temQuiz && !temChecagens && previsao === undefined) return undefined;
  return { ...(temQuiz ? { quiz } : {}), ...(temChecagens ? { checagens } : {}), ...(previsao !== undefined ? { previsao } : {}) };
}

/**
 * O registro de erros a gravar junto de uma mudança: tudo o que já se sabe —
 * inclusive o que só existe nas respostas — mais o erro novo, se houver.
 *
 * Toda gravação passa por aqui porque a gravação seguinte pode apagar a
 * resposta errada ("refazer o teste", "tentar de novo"). Fixando antes, o erro
 * de quem estudou numa versão sem registro não se perde na primeira mexida.
 */
function errosCom(atual: PraticaDaAula, novo: ErrosDaAula = {}): { erros?: ErrosDaAula } {
  const base = errosDaPratica(atual) ?? {};
  const quiz = { ...base.quiz, ...novo.quiz };
  const checagens = { ...base.checagens, ...novo.checagens };
  const previsao = novo.previsao ?? base.previsao;
  const erros: ErrosDaAula = {
    ...(Object.keys(quiz).length ? { quiz } : {}),
    ...(Object.keys(checagens).length ? { checagens } : {}),
    ...(previsao !== undefined ? { previsao } : {}),
  };
  return Object.keys(erros).length ? { erros } : {};
}

/**
 * As aulas que o aluno já estudou, como "idDoCurso::idDaAula": concluiu ou
 * respondeu alguma coisa nela. É o que decide quais cartões entram na revisão.
 */
export function aulasEstudadas(cursos: Course[]): Set<string> {
  const tudo = lerTudo();
  const concluidas = new Set(getProgress().completed);
  const estudadas = new Set<string>();
  for (const curso of cursos) {
    for (const aula of curso.units.flatMap((u) => u.lessons)) {
      const chave = chaveDaPratica(curso.id, aula.id);
      if (concluidas.has(masteryKey(aula.title)) || temAtividade(conferir(tudo[chave]))) estudadas.add(chave);
    }
  }
  return estudadas;
}

const ouvintes = new Set<() => void>();

/** Avisa quando qualquer prática muda (resposta de teste, correção, checagem). */
export function assinarPratica(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  return () => { ouvintes.delete(ouvinte); };
}

function gravar(chave: string, pratica: PraticaDaAula): PraticaDaAula {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(PRATICA_KEY, JSON.stringify({ ...lerTudo(), [chave]: pratica }));
  }
  ouvintes.forEach((ouvinte) => ouvinte());
  return pratica;
}

/**
 * Registra a resposta de uma pergunta do quiz.
 *
 * A primeira resposta é a que vale: trocar depois de ver a correção seria
 * acertar de graça. Para tentar de novo existe "refazer o teste".
 * Quando o quiz fecha com 70% ou mais, conta como evidência de domínio.
 */
export function responderQuiz(
  chave: string,
  indice: number,
  escolhida: number,
  certa: boolean,
  contexto: { total: number; aula: string; area?: AreaId; conceitos?: string[]; pergunta?: string; respostaDada?: string },
): PraticaDaAula {
  const atual = lerPratica(chave);
  if (atual.quiz[indice] !== undefined) return atual;
  const agora = Date.now();
  const proxima = gravar(chave, {
    ...atual,
    quiz: { ...atual.quiz, [indice]: { escolhida, certa, em: agora } },
    // A pergunta errada vira cartão de revisão — e continua lá mesmo se o teste for refeito e acertado.
    ...errosCom(atual, certa ? {} : { quiz: { [indice]: agora } }),
  });
  const area = contexto.area ?? "engenharia";
  // Acerto solto não ensina nada ao Cérebro; o erro, sim — com a alternativa escolhida.
  if (!certa && contexto.pergunta) {
    mudarCerebro((c) => registrarEvento(c, { tipo: "quiz", area, aula: contexto.aula, nota: 0, detalhe: `Errou no teste: "${contexto.pergunta}" — marcou "${contexto.respostaDada ?? "?"}"` }));
  }
  const respostas = Object.values(proxima.quiz);
  if (respostas.length === contexto.total && contexto.total > 0) {
    const acertos = respostas.filter((r) => r.certa).length;
    if (acertos / contexto.total >= 0.7) recordEvidence(masteryKey(contexto.aula), "quiz");
    awardXp(acertos * 2);
    mudarCerebro((c) => registrarDesempenho(c, {
      area, aula: contexto.aula, conceitos: contexto.conceitos ?? [], nota: (acertos / contexto.total) * 100, tipo: "quiz",
      detalhe: `Teste da aula: ${acertos} de ${contexto.total}`,
    }));
    talvezConsolidar();
  }
  return proxima;
}

const ROTULO_DA_CHECAGEM: Record<NivelDaChecagem, string> = { 0: "não sabia", 1: "sabia em parte", 2: "sabia" };

/**
 * Registra como o aluno se saiu no "pare e responda" de um conceito.
 *
 * É ele quem se confere, então vale menos que um teste corrigido: só o que
 * ele NÃO soube vai para o Cérebro — é o sinal honesto. "Sabia" marcado por
 * conta própria não sobe domínio de ninguém.
 * Pode ser refeito: a resposta mais recente é a que fica.
 */
export function registrarChecagem(
  chave: string,
  indice: number,
  nivel: NivelDaChecagem,
  contexto: { aula: string; area?: AreaId; conceito: string; pergunta: string },
): PraticaDaAula {
  const atual = lerPratica(chave);
  const primeira = atual.checagens?.[indice] === undefined;
  const agora = Date.now();
  const proxima = gravar(chave, {
    ...atual,
    checagens: { ...atual.checagens, [indice]: { nivel, em: agora } },
    // O que ele não soube vira cartão. Marcar "sabia" logo depois de ler a resposta não desfaz isso.
    ...errosCom(atual, nivel < 2 ? { checagens: { [indice]: agora } } : {}),
  });
  if (nivel < 2) {
    mudarCerebro((c) => registrarDesempenho(c, {
      area: contexto.area ?? "engenharia", aula: contexto.aula, conceitos: [contexto.conceito], nota: nivel === 0 ? 15 : 45, tipo: "revisao",
      detalhe: `Pare e responda (${ROTULO_DA_CHECAGEM[nivel]}): "${contexto.pergunta}"`,
    }));
  }
  // Tentar lembrar já é o exercício: o ponto é pela tentativa, uma vez só.
  if (primeira) awardXp(1);
  return proxima;
}

/**
 * Registra a previsão do exemplo guiado. Não entra na nota — mas a previsão
 * que não saiu certa volta como cartão: é o ponto em que a intuição falhou.
 */
export function registrarPrevisao(chave: string, nivel: NivelDaChecagem): PraticaDaAula {
  const atual = lerPratica(chave);
  const agora = Date.now();
  return gravar(chave, {
    ...atual,
    previsao: { nivel, em: agora },
    ...errosCom(atual, nivel < 2 ? { previsao: agora } : {}),
  });
}

/**
 * Limpa as respostas para uma nova rodada — que vem com as alternativas em
 * outra ordem. O que estava errado fica no registro de erros antes de sumir.
 */
export function refazerQuiz(chave: string): PraticaDaAula {
  const atual = lerPratica(chave);
  return gravar(chave, { ...atual, quiz: {}, rodadaDoQuiz: (atual.rodadaDoQuiz ?? 0) + 1, ...errosCom(atual) });
}

/* ------------------------ a ordem das alternativas ------------------------ */

/** Texto → número, sempre o mesmo para o mesmo texto (FNV-1a). */
function sementeDe(texto: string): number {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Sorteio que se repete com a mesma semente (mulberry32): recarregar a página não reembaralha. */
function sorteador(semente: number): () => number {
  let a = semente;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Alternativa que só faz sentido na posição em que foi escrita: "todas as
 * anteriores", "A e C", "nenhuma das opções acima". Embaralhar uma pergunta
 * dessas a deixaria sem resposta certa.
 */
const CITA_AS_OUTRAS = new RegExp(
  [
    // "todas as anteriores", "nenhuma das alternativas", "ambas as opções"
    String.raw`(todas|nenhuma|ambas|ambos)\s+(as|os|das|dos)\s+(alternativas|op[cç][oõ]es|respostas|anteriores|itens|acima)`,
    // "as alternativas acima", "a opção anterior", "letra b"
    String.raw`(alternativas?|op[cç][oõ]es|op[cç][aã]o|respostas?|itens|item)\s+(acima|abaixo|anteriores|anterior)(?![\p{L}\d_])`,
    String.raw`letras?\s+[a-e](?![\p{L}\d_])`,
    // "ambas estão corretas", "todas erradas"
    String.raw`(todas|nenhuma|ambas|ambos)\s+(est[aã]o\s+)?(corretas?|corretos?|certas?|certos?|erradas?|errados?|incorretas?|incorretos?)`,
    String.raw`as\s+(duas|tr[eê]s)\s+(primeiras|[uú]ltimas|anteriores)`,
  ].map((trecho) => `(?<![\\p{L}\\d_])${trecho}`).join("|"),
  "iu",
);
/**
 * "A e C", "alternativa B" — só com a letra maiúscula: "soma a e b" fala de
 * duas variáveis e "a opção a seguir" não cita alternativa nenhuma.
 */
const CITA_LETRAS = new RegExp(
  String.raw`(?<![\p{L}\d_])(?:[A-E]\s+e\s+[A-E]|(?:[Aa]lternativas?|[Oo]p[cç][oõ]es|[Oo]p[cç][aã]o|[Ii]tens|[Ii]tem)\s+[A-E])(?![\p{L}\d_])`,
  "u",
);

export function dependeDaOrdem(opcao: string): boolean {
  return CITA_AS_OUTRAS.test(opcao) || CITA_LETRAS.test(opcao);
}

/**
 * Em que ordem mostrar as alternativas nesta rodada do teste: os índices
 * ORIGINAIS, na ordem de exibição. A resposta guardada continua sendo o
 * índice original — só a tela muda.
 *
 * Na primeira rodada, a ordem em que a aula foi escrita. A cada "refazer", outra:
 * o teste mostra qual era a certa, e sem isto bastava decorar "B, C, D, A, B"
 * para chegar aos 80% e a aula contar como dominada sem o aluno saber nada.
 * A certa nunca fica onde estava na rodada anterior.
 */
export function ordemDasAlternativas(pergunta: { options: string[]; answer: number }, semente: string, rodada: number): number[] {
  const n = pergunta.options.length;
  const original = Array.from({ length: n }, (_, i) => i);
  if (rodada <= 0 || n < 2 || pergunta.options.some(dependeDaOrdem)) return original;
  let anterior = original;
  let atual = original;
  // Rodada a rodada, porque cada uma se compara com a anterior. O teto evita laço longo em dado estranho.
  const rodadas = ((rodada - 1) % 60) + 1;
  for (let r = 1; r <= rodadas; r++) {
    const sorteio = sorteador(sementeDe(`${semente}#${r}`));
    atual = [...original];
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(sorteio() * (i + 1));
      [atual[i], atual[j]] = [atual[j]!, atual[i]!];
    }
    if (atual.indexOf(pergunta.answer) === anterior.indexOf(pergunta.answer)) atual = [...atual.slice(1), atual[0]!];
    anterior = atual;
  }
  return atual;
}

/** Guarda o que o aluno escreveu (e a saída, se rodou), sem mexer na correção anterior. */
export function guardarRascunho(chave: string, indice: number, resposta: string, saida?: string): PraticaDaAula {
  const atual = lerPratica(chave);
  const anterior = atual.exercicios[indice];
  return gravar(chave, {
    ...atual,
    exercicios: {
      ...atual.exercicios,
      [indice]: { ...anterior, melhorNota: anterior?.melhorNota ?? 0, resposta, ...(saida !== undefined ? { saida } : {}), em: Date.now() },
    },
  });
}

export function vereditoDaNota(nota: number): Veredito {
  return nota >= 80 ? "certo" : nota >= 50 ? "quase" : "refazer";
}

/** A correção como a LIA mandou, conferida. Sem nota numérica não há correção. */
export function normalizarCorrecao(valor: unknown): Correcao | null {
  if (!valor || typeof valor !== "object") return null;
  const bruto = valor as Record<string, unknown>;
  const numero = typeof bruto.nota === "number" ? bruto.nota : typeof bruto.score === "number" ? bruto.score : NaN;
  if (!Number.isFinite(numero)) return null;
  const nota = Math.max(0, Math.min(100, Math.round(numero)));
  const textos = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim().length > 0) : []);
  const proximo = typeof bruto.proximoPasso === "string" ? bruto.proximoPasso : typeof bruto.next === "string" ? bruto.next : "";
  // O veredito segue a nota: um "certo" com nota 30 confundiria mais do que ajuda.
  return { nota, veredito: vereditoDaNota(nota), acertos: textos(bruto.acertos), ajustes: textos(bruto.ajustes), proximoPasso: proximo };
}

const correcaoSchema = {
  name: "correcao",
  strict: true,
  schema: {
    type: "object",
    properties: {
      nota: { type: "integer" },
      acertos: { type: "array", items: { type: "string" } },
      ajustes: { type: "array", items: { type: "string" } },
      proximoPasso: { type: "string" },
    },
    required: ["nota", "acertos", "ajustes", "proximoPasso"],
    additionalProperties: false,
  },
} as const;

/** Resposta em branco ou o esqueleto intacto não vão para a LIA: seria gastar a cota corrigindo nada. */
export function respostaVazia(resposta: string, exercicio: ExercicioDaAula): boolean {
  const limpa = resposta.trim();
  return !limpa || limpa === (exercicio.starterCode ?? "").trim();
}

/**
 * A LIA corrige um exercício contra o critério da própria aula.
 *
 * Não entrega a solução: aponta o que está certo, o que ajustar e o próximo
 * passo. Quem resolve é o aluno — entregar pronto tiraria justamente a parte
 * que ensina.
 *
 * A nota entra no domínio do assunto, e o XP só sobe pela MELHORA sobre a
 * melhor nota anterior: reenviar a mesma resposta não rende ponto.
 */
export async function corrigirExercicio(entrada: {
  chave: string;
  indice: number;
  exercicio: ExercicioDaAula;
  resposta: string;
  saida?: string;
  linguagem: string;
  area: AreaId;
  aula: string;
  /** Conceitos da aula: a nota entra no domínio deles no Cérebro. */
  conceitos?: string[];
}): Promise<Correcao> {
  const { exercicio, resposta, saida, linguagem, area, aula } = entrada;
  if (respostaVazia(resposta, exercicio)) throw new Error("Escreva a sua resposta antes de pedir a correção.");
  const codigo = exercicio.kind === "codigo" || Boolean(exercicio.starterCode);
  const resultado = await completeWithLia({
    task: "reasoning",
    temperature: 0.2,
    maxTokens: 1500,
    responseFormat: { type: "json_schema", json_schema: correcaoSchema },
    messages: [
      {
        role: "system",
        content: `${AREAS_DE_ESTUDO[area].persona} Agora você corrige um exercício do aluno: com rigor e justiça, pelo critério dado. Não escreva a solução completa — aponte o caminho. Responda SOMENTE com o JSON pedido, em português do Brasil.\n\n${AREAS_DE_ESTUDO[area].regras.join("\n")}`,
      },
      {
        role: "user",
        content: `Aula: ${aula}
Exercício: ${exercicio.prompt}
Critério de correção: ${exercicio.expected || "resolver o que o enunciado pede, de forma correta e clara"}
${codigo ? `Linguagem: ${linguagem}\n` : ""}${exercicio.starterCode ? `Esqueleto dado ao aluno:\n${exercicio.starterCode}\n` : ""}
${(() => {
  // A memória ajuda a corrigir: erro que se repete merece ser apontado como padrão.
  const memoria = contextoDoCerebro(cerebroAtual(), { area, assunto: aula });
  return memoria ? `${memoria}\n\n` : "";
})()}Resposta do aluno:
${resposta}
${saida ? `\nSaída quando o aluno executou:\n${saida.slice(0, 2000)}\n` : ""}
Como corrigir:
- Avalie se a resposta FAZ o que o enunciado pede e se está correta na linguagem.
- Nome de classe, variável ou função diferente do esqueleto, nomes em português e texto
  de mensagem diferente NÃO são erro — a não ser que o critério exija aquele nome ou texto
  exato. Medido: uma resposta certa levou 35 por trocar "MyDevice" e "Hello World".
- O esqueleto pode ter erro; não exija que o aluno o copie. Se o aluno corrigiu o
  esqueleto, isso é acerto.
- Penalize o que quebraria de verdade: erro de sintaxe, lógica errada, caso esquecido.

Dê "nota" de 0 a 100 (80+ = resolvido; 50-79 = quase; abaixo = refazer).
"acertos": o que está certo, específico. "ajustes": SÓ problemas reais, cada um com o porquê —
se não houver nenhum, a lista fica vazia (elogio vai em "acertos").
"proximoPasso": a próxima coisa concreta a fazer, sem entregar a resposta pronta.`,
      },
    ],
  });
  // O extractJson do curso lança uma frase sobre "montar o módulo", que não
  // faz sentido aqui; resposta ilegível vira a mensagem da correção.
  let lida: unknown = null;
  try { lida = extractJson(resultado.text); } catch { /* cai na mensagem abaixo */ }
  const correcao = normalizarCorrecao(lida);
  if (!correcao) throw new Error("A LIA não conseguiu corrigir agora. Tente de novo em instantes.");

  const atual = lerPratica(entrada.chave);
  const anterior = atual.exercicios[entrada.indice];
  const melhorAntes = anterior?.melhorNota ?? 0;
  gravar(entrada.chave, {
    ...atual,
    exercicios: {
      ...atual.exercicios,
      [entrada.indice]: { resposta, ...(saida !== undefined ? { saida } : {}), correcao, melhorNota: Math.max(melhorAntes, correcao.nota), em: Date.now() },
    },
  });
  recordScore(masteryKey(aula), "exercicio", correcao.nota);
  mudarCerebro((c) => registrarDesempenho(c, {
    area, aula, conceitos: entrada.conceitos ?? [], nota: correcao.nota, tipo: "exercicio",
    detalhe: `Exercício "${exercicio.prompt.slice(0, 120)}" — nota ${correcao.nota}.${correcao.ajustes.length ? ` Ajustes: ${correcao.ajustes.join("; ")}` : ""}`,
  }));
  talvezConsolidar();
  if (correcao.nota > melhorAntes) awardXp(Math.round((correcao.nota - melhorAntes) / 5));
  return correcao;
}

export type ResumoDaPratica = {
  quizTotal: number;
  quizRespondidas: number;
  quizCertas: number;
  exerciciosTotal: number;
  /** Corrigidos com nota de "resolvido" (80+) em alguma tentativa. */
  exerciciosResolvidos: number;
  /** Média das partes feitas, de 0 a 100; null enquanto nada foi feito. */
  nota: number | null;
  completa: boolean;
};

export function resumoDaPratica(pratica: PraticaDaAula, conteudo: Pick<GeneratedLessonPayload, "quiz" | "exercises">): ResumoDaPratica {
  const quizTotal = conteudo.quiz?.length ?? 0;
  const respostas = Object.entries(pratica.quiz).filter(([i]) => Number(i) < quizTotal).map(([, r]) => r);
  const quizCertas = respostas.filter((r) => r.certa).length;
  const exerciciosTotal = conteudo.exercises.length;
  const notas = Object.entries(pratica.exercicios)
    .filter(([i, t]) => Number(i) < exerciciosTotal && t.melhorNota > 0)
    .map(([, t]) => t.melhorNota);
  const partes = [
    ...(respostas.length === quizTotal && quizTotal > 0 ? [(quizCertas / quizTotal) * 100] : []),
    ...notas,
  ];
  const exerciciosResolvidos = notas.filter((n) => n >= 80).length;
  return {
    quizTotal,
    quizRespondidas: respostas.length,
    quizCertas,
    exerciciosTotal,
    exerciciosResolvidos,
    nota: partes.length ? Math.round(partes.reduce((s, n) => s + n, 0) / partes.length) : null,
    completa: respostas.length === quizTotal && exerciciosResolvidos === exerciciosTotal && quizTotal + exerciciosTotal > 0,
  };
}

/* ---------------------------- domínio da aula ----------------------------- */

/** Fração do teste que precisa estar certa. */
export const QUIZ_PARA_DOMINAR = 0.8;
/** Nota mínima para um exercício contar. */
export const NOTA_PARA_DOMINAR = 70;

export type EstadoDaAula = "nova" | "lida" | "praticando" | "dominada";

export type DominioDaAula = {
  estado: EstadoDaAula;
  /** De 0 a 100: quanto do caminho até dominar já foi andado. */
  porcento: number;
  /** O que ainda falta, em frases para o aluno. Vazio quando dominou. */
  faltas: string[];
};

/** Quantos exercícios precisam de nota boa: metade, e nunca zero se houver algum. */
export function exerciciosParaDominar(total: number): number {
  return total === 0 ? 0 : Math.max(1, Math.ceil(total / 2));
}

/**
 * Em que pé o aluno está NESTA aula — medido pelo que ele fez, não pelo que leu.
 *
 * Antes "concluí" era um botão: clicou, a aula contava como feita, tivesse o
 * aluno entendido ou não. Dominar agora pede prova: 80% do teste e metade dos
 * exercícios com nota 70 ou mais. (Metade, e não todos: cada correção gasta
 * um pedido da cota diária da LIA.)
 *
 * Aula sem teste nem exercício (as mais antigas) é dominada quando concluída:
 * não há como pedir prova que a aula não oferece.
 */
export function dominioDaAula(
  pratica: PraticaDaAula,
  conteudo: Pick<GeneratedLessonPayload, "quiz" | "exercises" | "concepts">,
  concluida: boolean,
): DominioDaAula {
  const quizTotal = conteudo.quiz?.length ?? 0;
  const respostas = Object.entries(pratica.quiz).filter(([i]) => Number(i) < quizTotal).map(([, r]) => r);
  const certas = respostas.filter((r) => r.certa).length;
  const certasNecessarias = Math.ceil(quizTotal * QUIZ_PARA_DOMINAR);
  const quizFechado = respostas.length === quizTotal;
  const quizOk = quizTotal === 0 || (quizFechado && certas >= certasNecessarias);

  const exerciciosTotal = conteudo.exercises.length;
  const necessarios = exerciciosParaDominar(exerciciosTotal);
  const bons = Object.entries(pratica.exercicios)
    .filter(([i, t]) => Number(i) < exerciciosTotal && t.melhorNota >= NOTA_PARA_DOMINAR).length;
  const exerciciosOk = bons >= necessarios;

  const comChecagem = conteudo.concepts.filter((k) => k.check).length;
  const checadas = Object.keys(pratica.checagens ?? {}).filter((i) => Number(i) < conteudo.concepts.length).length;

  const semProva = quizTotal + exerciciosTotal === 0;
  const mexeu = temAtividade(pratica);
  const estado: EstadoDaAula =
    semProva ? (concluida ? "dominada" : mexeu ? "lida" : "nova")
    : quizOk && exerciciosOk ? "dominada"
    : respostas.length > 0 || Object.values(pratica.exercicios).some((t) => t.melhorNota > 0) ? "praticando"
    : concluida || mexeu ? "lida"
    : "nova";

  const faltas: string[] = [];
  if (estado !== "dominada") {
    if (quizTotal > 0 && !quizFechado) faltas.push(`Responder o teste (${respostas.length} de ${quizTotal} respondidas).`);
    else if (!quizOk) faltas.push(`Acertar ${certasNecessarias} de ${quizTotal} no teste — você fez ${certas}. Releia o que errou e refaça.`);
    if (!exerciciosOk) {
      const restam = necessarios - bons;
      faltas.push(`Resolver ${restam === 1 ? "mais 1 exercício" : `mais ${restam} exercícios`} com nota ${NOTA_PARA_DOMINAR} ou mais (${bons} de ${necessarios}).`);
    }
    if (semProva && !concluida) faltas.push("Ler a aula e marcar como concluída.");
  }

  // Leitura ativa 20, teste 40, exercícios 40 — o que a aula não tem sai da conta.
  const partes: Array<[peso: number, feito: number]> = [];
  partes.push([20, comChecagem > 0 ? Math.min(1, checadas / comChecagem) : concluida || mexeu ? 1 : 0]);
  if (quizTotal > 0) partes.push([40, Math.min(1, certas / certasNecessarias)]);
  if (exerciciosTotal > 0) partes.push([40, Math.min(1, bons / necessarios)]);
  const pesoTotal = partes.reduce((s, [peso]) => s + peso, 0);
  const andado = partes.reduce((s, [peso, feito]) => s + peso * feito, 0);

  return {
    estado,
    porcento: estado === "dominada" ? 100 : Math.min(99, Math.round((andado / pesoTotal) * 100)),
    faltas,
  };
}

export const ROTULO_DO_ESTADO: Record<EstadoDaAula, string> = {
  nova: "não começada",
  lida: "lida",
  praticando: "praticando",
  dominada: "dominada",
};
