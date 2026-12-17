/**
 * O Cérebro da LIA — a memória que cresce com o aluno.
 *
 * Sem ele a LIA começava cada aula do zero: não sabia que o aluno já tinha
 * errado a mesma coisa três vezes, nem que ele já domina o assunto da aula
 * seguinte. Aqui fica o que ela aprende com o tempo:
 *
 * - Lembranças: frases sobre o aluno (lacuna, ponto forte, erro que se
 *   repete, preferência, ou algo que ele mesmo contou). Cada uma tem um PESO
 *   que sobe quando é confirmada e desce com o tempo quando não é — o cérebro
 *   esquece o que parou de ser verdade.
 * - Conceitos: o mapa do que o aluno estudou, com o domínio medido nos
 *   testes e exercícios e a data da próxima revisão (repetição espaçada).
 *   Conceitos da mesma aula ficam ligados entre si.
 * - Eventos: o que aconteceu desde a última consolidação. A LIA lê os eventos
 *   e reescreve as lembranças (cerebroLia.ts) — é aí que ela "aprende".
 *
 * Este arquivo só tem dados e regras, sem falar com a LIA, para dar para
 * testar tudo sem rede.
 */
import { MODO_INDEPENDENTE } from "./runtimeMode";
import type { AreaId } from "./areas";

export type TipoDeLembranca = "lacuna" | "forca" | "erro" | "preferencia" | "aluno";

export type Lembranca = {
  id: string;
  tipo: TipoDeLembranca;
  texto: string;
  area: AreaId | null;
  /** De 0 a 1: quanto a LIA confia nisto agora. */
  peso: number;
  /** Quantas vezes foi confirmada. */
  evidencias: number;
  criadaEm: number;
  reforcadaEm: number;
  /** Até quando o desgaste do tempo já foi aplicado. */
  desgastadaEm?: number;
  /** Dita pelo próprio aluno: não enfraquece com o tempo. */
  fixa?: boolean;
};

export type Conceito = {
  id: string;
  nome: string;
  area: AreaId;
  /** De 0 a 100, medido pelas notas. */
  dominio: number;
  /** Quantas vezes foi medido. */
  vezes: number;
  vistoEm: number;
  revisarEm: number;
  /** Ids de conceitos ligados (apareceram juntos numa aula ou a LIA ligou). */
  ligacoes: string[];
  /** A aula onde o conceito apareceu por último. */
  aula?: string;
};

export type EventoDoCerebro = {
  em: number;
  tipo: "aula" | "quiz" | "exercicio" | "pergunta" | "revisao" | "codigo";
  area: AreaId | null;
  aula?: string;
  nota?: number;
  detalhe: string;
};

export type Consolidacao = { em: number; resumo: string };

/**
 * Perfil explícito do aluno: o que ele mesmo declarou (objetivo, tempo,
 * jeito de aprender, prazo). Visível e corrigível na tela do Cérebro.
 * Honestidade: isto é memória declarada, não um modelo treinado — quem
 * raciocina continua sendo o motor externo; o cérebro guarda o contexto.
 */
export type PerfilDoAluno = {
  objetivo: string;
  minutosPorDia: number | null;
  jeitoDeAprender: string;
  prazo: string;
  atualizadoEm: number;
};

export const PERFIL_VAZIO: PerfilDoAluno = { objetivo: "", minutosPorDia: null, jeitoDeAprender: "", prazo: "", atualizadoEm: 0 };

export function lerPerfil(valor: unknown): PerfilDoAluno {
  if (!valor || typeof valor !== "object") return { ...PERFIL_VAZIO };
  const v = valor as Partial<PerfilDoAluno>;
  const texto = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");
  const minutos = typeof v.minutosPorDia === "number" && Number.isFinite(v.minutosPorDia)
    ? Math.max(5, Math.min(600, Math.round(v.minutosPorDia))) : null;
  return {
    objetivo: texto(v.objetivo, 200),
    minutosPorDia: minutos,
    jeitoDeAprender: texto(v.jeitoDeAprender, 200),
    prazo: texto(v.prazo, 80),
    atualizadoEm: typeof v.atualizadoEm === "number" ? v.atualizadoEm : 0,
  };
}

