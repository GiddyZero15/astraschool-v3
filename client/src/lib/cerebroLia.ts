/**
 * O Cérebro aprendendo com a LIA.
 *
 * Os números (domínio de cada conceito) o cérebro mede sozinho. O que ele não
 * consegue sozinho é entender: que três exercícios com nota baixa erraram
 * pelo mesmo motivo, que o aluno pergunta sempre sobre o mesmo assunto, que
 * a lacuna de semana passada foi superada. Isso a LIA faz ao CONSOLIDAR: relê
 * o que aconteceu e reescreve as lembranças — criando, reforçando,
 * enfraquecendo ou esquecendo. É assim que a memória melhora com o tempo.
 *
 * A consolidação roda sozinha quando junta o bastante para valer a pena, com
 * limite por dia: cada uma gasta um pedido da cota gratuita.
 */
import { completeWithLia } from "./liaRuntime";
import { RESERVA_DO_ALUNO, cotaRestanteConhecida } from "./cotaLia";
import { isRunning, startJob } from "./backgroundJobs";
import { extractJson, lerPergunta } from "./courseBuilder";
import { AREAS_DE_ESTUDO, ehArea } from "./areas";
import type { PerguntaDoQuiz } from "./generatedLesson";
import {
  aplicarConsolidacao,
  cerebroAtual,
  eventosNovos,
  mudarCerebro,
  registrarDesempenho,
  type Cerebro,
  type Conceito,
  type MudancaNaMemoria,
  type TipoDeLembranca,
} from "./cerebro";

const TIPOS: TipoDeLembranca[] = ["lacuna", "forca", "erro", "preferencia"];
const ACOES: MudancaNaMemoria["acao"][] = ["criar", "reforcar", "enfraquecer", "esquecer"];

const schemaDaConsolidacao = {
  name: "consolidacao",
  strict: true,
  schema: {
    type: "object",
    properties: {
      mudancas: {
        type: "array",
        items: {
          type: "object",
          properties: {
            acao: { type: "string", enum: ACOES },
            tipo: { type: "string", enum: TIPOS },
            texto: { type: "string" },
            area: { type: "string", enum: ["engenharia", "uefn", "investimentos", "marketing", "gerais", "economia", "financas", "administracao", "linguagens", "geral"] },
          },
          required: ["acao", "tipo", "texto", "area"],
          additionalProperties: false,
        },
      },
      ligacoes: {
        type: "array",
        items: {
          type: "object",
          properties: { de: { type: "string" }, para: { type: "string" } },
          required: ["de", "para"],
          additionalProperties: false,
        },
      },
      resumo: { type: "string" },
    },
    required: ["mudancas", "ligacoes", "resumo"],
    additionalProperties: false,
  },
} as const;

