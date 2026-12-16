import type { Express, Request, Response } from "express";
import { falarComOpenRouter, getOpenRouterKeys } from "./liaProxy";
import { PROJECT_SHAPE_INSTRUCTION, PROJECT_SPEC_SCHEMA, normalizeProjectSpec, type ProjectSpec } from "../shared/projectSpec";
import { extractJson } from "./atlasEngine";
import { filaDeMotores } from "../shared/liaMotores";
import { filaViva, raciocinioObrigatorio } from "./motoresCatalogo";

type ProjectIntent = { objective: string; context: string; area: "engenharia" | "uefn"; constraints: string[]; expectedResult: string };
const asRecord = (value: unknown): Record<string, unknown> | null => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
const words = (value: unknown) => Array.isArray(value) ? value.map(text).filter(Boolean) : [];

export function isProjectIntent(value: unknown): value is ProjectIntent {
  const item = asRecord(value);
  return Boolean(item && text(item.objective) && text(item.expectedResult) && (item.area === "engenharia" || item.area === "uefn"));
}

export function validateProjectSpec(value: unknown) {
  const spec = asRecord(value);
  const identity = asRecord(spec?.identity);
  const validation = asRecord(spec?.validation);
  const structure = Array.isArray(spec?.structure) ? spec.structure : [];
  const files = Array.isArray(spec?.files) ? spec.files : [];
  const missing = words(validation?.missingSteps);
  const issues: string[] = [];
  if (!text(identity?.name) || !text(identity?.purpose) || !text(identity?.description)) issues.push("identity");
  if (!structure.length) issues.push("structure");
  if (!files.length) issues.push("files");
  // Todo arquivo com conteúdo precisa aparecer na árvore — senão o aluno vê um
  // arquivo surgir do nada ao extrair o zip, sem a pasta que o description prometeu.
  const caminhosDaArvore = new Set(structure.map((item) => text(asRecord(item)?.path)));
  if (files.some((item) => !caminhosDaArvore.has(text(asRecord(item)?.path)))) issues.push("filesMatchStructure");
  return { valid: !issues.length && !missing.length, issues, missingSteps: missing };
}

/** Os motores que o Construtor de projeto tenta, mesmo padrão do Atlas. */
export function motoresDoProjeto(requested: unknown): string[] {
  return filaDeMotores(requested, true);
}

function specValida(content: string): ProjectSpec | null {
  try {
    const candidate = normalizeProjectSpec(extractJson(content));
    const check = candidate ? validateProjectSpec(candidate) : null;
    if (candidate && check?.valid) return candidate;
    console.warn(`[construtor-de-projeto] estrutura recusada — faltou: ${check?.issues.join(", ") || "JSON ilegível"}`);
  } catch {
    console.warn("[construtor-de-projeto] estrutura recusada — JSON ilegível");
  }
  return null;
}

async function requestModelSpec(intent: ProjectIntent, origin: string, motores: string[]): Promise<ProjectSpec | null> {
  const keys = getOpenRouterKeys();
  if (!keys.length) {
    console.warn("[construtor-de-projeto] nenhuma chave OpenRouter carregada — confira o .env.local");
    return null;
  }
  const resultado = await falarComOpenRouter({
    rotulo: "construtor-de-projeto",
    raciocinioObrigatorio,
    chaves: keys,
    motores,
    referer: origin,
    prazoMs: 60_000,
    aceitar: (content) => specValida(content) !== null,
    pedido: {
      temperature: 0.15,
      maxTokens: 6000,
      responseFormat: { type: "json_schema", json_schema: PROJECT_SPEC_SCHEMA },
      messages: [
        { role: "system", content: `Você é o Construtor de projeto. Retorne APENAS um JSON válido de projeto real, específico à intenção. Não entregue módulo de curso, texto de conversa ou markdown.

${PROJECT_SHAPE_INSTRUCTION}` },
        { role: "user", content: JSON.stringify(intent) },
      ],
    },
  });
  if (resultado.tipo !== "completo") return null;
  const data = JSON.parse(resultado.corpo) as { choices?: Array<{ message?: { content?: string } }> };
  return specValida(data.choices?.[0]?.message?.content ?? "");
}

export function registerProjectRoutes(app: Express) {
  app.post("/api/construtor-de-projeto/build", async (req: Request, res: Response) => {
    if (!isProjectIntent(req.body?.intent)) return res.status(400).json({ error: "A intenção recebida pelo Construtor de projeto está incompleta." });
    const spec = await requestModelSpec(req.body.intent, `${req.protocol}://${req.get("host") ?? "localhost"}`, filaViva(req.body?.model, true));
    if (!spec) {
      return res.status(503).json({ error: "A LIA está sobrecarregada e não devolveu a estrutura a tempo. Tente de novo em instantes." });
    }
    res.status(200).json({ spec, validation: validateProjectSpec(spec) });
  });
}
