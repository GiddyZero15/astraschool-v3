/**
 * O projeto final do módulo — onde o aluno JUNTA o que aprendeu.
 *
 * Todo curso já nasce com um projeto: título, o que construir, entregáveis e
 * critérios de aceitação. Mas ele era só um parágrafo recolhido na trilha: os
 * critérios nem apareciam na tela, não havia onde entregar e ninguém conferia.
 * O módulo terminava na última aula, e é justamente no projeto — sem enunciado
 * dizendo qual conceito usar — que se descobre se as aulas viraram habilidade.
 *
 * Agora o aluno marca os entregáveis, cola o que fez e a LIA avalia CRITÉRIO
 * POR CRITÉRIO, dizendo o que viu na entrega. A nota sai dos critérios, não de
 * um número solto do modelo: o que a tela mostra em cada linha e o total batem.
 *
 * Fica numa chave própria (`astraschool.projetos`), como a prática: o curso é
 * regravado a cada aula escrita e o trabalho do aluno não pode depender disso.
 */
import { completeWithLia } from "./liaRuntime";
import { extractJson, type Course } from "./courseBuilder";
import { AREAS_DE_ESTUDO, areaDoCurso } from "./areas";
import { awardXp, masteryKey, recordScore } from "./learner";
import { cerebroAtual, contextoDoCerebro, mudarCerebro, registrarEvento } from "./cerebro";
import { talvezConsolidar } from "./cerebroLia";

export const PROJETOS_KEY = "astraschool.projetos";
/** Entrega maior que isto é cortada no pedido: o modelo gratuito não lê um repositório inteiro. */
export const LIMITE_DA_ENTREGA = 20_000;
/** Abaixo disto não há o que avaliar — e cada avaliação gasta um pedido da cota. */
const ENTREGA_MINIMA = 40;
/** Nota para o projeto contar como aprovado (além de nenhum critério faltando). */
export const NOTA_PARA_APROVAR = 80;

export type SituacaoDoCriterio = "atende" | "parcial" | "falta" | "sem-avaliacao";
export type CriterioAvaliado = { criterio: string; situacao: SituacaoDoCriterio; porque: string };

export type AvaliacaoDoProjeto = {
  nota: number;
  /** Um por critério de aceitação do curso, na ordem do curso. */
  criterios: CriterioAvaliado[];
  acertos: string[];
  proximoPasso: string;
  em: number;
};

export type ProjetoDoAluno = {
  /** Índices dos entregáveis que o aluno marcou como feitos. */
  feitos: number[];
  /** O que ele entregou: código, trechos, como rodar, resultados. */
  entrega: string;
  avaliacao?: AvaliacaoDoProjeto;
  melhorNota: number;
  em: number;
};

const vazio = (): ProjetoDoAluno => ({ feitos: [], entrega: "", melhorNota: 0, em: 0 });

/** O curso tem projeto de verdade? Curso antigo pode ter vindo só com o título padrão. */
export function temProjeto(curso: Pick<Course, "project">): boolean {
  const p = curso.project;
  return Boolean(p && (p.brief.trim() || p.deliverables.length || p.acceptance.length));
}

/* -------------------------------- persistência ---------------------------- */

const SITUACOES: SituacaoDoCriterio[] = ["atende", "parcial", "falta", "sem-avaliacao"];

function conferirAvaliacao(valor: unknown): AvaliacaoDoProjeto | undefined {
  if (!valor || typeof valor !== "object") return undefined;
  const a = valor as Partial<AvaliacaoDoProjeto>;
  if (typeof a.nota !== "number" || !Number.isFinite(a.nota) || !Array.isArray(a.criterios)) return undefined;
  return {
    nota: Math.max(0, Math.min(100, Math.round(a.nota))),
    criterios: a.criterios
      .filter((c): c is CriterioAvaliado => Boolean(c) && typeof c.criterio === "string" && SITUACOES.includes(c.situacao))
      .map((c) => ({ criterio: c.criterio, situacao: c.situacao, porque: typeof c.porque === "string" ? c.porque : "" })),
    acertos: Array.isArray(a.acertos) ? a.acertos.filter((t): t is string => typeof t === "string") : [],
    proximoPasso: typeof a.proximoPasso === "string" ? a.proximoPasso : "",
    em: typeof a.em === "number" ? a.em : 0,
  };
}