export function perfilPreenchido(perfil: PerfilDoAluno): boolean {
  return Boolean(perfil.objetivo || perfil.jeitoDeAprender || perfil.prazo || perfil.minutosPorDia);
}

/** O aluno declara/corrige o próprio perfil. Não gasta pedido da cota. */
export function definirPerfil(c: Cerebro, perfil: Omit<PerfilDoAluno, "atualizadoEm">, agora = Date.now()): Cerebro {
  return { ...c, perfil: lerPerfil({ ...perfil, atualizadoEm: agora }), atualizadoEm: agora };
}

export type Cerebro = {
  versao: 1;
  lembrancas: Lembranca[];
  conceitos: Conceito[];
  eventos: EventoDoCerebro[];
  /** Quando a LIA leu os eventos e atualizou as lembranças pela última vez. */
  consolidadoEm: number | null;
  consolidacoes: Consolidacao[];
  /** Perfil declarado pelo aluno (v3.4). Cérebro antigo não tem: nasce vazio. */
  perfil?: PerfilDoAluno;
  atualizadoEm: number;
};

const DIA = 24 * 60 * 60 * 1000;
const MAX_EVENTOS = 200;
const MAX_CONSOLIDACOES = 30;
/** Lembrança abaixo disto é esquecida. */
const PESO_MINIMO = 0.15;

export function cerebroVazio(agora = Date.now()): Cerebro {
  return { versao: 1, lembrancas: [], conceitos: [], eventos: [], consolidadoEm: null, consolidacoes: [], perfil: { ...PERFIL_VAZIO }, atualizadoEm: agora };
}

/** Lê um cérebro salvo, descartando o que não tiver forma de cérebro. */
export function lerCerebro(valor: unknown): Cerebro | null {
  if (!valor || typeof valor !== "object") return null;
  const c = valor as Partial<Cerebro>;
  if (c.versao !== 1 || !Array.isArray(c.lembrancas) || !Array.isArray(c.conceitos) || !Array.isArray(c.eventos)) return null;
  return {
    versao: 1,
    lembrancas: c.lembrancas.filter((l) => l && typeof l.texto === "string" && typeof l.peso === "number"),
    conceitos: c.conceitos.filter((k) => k && typeof k.id === "string" && typeof k.dominio === "number"),
    eventos: c.eventos.filter((e) => e && typeof e.em === "number").slice(-MAX_EVENTOS),
    consolidadoEm: typeof c.consolidadoEm === "number" ? c.consolidadoEm : null,
    consolidacoes: Array.isArray(c.consolidacoes) ? c.consolidacoes.slice(-MAX_CONSOLIDACOES) : [],
    perfil: lerPerfil(c.perfil),
    atualizadoEm: typeof c.atualizadoEm === "number" ? c.atualizadoEm : 0,
  };
}

/** "Recursão de cauda" e "recursao  de Cauda" são o mesmo conceito. */
export function idDoConceito(nome: string): string {
  return nome
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9<>]+/g, " ")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 60);
}

/** Para comparar lembranças: a mesma ideia escrita com outra pontuação ou caixa. */
function chaveDoTexto(texto: string): string {
  return idDoConceito(texto);
}

/**
 * Quando revisar, pelo domínio — repetição espaçada.
 *
 * O que o aluno mal sabe volta amanhã; o que ele domina volta em semanas.
 * Revisar tudo todo dia cansa; não revisar nunca é esquecer.
 */
export function proximaRevisao(dominio: number, agora = Date.now()): number {
  const dias = dominio < 40 ? 1 : dominio < 60 ? 2 : dominio < 75 ? 4 : dominio < 90 ? 10 : 21;
  return agora + dias * DIA;
}

function comEvento(c: Cerebro, evento: EventoDoCerebro): Cerebro {
  return { ...c, eventos: [...c.eventos, evento].slice(-MAX_EVENTOS), atualizadoEm: evento.em };
}

