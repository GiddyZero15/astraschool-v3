import type { Express, Request, Response } from "express";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Onde o Cérebro da LIA mora de verdade: um arquivo na pasta do app.
 *
 * Todo o resto do aluno fica no localStorage, e isso tem dois furos que um
 * cérebro não pode ter: o navegador apaga dados quando quer, e cada porta tem
 * o seu localStorage — quando a 3020 está ocupada o app abre na 3021 e tudo
 * "some". Uma memória que some sozinha não aprende nada com o tempo.
 *
 * A pasta `dados/` fica de fora do git: é do aluno, não do projeto.
 */

/** Teto de tamanho: o cérebro guarda resumo, não histórico infinito. */
const LIMITE_BYTES = 2 * 1024 * 1024;

export function pastaDeDados(env: NodeJS.ProcessEnv = process.env): string {
  return path.resolve(env.ASTRASCHOOL_DADOS ?? path.join(process.cwd(), "dados"));
}

/** Tem forma de cérebro? A conferência fina é do cliente; aqui só o mínimo para não gravar lixo. */
export function pareceCerebro(valor: unknown): boolean {
  if (!valor || typeof valor !== "object") return false;
  const c = valor as Record<string, unknown>;
  return c.versao === 1 && Array.isArray(c.lembrancas) && Array.isArray(c.conceitos) && Array.isArray(c.eventos);
}

export async function lerCerebroDoDisco(pasta = pastaDeDados()): Promise<unknown | null> {
  try {
    return JSON.parse(await readFile(path.join(pasta, "cerebro.json"), "utf8"));
  } catch {
    return null;
  }
}

/**
 * Grava em arquivo temporário e troca de nome: se o computador desligar no
 * meio, fica o cérebro anterior inteiro, e não metade de um JSON.
 */
export async function gravarCerebroNoDisco(cerebro: unknown, pasta = pastaDeDados()): Promise<void> {
  await mkdir(pasta, { recursive: true });
  const destino = path.join(pasta, "cerebro.json");
  const temporario = `${destino}.${process.pid}.tmp`;
  await writeFile(temporario, JSON.stringify(cerebro), "utf8");
  await rename(temporario, destino);
}

export function registerCerebroRoutes(app: Express) {
  app.get("/api/cerebro", async (_req: Request, res: Response) => {
    const salvo = await lerCerebroDoDisco();
    res.json({ cerebro: pareceCerebro(salvo) ? salvo : null });
  });

  app.put("/api/cerebro", async (req: Request, res: Response) => {
    const cerebro = (req.body as { cerebro?: unknown } | undefined)?.cerebro;
    if (!pareceCerebro(cerebro)) return res.status(400).json({ error: "Isso não parece o cérebro da LIA." });
    if (JSON.stringify(cerebro).length > LIMITE_BYTES) return res.status(413).json({ error: "O cérebro passou do tamanho máximo." });
    try {
      await gravarCerebroNoDisco(cerebro);
      res.status(204).end();
    } catch (erro) {
      console.warn(`[cerebro] não consegui gravar: ${erro instanceof Error ? erro.message : String(erro)}`);
      res.status(500).json({ error: "Não consegui guardar o cérebro agora." });
    }
  });
}
