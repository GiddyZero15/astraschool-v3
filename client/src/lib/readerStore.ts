/**
 * Leitor global.
 *
 * Qualquer link que apareça no app — dentro de uma aula, de uma análise, do
 * caderno — abre AQUI DENTRO, não numa aba nova. Este pequeno store vive fora
 * do React para que qualquer componente consiga pedir a abertura sem precisar
 * receber uma função por props.
 */

export type ReaderRequest = { url: string; title?: string };

let current: ReaderRequest | null = null;
const listeners = new Set<(request: ReaderRequest | null) => void>();

export function openReader(url: string, title?: string): void {
  current = { url, title };
  listeners.forEach((listener) => listener(current));
}

export function closeReader(): void {
  current = null;
  listeners.forEach((listener) => listener(null));
}

export function getReader(): ReaderRequest | null {
  return current;
}

export function subscribeReader(listener: (request: ReaderRequest | null) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Só faz sentido ler páginas web aqui dentro. */
export function isReadableLink(url: string): boolean {
  return /^https?:\/\//i.test(url);
}