export function registrarEvento(c: Cerebro, evento: Omit<EventoDoCerebro, "em">, agora = Date.now()): Cerebro {
  return comEvento(c, { ...evento, detalhe: evento.detalhe.slice(0, 400), em: agora });
}

/** Liga dois conceitos nos dois sentidos, sem repetir. */
function ligar(conceitos: Map<string, Conceito>, a: string, b: string) {
  if (a === b) return;
  const ca = conceitos.get(a);
  const cb = conceitos.get(b);
  if (!ca || !cb) return;
  if (!ca.ligacoes.includes(b)) conceitos.set(a, { ...ca, ligacoes: [...ca.ligacoes, b] });
  const cb2 = conceitos.get(b)!;
  if (!cb2.ligacoes.includes(a)) conceitos.set(b, { ...cb2, ligacoes: [...cb2.ligacoes, a] });
}

/**
 * Uma aula foi escrita para o aluno: os conceitos dela entram no mapa.
 *
 * Conceito novo entra com domínio 0 e revisão para amanhã — ver não é saber.
 * Os conceitos da mesma aula ficam ligados entre si: é assim que o mapa vira
 * uma rede, e não uma lista.
 */
export function registrarAula(c: Cerebro, entrada: { area: AreaId; aula: string; conceitos: string[] }, agora = Date.now()): Cerebro {
  const { cerebro, ids } = garantirConceitos(c, entrada, agora);
  return comEvento(cerebro, {
    em: agora, tipo: "aula", area: entrada.area, aula: entrada.aula, detalhe: `Aula escrita: ${entrada.aula} (${ids.length} conceitos)`,
  });
}

/** Põe os conceitos no mapa (sem duplicar) e liga os da mesma aula. */
function garantirConceitos(c: Cerebro, entrada: { area: AreaId; aula: string; conceitos: string[] }, agora: number): { cerebro: Cerebro; ids: string[] } {
  const mapa = new Map(c.conceitos.map((k) => [k.id, k]));
  const ids: string[] = [];
  for (const nome of entrada.conceitos) {
    const limpo = nome.trim();
    const id = idDoConceito(limpo);
    if (!id || ids.includes(id)) continue;
    ids.push(id);
    const atual = mapa.get(id);
    mapa.set(id, atual
      ? { ...atual, vistoEm: agora, aula: entrada.aula }
      : { id, nome: limpo, area: entrada.area, dominio: 0, vezes: 0, vistoEm: agora, revisarEm: agora + DIA, ligacoes: [], aula: entrada.aula });
  }
  for (const a of ids) for (const b of ids) ligar(mapa, a, b);
  return { cerebro: { ...c, conceitos: Array.from(mapa.values()) }, ids };
}

/**
 * Uma nota medida: teste, exercício ou revisão.
 *
 * O domínio é uma média que dá mais peso ao passado do que à última nota —
 * um acerto de sorte não transforma "nunca vi" em "domino", e um erro num dia
 * ruim não apaga o que o aluno já provou várias vezes.
 */
export function registrarDesempenho(
  c: Cerebro,
  entrada: { area: AreaId; aula: string; conceitos: string[]; nota: number; tipo: "quiz" | "exercicio" | "revisao"; detalhe: string },
  agora = Date.now(),
): Cerebro {
  const nota = Math.max(0, Math.min(100, Math.round(entrada.nota)));
  const { cerebro: base, ids: lista } = garantirConceitos(c, entrada, agora);
  const ids = new Set(lista);
  const conceitos = base.conceitos.map((k) => {
    if (!ids.has(k.id)) return k;
    const dominio = k.vezes === 0 ? nota : Math.round(k.dominio * 0.6 + nota * 0.4);
    return { ...k, dominio, vezes: k.vezes + 1, vistoEm: agora, revisarEm: proximaRevisao(dominio, agora) };
  });
  return comEvento({ ...base, conceitos }, { em: agora, tipo: entrada.tipo, area: entrada.area, aula: entrada.aula, nota, detalhe: entrada.detalhe.slice(0, 400) });
}

