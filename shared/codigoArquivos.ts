/**
 * Quais arquivos do aluno a LIA lê — as mesmas regras no servidor (pasta
 * local e GitHub) e no navegador (arquivos enviados).
 *
 * Três cuidados:
 * - Segredo nunca sai da máquina. `.env`, chave privada, credencial: nem é
 *   lido. O aluno manda a pasta do projeto inteira sem pensar nisso, e o
 *   conteúdo vai para um modelo de IA de terceiros.
 * - Só texto de código. Binário, imagem e o que é gerado (node_modules,
 *   build, pastas do Unreal/Unity) só gastariam a janela da LIA.
 * - Com teto. Um repositório grande não pode travar a tela nem estourar o
 *   pedido; o que fica de fora é contado e avisado.
 */

export type ArquivoDeCodigo = {
  /** Caminho relativo à raiz do projeto, com "/". */
  caminho: string;
  linguagem: string;
  linhas: number;
  conteudo: string;
};

export type OrigemDoProjeto =
  | { tipo: "arquivos"; nome: string }
  | { tipo: "pasta"; nome: string; raiz: string }
  | { tipo: "github"; nome: string; dono: string; repo: string; ramo: string; url: string };

export type ProjetoDeCodigo = {
  id: string;
  origem: OrigemDoProjeto;
  arquivos: ArquivoDeCodigo[];
  /** Quantos arquivos ficaram de fora (tamanho, tipo, teto). */
  omitidos: number;
  /** Segredos encontrados e NÃO lidos — o aluno precisa saber que foram pulados. */
  segredosPulados: string[];
  avisos: string[];
};

export const LIMITES = {
  bytesPorArquivo: 200_000,
  bytesNoTotal: 2_000_000,
  arquivos: 300,
} as const;

const PASTAS_IGNORADAS = new Set([
  "node_modules", ".git", ".svn", ".hg", "dist", "build", "out", ".next", ".nuxt", "target", "bin", "obj",
  "vendor", "__pycache__", ".venv", "venv", "env", ".idea", ".vscode", "coverage", ".cache", ".turbo",
  ".gradle", ".dart_tool", ".pub-cache", "Pods",
  // Unreal / UEFN e Unity: gerado pelo editor, enorme e sem nada para ler
  "Intermediate", "Saved", "DerivedDataCache", "Binaries", "Library", "Temp", "Logs",
]);

/** Nome que denuncia segredo. Conferido pelo NOME, antes de abrir o arquivo. */
const SEGREDO = [
  /^\.env(\..*)?$/i,
  /\.(pem|key|pfx|p12|jks|keystore|ppk)$/i,
  /^id_(rsa|dsa|ecdsa|ed25519)(\.pub)?$/i,
  /^credentials?(\..*)?$/i,
  /^secrets?(\..*)?$/i,
  /^\.npmrc$/i,
  /^\.pypirc$/i,
  /^\.netrc$/i,
  /service[-_]?account.*\.json$/i,
];

const LINGUAGEM_POR_EXTENSAO: Record<string, string> = {
  js: "JavaScript", jsx: "JavaScript", mjs: "JavaScript", cjs: "JavaScript",
  ts: "TypeScript", tsx: "TypeScript", mts: "TypeScript", cts: "TypeScript",
  py: "Python", java: "Java", kt: "Kotlin", kts: "Kotlin", cs: "C#",
  cpp: "C++", cc: "C++", cxx: "C++", hpp: "C++", hh: "C++", c: "C", h: "C",
  go: "Go", rs: "Rust", php: "PHP", rb: "Ruby", swift: "Swift", dart: "Dart",
  sql: "SQL", sh: "Shell / Bash", bash: "Shell / Bash", ps1: "PowerShell", bat: "Batch", cmd: "Batch",
  verse: "Verse", lua: "Lua", gd: "GDScript", r: "R", scala: "Scala",
  html: "HTML", htm: "HTML", css: "CSS", scss: "SCSS", sass: "SCSS", less: "Less",
  vue: "Vue", svelte: "Svelte", astro: "Astro",
  json: "JSON", yml: "YAML", yaml: "YAML", toml: "TOML", xml: "XML", ini: "INI", cfg: "INI",
  md: "Markdown", mdx: "Markdown", txt: "Texto", gradle: "Gradle", prisma: "Prisma", graphql: "GraphQL",
};

