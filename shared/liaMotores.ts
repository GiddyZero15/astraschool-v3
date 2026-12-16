/**
 * Os motores da LIA — fonte única para o servidor e para a tela.
 *
 * Antes cada arquivo tinha o seu nome de modelo escrito à mão (liaProxy,
 * atlasEngine, liaRuntime, LiaConfigPanel), e foi assim que a LIA inteira
 * morreu sem ninguém perceber: medido em 21/10/2026, o motor padrão
 * (`nemotron-3-super-120b`) passou a responder 404 — a NVIDIA tirou a função
 * do ar — e a única reserva (`nemotron-nano-9b-v2`) saiu do catálogo. Com os
 * dois mortos, toda chamada falhava, e trocar um nome esquecia os outros três.
 *
 * Modelo `:free` aparece e some sem aviso. Antes de trocar um motor aqui,
 * meça com as chaves do .env.local: se responde, se devolve JSON válido com
 * `json_schema`, e se acerta uma pergunta técnica em português.
 */

export type TarefaLia = "chat" | "code" | "reasoning" | "plan" | "summary";

export type FichaDeMotor = {
  id: string;
  nome: string;
  nota: string;
  selo?: "rápido" | "profundo" | "código" | "estruturado";
};

/**
 * Medido em 21/10/2026: JSON válido no schema pedido, em ~4s, e explicação
 * técnica correta. É o sucessor direto do padrão antigo (mesma família, 120B).
 */
export const MOTOR_ESTRUTURADO = "nvidia/nemotron-3.5-super-vl:free";
/**
 * O maior gratuito (550B). Melhor explicação medida — e, em 26/10/2026, também
 * a revisão de código mais certeira —, mas não aceita response_format.
 */
const MOTOR_PROFUNDO = "nvidia/nemotron-3-ultra-550b-a55b:free";
/**
 * Rápido (3B ativos), contexto de 1M. Entrou em 26/10/2026 no lugar do
 * minimax-m3.1-flash, que saiu do plano gratuito cinco dias depois de medido.
 */
const MOTOR_AGIL = "nvidia/nemotron-3.5-lightning:free";
/**
 * JSON válido no schema; outro provedor, cobre quando a NVIDIA está cheia.
 * O OpenRouter anuncia a saída do plano gratuito em 31/12/2026: o catálogo vivo
 * o tira da fila sozinho nesse dia, mas antes disso ele precisa de sucessor.
 */
const MOTOR_RESERVA = "dots-studio/dots-3-note-preview:free";

export const MOTORES: FichaDeMotor[] = [
  { id: MOTOR_ESTRUTURADO, nome: "Estruturado", nota: "Monta módulos, aulas, a planilha e o Atlas. Entrega o formato certo em segundos.", selo: "estruturado" },
  { id: MOTOR_PROFUNDO, nome: "Profundo", nota: "O maior motor gratuito. Melhor para explicar, raciocinar e revisar código. Trabalho que exige formato vai para o Estruturado sozinho.", selo: "profundo" },
  { id: MOTOR_AGIL, nome: "Ágil", nota: "Responde rápido e lê textos enormes. Bom para conversa, dicas e resumo de páginas longas.", selo: "rápido" },
  { id: MOTOR_RESERVA, nome: "Reserva", nota: "Entrega o formato certo e roda em outro provedor. Boa opção quando os outros estiverem cheios." },
];

/**
 * O melhor motor medido para cada tipo de trabalho, quando o aluno não escolhe.
 *
 * - plan: módulo, aula, Atlas e roteiro — tudo JSON estruturado.
 * - reasoning: explicar, ler um link, analisar indicadores — qualidade manda.
 * - code: revisão no laboratório. O laguna, de código, foi medido mas saiu do
 *   plano gratuito em 31/10/2026; o Profundo acertou a mesma revisão.
 * - chat e summary: conversa de prática e resumo — velocidade manda.
 */
export const MOTOR_POR_TAREFA: Record<TarefaLia, string> = {
  plan: MOTOR_ESTRUTURADO,
  reasoning: MOTOR_PROFUNDO,
  code: MOTOR_PROFUNDO,
  chat: MOTOR_AGIL,
  summary: MOTOR_AGIL,
};

