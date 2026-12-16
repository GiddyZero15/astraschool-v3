import type { Express, Request, Response } from "express";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { LIMITES, emPastaIgnorada, lerLinkDoGithub, montarProjeto, normalizarCaminho, ordenarPorImportancia, vaiLer, type ProjetoDeCodigo } from "../shared/codigoArquivos";

/**
 * De onde vem o código do aluno, além dos arquivos que ele manda pelo navegador:
 *
 * - Uma pasta do computador — a mesma que ele abre no VS Code. O servidor roda
 *   na máquina dele, então lê direto do disco, e os erros podem apontar o
 *   arquivo e a linha para abrir no VS Code.
 * - Um repositório público do GitHub, pelo link.
 *
 * Só leitura, só texto de código, nunca segredo (regras em
 * shared/codigoArquivos.ts). A rota só atende a própria tela do app
 * (server/localGuard.ts): outro site não consegue mandar ler uma pasta.
 */

/** Teto de entradas visitadas: apontar para "C:\" não pode varrer o disco inteiro. */
const MAX_VISITADOS = 20_000;
const MAX_PROFUNDIDADE = 12;

export class ErroDeFonte extends Error {
  constructor(readonly status: number, mensagem: string) {
    super(mensagem);
  }
}

export async function lerPasta(caminhoBruto: string): Promise<ProjetoDeCodigo> {
  const caminho = caminhoBruto.trim().replace(/^"(.*)"$/, "$1");
  if (!caminho) throw new ErroDeFonte(400, "Escreva o caminho da pasta.");
  const raiz = path.resolve(caminho);
  let info;
  try {
    info = await stat(raiz);
  } catch {
    throw new ErroDeFonte(404, "Não achei essa pasta neste computador. Confira o caminho (no VS Code: botão direito na pasta → Copiar caminho).");
  }

  // Um arquivo só também vale: vira um projeto de um arquivo.
  if (info.isFile()) {
    const nome = path.basename(raiz);
    const decisao = vaiLer(nome, info.size);
    if (decisao === "segredo") throw new ErroDeFonte(400, "Esse arquivo parece guardar senha ou chave. Ele não é lido nem enviado para a IA.");
    if (decisao === "ignorar") throw new ErroDeFonte(400, "Esse arquivo não parece código (ou é grande demais).");
    return montarProjeto({ tipo: "pasta", nome, raiz: path.dirname(raiz) }, [{ caminho: nome, conteudo: await readFile(raiz, "utf8") }]);
  }
  if (!info.isDirectory()) throw new ErroDeFonte(400, "Esse caminho não é uma pasta nem um arquivo.");

  const candidatos: Array<{ caminho: string; tamanho: number }> = [];
  const segredos: string[] = [];
  let ignorados = 0;
  let visitados = 0;
  const pilha: Array<{ absoluto: string; relativo: string; profundidade: number }> = [{ absoluto: raiz, relativo: "", profundidade: 0 }];
  while (pilha.length && visitados < MAX_VISITADOS) {
    const atual = pilha.pop()!;
    let entradas;
    try {
      entradas = await readdir(atual.absoluto, { withFileTypes: true });
    } catch {
      continue; // pasta sem permissão: segue com o resto
    }
    for (const entrada of entradas) {
      visitados += 1;
      const relativo = atual.relativo ? `${atual.relativo}/${entrada.name}` : entrada.name;
      const absoluto = path.join(atual.absoluto, entrada.name);
      if (entrada.isDirectory()) {
        // Pasta gerada (node_modules, Intermediate…) nem é aberta.
        if (atual.profundidade < MAX_PROFUNDIDADE && !emPastaIgnorada(`${relativo}/arquivo`)) pilha.push({ absoluto, relativo, profundidade: atual.profundidade + 1 });
        continue;
      }
      if (!entrada.isFile()) continue;
      let tamanho = 0;
      try { tamanho = (await stat(absoluto)).size; } catch { continue; }
      const decisao = vaiLer(relativo, tamanho);
      if (decisao === "segredo") segredos.push(relativo);
      else if (decisao === "ler") candidatos.push({ caminho: relativo, tamanho });
      else ignorados += 1;
    }
  }

  const escolhidos = ordenarPorImportancia(candidatos).slice(0, LIMITES.arquivos);
  const lidos: Array<{ caminho: string; conteudo: string }> = [];
  let total = 0;
  for (const arquivo of escolhidos) {
    if (total + arquivo.tamanho > LIMITES.bytesNoTotal) continue;
    try {
      lidos.push({ caminho: arquivo.caminho, conteudo: await readFile(path.join(raiz, ...arquivo.caminho.split("/")), "utf8") });
      total += arquivo.tamanho;
    } catch { /* sumiu ou travado: fica de fora */ }
  }
  if (!lidos.length) {
    throw new ErroDeFonte(400, segredos.length
      ? "Nessa pasta só achei arquivos de senha ou chave — e esses não são lidos."
      : "Não achei arquivo de código nessa pasta.");
  }
  const avisos = visitados >= MAX_VISITADOS ? ["A pasta é muito grande: li só uma parte. Aponte para a pasta do projeto, não para o disco inteiro."] : [];
  return montarProjeto({ tipo: "pasta", nome: path.basename(raiz) || raiz, raiz }, lidos, {
    omitidos: ignorados + (candidatos.length - lidos.length),
    segredosPulados: segredos,
    avisos,
  });
}

type ArvoreDoGithub = { tree?: Array<{ path?: string; type?: string; size?: number }>; truncated?: boolean };