/**
 * O esquecimento: lembrança que não é confirmada perde peso com o tempo.
 *
 * Uma lacuna de três meses atrás provavelmente já foi superada; continuar
 * tratando o aluno por ela seria ensinar para quem ele era, não para quem é.
 * O que o próprio aluno contou não enfraquece.
 */
export function esquecer(c: Cerebro, agora = Date.now()): Cerebro {
  const lembrancas = c.lembrancas
    .map((l) => {
      if (l.fixa) return l;
      // Só semanas inteiras, contadas do último desgaste: chamar isto todo dia
      // não pode desgastar de novo o que já foi desgastado.
      const desde = Math.max(l.reforcadaEm, l.desgastadaEm ?? 0);
      const semanas = Math.floor((agora - desde) / (7 * DIA));
      if (semanas < 1) return l;
      return { ...l, peso: Math.round(l.peso * Math.pow(0.9, semanas) * 1000) / 1000, desgastadaEm: desde + semanas * 7 * DIA };
    })
    .filter((l) => l.fixa || l.peso >= PESO_MINIMO);
  return { ...c, lembrancas };
}

let sequencia = 0;
function novoId(agora: number): string {
  sequencia = (sequencia + 1) % 1_000_000;
  return `${agora.toString(36)}-${sequencia.toString(36)}`;
}

/** O aluno conta algo para a LIA lembrar. Entra com peso máximo e não enfraquece. */
export function ensinar(c: Cerebro, texto: string, area: AreaId | null = null, agora = Date.now()): Cerebro {
  const limpo = texto.trim().slice(0, 300);
  if (!limpo) return c;
  const chave = chaveDoTexto(limpo);
  if (c.lembrancas.some((l) => chaveDoTexto(l.texto) === chave)) return c;
  const lembranca: Lembranca = { id: novoId(agora), tipo: "aluno", texto: limpo, area, peso: 1, evidencias: 1, criadaEm: agora, reforcadaEm: agora, fixa: true };
  return { ...c, lembrancas: [...c.lembrancas, lembranca], atualizadoEm: agora };
}

export function apagarLembranca(c: Cerebro, id: string, agora = Date.now()): Cerebro {
  return { ...c, lembrancas: c.lembrancas.filter((l) => l.id !== id), atualizadoEm: agora };
}

/** O que a LIA devolve ao consolidar. Ver cerebroLia.ts. */
export type MudancaNaMemoria = {
  acao: "criar" | "reforcar" | "enfraquecer" | "esquecer";
  tipo: TipoDeLembranca;
  texto: string;
  area: AreaId | null;
};

/**
 * Aplica o que a LIA concluiu ao reler os eventos.
 *
 * A LIA não guarda id; a lembrança é achada pelo texto. Criar algo que já
 * existe vira reforço — senão o cérebro enchia de frases repetidas com
 * palavras um pouco diferentes. A LIA nunca apaga o que o aluno contou.
 *
 * `lidoAte` é o último evento que a LIA leu: o que aconteceu enquanto ela
 * pensava continua "novo" e entra na próxima consolidação.
 */
export function aplicarConsolidacao(c: Cerebro, mudancas: MudancaNaMemoria[], resumo: string, ligacoes: Array<[string, string]> = [], agora = Date.now(), lidoAte = agora): Cerebro {
  const lembrancas = [...c.lembrancas];
  const acharIndice = (texto: string) => {
    const chave = chaveDoTexto(texto);
    return lembrancas.findIndex((l) => chaveDoTexto(l.texto) === chave);
  };
  for (const m of mudancas) {
    const texto = m.texto.trim().slice(0, 300);
    if (!texto) continue;
    const i = acharIndice(texto);
    const atual = i >= 0 ? lembrancas[i]! : null;
    if (m.acao === "criar" || m.acao === "reforcar") {
      if (atual) {
        lembrancas[i] = { ...atual, peso: Math.min(1, atual.peso + 0.2), evidencias: atual.evidencias + 1, reforcadaEm: agora };
      } else if (m.acao === "criar") {
        lembrancas.push({ id: novoId(agora), tipo: m.tipo, texto, area: m.area, peso: 0.5, evidencias: 1, criadaEm: agora, reforcadaEm: agora });
      }
    } else if (atual && !atual.fixa) {
      if (m.acao === "esquecer") lembrancas.splice(i, 1);
      else lembrancas[i] = { ...atual, peso: Math.max(0, atual.peso - 0.25) };
    }
  }
  const mapa = new Map(c.conceitos.map((k) => [k.id, k]));
  for (const [a, b] of ligacoes) ligar(mapa, idDoConceito(a), idDoConceito(b));
  return esquecer({
    ...c,
    lembrancas,
    conceitos: Array.from(mapa.values()),
    consolidadoEm: lidoAte,
    consolidacoes: [...c.consolidacoes, { em: agora, resumo: resumo.trim().slice(0, 400) || "A LIA releu o que aconteceu." }].slice(-MAX_CONSOLIDACOES),
    atualizadoEm: agora,
  }, agora);
}

