import type { AtlasIntent } from "../components/AtlasModuleBuilder";
import { ATLAS_SHAPE_INSTRUCTION, ATLAS_SPEC_SCHEMA, normalizeAtlasSpec, validateAtlasSpec } from "@shared/atlasSpec";
import { completeWithLia, getLiaSettings, pickLiaModel } from "./liaRuntime";
import { extractJson } from "./courseBuilder";
import { MODO_INDEPENDENTE } from "./runtimeMode";

export async function buildWithAtlas(intent: AtlasIntent): Promise<unknown> {
  // O servidor usava um modelo fixo no código, então trocar o motor em
  // "Motor da LIA" não mudava nada no Atlas — inclusive quando a própria
  // mensagem de erro mandava trocar. Agora a escolha do aluno vai junto.
  const model = pickLiaModel(getLiaSettings(), "plan");
  try {
    if (MODO_INDEPENDENTE) throw new Error("modo independente");
    const response = await fetch("/api/atlas/build", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ intent, model }) });
    const payload = await response.json().catch(() => ({})) as { spec?: unknown; error?: string };
    if (response.ok && payload.spec) return payload.spec;
  } catch { /* usa a LIA diretamente quando o servidor local ainda não iniciou */ }

  // Reserva: fala com a LIA sem passar pelo servidor. Precisa do MESMO contrato
  // do servidor — antes daqui pedia os campos por extenso e fazia JSON.parse
  // cru, então uma resposta boa com "title" em vez de "name" era descartada.
  const response = await completeWithLia({
    task: "plan",
    temperature: 0.1,
    maxTokens: 6000,
    responseFormat: { type: "json_schema", json_schema: ATLAS_SPEC_SCHEMA },
    aceitar: (conteudo) => {
      try {
        const candidata = normalizeAtlasSpec(extractJson(conteudo));
        return Boolean(candidata && validateAtlasSpec(candidata).valid);
      } catch { return false; }
    },
    messages: [
      { role: "system", content: `Você é o Atlas. Construa JSON puro de módulo de estudo a partir desta intenção. Não use catálogo nem placeholders.\n\n${ATLAS_SHAPE_INSTRUCTION}` },
      { role: "user", content: JSON.stringify(intent) },
    ],
  });

  const spec = normalizeAtlasSpec(extractJson(response.text));
  if (!spec || !validateAtlasSpec(spec).valid) throw new Error("A LIA respondeu com uma estrutura incompleta. Tente de novo em instantes.");
  return spec;
}
