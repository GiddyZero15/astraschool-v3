import type { Express, Request, Response } from "express";
import { cp, mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { pastaDeDados } from "./cerebroStore";

/**
 * O cofre do aluno: tudo o que ele construiu, em arquivo na pasta do app.
 *
 * Os cursos, a prática, o caderno, a carteira — tudo isso morava só no
 * localStorage, e ali há três jeitos de perder sem aviso:
 * - o navegador apaga dados quando quer (limpeza, modo privado, perfil novo);
 * - cada porta tem o seu localStorage: se a 3020 está ocupada o app abre na
 *   3021 e os cursos "somem";
 * - o localStorage tem teto (~5 MB). Todos os cursos ficam numa chave só;
 *   quando ela passa do teto, a aula que acabou de gastar a cota da LIA
 *   simplesmente não é gravada.
 *
 * Aqui cada chave vira um arquivo em `dados/aluno/`, com a hora da última
 * mudança. O navegador continua sendo onde a tela lê e escreve; o arquivo é a
 * cópia que não some. Antes da primeira gravação do dia, o estado anterior vai
 * para `dados/backup/AAAA-MM-DD/` — um curso estragado hoje ainda existe
 * inteiro no backup de ontem.
 */

/** Só nome de chave do app: nada de barra, ponto-ponto ou caminho. */
const CHAVE_VALIDA = /^[a-z0-9][a-z0-9._-]{0,79}$/i;
/** Teto por chave. O corpo do pedido já é limitado pelo servidor. */
const LIMITE_BYTES = 30 * 1024 * 1024;
/** Quantos backups de cada tipo ficam; os mais antigos saem. */
const MAX_BACKUPS = 10;
const NOME_DE_BACKUP = /^\d{4}-\d{2}-\d{2}(T\d{2}-\d{2}-\d{2}-antes-de-(restaurar|encolher))?$/;
/** A partir de que tamanho um encolhimento brusco merece cópia. */
const TAMANHO_QUE_IMPORTA = 2000;
/** Ficou com menos que isto do que era: guarda o anterior antes. */
const FRACAO_DE_ENCOLHIMENTO = 0.6;

export type ItemDoCofre = { em: number; valor: string | null };
export type IndiceDoCofre = Record<string, { em: number; tamanho: number }>;

export const chaveValida = (chave: unknown): chave is string =>
  typeof chave === "string" && CHAVE_VALIDA.test(chave) && !chave.includes("..");

export const pastaDoCofre = (dados = pastaDeDados()) => path.join(dados, "aluno");
export const pastaDeBackups = (dados = pastaDeDados()) => path.join(dados, "backup");

const arquivoDa = (pasta: string, chave: string) => path.join(pasta, `${chave}.json`);

function lerItem(texto: string): ItemDoCofre | null {
  try {
    const item = JSON.parse(texto) as Partial<ItemDoCofre> | null;
    if (!item || typeof item.em !== "number" || !Number.isFinite(item.em)) return null;
    if (item.valor !== null && typeof item.valor !== "string") return null;
    return { em: item.em, valor: item.valor };
  } catch {
    return null;
  }
}

export async function lerDoCofre(chave: string, dados = pastaDeDados()): Promise<ItemDoCofre | null> {
  if (!chaveValida(chave)) return null;
  try {
    return lerItem(await readFile(arquivoDa(pastaDoCofre(dados), chave), "utf8"));
  } catch {
    return null;
  }
}

/** O que há no cofre e de quando é — sem o conteúdo, que pode ser grande. */
export async function indiceDoCofre(dados = pastaDeDados()): Promise<IndiceDoCofre> {
  const pasta = pastaDoCofre(dados);
  const indice: IndiceDoCofre = {};
  let nomes: string[] = [];
  try {
    nomes = await readdir(pasta);
  } catch {
    return indice;
  }
  for (const nome of nomes) {
    if (!nome.endsWith(".json")) continue;
    const chave = nome.slice(0, -".json".length);
    if (!chaveValida(chave)) continue;
    const item = await lerDoCofre(chave, dados);
    // Arquivo ilegível fica de fora: quem tiver a chave no navegador regrava.
    if (item) indice[chave] = { em: item.em, tamanho: item.valor?.length ?? 0 };
  }
  return indice;
}

const doisDigitos = (n: number) => `${n}`.padStart(2, "0");
/** A data local: o backup "de ontem" é o de ontem para quem usa, não em UTC. */
export function diaDe(agora: Date): string {
  return `${agora.getFullYear()}-${doisDigitos(agora.getMonth() + 1)}-${doisDigitos(agora.getDate())}`;
}

export async function listarBackups(dados = pastaDeDados()): Promise<string[]> {
  try {
    return (await readdir(pastaDeBackups(dados))).filter((nome) => NOME_DE_BACKUP.test(nome)).sort().reverse();
  } catch {
    return [];
  }
}

/** Os diários e as cópias de emergência têm cada um a sua cota: um não expulsa o outro. */
async function aparar(dados: string): Promise<void> {
  const todos = await listarBackups(dados);
  const diarios = todos.filter((nome) => nome.length === 10);
  const emergencia = todos.filter((nome) => nome.length > 10);
  for (const nome of [...diarios.slice(MAX_BACKUPS), ...emergencia.slice(MAX_BACKUPS)]) {
    await rm(path.join(pastaDeBackups(dados), nome), { recursive: true, force: true });
  }
}

const horaDe = (agora: Date) => `${doisDigitos(agora.getHours())}-${doisDigitos(agora.getMinutes())}-${doisDigitos(agora.getSeconds())}`;

async function existe(caminho: string): Promise<boolean> {
  try {
    await stat(caminho);
    return true;
  } catch {
    return false;
  }
}

/**
 * Guarda o estado de ANTES da primeira mudança do dia.
 *
 * Uma vez por chave por dia: o backup de hoje é como a chave estava quando o
 * dia começou. Copiar a cada gravação guardaria justamente a versão estragada.
 */
async function guardarBackupDoDia(chave: string, dados: string, agora: Date): Promise<void> {
  const atual = arquivoDa(pastaDoCofre(dados), chave);
  if (!(await existe(atual))) return;
  const pasta = path.join(pastaDeBackups(dados), diaDe(agora));
  const destino = arquivoDa(pasta, chave);
  if (await existe(destino)) return;
  await mkdir(pasta, { recursive: true });
  await cp(atual, destino);
  await aparar(dados);
}

/**
 * O alarme contra perda silenciosa: o valor novo é MUITO menor que o anterior.
 *
 * Pode ser o aluno apagando módulos — ou um defeito, ou um navegador vazio
 * gravando por cima de tudo. O servidor não sabe qual; guardar o anterior
 * custa um arquivo e cobre os três casos.
 */
async function guardarSeEncolheu(chave: string, anterior: ItemDoCofre, novo: ItemDoCofre, dados: string, agora: Date): Promise<void> {
  const antes = anterior.valor?.length ?? 0;
  const depois = novo.valor?.length ?? 0;
  if (antes < TAMANHO_QUE_IMPORTA || depois >= antes * FRACAO_DE_ENCOLHIMENTO) return;
  const pasta = path.join(pastaDeBackups(dados), `${diaDe(agora)}T${horaDe(agora)}-antes-de-encolher`);
  await mkdir(pasta, { recursive: true });
  await writeFile(arquivoDa(pasta, chave), JSON.stringify(anterior), "utf8");
  await aparar(dados);
}

export type ResultadoDaGravacao = { ok: true } | { ok: false; motivo: "antigo"; em: number };

/**
 * Grava uma chave, desde que não seja mais velha do que a que já está lá.
 *
 * Duas portas abertas ao mesmo tempo têm cada uma o seu navegador: sem essa
 * conferência, a que ficou parada desde ontem gravaria o estado velho por cima
 * do de hoje.
 */
export async function gravarNoCofre(chave: string, item: ItemDoCofre, dados = pastaDeDados(), agora = new Date()): Promise<ResultadoDaGravacao> {
  const existente = await lerDoCofre(chave, dados);
  if (existente && existente.em > item.em) return { ok: false, motivo: "antigo", em: existente.em };
  // Regravar o mesmo conteúdo não muda nada — nem merece backup.
  if (existente && existente.em === item.em && existente.valor === item.valor) return { ok: true };
  const pasta = pastaDoCofre(dados);
  await mkdir(pasta, { recursive: true });
  await guardarBackupDoDia(chave, dados, agora);
  if (existente) await guardarSeEncolheu(chave, existente, item, dados, agora);
  const destino = arquivoDa(pasta, chave);
  // Temporário + troca de nome: desligou no meio, fica o arquivo anterior inteiro.
  const temporario = `${destino}.${process.pid}.tmp`;
  await writeFile(temporario, JSON.stringify(item), "utf8");
  await rename(temporario, destino);
  return { ok: true };
}

/**
 * Volta o cofre para um backup.
 *
 * O estado de agora é guardado antes, como mais um backup: restaurar o dia
 * errado não pode custar o que o aluno tinha.
 * Cada chave restaurada ganha a hora de agora — assim ela vence a cópia que
 * está no navegador, em qualquer porta.
 */
export async function restaurarBackup(nome: string, dados = pastaDeDados(), agora = new Date()): Promise<string[]> {
  if (!NOME_DE_BACKUP.test(nome)) throw new Error("Backup desconhecido.");
  const origem = path.join(pastaDeBackups(dados), nome);
  let arquivos: string[];
  try {
    arquivos = (await readdir(origem)).filter((n) => n.endsWith(".json"));
  } catch {
    throw new Error("Backup desconhecido.");
  }
  const cofre = pastaDoCofre(dados);
  if (await existe(cofre)) {
    await cp(cofre, path.join(pastaDeBackups(dados), `${diaDe(agora)}T${horaDe(agora)}-antes-de-restaurar`), { recursive: true });
  }
  await mkdir(cofre, { recursive: true });
  const restauradas: string[] = [];
  for (const arquivo of arquivos) {
    const chave = arquivo.slice(0, -".json".length);
    if (!chaveValida(chave)) continue;
    let item: ItemDoCofre | null = null;
    try {
      item = lerItem(await readFile(path.join(origem, arquivo), "utf8"));
    } catch { /* arquivo do backup ilegível: pula só ele */ }
    if (!item) continue;
    const destino = arquivoDa(cofre, chave);
    const temporario = `${destino}.${process.pid}.tmp`;
    await writeFile(temporario, JSON.stringify({ em: agora.getTime(), valor: item.valor }), "utf8");
    await rename(temporario, destino);
    restauradas.push(chave);
  }
  await aparar(dados);
  return restauradas;
}

export function registerCofreRoutes(app: Express) {
  app.get("/api/cofre", async (_req: Request, res: Response) => {
    res.json({ chaves: await indiceDoCofre(), backups: await listarBackups(), pasta: pastaDeDados() });
  });

  app.get("/api/cofre/item", async (req: Request, res: Response) => {
    const chave = req.query.chave;
    if (!chaveValida(chave)) return res.status(400).json({ error: "Chave inválida." });
    const item = await lerDoCofre(chave);
    if (!item) return res.status(404).json({ error: "Não há isso no cofre." });
    res.json(item);
  });

  app.put("/api/cofre/item", async (req: Request, res: Response) => {
    const corpo = (req.body ?? {}) as { chave?: unknown; em?: unknown; valor?: unknown };
    if (!chaveValida(corpo.chave)) return res.status(400).json({ error: "Chave inválida." });
    if (typeof corpo.em !== "number" || !Number.isFinite(corpo.em)) return res.status(400).json({ error: "Falta a hora da mudança." });
    if (corpo.valor !== null && typeof corpo.valor !== "string") return res.status(400).json({ error: "O valor precisa ser texto." });
    if (corpo.valor && corpo.valor.length > LIMITE_BYTES) return res.status(413).json({ error: "Isso passou do tamanho máximo do cofre." });
    try {
      const resultado = await gravarNoCofre(corpo.chave, { em: corpo.em, valor: corpo.valor });
      if (!resultado.ok) return res.status(409).json({ error: "O cofre tem uma versão mais nova.", em: resultado.em });
      res.status(204).end();
    } catch (erro) {
      console.warn(`[cofre] não consegui gravar ${corpo.chave}: ${erro instanceof Error ? erro.message : String(erro)}`);
      res.status(500).json({ error: "Não consegui guardar no cofre agora." });
    }
  });

  app.post("/api/cofre/restaurar", async (req: Request, res: Response) => {
    const nome = (req.body as { backup?: unknown } | undefined)?.backup;
    if (typeof nome !== "string") return res.status(400).json({ error: "Diga qual backup restaurar." });
    try {
      res.json({ restauradas: await restaurarBackup(nome) });
    } catch (erro) {
      res.status(400).json({ error: erro instanceof Error ? erro.message : "Não consegui restaurar." });
    }
  });
}
