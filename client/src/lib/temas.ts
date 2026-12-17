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
 * Temas futuros (inspirados em Google, Windows e Linux) entram aqui como
 * novas entradas do registro e novas seções no CSS — a estrutura já aceita.
 *
 * A preferência mora fora dos prefixos `astraschool.`/`atlas-v2-`: é gosto
 * deste aparelho, não dado de estudo para viajar no backup.
 */
export type TemaId = "original" | "meta";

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
    nome: "Meta",
    descricao: "Interface nova no celular: navegação inferior, cartões arredondados e chat da LIA, nas cores originais.",
  },
];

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