const SEM_EXTENSAO: Record<string, string> = {
  dockerfile: "Dockerfile", makefile: "Makefile", procfile: "Procfile", gemfile: "Ruby", rakefile: "Ruby",
};

function nomeDoArquivo(caminho: string): string {
  return caminho.split("/").pop() ?? caminho;
}

/** Com "/" e sem "./" no começo — Windows manda "\". */
export function normalizarCaminho(caminho: string): string {
  return caminho.replace(/\\/g, "/").replace(/^\.\/+/, "").replace(/^\/+/, "");
}

export function ehSegredo(caminho: string): boolean {
  const nome = nomeDoArquivo(normalizarCaminho(caminho));
  return SEGREDO.some((padrao) => padrao.test(nome));
}

/** Alguma pasta do caminho é gerada/ignorada? */
export function emPastaIgnorada(caminho: string): boolean {
  const partes = normalizarCaminho(caminho).split("/");
  partes.pop();
  return partes.some((parte) => PASTAS_IGNORADAS.has(parte));
}

export function linguagemDoArquivo(caminho: string): string | null {
  const nome = nomeDoArquivo(normalizarCaminho(caminho)).toLowerCase();
  if (SEM_EXTENSAO[nome]) return SEM_EXTENSAO[nome]!;
  const ponto = nome.lastIndexOf(".");
  if (ponto <= 0) return null;
  return LINGUAGEM_POR_EXTENSAO[nome.slice(ponto + 1)] ?? null;
}

/** Vale ler? Segredo e pasta gerada não; só extensão de código ou texto conhecida. */
export function vaiLer(caminho: string, bytes: number): "ler" | "segredo" | "ignorar" {
  if (ehSegredo(caminho)) return "segredo";
  if (emPastaIgnorada(caminho) || bytes > LIMITES.bytesPorArquivo) return "ignorar";
  const nome = nomeDoArquivo(normalizarCaminho(caminho)).toLowerCase();
  // Arquivo de trava de dependência: enorme e sem nada para aprender.
  if (/^(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|poetry\.lock|cargo\.lock|composer\.lock|gemfile\.lock)$/.test(nome)) return "ignorar";
  if (/\.min\.(js|css)$/.test(nome)) return "ignorar";
  return linguagemDoArquivo(caminho) ? "ler" : "ignorar";
}

/** Conteúdo com byte nulo é binário mesmo com extensão de texto. */
export function pareceBinario(conteudo: string): boolean {
  return conteudo.slice(0, 8000).includes("\u0000");
}

/**
 * Ordem de leitura: o que explica o projeto primeiro.
 *
 * README e manifesto dizem o que é; ponto de entrada diz por onde começa; o
 * resto vem por profundidade. É nessa ordem que a LIA recebe quando não cabe
 * tudo no pedido.
 */
export function pesoDeImportancia(caminho: string): number {
  const c = normalizarCaminho(caminho).toLowerCase();
  const nome = nomeDoArquivo(c);
  const profundidade = c.split("/").length - 1;
  if (/^readme(\.|$)/.test(nome)) return 0;
  if (/^(package\.json|pyproject\.toml|requirements\.txt|cargo\.toml|go\.mod|pom\.xml|build\.gradle(\.kts)?|composer\.json|gemfile|.*\.uefnproject|.*\.csproj)$/.test(nome)) return 1;
  if (/^(main|index|app|server|program|__main__|game|manage)\.[a-z]+$/.test(nome)) return 2 + profundidade;
  if (/\.(md|txt|json|ya?ml|toml|ini|cfg|xml)$/.test(nome)) return 20 + profundidade;
  return 5 + profundidade;
}

export function ordenarPorImportancia<T extends { caminho: string }>(arquivos: T[]): T[] {
  return [...arquivos].sort((a, b) => pesoDeImportancia(a.caminho) - pesoDeImportancia(b.caminho) || a.caminho.localeCompare(b.caminho));
}

