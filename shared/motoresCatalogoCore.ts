import {
  MOTORES,
  ajustarFila,
  filaDeMotores,
  type CatalogoDeMotores,
  type MotorDoCatalogo,
  MOTORES_APOSENTADOS,
  type SaudeDoMotor,
} from "./liaMotores";

/**
 * Leitura pura do catálogo público do OpenRouter, compartilhada pelo servidor
 * local e pelo celular no modo independente.
 */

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

const MODELOS_URL = "https://openrouter.ai/api/v1/models";
const PRAZO_MS = 12_000;
const CONSULTAS_SIMULTANEAS = 6;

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


/**
 * Consulta a lista pública e a saúde de cada motor. Não usa chave e não gasta
 * a cota de modelos da pessoa.
 */
export async function buscarCatalogoOpenRouter(buscar: typeof fetch = fetch): Promise<CatalogoDeMotores> {
  const gratis = lerModelosGratis(await buscarJson(MODELOS_URL, buscar)).filter(
    (motor) => !MOTORES_APOSENTADOS.has(motor.id),
  );
  const comSaude = await emLotes(gratis, CONSULTAS_SIMULTANEAS, async (motor): Promise<MotorDoCatalogo> => {
    try {
      const dados = (await buscarJson(`${MODELOS_URL}/${motor.id}/endpoints`, buscar)) as {
        data?: { endpoints?: EndpointBruto[] };
      };
      return { ...motor, ...saudeDosEndpoints(dados.data?.endpoints ?? []) };
    } catch {
      return { ...motor, saude: "desconhecida", uptime: null };
    }
  });
  return montarCatalogo(comSaude);
}