function cabecalhosDoGithub(env: NodeJS.ProcessEnv): Record<string, string> {
  return {
    Accept: "application/vnd.github+json",
    "User-Agent": "ASTRASCHOOL",
    // Opcional: com um token no .env.local dá para ler repositório privado e
    // o limite sobe de 60 para 5000 consultas por hora.
    ...(env.GITHUB_TOKEN ? { Authorization: `Bearer ${env.GITHUB_TOKEN}` } : {}),
  };
}

async function jsonDoGithub(url: string, buscar: typeof fetch, env: NodeJS.ProcessEnv): Promise<unknown> {
  const resposta = await buscar(url, { headers: cabecalhosDoGithub(env), signal: AbortSignal.timeout(15_000) });
  if (resposta.status === 404) throw new ErroDeFonte(404, "Não achei esse repositório no GitHub. Ele é público? (Privado só com GITHUB_TOKEN no .env.local.)");
  if (resposta.status === 403 || resposta.status === 429) throw new ErroDeFonte(429, "O GitHub limita 60 consultas por hora sem conta. Espere um pouco ou ponha um GITHUB_TOKEN no .env.local.");
  if (!resposta.ok) throw new ErroDeFonte(502, `O GitHub respondeu ${resposta.status}. Tente de novo em instantes.`);
  return resposta.json();
}

/** Busca com no máximo `limite` ao mesmo tempo. */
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

export async function lerGithub(url: string, buscar: typeof fetch = fetch, env: NodeJS.ProcessEnv = process.env): Promise<ProjetoDeCodigo> {
  const link = lerLinkDoGithub(url);
  if (!link) throw new ErroDeFonte(400, "Isso não parece um link do GitHub. Use algo como https://github.com/usuario/repositorio");
  const base = `https://api.github.com/repos/${link.dono}/${link.repo}`;
  const ramo = link.ramo ?? String(((await jsonDoGithub(base, buscar, env)) as { default_branch?: string }).default_branch ?? "main");
  const arvore = (await jsonDoGithub(`${base}/git/trees/${encodeURIComponent(ramo)}?recursive=1`, buscar, env)) as ArvoreDoGithub;

  const prefixo = link.subpasta ? normalizarCaminho(link.subpasta) : "";
  const candidatos: Array<{ caminho: string; tamanho: number }> = [];
  const segredos: string[] = [];
  let ignorados = 0;
  for (const item of arvore.tree ?? []) {
    if (item.type !== "blob" || typeof item.path !== "string") continue;
    // Link de pasta ou de arquivo: só o que está dentro dele.
    if (prefixo && item.path !== prefixo && !item.path.startsWith(`${prefixo}/`)) continue;
    const decisao = vaiLer(item.path, item.size ?? 0);
    if (decisao === "segredo") segredos.push(item.path);
    else if (decisao === "ler") candidatos.push({ caminho: item.path, tamanho: item.size ?? 0 });
    else ignorados += 1;
  }
  if (!candidatos.length) throw new ErroDeFonte(400, "Não achei arquivo de código nesse link.");

  let total = 0;
  const escolhidos = ordenarPorImportancia(candidatos).slice(0, LIMITES.arquivos).filter((a) => {
    if (total + a.tamanho > LIMITES.bytesNoTotal) return false;
    total += a.tamanho;
    return true;
  });
  const lidos = (await emLotes(escolhidos, 8, async (arquivo) => {
    const caminho = arquivo.caminho.split("/").map(encodeURIComponent).join("/");
    try {
      const resposta = await buscar(`https://raw.githubusercontent.com/${link.dono}/${link.repo}/${encodeURIComponent(ramo)}/${caminho}`, { signal: AbortSignal.timeout(15_000), headers: { "User-Agent": "ASTRASCHOOL" } });
      return resposta.ok ? { caminho: arquivo.caminho, conteudo: await resposta.text() } : null;
    } catch {
      return null;
    }
  })).filter((a): a is { caminho: string; conteudo: string } => a !== null);

  const avisos = arvore.truncated ? ["O repositório é grande demais para a lista completa do GitHub: li só uma parte."] : [];
  const nome = prefixo ? `${link.repo}/${prefixo}` : link.repo;
  return montarProjeto({ tipo: "github", nome, dono: link.dono, repo: link.repo, ramo, url: `https://github.com/${link.dono}/${link.repo}` }, lidos, {
    omitidos: ignorados + (candidatos.length - lidos.length),
    segredosPulados: segredos,
    avisos,
  });
}

function responderErro(res: Response, erro: unknown, padrao: string) {
  if (erro instanceof ErroDeFonte) return res.status(erro.status).json({ error: erro.message });
  console.warn(`[codigo] ${erro instanceof Error ? erro.message : String(erro)}`);
  return res.status(500).json({ error: padrao });
}

export function registerCodigoRoutes(app: Express) {
  app.post("/api/codigo/pasta", async (req: Request, res: Response) => {
    const caminho = (req.body as { caminho?: unknown } | undefined)?.caminho;
    if (typeof caminho !== "string") return res.status(400).json({ error: "Escreva o caminho da pasta." });
    try {
      res.json(await lerPasta(caminho));
    } catch (erro) {
      responderErro(res, erro, "Não consegui ler essa pasta agora.");
    }
  });

  app.post("/api/codigo/github", async (req: Request, res: Response) => {
    const url = (req.body as { url?: unknown } | undefined)?.url;
    if (typeof url !== "string") return res.status(400).json({ error: "Cole o link do repositório." });
    try {
      res.json(await lerGithub(url));
    } catch (erro) {
      responderErro(res, erro, "Não consegui ler esse repositório agora.");
    }
  });
}
