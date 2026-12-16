import { useSyncExternalStore } from "react";

/**
 * Modo foco: esconde o painel da direita para a aula ter largura.
 *
 * O painel (telemetria, radar, sequência) é útil na biblioteca e atrapalha na
 * leitura: numa tela de notebook ele deixava a aula com 500 px. Quem liga é a
 * tela da aula; quem obedece é a casca do app — por isso o estado mora aqui,
 * fora das duas.
 */
const CHAVE = "astraschool.ui.foco";
const ouvintes = new Set<() => void>();

function ler(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const salvo = window.localStorage.getItem(CHAVE);
    // Sem escolha do aluno: liga sozinho quando a janela é estreita demais para as três colunas.
    return salvo === null ? window.innerWidth < 1500 : salvo === "1";
  } catch {
    return false;
  }
}

let ligado = ler();

export function alternarFoco(): void {
  ligado = !ligado;
  try { window.localStorage.setItem(CHAVE, ligado ? "1" : "0"); } catch { /* sem armazenamento: vale só nesta visita */ }
  ouvintes.forEach((ouvinte) => ouvinte());
}

function assinar(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  return () => { ouvintes.delete(ouvinte); };
}

export function useFoco(): boolean {
  return useSyncExternalStore(assinar, () => ligado, () => false);
}
