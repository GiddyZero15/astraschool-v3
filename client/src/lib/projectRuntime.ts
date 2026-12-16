import type { ProjectIntent } from "../components/ProjectBuilder";
import { PROJECT_SHAPE_INSTRUCTION, PROJECT_SPEC_SCHEMA, normalizeProjectSpec } from "@shared/projectSpec";
import { completeWithLia, getLiaSettings, pickLiaModel } from "./liaRuntime";
import { extractJson } from "./courseBuilder";

export async function buildWithProjectEngine(intent: ProjectIntent): Promise<unknown> {
  const model = pickLiaModel(getLiaSettings(), "plan");
  try {
    const response = await fetch("/api/construtor-de-projeto/build", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ intent, model }) });
    const payload = await response.json().catch(() => ({})) as { spec?: unknown; error?: string };
    if (response.ok && payload.spec) return payload.spec;
  } catch { /* usa a LIA diretamente quando o servidor local ainda não iniciou */ }

  // Reserva: fala com a LIA sem passar pelo servidor, com o MESMO contrato.
  const response = await completeWithLia({
    task: "plan",
    temperature: 0.15,
    maxTokens: 6000,
    responseFormat: { type: "json_schema", json_schema: PROJECT_SPEC_SCHEMA },
    messages: [
      { role: "system", content: `Você é o Construtor de projeto. Construa JSON puro de projeto real a partir desta intenção. Não use módulo de curso nem placeholders.\n\n${PROJECT_SHAPE_INSTRUCTION}` },
      { role: "user", content: JSON.stringify(intent) },
    ],
  });

  const spec = normalizeProjectSpec(extractJson(response.text));
  if (!spec) throw new Error("A LIA respondeu com uma estrutura incompleta.");
  return spec;
}
