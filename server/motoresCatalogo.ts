import type { Express, Request, Response } from "express";
import {
  MOTORES,
  MOTORES_APOSENTADOS,
  ajustarFila,
  filaDeMotores,
  type CatalogoDeMotores,
  type MotorDoCatalogo,
  type SaudeDoMotor,
} from "../shared/liaMotores";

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

const MODELOS_URL = "https://openrouter.ai/api/v1/models";
/** Depois disso o catálogo é recarregado na próxima chamada, em segundo plano. */
const VALIDADE_MS = 15 * 60_000;
/** O botão "Atualizar" não pode virar metralhadora contra o OpenRouter. */
const INTERVALO_MINIMO_MS = 20_000;
const PRAZO_MS = 12_000;
const CONSULTAS_SIMULTANEAS = 6;

type ModeloBruto = {
  id?: unknown;
  name?: unknown;
  context_length?: unknown;
  supported_parameters?: unknown;
  architecture?: { input_modalities?: unknown; output_modalities?: unknown };
  expiration_date?: unknown;
  reasoning?: { mandatory?: unknown } | null;
};

type EndpointBruto = { status?: unknown; uptime_last_30m?: unknown };

const lista = (valor: unknown): string[] => (Array.isArray(valor) ? valor.filter((v): v is string => typeof v === "string") : []);

/**
 * Os modelos gratuitos que servem para a LIA: entram e saem texto.
 *
 * Fica de fora o roteador `openrouter/free` (medido: pendurou 150s) e o que só
 * gera áudio ou imagem — o catálogo tem gerador de música marcado como grátis.
 */
export function lerModelosGratis(dados: unknown): Array<Omit<MotorDoCatalogo, "saude" | "uptime">> {
  const modelos = (dados as { data?: unknown })?.data;
  if (!Array.isArray(modelos)) return [];
  const papeis = new Map(MOTORES.map((m) => [m.id, m.nome]));
  return (modelos as ModeloBruto[]).flatMap((modelo) => {
    const id = typeof modelo.id === "string" ? modelo.id : "";
    if (!id.endsWith(":free") || id.startsWith("openrouter/")) return [];
    const entrada = lista(modelo.architecture?.input_modalities);
    const saida = lista(modelo.architecture?.output_modalities);
    if ((entrada.length && !entrada.includes("text")) || (saida.length && !saida.includes("text"))) return [];
    const parametros = lista(modelo.supported_parameters);
    const nome = typeof modelo.name === "string" ? modelo.name.replace(/\s*\(free\)\s*$/i, "") : id;
    return [{
      id,
      nome,
      contexto: typeof modelo.context_length === "number" ? modelo.context_length : null,
      json: parametros.includes("structured_outputs"),
      raciocinioObrigatorio: modelo.reasoning?.mandatory === true,
      expiraEm: typeof modelo.expiration_date === "string" ? modelo.expiration_date : null,
      papel: papeis.get(id) ?? null,
    }];
  });
}

/**
 * A saúde de um motor pelo melhor provedor dele.
 *
 * Sem provedor nenhum, o motor está fora. Sem medição de disponibilidade
 * (acontece em motor pouco usado), não dá para afirmar nada: "desconhecida"
 * fica na fila, só não é promovido.
 */
export function saudeDosEndpoints(endpoints: EndpointBruto[]): { saude: SaudeDoMotor; uptime: number | null } {
  if (!endpoints.length) return { saude: "fora", uptime: null };
  const medidas = endpoints
    .map((e) => (typeof e.uptime_last_30m === "number" ? e.uptime_last_30m : null))
    .filter((v): v is number => v !== null);
  if (!medidas.length) return { saude: "desconhecida", uptime: null };
  const uptime = Math.round(Math.max(...medidas));
  return { saude: uptime >= 90 ? "no-ar" : uptime >= 40 ? "instavel" : "fora", uptime };
}

async function buscarJson(url: string, buscar: typeof fetch): Promise<unknown> {
  const resposta = await buscar(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(PRAZO_MS) });
  if (!resposta.ok) throw new Error(`OpenRouter respondeu ${resposta.status}`);
  return resposta.json();
}

/** Roda as tarefas com no máximo `limite` ao mesmo tempo. */
async function emLotes<T, R>(itens: T[], limite: number, tarefa: (item: T) => Promise<R>): Promise<R[]> {
  const resultados: R[] = new Array(itens.length);
  let proximo = 0;
  const trabalhador = async () => {
    while (proximo < itens.length) {
      const i = proximo++;
      resultados[i] = await tarefa(itens[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limite, itens.length) }, trabalhador));
  return resultados;
}

/** Ordem da tela: os medidos primeiro, depois quem está no ar, depois o resto. */
const PESO_DA_SAUDE: Record<SaudeDoMotor, number> = { "no-ar": 0, desconhecida: 1, instavel: 2, fora: 3 };

export function montarCatalogo(motores: MotorDoCatalogo[], agora = Date.now()): CatalogoDeMotores {
  const ordenados = [...motores].sort((a, b) =>
    Number(Boolean(b.papel)) - Number(Boolean(a.papel)) || PESO_DA_SAUDE[a.saude] - PESO_DA_SAUDE[b.saude] || a.nome.localeCompare(b.nome),
  );
  const parcial: CatalogoDeMotores = { atualizadoEm: agora, motores: ordenados, filas: { json: [], texto: [] } };
  return {
    ...parcial,
    filas: {
      json: ajustarFila(filaDeMotores(undefined, true), true, parcial, 4, agora),
      texto: ajustarFila(filaDeMotores(undefined, false), false, parcial, 4, agora),
    },
  };
}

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
      const gratis = lerModelosGratis(await buscarJson(MODELOS_URL, buscar)).filter((m) => !MOTORES_APOSENTADOS.has(m.id));
      const comSaude = await emLotes(gratis, CONSULTAS_SIMULTANEAS, async (motor): Promise<MotorDoCatalogo> => {
        try {
          const dados = (await buscarJson(`${MODELOS_URL}/${motor.id}/endpoints`, buscar)) as { data?: { endpoints?: EndpointBruto[] } };
          return { ...motor, ...saudeDosEndpoints(dados.data?.endpoints ?? []) };
        } catch {
          return { ...motor, saude: "desconhecida", uptime: null };
        }
      });
      cache = montarCatalogo(comSaude);
      console.log(`[motores] catálogo atualizado: ${comSaude.length} gratuitos, ${comSaude.filter((m) => m.saude === "no-ar").length} no ar`);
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