/**
 * Quem cobre quando o motor pedido falha, na ordem.
 *
 * O roteador `openrouter/free` NÃO entra: medido, ficou 150s sem responder um
 * pedido com schema. Reserva que pendura é pior que reserva nenhuma.
 *
 * Esta é só a ordem preferida. O servidor confere a fila contra o catálogo
 * vivo do OpenRouter (server/motoresCatalogo.ts): tira o que saiu do ar,
 * empurra o instável para o fim e completa com motores gratuitos no ar.
 */
const RESERVAS_JSON = [MOTOR_ESTRUTURADO, MOTOR_RESERVA];
const RESERVAS_TEXTO = [MOTOR_PROFUNDO, MOTOR_AGIL, MOTOR_ESTRUTURADO];

/**
 * Saíram do catálogo ou só respondem erro — medido em 21/10/2026.
 *
 * Quem abriu "Motor da LIA" e salvou ficou com o padrão antigo gravado no
 * navegador; sem esta lista ele continuaria pedindo um motor morto em toda
 * chamada, e cada pedido gastaria uma tentativa da cota só para levar 404.
 */
export const MOTORES_APOSENTADOS: ReadonlySet<string> = new Set([
  "nvidia/nemotron-3-super-120b-a12b:free", // 404: função removida do provedor
  "nvidia/nemotron-nano-9b-v2:free", // fora do catálogo
  "openai/gpt-oss-20b:free", // fora do catálogo
  "thinkingmachines/inkling:free", // 403: só atende "harness" de agente
  "thinkingmachines/inkling-small:free", // mesma família, mesma restrição
  "minimax/minimax-m3.1-flash:free", // saiu do plano gratuito em 26/10/2026
]);

/**
 * Medidos: ignoram o json_schema (respondem prosa ou JSON cortado) ou nem
 * aceitam response_format — e o OpenRouter descarta o parâmetro calado.
 */
const NAO_ENTREGAM_JSON = ["gpt-oss", "lightning", "nemotron-3-ultra", "laguna", "north-mini-code", "inkling"];

/**
 * Medido: o minimax respondia 400 "Reasoning is mandatory" a `enabled: false`.
 * O catálogo vivo diz isto por motor (`reasoning.mandatory`); a lista cobre o
 * caso de o catálogo ainda não ter carregado.
 */
const RACIOCINIO_OBRIGATORIO = ["minimax/", "recursive/flint", "liquid/lfm"];

/**
 * Quanto "pensamento" pedir ao motor.
 *
 * Medido em 21/10/2026 com o pedido real do Atlas: no padrão, os três motores
 * de JSON gastaram ~5.500 dos 6.000 tokens PENSANDO e a resposta saiu cortada
 * (finish "length") — inválida nos três, depois de quase um minuto cada. Com o
 * raciocínio desligado, o Estruturado entregou o módulo válido em 18s e o
 * Reserva em 25s. Trabalho estruturado não precisa do rascunho.
 *
 * Explicação e conversa continuam pensando: ali o raciocínio melhora a
 * resposta e é o que a tela mostra em "o que a LIA está pensando".
 */
export function raciocinioPara(motor: string, precisaJson: boolean, obrigatorio = false): { enabled: false } | { max_tokens: number } | undefined {
  if (!precisaJson) return undefined;
  return obrigatorio || RACIOCINIO_OBRIGATORIO.some((prefixo) => motor.startsWith(prefixo)) ? { max_tokens: 1024 } : { enabled: false };
}

export function entregaJson(motor: string): boolean {
  return !NAO_ENTREGAM_JSON.some((trecho) => motor.includes(trecho));
}

/** O motor pedido, se ainda servir; senão `undefined`, e quem chama usa o padrão. */
export function motorVivo(motor: unknown): string | undefined {
  const limpo = typeof motor === "string" ? motor.trim() : "";
  return limpo && limpo.length <= 160 && !MOTORES_APOSENTADOS.has(limpo) ? limpo : undefined;
}

/**
 * A fila de motores de um pedido: o escolhido primeiro, depois as reservas.
 *
 * Pedido que exige JSON nunca vai para quem não sabe fazer JSON — ele iria,
 * rodaria até o fim e voltaria em prosa, gastando tempo e cota para nada.
 */
export function filaDeMotores(pedido: unknown, precisaJson: boolean): string[] {
  const escolhido = motorVivo(pedido);
  const primeiro = escolhido && (!precisaJson || entregaJson(escolhido)) ? [escolhido] : [];
  return Array.from(new Set([...primeiro, ...(precisaJson ? RESERVAS_JSON : RESERVAS_TEXTO)]));
}

