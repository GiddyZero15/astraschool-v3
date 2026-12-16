import type { Express, Request, Response } from "express";
import { falarComOpenRouter, getOpenRouterKeys } from "./liaProxy";
import { ATLAS_SHAPE_INSTRUCTION, ATLAS_SPEC_SCHEMA, normalizeAtlasSpec, type AtlasSpec } from "../shared/atlasSpec";
import { repairTruncatedJson } from "../shared/jsonRepair";
import { filaDeMotores } from "../shared/liaMotores";
import { filaViva, raciocinioObrigatorio } from "./motoresCatalogo";

type Intent = { objective: string; context: string; availableInputs: string[]; constraints: string[]; expectedResult: string; successCriteria: string[]; missingInformation: string[] };
const asRecord = (value: unknown): Record<string, unknown> | null => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
const words = (value: unknown) => Array.isArray(value) ? value.map(text).filter(Boolean) : [];

export function isAtlasIntent(value: unknown): value is Intent {
  const item = asRecord(value);
  return Boolean(item && text(item.objective) && text(item.expectedResult) && words(item.successCriteria).length);
}

export function validateAtlasSpec(value: unknown) {
  const spec = asRecord(value);
  const identity = asRecord(spec?.identity);
  const flow = asRecord(spec?.flow);
  const validation = asRecord(spec?.validation);
  const inputs = Array.isArray(spec?.inputs) ? spec.inputs : [];
  const processing = words(spec?.processing);
  const rules = Array.isArray(spec?.rules) ? spec.rules : [];
  const outputs = Array.isArray(spec?.outputs) ? spec.outputs : [];
  const missing = words(validation?.missingDependencies);
  const issues: string[] = [];
  if (!text(identity?.name) || !text(identity?.purpose) || !text(identity?.description)) issues.push("identity");
  if (!inputs.length) issues.push("inputs");
  if (processing.length < 2) issues.push("processing");
  if (!rules.length) issues.push("rules");
  if (!outputs.length) issues.push("outputs");
  if (!flow || !text(flow.input) || !text(flow.processing) || !text(flow.rules) || !text(flow.result)) issues.push("flow");
  return { valid: !issues.length && !missing.length, issues, missingDependencies: missing };
}

/**
 * Modelos grátis cercam o JSON de cerca de markdown, de uma frase de abertura,
 * ou simplesmente param no meio. Um `JSON.parse` direto descartava a resposta
 * inteira nesses casos — foi o "Unexpected end of JSON input" observado no log.
 */
export function extractJson(content: string): AtlasSpec {
  const clean = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = clean.indexOf("{");
  const body = start > 0 ? clean.slice(start) : clean;

  try {
    return JSON.parse(body) as AtlasSpec;
  } catch { /* pode ter prosa depois do JSON, ou ter sido cortado */ }

  const end = body.lastIndexOf("}");
  if (end > 0) {
    try {
      return JSON.parse(body.slice(0, end + 1)) as AtlasSpec;
    } catch { /* não era prosa sobrando: está mesmo truncado */ }
  }

  // Cortado pelo limite de tokens. O conserto trabalha sobre o texto INTEIRO —
  // consertar o pedaço já cortado no `}` anterior descartaria tudo que veio
  // depois dele. O validateAtlasSpec decide se o que sobrou vira módulo.
  return JSON.parse(repairTruncatedJson(body)) as AtlasSpec;
}

/**
 * Os motores que o Atlas tenta, na ordem: o escolhido pelo aluno (sem isso,
 * "Motor da LIA" não afetaria o Atlas) e depois as reservas que entregam JSON.
 *
 * Antes era UM modelo fixo, sem reserva nenhuma: quando ele saiu do ar, toda
 * construção do Atlas virou "a LIA está sobrecarregada", mesmo com outros
 * motores gratuitos funcionando.
 */
export function motoresDoAtlas(requested: unknown): string[] {
  return filaDeMotores(requested, true);
}

/** O que o modelo devolveu vira um módulo válido? Se não, a reserva é chamada. */
function specValida(content: string): AtlasSpec | null {
  try {
    const candidate = normalizeAtlasSpec(extractJson(content));
    const check = candidate ? validateAtlasSpec(candidate) : null;
    if (candidate && check?.valid) return candidate;
    console.warn(`[atlas] estrutura recusada — faltou: ${check?.issues.join(", ") || "JSON ilegível"}`);
  } catch {
    console.warn("[atlas] estrutura recusada — JSON ilegível");
  }
  return null;
}

async function requestModelSpec(intent: Intent, origin: string, motores: string[]): Promise<AtlasSpec | null> {
  const keys = getOpenRouterKeys();
  if (!keys.length) {
    console.warn("[atlas] nenhuma chave OpenRouter carregada — confira o .env.local");
    return null;
  }
  const resultado = await falarComOpenRouter({
    rotulo: "atlas",
    raciocinioObrigatorio,
    chaves: keys,
    motores,
    referer: origin,
    // 60s por tentativa. Pedido grande no modelo grátis às vezes empaca; cada
    // segundo esperando um motor travado é tempo que o aluno passa olhando
    // "Montando seu módulo" antes de a reserva ser tentada.
    prazoMs: 60_000,
    aceitar: (content) => specValida(content) !== null,
    pedido: {
      temperature: 0.15,
      // 2200 deixava a resposta raspando o teto (uma medição real gastou
      // 1876 só na estrutura) e estes modelos ainda pensam antes de escrever.
      maxTokens: 6000,
      responseFormat: { type: "json_schema", json_schema: ATLAS_SPEC_SCHEMA },
      messages: [
        { role: "system", content: `Você é o Atlas. Retorne APENAS um JSON válido de módulo de estudo, específico à intenção. Não entregue catálogo, texto de conversa ou markdown.

${ATLAS_SHAPE_INSTRUCTION}` },
        { role: "user", content: JSON.stringify(intent) },
      ],
    },
  });
  if (resultado.tipo !== "completo") return null;
  const data = JSON.parse(resultado.corpo) as { choices?: Array<{ message?: { content?: string } }> };
  return specValida(data.choices?.[0]?.message?.content ?? "");
}

async function buildSpec(intent: Intent, origin: string, motores: string[]) {
  const modelSpec = await requestModelSpec(intent, origin, motores);
  if (modelSpec) return { spec: modelSpec, source: "lia" as const };
  return null;
}

export function registerAtlasRoutes(app: Express) {
  app.post("/api/atlas/build", async (req: Request, res: Response) => {
    if (!isAtlasIntent(req.body?.intent)) return res.status(400).json({ error: "A intenção recebida pelo Atlas está incompleta." });
    const built = await buildSpec(req.body.intent, `${req.protocol}://${req.get("host") ?? "localhost"}`, filaViva(req.body?.model, true));
    // Antes, quando a LIA falhava, devolvíamos um modelo escrito à mão e o
    // aluno recebia texto genérico achando que era feito para ele. Melhor
    // avisar que não deu do que entregar conteúdo predefinido disfarçado.
    if (!built) {
      return res.status(503).json({ error: "A LIA está sobrecarregada e não devolveu a estrutura a tempo. Tente de novo em instantes." });
    }
    res.status(200).json({ spec: built.spec, validation: validateAtlasSpec(built.spec), source: built.source });
  });
}
