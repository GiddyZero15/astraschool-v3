/**
 * Navegação da camada mobile (tema Meta): gesto e voltar previsível.
 *
 * Inspirado no padrão de uso de Meta Quest e iPhone — deslizar para trocar
 * de aba, tudo ao alcance do polegar e um voltar que sempre volta para onde
 * a pessoa estava. Só o padrão de uso; nenhuma marca ou ícone proprietário.
 */

export const ABAS_MOBILE = ["inicio", "estudar", "lia", "progresso", "mais"] as const;
export type AbaMobileId = (typeof ABAS_MOBILE)[number];

/** Distância mínima do deslize para virar troca de aba (px). */
export const LIMIAR_DO_GESTO = 64;

/**
 * Qual aba o deslize pede, ou `null` se não foi um deslize de navegação.
 * Deslize para a esquerda avança; para a direita volta. Movimento mais
 * vertical que horizontal é rolagem da página, não gesto — não mexe.
 */
export function abaPorGesto(aba: AbaMobileId, dx: number, dy: number): AbaMobileId | null {
  if (Math.abs(dx) < LIMIAR_DO_GESTO) return null;
  if (Math.abs(dy) > Math.abs(dx) * 0.6) return null;
  const indice = ABAS_MOBILE.indexOf(aba);
  const proximo = dx < 0 ? indice + 1 : indice - 1;
  if (proximo < 0 || proximo >= ABAS_MOBILE.length) return null;
  return ABAS_MOBILE[proximo];
}

/**
 * Pilha do voltar: guarda de onde a pessoa veio para o botão voltar ser
 * previsível. Não empilha a mesma tela duas vezes seguidas e tem teto para
 * não crescer sem fim numa sessão longa.
 */
export const TETO_DA_PILHA = 24;

export function empilhar<T>(pilha: T[], tela: T): T[] {
  if (pilha[pilha.length - 1] === tela) return pilha;
  return [...pilha, tela].slice(-TETO_DA_PILHA);
}

/** Tira o topo da pilha e devolve para onde voltar (ou null se vazia). */
export function desempilhar<T>(pilha: T[]): { pilha: T[]; destino: T | null } {
  if (pilha.length === 0) return { pilha, destino: null };
  return { pilha: pilha.slice(0, -1), destino: pilha[pilha.length - 1] };
}
