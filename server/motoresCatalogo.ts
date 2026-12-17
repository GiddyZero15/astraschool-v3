import type { Express, Request, Response } from "express";
import { ajustarFila, filaDeMotores, type CatalogoDeMotores } from "../shared/liaMotores";
import { buscarCatalogoOpenRouter } from "../shared/motoresCatalogoCore";

/**
 * O catálogo VIVO de motores gratuitos do OpenRouter.
 *
 * Os motores medidos (shared/liaMotores.ts) envelhecem rápido: em 21/10/2026 o
 * padrão e a reserva sumiram juntos e a LIA parou; cinco dias depois o Ágil
 * saiu do plano gratuito. Esperar alguém editar a lista à mão é deixar o aluno
 * sem LIA até lá. Aqui o servidor consulta o próprio OpenRouter — a lista de
 * modelos e a saúde medida de cada um — e a fila de motores se ajusta sozinha.
 *
 * As duas consultas são públicas: não usam chave nem gastam a cota diária.
 */

export { lerModelosGratis, montarCatalogo, saudeDosEndpoints } from "../shared/motoresCatalogoCore";

/** Depois disso o catálogo é recarregado na próxima chamada, em segundo plano. */
const VALIDADE_MS = 15 * 60_000;
/** O botão "Atualizar" não pode virar metralhadora contra o OpenRouter. */
const INTERVALO_MINIMO_MS = 20_000;

let cache: CatalogoDeMotores | null = null;
let carregando: Promise<CatalogoDeMotores> | null = null;

export function catalogoEmCache(): CatalogoDeMotores | null {
  return cache;
}

/** Só para os testes: começa sem catálogo. */
export function esquecerCatalogo(): void {
  cache = null;
  carregando = null;
}

/**
 * Consulta o OpenRouter e guarda. Pedidos simultâneos dividem a mesma consulta.
 *
 * Se a consulta falhar, o catálogo anterior continua valendo — catálogo velho
 * ainda é melhor que nenhum — e o erro vai junto para a tela saber.
 */
export function carregarCatalogo(opcoes: { buscar?: typeof fetch } = {}): Promise<CatalogoDeMotores> {
  if (carregando) return carregando;
  const buscar = opcoes.buscar ?? fetch;
  carregando = (async () => {
    try {
      cache = await buscarCatalogoOpenRouter(buscar);
      console.log(`[motores] catálogo atualizado: ${cache.motores.length} gratuitos, ${cache.motores.filter((m) => m.saude === "no-ar").length} no ar`);
      return cache;
    } catch (erro) {
      const motivo = erro instanceof Error ? erro.message : String(erro);
      console.warn(`[motores] não consegui atualizar o catálogo: ${motivo}`);
      if (cache) return { ...cache, erro: "Não consegui falar com o OpenRouter agora; mostrando a última lista." };
      throw erro;
    } finally {
      carregando = null;
    }
  })();
  return carregando;
}

/**
 * A fila de motores de um pedido, conferida contra o catálogo vivo.
 *
 * Nunca espera o catálogo: usa o que tiver em memória e, se estiver velho,
 * manda atualizar em segundo plano para a próxima chamada.
 */
export function filaViva(pedido: unknown, precisaJson: boolean): string[] {
  if (!cache || Date.now() - cache.atualizadoEm > VALIDADE_MS) void carregarCatalogo().catch(() => undefined);
  return ajustarFila(filaDeMotores(pedido, precisaJson), precisaJson, cache);
}

export function raciocinioObrigatorio(motor: string): boolean {
  return cache?.motores.find((m) => m.id === motor)?.raciocinioObrigatorio ?? false;
}

export function registerMotoresRoutes(app: Express) {
  app.get("/api/lia/motores", async (req: Request, res: Response) => {
    const pediuAtualizar = req.query.atualizar === "1";
    const velho = !cache || Date.now() - cache.atualizadoEm > VALIDADE_MS;
    const podeForcar = !cache || Date.now() - cache.atualizadoEm > INTERVALO_MINIMO_MS;
    try {
      const catalogo = velho || (pediuAtualizar && podeForcar) ? await carregarCatalogo() : cache!;
      res.json(catalogo);
    } catch {
      res.status(502).json({ error: "Não consegui buscar a lista de motores no OpenRouter agora. Tente de novo em instantes." });
    }
  });
}