/** Eventos que a LIA ainda não leu. */
export function eventosNovos(c: Cerebro): EventoDoCerebro[] {
  return c.eventos.filter((e) => c.consolidadoEm === null || e.em > c.consolidadoEm);
}

/** Conceitos que já passaram da data de revisão, do mais fraco para o mais forte. */
export function paraRevisar(c: Cerebro, agora = Date.now(), area?: AreaId): Conceito[] {
  return c.conceitos
    .filter((k) => k.revisarEm <= agora && (!area || k.area === area))
    .sort((a, b) => a.dominio - b.dominio || a.revisarEm - b.revisarEm);
}

const ROTULO: Record<TipoDeLembranca, string> = {
  lacuna: "lacuna",
  forca: "ponto forte",
  erro: "erro que se repete",
  preferencia: "preferência",
  aluno: "o aluno contou",
};

/**
 * O que o cérebro diz à LIA antes de ela escrever, corrigir ou conversar.
 *
 * Curto de propósito: vai em todo pedido e gasta contexto. Só o que pesa
 * mais, da área do assunto (ou de qualquer área), e os conceitos que mudam a
 * aula — o que o aluno já domina (não reensinar) e o que está fraco (reforçar).
 */
export function contextoDoCerebro(c: Cerebro, opcoes: { area?: AreaId; assunto?: string } = {}, agora = Date.now()): string {
  const daArea = (area: AreaId | null) => !opcoes.area || area === null || area === opcoes.area;
  const lembrancas = c.lembrancas
    .filter((l) => daArea(l.area) && l.peso >= 0.3)
    .sort((a, b) => b.peso - a.peso || b.reforcadaEm - a.reforcadaEm)
    .slice(0, 8);
  const conceitos = c.conceitos.filter((k) => daArea(k.area) && k.vezes > 0);
  const fortes = conceitos.filter((k) => k.dominio >= 85).sort((a, b) => b.dominio - a.dominio).slice(0, 6);
  const fracos = conceitos.filter((k) => k.dominio < 55).sort((a, b) => a.dominio - b.dominio).slice(0, 6);
  const vencidos = paraRevisar(c, agora, opcoes.area).slice(0, 4);
  const perfil = lerPerfil(c.perfil);
  const linhasDoPerfil = perfilPreenchido(perfil) ? [
    perfil.objetivo ? `- objetivo declarado: ${perfil.objetivo}` : "",
    perfil.minutosPorDia ? `- tempo de estudo declarado: cerca de ${perfil.minutosPorDia} min/dia` : "",
    perfil.jeitoDeAprender ? `- jeito de aprender declarado: ${perfil.jeitoDeAprender}` : "",
    perfil.prazo ? `- prazo declarado: ${perfil.prazo}` : "",
  ].filter(Boolean) : [];
  if (!lembrancas.length && !fortes.length && !fracos.length && !linhasDoPerfil.length) return "";
  return [
    "O que a LIA já sabe sobre este aluno (memória de aulas anteriores — use para personalizar, sem citar que tem memória):",
    ...linhasDoPerfil,
    ...lembrancas.map((l) => `- ${ROTULO[l.tipo]}: ${l.texto}`),
    fortes.length ? `- já domina (não reensine do zero): ${fortes.map((k) => k.nome).join(", ")}` : "",
    fracos.length ? `- ainda fraco (reforce quando aparecer): ${fracos.map((k) => `${k.nome} (${k.dominio}%)`).join(", ")}` : "",
    vencidos.length ? `- está esquecendo (vale relembrar de passagem): ${vencidos.map((k) => k.nome).join(", ")}` : "",
  ].filter(Boolean).join("\n");
}

