/**
 * "Meu código": o projeto que o aluno mandou para a LIA estudar.
 *
 * O projeto fica em memória (pode ter 2 MB de código — não cabe no
 * localStorage junto com o resto). O que custou pedido à LIA — a visão geral
 * e a explicação de cada arquivo — fica guardado por projeto, para reabrir
 * sem gastar a cota de novo. A origem de pasta e GitHub também fica, para
 * "carregar de novo" com um clique depois de recarregar a página.
 */
import {
  LIMITES,
  lerLinkDoGithub,
  montarProjeto,
  normalizarCaminho,
  ordenarPorImportancia,
  vaiLer,
  type OrigemDoProjeto,
  type ProjetoDeCodigo,
} from "@shared/codigoArquivos";
import type { AreaId } from "./areas";
import { MODO_INDEPENDENTE } from "./runtimeMode";
import { lerZip } from "./lerZip";

export type Gravidade = "erro" | "risco" | "melhoria";

export type Problema = {
  arquivo: string;
  /** 0 quando a LIA não soube apontar a linha. */
  linha: number;
  gravidade: Gravidade;
  titulo: string;
  explicacao: string;
  comoCorrigir: string;
};

export type VisaoGeral = {
  resumo: string;
  tecnologias: string[];
  estrutura: Array<{ caminho: string; papel: string }>;
  comoRodar: string[];
  problemas: Problema[];
  proximosPassos: string[];
  conceitos: string[];
  em: number;
};

export type AnaliseDeArquivo = {
  resumo: string;
  partes: Array<{ linhas: string; explicacao: string }>;
  problemas: Problema[];
  conceitos: string[];
  /** A LIA leu só o começo de um arquivo grande demais. */
  cortado: boolean;
  em: number;
};

export type AnalisesDoProjeto = { visaoGeral?: VisaoGeral; arquivos: Record<string, AnaliseDeArquivo>; em: number };

/* ------------------------------ projeto atual ------------------------------ */

let atual: ProjetoDeCodigo | null = null;
const ouvintes: Array<(p: ProjetoDeCodigo | null) => void> = [];

export function projetoAtual(): ProjetoDeCodigo | null {
  return atual;
}

export function definirProjeto(projeto: ProjetoDeCodigo | null): void {
  atual = projeto;
  if (projeto && projeto.origem.tipo !== "arquivos" && !(MODO_INDEPENDENTE && projeto.origem.tipo === "pasta")) {
    guardar(CHAVE_ULTIMA, projeto.origem);
  }
  for (const ouvinte of ouvintes) ouvinte(atual);
}

export function assinarProjeto(ouvinte: (p: ProjetoDeCodigo | null) => void): () => void {
  ouvintes.push(ouvinte);
  return () => {
    const i = ouvintes.indexOf(ouvinte);
    if (i >= 0) ouvintes.splice(i, 1);
  };
}

/* ---------------------------------- fontes -------------------------------- */