/* --------------------------- catálogo vivo ---------------------------- */

/**
 * Como o motor está agora, pelo que o próprio OpenRouter mede nos últimos 30
 * minutos. Medido em 26/10/2026: o Estruturado estava a 50% — sem olhar isto,
 * metade dos pedidos esperava o prazo inteiro para só então ir à reserva.
 */
export type SaudeDoMotor = "no-ar" | "instavel" | "fora" | "desconhecida";

export type MotorDoCatalogo = {
  id: string;
  nome: string;
  contexto: number | null;
  /** Aceita `json_schema` (structured_outputs). */
  json: boolean;
  /** Não deixa desligar o raciocínio. */
  raciocinioObrigatorio: boolean;
  /** Data em que sai do plano gratuito, quando o OpenRouter já anunciou. */
  expiraEm: string | null;
  saude: SaudeDoMotor;
  /** Disponibilidade nos últimos 30 min, em %. */
  uptime: number | null;
  /** Nome que o motor tem aqui, quando é um dos medidos. */
  papel: string | null;
};

export type CatalogoDeMotores = {
  atualizadoEm: number;
  motores: MotorDoCatalogo[];
  /** O que a LIA tentaria agora, na ordem, para pedido de JSON e de texto. */
  filas: { json: string[]; texto: string[] };
  erro?: string;
};

/** Já passou da data anunciada? Conta o dia inteiro, no fuso de quem estuda. */
export function expirado(expiraEm: string | null, agora = Date.now()): boolean {
  if (!expiraEm) return false;
  const fim = Date.parse(`${expiraEm.slice(0, 10)}T23:59:59`);
  return Number.isFinite(fim) && agora > fim;
}

/**
 * Confere a fila curada contra o catálogo vivo.
 *
 * - Sai: o que não está mais no plano gratuito, o que está fora do ar e o que
 *   passou da data de saída.
 * - Vai para o fim: o instável. Ele ainda pode responder, mas não deve fazer o
 *   aluno esperar o prazo inteiro antes de a reserva boa ser tentada.
 * - Entra: motor gratuito no ar que ainda não estava na fila — é isto que
 *   mantém a LIA viva quando os motores medidos somem de uma vez, como em
 *   21/10/2026. Para JSON, só quem aceita `json_schema`.
 *
 * Sem catálogo, ou se a conferência zerasse a fila, devolve a fila curada:
 * tentar e falhar ainda é melhor que nem tentar.
 */
/**
 * Motor que entra sozinho na fila precisa ter contexto de modelo grande.
 *
 * Medido em 26/10/2026: com o Estruturado instável, a fila completou com um
 * modelo de 2,6B (contexto de 65k), que escreveria a aula inteira mal. O
 * catálogo não informa o tamanho do modelo; o contexto é o melhor sinal que há.
 */
const CONTEXTO_MINIMO_DA_RESERVA = 128_000;

export function ajustarFila(fila: string[], precisaJson: boolean, catalogo: CatalogoDeMotores | null, limite = 4, agora = Date.now()): string[] {
  if (!catalogo?.motores.length) return fila;
  const porId = new Map(catalogo.motores.map((motor) => [motor.id, motor]));
  const serve = (motor: MotorDoCatalogo | undefined): motor is MotorDoCatalogo =>
    Boolean(motor && motor.saude !== "fora" && !expirado(motor.expiraEm, agora) && !MOTORES_APOSENTADOS.has(motor.id));
  const vivos = fila.map((id) => porId.get(id)).filter(serve);
  const estaveis = vivos.filter((m) => m.saude !== "instavel").map((m) => m.id);
  const instaveis = vivos.filter((m) => m.saude === "instavel").map((m) => m.id);
  const extras = catalogo.motores
    .filter((m) => serve(m) && m.saude === "no-ar" && !fila.includes(m.id) && (m.contexto ?? 0) >= CONTEXTO_MINIMO_DA_RESERVA && (!precisaJson || (m.json && entregaJson(m.id))))
    .sort((a, b) => (b.uptime ?? 0) - (a.uptime ?? 0) || (b.contexto ?? 0) - (a.contexto ?? 0))
    .map((m) => m.id)
    .slice(0, Math.max(0, limite - estaveis.length - instaveis.length));
  // O instável fica por último: ainda pode responder, mas depois de quem está no ar.
  const resultado = [...estaveis, ...extras, ...instaveis];
  return resultado.length ? resultado : fila;
}
