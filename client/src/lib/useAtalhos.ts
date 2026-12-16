import { useEffect } from "react";

/**
 * Os atalhos que a coluna da direita anuncia.
 *
 * A proposta desenhava ⌘M / ⌘B / ⌘K numa lista bonita e sem função. Aqui eles
 * existem de verdade — e usam Ctrl, não ⌘, porque o aplicativo roda no Windows
 * dos amigos. Em Mac o Ctrl também funciona, então uma tecla só serve aos dois.
 */
export type Atalho = { tecla: string; acao: () => void };

/** Digitando num campo, a tecla é do campo. Roubar isso seria um defeito. */
function estaDigitando(alvo: EventTarget | null): boolean {
  const elemento = alvo as HTMLElement | null;
  if (!elemento || !elemento.tagName) return false;
  const nome = elemento.tagName.toLowerCase();
  return nome === "input" || nome === "textarea" || nome === "select" || elemento.isContentEditable === true;
}

export function atalhoCorrespondente(
  evento: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; target?: EventTarget | null },
  atalhos: Atalho[],
): Atalho | null {
  if (!(evento.ctrlKey || evento.metaKey) || evento.altKey) return null;
  if (estaDigitando(evento.target ?? null)) return null;
  const tecla = evento.key.toLowerCase();
  return atalhos.find((a) => a.tecla === tecla) ?? null;
}

export function useAtalhos(atalhos: Atalho[]): void {
  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      const encontrado = atalhoCorrespondente(evento, atalhos);
      if (!encontrado) return;
      // Ctrl+B e Ctrl+J têm função no navegador; sem isto a barra de favoritos
      // abriria por cima da tela.
      evento.preventDefault();
      encontrado.acao();
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [atalhos]);
}