const quando = (em: number) => new Date(em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** O que a LIA lê para consolidar: a memória atual e o que aconteceu desde a última vez. */
export function pedidoDeConsolidacao(c: Cerebro): string {
  const novos = eventosNovos(c).filter((e) => e.tipo !== "aula").slice(-40);
  const lembrancas = c.lembrancas.length
    ? c.lembrancas.map((l) => `- [${l.tipo}, ${l.area ?? "geral"}, peso ${l.peso.toFixed(2)}] ${l.texto}`).join("\n")
    : "(nenhuma ainda)";
  const medidos = c.conceitos.filter((k) => k.vezes > 0);
  const conceitos = medidos.length
    ? medidos.map((k) => `${k.nome} (${k.area}, ${k.dominio}%)`).join("; ")
    : "(nenhum medido ainda)";
  const eventos = novos.map((e) => `- ${quando(e.em)} · ${e.tipo}${e.area ? ` · ${e.area}` : ""}${e.aula ? ` · aula "${e.aula}"` : ""}${e.nota !== undefined ? ` · nota ${e.nota}` : ""} · ${e.detalhe}`).join("\n");
  return `Lembranças atuais da LIA sobre o aluno:
${lembrancas}

Conceitos já medidos (domínio):
${conceitos}

O que aconteceu desde a última vez:
${eventos || "(nada)"}

Atualize a memória:
- "criar": algo que os eventos mostram com clareza ou mais de uma vez. Um erro isolado não é padrão.
- "reforcar": um evento confirma uma lembrança existente — repita o texto dela exatamente.
- "enfraquecer": os eventos contradizem uma lembrança (ex.: acertou o que era lacuna).
- "esquecer": a lembrança claramente deixou de ser verdade.
- Nunca mexa em lembrança do tipo "aluno": foi o próprio aluno que contou.
- O texto é UMA frase curta, específica e útil para a próxima aula ("Esquece o caso base em funções recursivas"), nunca genérica ("tem dificuldades").
- Junte numa lembrança só o que tem a mesma raiz ("Ainda não monta a estrutura básica de um dispositivo Verse: using, <suspends> e Subscribe"), em vez de uma por detalhe.
- Nada preso a um exercício ("não imprimiu a mensagem do exercício do botão"): a lembrança tem que valer para as próximas aulas.
- No máximo 3 lembranças NOVAS por vez; o resto, reforce ou deixe para quando se repetir.
- "tipo": lacuna, forca, erro ou preferencia. "area": engenharia, uefn, investimentos, marketing, gerais, economia, financas, administracao, linguagens ou geral.
- "ligacoes": até 5 pares de conceitos da lista (nomes exatamente como estão) que se relacionam.
- "resumo": uma frase, falando com o aluno, sobre o que você aprendeu sobre ele agora.
- No máximo 6 mudanças. Se não há nada a aprender, "mudancas" vazia.`;
}

/** A resposta da LIA, conferida: ação e tipo desconhecidos são descartados. */
export function lerConsolidacao(valor: unknown): { mudancas: MudancaNaMemoria[]; ligacoes: Array<[string, string]>; resumo: string } | null {
  if (!valor || typeof valor !== "object") return null;
  const bruto = valor as Record<string, unknown>;
  if (!Array.isArray(bruto.mudancas)) return null;
  const mudancas = bruto.mudancas.flatMap((m): MudancaNaMemoria[] => {
    if (!m || typeof m !== "object") return [];
    const { acao, tipo, texto, area } = m as Record<string, unknown>;
    if (!ACOES.includes(acao as MudancaNaMemoria["acao"]) || !TIPOS.includes(tipo as TipoDeLembranca) || typeof texto !== "string" || !texto.trim()) return [];
    return [{ acao: acao as MudancaNaMemoria["acao"], tipo: tipo as TipoDeLembranca, texto: texto.trim(), area: ehArea(area) ? area : null }];
  }).slice(0, 8);
  const ligacoes = (Array.isArray(bruto.ligacoes) ? bruto.ligacoes : []).flatMap((l): Array<[string, string]> => {
    const { de, para } = (l ?? {}) as Record<string, unknown>;
    return typeof de === "string" && typeof para === "string" && de.trim() && para.trim() ? [[de, para]] : [];
  }).slice(0, 5);
  return { mudancas, ligacoes, resumo: typeof bruto.resumo === "string" ? bruto.resumo : "" };
}

/** A LIA relê o que aconteceu e reescreve a memória. Devolve o resumo do que ela aprendeu. */
export async function consolidarCerebro(): Promise<string> {
  const c = cerebroAtual();
  const novos = eventosNovos(c);
  if (!novos.some((e) => e.tipo !== "aula")) throw new Error("Ainda não aconteceu nada de novo para a LIA aprender. Faça um teste ou um exercício.");
  const lidoAte = Math.max(...novos.map((e) => e.em));
  const resposta = await completeWithLia({
    task: "reasoning",
    temperature: 0.2,
    maxTokens: 2000,
    responseFormat: { type: "json_schema", json_schema: schemaDaConsolidacao },
    messages: [
      {
        role: "system",
        content: "Você é a memória da LIA, a professora da ASTRASCHOOL. Sua tarefa é reler o que aconteceu com o aluno e atualizar o que a LIA sabe sobre ele, para as próximas aulas serem feitas para ele. Responda SOMENTE com o JSON pedido, em português do Brasil.",
      },
      { role: "user", content: pedidoDeConsolidacao(c) },
    ],
  });
  let lida: ReturnType<typeof lerConsolidacao> = null;
  try { lida = lerConsolidacao(extractJson(resposta.text)); } catch { /* cai na mensagem abaixo */ }
  if (!lida) throw new Error("A LIA não conseguiu organizar a memória agora. Tente de novo em instantes.");
  const { mudancas, resumo, ligacoes } = lida;
  mudarCerebro((atual) => aplicarConsolidacao(atual, mudancas, resumo, ligacoes, Date.now(), lidoAte));
  return resumo || "A LIA releu o que aconteceu.";
}

// Gasto invisível sob controle: cada consolidação é 1 pedido da cota
// gratuita (50/dia). Junta mais eventos, espera mais entre uma e outra e
// teto de 3/dia — a aula do aluno vem antes da memória.
const MINIMO_DE_EVENTOS = 10;
const INTERVALO_MINIMO_MS = 2 * 60 * 60 * 1000;
const MAXIMO_POR_DIA = 3;
export const JOB_CONSOLIDAR = "cerebro:consolidar";

/**
 * Vale a pena consolidar sozinho agora?
 *
 * Só com eventos suficientes (uma resposta solta não ensina nada), com
 * intervalo entre uma e outra e com teto por dia — a cota gratuita é de 50
 * pedidos e a aula do aluno vem antes da memória.
 */
export function deveConsolidar(c: Cerebro, agora = Date.now()): boolean {
  // Prioridade do aluno na tela: com a cota acabando, a tarefa de fundo
  // pausa sozinha. Consolidar na mão (botão) continua possível.
  const restantes = cotaRestanteConhecida(new Date(agora));
  if (restantes !== null && restantes < RESERVA_DO_ALUNO) return false;
  const relevantes = eventosNovos(c).filter((e) => e.tipo !== "aula").length;
  if (relevantes < MINIMO_DE_EVENTOS) return false;
  if (c.consolidadoEm !== null && agora - c.consolidadoEm < INTERVALO_MINIMO_MS) return false;
  const hoje = new Date(agora).toDateString();
  return c.consolidacoes.filter((x) => new Date(x.em).toDateString() === hoje).length < MAXIMO_POR_DIA;
}

/** Chamado depois de cada resposta, correção ou revisão. */
export function talvezConsolidar(): void {
  if (isRunning(JOB_CONSOLIDAR) || !deveConsolidar(cerebroAtual())) return;
  void startJob(JOB_CONSOLIDAR, "A LIA está organizando o que aprendeu sobre você", () => consolidarCerebro()).catch(() => undefined);
}

const schemaDaRevisao = {
  name: "revisao",
  strict: true,
  schema: {
    type: "object",
    properties: {
      quiz: {
        type: "array",
        items: {
          type: "object",
          properties: {
            question: { type: "string" },
            options: { type: "array", items: { type: "string" } },
            answer: { type: "integer" },
            explanation: { type: "string" },
          },
          required: ["question", "options", "answer", "explanation"],
          additionalProperties: false,
        },
      },
    },
    required: ["quiz"],
    additionalProperties: false,
  },
} as const;

/** Três perguntas rápidas sobre um conceito que o aluno está esquecendo. */
export async function perguntasDeRevisao(conceito: Conceito): Promise<PerguntaDoQuiz[]> {
  const area = AREAS_DE_ESTUDO[conceito.area];
  const resposta = await completeWithLia({
    // Mesmo conceito, mesmo domínio: reaproveita a revisão guardada no
    // aparelho em vez de gastar outro pedido da cota.
    cacheavel: true,
    task: "plan",
    temperature: 0.4,
    maxTokens: 1500,
    responseFormat: { type: "json_schema", json_schema: schemaDaRevisao },
    messages: [
      { role: "system", content: `${area.persona} Agora você faz uma revisão rápida, para o aluno não esquecer. Responda SOMENTE com o JSON pedido, em português do Brasil.\n\n${area.regras.join("\n")}` },
      {
        role: "user",
        content: `Faça 3 perguntas de múltipla escolha sobre "${conceito.nome}"${conceito.aula ? ` (visto na aula "${conceito.aula}")` : ""}.
O aluno tem ${conceito.dominio}% de domínio nele: ${conceito.dominio < 50 ? "comece pelo básico" : "pergunte sobre uso e armadilhas"}.
Cada pergunta com 4 alternativas plausíveis, uma certa ("answer" é o índice, de 0 a 3, variando a posição) e "explanation" curta.`,
      },
    ],
  });
  let bruto: unknown = null;
  try { bruto = extractJson(resposta.text); } catch { /* cai na mensagem abaixo */ }
  const lista = (bruto as { quiz?: unknown })?.quiz;
  const perguntas = Array.isArray(lista) ? lista.flatMap((q) => (q && typeof q === "object" ? [lerPergunta(q as Record<string, unknown>)] : [])).filter((q): q is PerguntaDoQuiz => q !== null) : [];
  if (!perguntas.length) throw new Error("A LIA não conseguiu montar a revisão agora. Tente de novo em instantes.");
  return perguntas.slice(0, 3);
}

/** Fecha a revisão: o resultado entra no domínio do conceito e remarca a próxima revisão. */
export function registrarRevisao(conceito: Conceito, acertos: number, total: number): void {
  const nota = total > 0 ? Math.round((acertos / total) * 100) : 0;
  mudarCerebro((c) => registrarDesempenho(c, {
    area: conceito.area,
    aula: conceito.aula ?? "Revisão",
    conceitos: [conceito.nome],
    nota,
    tipo: "revisao",
    detalhe: `Revisão de "${conceito.nome}": ${acertos} de ${total}`,
  }));
  talvezConsolidar();
}