async function pedirAoServidor(rota: string, corpo: unknown): Promise<ProjetoDeCodigo> {
  let resposta: Response;
  try {
    resposta = await fetch(rota, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  } catch {
    throw new Error("Não consegui falar com o ASTRASCHOOL nesta máquina. Veja se a janela preta do atalho continua aberta.");
  }
  const dados = (await resposta.json().catch(() => ({}))) as ProjetoDeCodigo & { error?: string };
  if (!resposta.ok) throw new Error(dados.error || "Não consegui ler esse código agora.");
  return dados;
}

export function carregarPasta(caminho: string): Promise<ProjetoDeCodigo> {
  if (MODO_INDEPENDENTE) {
    return Promise.reject(new Error("No celular independente não dá para ler uma pasta do PC pelo caminho. Escolha os arquivos/pasta neste aparelho ou use um repositório público do GitHub."));
  }
  return pedirAoServidor("/api/codigo/pasta", { caminho });
}

async function jsonDoGithubDireto(url: string): Promise<unknown> {
  let resposta: Response;
  try {
    resposta = await fetch(url, {
      headers: { Accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(15_000),
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
  } catch {
    throw new Error("Não consegui falar com o GitHub a partir deste aparelho. Confira a internet e tente de novo.");
  }
  if (resposta.status === 404) throw new Error("Não achei esse repositório público. Confira o link; repositório privado não abre sem conta/token.");
  if (resposta.status === 403 || resposta.status === 429) {
    throw new Error("O GitHub limitou as consultas públicas deste aparelho por enquanto (60 por hora sem conta). Espere um pouco ou envie os arquivos direto.");
  }
  if (!resposta.ok) throw new Error(`O GitHub respondeu ${resposta.status}. Tente de novo em instantes.`);
  return resposta.json();
}

async function emLotes<T, R>(itens: T[], limite: number, tarefa: (item: T) => Promise<R>): Promise<R[]> {
  const saida: R[] = new Array(itens.length);
  let proximo = 0;
  await Promise.all(Array.from({ length: Math.min(limite, itens.length) }, async () => {
    while (proximo < itens.length) {
      const i = proximo++;
      saida[i] = await tarefa(itens[i]!);
    }
  }));
  return saida;
}

/** GitHub público direto do celular, com as mesmas travas de segredo/tamanho. */
export async function carregarGithubDireto(url: string): Promise<ProjetoDeCodigo> {
  const link = lerLinkDoGithub(url);
  if (!link) throw new Error("Isso não parece um link do GitHub. Use algo como https://github.com/usuario/repositorio");
  const base = `https://api.github.com/repos/${link.dono}/${link.repo}`;
  const ramo = link.ramo ?? String(((await jsonDoGithubDireto(base)) as { default_branch?: string }).default_branch ?? "main");
  const arvore = (await jsonDoGithubDireto(`${base}/git/trees/${encodeURIComponent(ramo)}?recursive=1`)) as {
    tree?: Array<{ path?: string; type?: string; size?: number }>;
    truncated?: boolean;
  };
  const prefixo = link.subpasta ? normalizarCaminho(link.subpasta) : "";
  const candidatos: Array<{ caminho: string; tamanho: number }> = [];
  const segredos: string[] = [];
  let ignorados = 0;
  for (const item of arvore.tree ?? []) {
    if (item.type !== "blob" || typeof item.path !== "string") continue;
    if (prefixo && item.path !== prefixo && !item.path.startsWith(`${prefixo}/`)) continue;
    const decisao = vaiLer(item.path, item.size ?? 0);
    if (decisao === "segredo") segredos.push(item.path);
    else if (decisao === "ler") candidatos.push({ caminho: item.path, tamanho: item.size ?? 0 });
    else ignorados += 1;
  }
  if (!candidatos.length) throw new Error("Não achei arquivo de código nesse link público.");
  let total = 0;
  const escolhidos = ordenarPorImportancia(candidatos).slice(0, LIMITES.arquivos).filter((arquivo) => {
    if (total + arquivo.tamanho > LIMITES.bytesNoTotal) return false;
    total += arquivo.tamanho;
    return true;
  });
  const lidos = (await emLotes(escolhidos, 8, async (arquivo) => {
    const caminho = arquivo.caminho.split("/").map(encodeURIComponent).join("/");
    try {
      const resposta = await fetch(
        `https://raw.githubusercontent.com/${link.dono}/${link.repo}/${encodeURIComponent(ramo)}/${caminho}`,
        { signal: AbortSignal.timeout(15_000), credentials: "omit", referrerPolicy: "no-referrer" },
      );
      return resposta.ok ? { caminho: arquivo.caminho, conteudo: await resposta.text() } : null;
    } catch {
      return null;
    }
  })).filter((arquivo): arquivo is { caminho: string; conteudo: string } => arquivo !== null);
  if (!lidos.length) throw new Error("O GitHub listou o repositório, mas não entregou os arquivos agora. Tente de novo ou envie os arquivos direto.");
  const avisos = arvore.truncated ? ["O repositório é grande demais para a lista completa do GitHub: li só uma parte."] : [];
  const nome = prefixo ? `${link.repo}/${prefixo}` : link.repo;
  return montarProjeto(
    { tipo: "github", nome, dono: link.dono, repo: link.repo, ramo, url: `https://github.com/${link.dono}/${link.repo}` },
    lidos,
    { omitidos: ignorados + (candidatos.length - lidos.length), segredosPulados: segredos, avisos },
  );
}

export function carregarGithub(url: string): Promise<ProjetoDeCodigo> {
  return MODO_INDEPENDENTE ? carregarGithubDireto(url) : pedirAoServidor("/api/codigo/github", { url });
}

/** Os arquivos escolhidos no navegador (um, vários ou uma pasta inteira). */
export async function carregarArquivosDoNavegador(arquivos: File[]): Promise<ProjetoDeCodigo> {
  const caminhoDe = (f: File) => normalizarCaminho((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name);
  // Pasta escolhida vem com o nome dela na frente de cada caminho: tira, e vira o nome do projeto.
  const caminhos = arquivos.map(caminhoDe);
  const primeiraPasta = caminhos[0]?.includes("/") ? caminhos[0].split("/")[0]! : null;
  const todosNaMesma = primeiraPasta !== null && caminhos.every((c) => c.startsWith(`${primeiraPasta}/`));
  const segredos: string[] = [];
  let ignorados = 0;
  const candidatos: Array<{ caminho: string; conteudo: string }> = [];
  for (const arquivo of arquivos) {
    // Um .zip é uma pasta inteira empacotada: abre aqui no aparelho, com as
    // mesmas travas (segredo nem é descomprimido).
    if (/\.zip$/i.test(arquivo.name)) {
      const doZip = await lerZip(arquivo);
      candidatos.push(...doZip.candidatos);
      segredos.push(...doZip.segredos);
      ignorados += doZip.ignorados;
      continue;
    }
    const caminho = todosNaMesma ? caminhoDe(arquivo).slice(primeiraPasta!.length + 1) : caminhoDe(arquivo);
    const decisao = vaiLer(caminho, arquivo.size);
    if (decisao === "segredo") { segredos.push(caminho); continue; }
    if (decisao === "ignorar") { ignorados += 1; continue; }
    candidatos.push({ caminho, conteudo: await arquivo.text() });
  }
  if (!candidatos.length) {
    throw new Error(segredos.length ? "Só vieram arquivos de senha ou chave — e esses não são lidos." : "Nenhum desses arquivos parece código.");
  }
  const zipUnico = arquivos.length === 1 && /\.zip$/i.test(arquivos[0]!.name)
    ? arquivos[0]!.name.replace(/\.zip$/i, "")
    : null;
  const nome = zipUnico ?? (todosNaMesma ? primeiraPasta! : candidatos.length === 1 ? candidatos[0]!.caminho : `${candidatos.length} arquivos`);
  return montarProjeto({ tipo: "arquivos", nome }, candidatos, { omitidos: ignorados, segredosPulados: segredos });
}

/* -------------------------------- análises -------------------------------- */

const CHAVE_ANALISES = "astraschool.meucodigo.analises";
const CHAVE_ULTIMA = "astraschool.meucodigo.ultima";
/** Projetos lembrados: o resto sai, o mais antigo primeiro. */
const MAX_PROJETOS = 10;

function ler<T>(chave: string): T | null {
  if (typeof window === "undefined") return null;
  try { return JSON.parse(window.localStorage.getItem(chave) ?? "null") as T | null; } catch { return null; }
}

function guardar(chave: string, valor: unknown): void {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(chave, JSON.stringify(valor)); } catch { /* cheio: perde só o cache */ }
}

export function lerAnalises(projetoId: string): AnalisesDoProjeto {
  const todas = ler<Record<string, AnalisesDoProjeto>>(CHAVE_ANALISES) ?? {};
  return todas[projetoId] ?? { arquivos: {}, em: 0 };
}

function mudarAnalises(projetoId: string, mudanca: (a: AnalisesDoProjeto) => AnalisesDoProjeto): AnalisesDoProjeto {
  const todas = ler<Record<string, AnalisesDoProjeto>>(CHAVE_ANALISES) ?? {};
  const nova = { ...mudanca(todas[projetoId] ?? { arquivos: {}, em: 0 }), em: Date.now() };
  const entradas = Object.entries({ ...todas, [projetoId]: nova }).sort(([, a], [, b]) => b.em - a.em).slice(0, MAX_PROJETOS);
  guardar(CHAVE_ANALISES, Object.fromEntries(entradas));
  return nova;
}

export function salvarVisaoGeral(projetoId: string, visao: VisaoGeral): AnalisesDoProjeto {
  return mudarAnalises(projetoId, (a) => ({ ...a, visaoGeral: visao }));
}

export function salvarAnaliseDeArquivo(projetoId: string, caminho: string, analise: AnaliseDeArquivo): AnalisesDoProjeto {
  return mudarAnalises(projetoId, (a) => ({ ...a, arquivos: { ...a.arquivos, [caminho]: analise } }));
}

/** A última pasta ou repositório, para recarregar depois de a página ser recarregada. */
export function ultimaOrigem(): Exclude<OrigemDoProjeto, { tipo: "arquivos" }> | null {
  const origem = ler<Exclude<OrigemDoProjeto, { tipo: "arquivos" }>>(CHAVE_ULTIMA);
  // Uma origem de pasta do PC não pode ressuscitar no celular independente.
  if (MODO_INDEPENDENTE && origem?.tipo === "pasta") return null;
  return origem;
}

/* --------------------------------- detalhes ------------------------------- */

/**
 * Para onde leva um problema: o arquivo, na linha, no VS Code (pasta local)
 * ou no GitHub. Arquivo mandado pelo navegador não tem caminho no disco.
 */
export function linkParaLinha(origem: OrigemDoProjeto, caminho: string, linha: number): { rotulo: string; url: string } | null {
  if (origem.tipo === "pasta") {
    if (MODO_INDEPENDENTE) return null;
    const raiz = origem.raiz.replace(/\\/g, "/").replace(/\/$/, "");
    return { rotulo: "Abrir no VS Code", url: `vscode://file/${encodeURI(`${raiz}/${caminho}`)}${linha > 0 ? `:${linha}` : ""}` };
  }
  if (origem.tipo === "github") {
    return { rotulo: "Ver no GitHub", url: `${origem.url}/blob/${encodeURIComponent(origem.ramo)}/${caminho.split("/").map(encodeURIComponent).join("/")}${linha > 0 ? `#L${linha}` : ""}` };
  }
  return null;
}

/** Projeto com Verse é de UEFN; o resto, de engenharia. */
export function areaDoProjeto(projeto: ProjetoDeCodigo): AreaId {
  return projeto.arquivos.some((a) => a.linguagem === "Verse") ? "uefn" : "engenharia";
}

const NAO_E_LINGUAGEM = new Set(["Markdown", "JSON", "YAML", "TOML", "XML", "INI", "Texto", "HTML", "CSS", "SCSS", "Less"]);

/** A linguagem com mais linhas, sem contar documentação e configuração. */
export function linguagemPrincipal(projeto: ProjetoDeCodigo): string {
  const linhas = new Map<string, number>();
  for (const a of projeto.arquivos) {
    if (!NAO_E_LINGUAGEM.has(a.linguagem)) linhas.set(a.linguagem, (linhas.get(a.linguagem) ?? 0) + a.linhas);
  }
  const ordem = Array.from(linhas.entries()).sort((a, b) => b[1] - a[1]);
  return ordem[0]?.[0] ?? projeto.arquivos[0]?.linguagem ?? "JavaScript";
}