function conferir(valor: unknown): ProjetoDoAluno {
  if (!valor || typeof valor !== "object") return vazio();
  const p = valor as Partial<ProjetoDoAluno>;
  const avaliacao = conferirAvaliacao(p.avaliacao);
  return {
    feitos: Array.isArray(p.feitos) ? Array.from(new Set(p.feitos.filter((i): i is number => Number.isInteger(i) && i >= 0))).sort((a, b) => a - b) : [],
    entrega: typeof p.entrega === "string" ? p.entrega : "",
    ...(avaliacao ? { avaliacao } : {}),
    melhorNota: typeof p.melhorNota === "number" && Number.isFinite(p.melhorNota) ? Math.max(0, Math.min(100, p.melhorNota)) : 0,
    em: typeof p.em === "number" ? p.em : 0,
  };
}

function lerTudo(): Record<string, unknown> {
  if (typeof window === "undefined") return {};
  try {
    const dados = JSON.parse(window.localStorage.getItem(PROJETOS_KEY) ?? "{}") as unknown;
    return dados && typeof dados === "object" && !Array.isArray(dados) ? (dados as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function lerProjeto(courseId: string): ProjetoDoAluno {
  return conferir(lerTudo()[courseId]);
}

const ouvintes = new Set<() => void>();

/** Avisa quando qualquer projeto muda (entrega, entregável marcado, avaliação). */
export function assinarProjetos(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  return () => { ouvintes.delete(ouvinte); };
}

function gravar(courseId: string, projeto: ProjetoDoAluno): ProjetoDoAluno {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(PROJETOS_KEY, JSON.stringify({ ...lerTudo(), [courseId]: projeto }));
  }
  ouvintes.forEach((ouvinte) => ouvinte());
  return projeto;
}

export function marcarEntregavel(courseId: string, indice: number, feito: boolean): ProjetoDoAluno {
  const atual = lerProjeto(courseId);
  const feitos = feito ? Array.from(new Set([...atual.feitos, indice])).sort((a, b) => a - b) : atual.feitos.filter((i) => i !== indice);
  return gravar(courseId, { ...atual, feitos, em: Date.now() });
}

/** Guarda o que o aluno escreveu, sem mexer na avaliação anterior. */
export function guardarEntrega(courseId: string, entrega: string): ProjetoDoAluno {
  const atual = lerProjeto(courseId);
  if (atual.entrega === entrega) return atual;
  return gravar(courseId, { ...atual, entrega, em: Date.now() });
}

/* --------------------------------- avaliação ------------------------------ */

const PESO: Record<SituacaoDoCriterio, number> = { atende: 1, parcial: 0.5, falta: 0, "sem-avaliacao": 0 };

/**
 * A nota a partir dos critérios: atende vale inteiro, parcial vale metade.
 *
 * Critério que a LIA pulou fica FORA da conta — contar como zero puniria o
 * aluno pela omissão do modelo, e contar como atendido inventaria nota. Sem
 * nenhum critério avaliado, não há nota.
 */
export function notaDosCriterios(criterios: CriterioAvaliado[]): number | null {
  const avaliados = criterios.filter((c) => c.situacao !== "sem-avaliacao");
  if (!avaliados.length) return null;
  return Math.round((avaliados.reduce((soma, c) => soma + PESO[c.situacao], 0) / avaliados.length) * 100);
}

/**
 * Aprovado: nota boa E nenhum critério faltando ou sem avaliar.
 *
 * Critério de aceitação é o que o nome diz: nove atendidos não compensam o
 * décimo ausente. Por isso a média sozinha não aprova.
 */
export function projetoAprovado(avaliacao: AvaliacaoDoProjeto | undefined): boolean {
  if (!avaliacao) return false;
  return avaliacao.nota >= NOTA_PARA_APROVAR && avaliacao.criterios.every((c) => c.situacao === "atende" || c.situacao === "parcial");
}

const semAcento = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** O que o modelo escreveu no campo de situação, trazido para os três valores. */
function lerSituacao(valor: unknown): SituacaoDoCriterio {
  if (typeof valor !== "string") return "sem-avaliacao";
  const texto = semAcento(valor);
  // "não atende" antes de "atende": a segunda está dentro da primeira.
  if (/^(falta|nao|ausente|reprovado|nao atende|nao atendido|incompleto)/.test(texto) || texto.includes("nao atende")) return "falta";
  // "atende parcialmente" é parcial: por isso vem antes de "atende".
  if (texto.includes("parcial") || texto.includes("em parte")) return "parcial";
  if (/^(atende|atendido|ok|sim|completo|aprovado|cumprido|cumpre)/.test(texto)) return "atende";
  return "sem-avaliacao";
}

/**
 * A avaliação como a LIA mandou, casada com os critérios do curso.
 *
 * O modelo devolve cada critério com o NÚMERO dele; aqui cada critério do
 * curso procura a sua resposta. Critério sem resposta fica "sem avaliação" à
 * vista — melhor que a lista do modelo vir com um a menos e a tela desalinhar
 * o veredito de um critério com o texto de outro.
 */
export function normalizarAvaliacao(valor: unknown, criteriosDoCurso: string[], agora = Date.now()): AvaliacaoDoProjeto | null {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return null;
  const bruto = valor as Record<string, unknown>;
  const lista = (Array.isArray(bruto.criterios) ? bruto.criterios : []).filter((c): c is Record<string, unknown> => Boolean(c) && typeof c === "object");
  const numeroDe = (c: Record<string, unknown>): number | null => {
    const n = typeof c.numero === "number" ? c.numero : typeof c.numero === "string" && /^\d+$/.test(c.numero.trim()) ? Number(c.numero) : NaN;
    return Number.isInteger(n) ? n : null;
  };
  // Sem número em nenhum, vale a ordem — mas só se a lista veio do tamanho certo.
  const porOrdem = lista.every((c) => numeroDe(c) === null) && lista.length === criteriosDoCurso.length;
  const textos = (v: unknown) => (Array.isArray(v) ? v.filter((t): t is string => typeof t === "string" && t.trim().length > 0) : []);

  const criterios: CriterioAvaliado[] = criteriosDoCurso.map((criterio, i) => {
    const resposta = porOrdem ? lista[i] : lista.find((c) => numeroDe(c) === i + 1);
    const situacao = resposta ? lerSituacao(resposta.situacao) : "sem-avaliacao";
    const porque = resposta && typeof resposta.porque === "string" ? resposta.porque.trim() : "";
    return { criterio, situacao, porque: situacao === "sem-avaliacao" ? "A LIA não avaliou este critério. Envie de novo para ela conferir." : porque };
  });

  let nota = notaDosCriterios(criterios);
  if (criteriosDoCurso.length === 0) {
    // Curso antigo sem critérios: aí sim vale o número que a LIA deu.
    const numero = typeof bruto.nota === "number" ? bruto.nota : NaN;
    nota = Number.isFinite(numero) ? Math.max(0, Math.min(100, Math.round(numero))) : null;
  }
  if (nota === null) return null;
  return {
    nota,
    criterios,
    acertos: textos(bruto.acertos),
    proximoPasso: typeof bruto.proximoPasso === "string" ? bruto.proximoPasso.trim() : "",
    em: agora,
  };
}

const avaliacaoSchema = {
  name: "avaliacao_do_projeto",
  strict: true,
  schema: {
    type: "object",
    properties: {
      criterios: {
        type: "array",
        items: {
          type: "object",
          properties: {
            numero: { type: "integer" },
            situacao: { type: "string", enum: ["atende", "parcial", "falta"] },
            porque: { type: "string" },
          },
          required: ["numero", "situacao", "porque"],
          additionalProperties: false,
        },
      },
      acertos: { type: "array", items: { type: "string" } },
      proximoPasso: { type: "string" },
      nota: { type: "integer" },
    },
    required: ["criterios", "acertos", "proximoPasso", "nota"],
    additionalProperties: false,
  },
} as const;

/** Entrega curta demais para avaliar: seria gastar a cota conferindo nada. */
export function entregaVazia(entrega: string): boolean {
  return entrega.trim().length < ENTREGA_MINIMA;
}

/**
 * A LIA avalia o projeto contra os critérios de aceitação do próprio curso.
 *
 * Não reescreve o projeto: diz, critério por critério, o que viu na entrega e
 * o que falta. O XP sobe só pela melhora sobre a melhor nota — reenviar a
 * mesma entrega não rende ponto.
 */
export async function avaliarProjeto(entrada: { curso: Course; entrega: string }): Promise<AvaliacaoDoProjeto> {
  const { curso } = entrada;
  const entrega = entrada.entrega.trim();
  if (entregaVazia(entrega)) throw new Error("Cole o que você fez (o código ou os trechos principais, e como rodar) antes de pedir a avaliação.");
  const area = areaDoCurso(curso);
  const projeto = curso.project;
  const cortada = entrega.length > LIMITE_DA_ENTREGA;
  const memoria = contextoDoCerebro(cerebroAtual(), { area, assunto: curso.topic || curso.title });

  const resultado = await completeWithLia({
    task: "reasoning",
    temperature: 0.2,
    maxTokens: 2200,
    responseFormat: { type: "json_schema", json_schema: avaliacaoSchema },
    messages: [
      {
        role: "system",
        content: `${AREAS_DE_ESTUDO[area].persona} Agora você avalia o PROJETO FINAL de um módulo: com rigor e justiça, critério por critério, só pelo que a entrega mostra. Não reescreva o projeto nem entregue código pronto — aponte o caminho. Responda SOMENTE com o JSON pedido, em português do Brasil.\n\n${AREAS_DE_ESTUDO[area].regras.join("\n")}`,
      },
      {
        role: "user",
        content: `Módulo: ${curso.title} (${curso.language})
Projeto final: ${projeto.title}
O que foi pedido: ${projeto.brief || "construir o que o título descreve, juntando o que o módulo ensinou"}
${projeto.deliverables.length ? `Entregáveis:\n${projeto.deliverables.map((d) => `- ${d}`).join("\n")}\n` : ""}
${projeto.acceptance.length
  ? `Critérios de aceitação — avalie CADA UM, usando o número dele em "numero":\n${projeto.acceptance.map((c, i) => `${i + 1}. ${c}`).join("\n")}`
  : `Este projeto não tem critérios escritos: deixe "criterios" vazio e dê "nota" de 0 a 100 pelo que foi pedido.`}
${memoria ? `\n${memoria}\n` : ""}
Entrega do aluno${cortada ? ` (cortada nos primeiros ${LIMITE_DA_ENTREGA} caracteres)` : ""}:
<<<
${entrega.slice(0, LIMITE_DA_ENTREGA)}
>>>

Como avaliar:
- Para cada critério, procure a EVIDÊNCIA na entrega. "atende": a entrega mostra, e está certo.
  "parcial": mostra em parte ou com defeito. "falta": não aparece. Não presuma o que não está escrito.
- "porque": uma ou duas frases — cite o trecho que comprova, ou diga exatamente o que faltou.
- Nome de variável, estilo e organização diferentes do que você faria NÃO são defeito.
- Penalize o que quebraria de verdade: erro de sintaxe, lógica errada, caso esquecido, critério ignorado.
- "acertos": o que está bem feito, específico (lista vazia se não houver).
- "proximoPasso": a próxima coisa concreta a fazer, sem entregar a solução.
- "nota": de 0 a 100, coerente com os critérios.`,
      },
    ],
  });

  // O extractJson do curso lança uma frase sobre "montar o módulo", que não cabe aqui.
  let lida: unknown = null;
  try { lida = extractJson(resultado.text); } catch { /* cai na mensagem abaixo */ }
  const avaliacao = normalizarAvaliacao(lida, projeto.acceptance);
  if (!avaliacao) throw new Error("A LIA não conseguiu avaliar o projeto agora. Tente de novo em instantes.");

  const atual = lerProjeto(curso.id);
  const melhorAntes = atual.melhorNota;
  gravar(curso.id, { ...atual, entrega: entrada.entrega, avaliacao, melhorNota: Math.max(melhorAntes, avaliacao.nota), em: avaliacao.em });

  recordScore(masteryKey(`projeto ${curso.title}`), "exercicio", avaliacao.nota);
  const pendentes = avaliacao.criterios.filter((c) => c.situacao === "falta" || c.situacao === "parcial").map((c) => c.criterio);
  mudarCerebro((c) => registrarEvento(c, {
    tipo: "exercicio", area, aula: `Projeto final: ${projeto.title || curso.title}`, nota: avaliacao.nota,
    detalhe: `Projeto final de "${curso.title}" — nota ${avaliacao.nota}.${pendentes.length ? ` Critérios pendentes: ${pendentes.join("; ")}` : " Todos os critérios atendidos."}`,
  }));
  talvezConsolidar();
  // O projeto vale mais que um exercício: até 50 pontos, o mesmo de uma aula concluída.
  if (avaliacao.nota > melhorAntes) awardXp(Math.round((avaliacao.nota - melhorAntes) / 2));
  return avaliacao;
}
