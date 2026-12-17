/**
 * Dois jeitos de rodar o mesmo AstraSchool:
 *
 * - local: o servidor Express na máquina do aluno guarda a chave e espelha os
 *   dados em disco;
 * - independente (standalone): só arquivos estáticos, como no GitHub Pages.
 *   O celular fala direto com os serviços e os dados ficam neste aparelho.
 *
 * O build do Pages liga a variável abaixo. O hostname também liga o modo para
 * uma cópia publicada em outro repositório `*.github.io` não tentar chamar um
 * `/api` que não existe.
 */
export function detectarModoIndependente(
  variavel: string | undefined,
  hostname: string | undefined,
): boolean {
  if (variavel === "1" || variavel?.toLowerCase() === "true") return true;
  if (variavel === "0" || variavel?.toLowerCase() === "false") return false;
  return Boolean(hostname && (hostname === "github.io" || hostname.endsWith(".github.io")));
}

export const MODO_INDEPENDENTE = detectarModoIndependente(
  import.meta.env.VITE_ASTRASCHOOL_STANDALONE as string | undefined,
  typeof window === "undefined" ? undefined : window.location.hostname,
);

/** Base pública do build: `/` no PC e `/astraschool-v3/` no GitHub Pages. */
export const BASE_DO_APP = import.meta.env.BASE_URL || "/";

export function caminhoDoApp(caminho: string): string {
  const base = BASE_DO_APP.endsWith("/") ? BASE_DO_APP : `${BASE_DO_APP}/`;
  return `${base}${caminho.replace(/^\//, "")}`;
}