/* ------------------------------ o estado vivo ------------------------------ */

/**
 * O cérebro em memória, com cópia no navegador e no arquivo do servidor.
 *
 * O arquivo (dados/cerebro.json) é o que dura: o navegador apaga dados, e o
 * app muda de porta quando a 3020 está ocupada — e cada porta tem o seu
 * localStorage. Sem o arquivo, o cérebro "esquecia tudo" sem motivo.
 */
const CHAVE_LOCAL = "astraschool.cerebro";
let atual: Cerebro = lerLocal();
const ouvintes: Array<(c: Cerebro) => void> = [];
let gravacao: ReturnType<typeof setTimeout> | null = null;

function lerLocal(): Cerebro {
  if (typeof window === "undefined") return cerebroVazio(0);
  try {
    return lerCerebro(JSON.parse(window.localStorage.getItem(CHAVE_LOCAL) ?? "null")) ?? cerebroVazio(0);
  } catch {
    return cerebroVazio(0);
  }
}

export function cerebroAtual(): Cerebro {
  return atual;
}

export function assinarCerebro(ouvinte: (c: Cerebro) => void): () => void {
  ouvintes.push(ouvinte);
  return () => {
    const i = ouvintes.indexOf(ouvinte);
    if (i >= 0) ouvintes.splice(i, 1);
  };
}

/** Troca o cérebro inteiro: guarda no navegador na hora e no arquivo logo depois. */
export function mudarCerebro(mudanca: (c: Cerebro) => Cerebro): Cerebro {
  atual = mudanca(atual);
  if (typeof window !== "undefined") {
    try { window.localStorage.setItem(CHAVE_LOCAL, JSON.stringify(atual)); } catch { /* cheio: o arquivo ainda guarda */ }
    if (gravacao) clearTimeout(gravacao);
    if (!MODO_INDEPENDENTE) {
      // Em lote: uma aula com cinco respostas seguidas grava uma vez só.
      gravacao = setTimeout(() => { gravacao = null; void gravarNoServidor(atual); }, 800);
    }
  }
  for (const ouvinte of ouvintes) ouvinte(atual);
  return atual;
}

async function gravarNoServidor(c: Cerebro): Promise<void> {
  if (MODO_INDEPENDENTE) return;
  try {
    await fetch("/api/cerebro", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cerebro: c }) });
  } catch { /* servidor fora: o navegador segura até a próxima */ }
}

/**
 * Na abertura do app: fica com o mais novo entre o arquivo e o navegador.
 *
 * Se o navegador está vazio (outra porta, dados apagados), o arquivo devolve
 * a memória. Se o navegador é mais novo (servidor estava fora), ele sobe.
 */
export async function sincronizarCerebro(): Promise<Cerebro> {
  if (MODO_INDEPENDENTE) return atual;
  try {
    const resposta = await fetch("/api/cerebro");
    if (!resposta.ok) return atual;
    const dados = (await resposta.json()) as { cerebro?: unknown };
    const doServidor = lerCerebro(dados.cerebro);
    if (doServidor && doServidor.atualizadoEm > atual.atualizadoEm) {
      return mudarCerebro(() => doServidor);
    }
    if (atual.atualizadoEm > (doServidor?.atualizadoEm ?? -1)) void gravarNoServidor(atual);
  } catch { /* segue com o do navegador */ }
  return atual;
}

/** Só para os testes. */
export function trocarCerebroParaTeste(c: Cerebro): void {
  atual = c;
}
