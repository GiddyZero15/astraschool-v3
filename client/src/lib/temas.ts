/**
 * Motor de temas do AstraSchool.
 *
 * Um tema é um conjunto de tokens + regras de layout ligadas por
 * `data-tema` no elemento raiz (ver temas.css). O tema "original" é o
 * desenho nocturne de sempre, sem nenhuma regra nova: quem não trocar de
 * tema não vê diferença. O tema "meta" traz a interface mobile nova
 * (navegação inferior flutuante, cartões arredondados, chat estilo
 * mensageiro) mantendo as cores originais do AstraSchool.
 *
 * Os temas novos (Material, Fluent e Terminal) são inspirados em padrões
 * conhecidos de interface — sem marca, logo ou ícone de terceiro. Desde a
 * v3.5 cada tema muda a ESTRUTURA, não só cor e borda: posição e forma da
 * navegação, grade × lista × trilho dos cartões, densidade, tipografia e a
 * forma de busca, chips e cabeçalho — no celular e no PC (ver a camada
 * "temas estruturais" no fim de temas.css). As cores originais do
 * AstraSchool se mantêm, exceto Terminal (verde sobre preto) e Criador
 * (listras azuis + neon roxo). Nenhuma função some em tema nenhum: muda o
 * arranjo, nunca o conteúdo.
 *
 * A preferência mora fora dos prefixos `astraschool.`/`atlas-v2-`: é gosto
 * deste aparelho, não dado de estudo para viajar no backup.
 */
export type TemaId = "original" | "meta" | "material" | "fluent" | "terminal" | "criador";

export type Tema = {
  id: TemaId;
  nome: string;
  descricao: string;
};

export const TEMAS: Tema[] = [
  {
    id: "original",
    nome: "AstraSchool original",
    descricao: "O desenho nocturne de sempre, como você já conhece.",
  },
  {
    id: "meta",
    nome: "Social (inspirado em Meta)",
    descricao: "Feed central com doca flutuante, trilho de áreas deslizando de lado, barra inferior em pílula e chat estilo mensageiro — nas cores originais.",
  },
  {
    id: "material",
    nome: "Material (inspirado em Google)",
    descricao: "Trilho estreito de ícones no PC, grade de cartões elevados, busca grande em pílula e barra inferior cheia no celular.",
  },
  {
    id: "fluent",
    nome: "Fluent (inspirado em Windows)",
    descricao: "Painel acrílico colado na lateral, listas densas em linhas, busca retangular e doca centrada no celular.",
  },
  {
    id: "criador",
    nome: "Criador (listras azuis, neon roxo)",
    descricao: "Pôsteres das áreas, grade desencontrada, títulos grandes em caixa alta e botão da LIA elevado no celular, com listras azuis e neon roxo.",
  },
  {
    id: "terminal",
    nome: "Terminal (inspirado em Linux)",
    descricao: "Menu horizontal no PC, abas no topo do celular, tudo em lista mono densa, verde sobre preto e cantos retos.",
  },
];

/** Temas que usam a camada nova (navegação inferior, voltar, gestos). */
export function usaCamadaNova(tema: TemaId): boolean {
  return tema !== "original";
}

export const TEMA_PADRAO: TemaId = "original";

const CHAVE_DO_TEMA = "astra-tema-v1";

export function ehTema(valor: unknown): valor is TemaId {
  return TEMAS.some((tema) => tema.id === valor);
}

/** O tema salvo neste aparelho; qualquer valor estranho cai no original. */
export function temaAtual(): TemaId {
  try {
    const salvo = localStorage.getItem(CHAVE_DO_TEMA);
    return ehTema(salvo) ? salvo : TEMA_PADRAO;
  } catch {
    return TEMA_PADRAO;
  }
}

/** Liga o tema no documento: é o `data-tema` que o CSS lê. */
export function aplicarTema(tema: TemaId): void {
  if (typeof document !== "undefined") {
    document.documentElement.dataset.tema = tema;
  }
}

const ouvintes = new Set<(tema: TemaId) => void>();

export function assinarTema(ouvinte: (tema: TemaId) => void): () => void {
  ouvintes.add(ouvinte);
  return () => ouvintes.delete(ouvinte);
}

/** Escolhe, salva no aparelho, aplica na hora e avisa quem estiver ouvindo. */
export function escolherTema(tema: TemaId): TemaId {
  try {
    localStorage.setItem(CHAVE_DO_TEMA, tema);
  } catch {
    // Sem armazenamento o tema vale só nesta visita; a tela não quebra.
  }
  aplicarTema(tema);
  ouvintes.forEach((ouvinte) => ouvinte(tema));
  return tema;
}