export function contarLinhas(conteudo: string): number {
  return conteudo ? conteudo.split("\n").length : 0;
}

/**
 * Monta o projeto a partir dos candidatos já lidos, aplicando os tetos.
 *
 * Quem lê (servidor ou navegador) só entrega caminho e conteúdo; os cortes
 * ficam aqui para os três jeitos de carregar se comportarem igual.
 */
export function montarProjeto(
  origem: OrigemDoProjeto,
  candidatos: Array<{ caminho: string; conteudo: string }>,
  extras: { omitidos?: number; segredosPulados?: string[]; avisos?: string[] } = {},
): ProjetoDeCodigo {
  let total = 0;
  let omitidos = extras.omitidos ?? 0;
  const arquivos: ArquivoDeCodigo[] = [];
  for (const candidato of ordenarPorImportancia(candidatos.map((c) => ({ ...c, caminho: normalizarCaminho(c.caminho) })))) {
    const linguagem = linguagemDoArquivo(candidato.caminho);
    const bytes = candidato.conteudo.length;
    if (!linguagem || pareceBinario(candidato.conteudo) || arquivos.length >= LIMITES.arquivos || total + bytes > LIMITES.bytesNoTotal) {
      omitidos += 1;
      continue;
    }
    total += bytes;
    arquivos.push({ caminho: candidato.caminho, linguagem, linhas: contarLinhas(candidato.conteudo), conteudo: candidato.conteudo });
  }
  const avisos = [...(extras.avisos ?? [])];
  if (omitidos > 0) avisos.push(`${omitidos} arquivo(s) ficaram de fora: gerados, binários, grandes demais ou além do limite de ${LIMITES.arquivos} arquivos.`);
  const segredosPulados = extras.segredosPulados ?? [];
  if (segredosPulados.length) avisos.push(`Não li ${segredosPulados.length} arquivo(s) com cara de segredo (${segredosPulados.slice(0, 3).join(", ")}${segredosPulados.length > 3 ? "…" : ""}): eles nunca vão para a IA.`);
  return {
    id: `${origem.tipo}:${origem.tipo === "github" ? `${origem.dono}/${origem.repo}@${origem.ramo}` : origem.tipo === "pasta" ? origem.raiz : origem.nome}`,
    origem,
    arquivos,
    omitidos,
    segredosPulados,
    avisos,
  };
}

/** O código com o número de cada linha, para a LIA citar a linha certa. */
export function numerarLinhas(conteudo: string, inicio = 1): string {
  const linhas = conteudo.split("\n");
  const largura = String(inicio + linhas.length - 1).length;
  return linhas.map((linha, i) => `${String(inicio + i).padStart(largura, " ")}| ${linha}`).join("\n");
}

/**
 * Lê o link do GitHub. Aceita o repositório, uma pasta (`/tree/ramo/...`) ou
 * um arquivo (`/blob/ramo/...`). O ramo é o primeiro pedaço depois de
 * tree/blob — ramo com "/" no nome fica para o padrão do repositório.
 */
export function lerLinkDoGithub(url: string): { dono: string; repo: string; ramo: string | null; subpasta: string } | null {
  let endereco: URL;
  try {
    endereco = new URL(url.trim().replace(/^(?!https?:\/\/)/, "https://"));
  } catch {
    return null;
  }
  if (!/^(www\.)?github\.com$/i.test(endereco.hostname)) return null;
  const partes = endereco.pathname.split("/").filter(Boolean);
  if (partes.length < 2) return null;
  const [dono, repoBruto, modo, ramo, ...resto] = partes;
  const repo = repoBruto!.replace(/\.git$/, "");
  if (!/^[\w.-]+$/.test(dono!) || !/^[\w.-]+$/.test(repo)) return null;
  if ((modo === "tree" || modo === "blob") && ramo) return { dono: dono!, repo, ramo, subpasta: resto.join("/") };
  return { dono: dono!, repo, ramo: null, subpasta: "" };
}
