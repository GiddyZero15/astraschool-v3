/**
 * O contrato do Atlas.
 *
 * O validador sempre exigiu `identity.name` e `identity.purpose`, mas o prompt
 * só listava as chaves de primeiro nível — nunca disse como `identity` deveria
 * ser por dentro. O modelo então respondia, com JSON perfeitamente válido,
 * `{ moduleId, title, description }`, e o módulo inteiro era descartado com a
 * mensagem "não entregou uma estrutura aproveitável". A resposta estava boa; o
 * contrato é que não existia.
 *
 * Duas defesas, nesta ordem:
 * 1. `ATLAS_SPEC_SCHEMA` é enviado como json_schema, para o modelo entregar já
 *    no formato certo — o mesmo caminho que o courseBuilder usa.
 * 2. `normalizeAtlasSpec` aceita os sinônimos que os modelos costumam escolher
 *    e converte para o formato canônico, para uma resposta boa nunca ser jogada
 *    fora por causa do nome de um campo.
 */

export type AtlasSpec = Record<string, unknown>;

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

const asText = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** Primeiro campo preenchido, na ordem em que os modelos costumam usá-los. */
function pick(source: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const found = asText(source[key]);
    if (found) return found;
  }
  return "";
}

const stringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(asText).filter(Boolean) : [];

/** Primeiro campo presente, aceitando o nome em inglês ou em português. */
function pegarValor(fonte: Record<string, unknown>, ...nomes: string[]): unknown {
  for (const nome of nomes) {
    const valor = fonte[nome];
    if (valor !== null && valor !== undefined) return valor;
  }
  return undefined;
}

const listaDeObjetos = (valor: unknown): Array<Record<string, unknown>> =>
  Array.isArray(valor) ? valor.filter((i): i is Record<string, unknown> => Boolean(i) && typeof i === "object" && !Array.isArray(i)) : [];

export function normalizeAtlasSpec(value: unknown): AtlasSpec | null {
  const spec = asRecord(value);
  if (!spec) return null;

  const identity = asRecord(spec.identity) ?? {};
  const flow = asRecord(spec.flow) ?? {};
  const validation = asRecord(spec.validation) ?? {};

  const name = pick(identity, "name", "title", "moduleName", "module", "titulo", "nome");
  const purpose = pick(identity, "purpose", "objective", "goal", "intent", "objetivo", "proposito");
  const description = pick(identity, "description", "summary", "overview", "descricao");

  return {
    ...spec,
    identity: {
      ...identity,
      name,
      // Sem propósito explícito, a descrição serve: é melhor que descartar o
      // módulo inteiro por causa de um campo ausente.
      purpose: purpose || description,
      description: description || purpose,
      category: pick(identity, "category", "area", "field", "categoria") || "Estudo personalizado",
    },
    inputs: Array.isArray(spec.inputs) ? spec.inputs : [],
    processing: stringList(spec.processing ?? spec.steps),
    rules: Array.isArray(spec.rules) ? spec.rules : [],
    outputs: Array.isArray(spec.outputs) ? spec.outputs : [],
    flow: {
      ...flow,
      input: pick(flow, "input", "entrada", "start"),
      processing: pick(flow, "processing", "process", "processamento"),
      rules: pick(flow, "rules", "regras"),
      result: pick(flow, "result", "output", "resultado", "end"),
    },
    dependencies: Array.isArray(spec.dependencies) ? spec.dependencies : [],

    /*
     * As camadas técnicas do Atlas.
     *
     * É isto que separa o Atlas do módulo da LIA: a LIA ensina o assunto, o
     * Atlas dissECA o sistema — arquitetura desenhada, decisões com trade-off,
     * riscos e como medir. Tudo opcional, porque módulo criado antes desta
     * ampliação continua salvo no navegador do aluno e precisa seguir abrindo.
     */
    architecture: asRecord(pegarValor(spec, "architecture", "arquitetura"))
      ? {
          diagram: asText(asRecord(pegarValor(spec, "architecture", "arquitetura"))!.diagram),
          explanation: asText(asRecord(pegarValor(spec, "architecture", "arquitetura"))!.explanation),
        }
      : undefined,
    flowDiagram: asText(pegarValor(spec, "flowDiagram", "diagramaDeFluxo", "fluxograma")) || undefined,
    layers: listaDeObjetos(pegarValor(spec, "layers", "camadas")).map((camada) => ({
      name: pick(camada, "name", "nome", "camada"),
      purpose: pick(camada, "purpose", "proposito", "objetivo"),
      responsibilities: stringList(pegarValor(camada, "responsibilities", "responsabilidades")),
      risks: stringList(pegarValor(camada, "risks", "riscos")),
    })),
    decisions: listaDeObjetos(pegarValor(spec, "decisions", "decisoes")).map((decisao) => ({
      decision: pick(decisao, "decision", "decisao", "escolha"),
      alternatives: stringList(pegarValor(decisao, "alternatives", "alternativas")),
      tradeoff: pick(decisao, "tradeoff", "custo", "compromisso", "consequencia"),
    })),
    metrics: listaDeObjetos(pegarValor(spec, "metrics", "metricas")).map((metrica) => ({
      name: pick(metrica, "name", "nome", "metrica"),
      how: pick(metrica, "how", "como", "medicao"),
      target: pick(metrica, "target", "alvo", "meta"),
    })),
    validation: {
      completeInputs: validation.completeInputs !== false,
      coherentProcessing: validation.coherentProcessing !== false,
      completeRules: validation.completeRules !== false,
      matchingOutputs: validation.matchingOutputs !== false,
      missingDependencies: stringList(validation.missingDependencies),
      runnable: validation.runnable !== false,
      summary: pick(validation, "summary", "resumo", "conclusion"),
    },
  };
}

export const ATLAS_SPEC_SCHEMA = {
  name: "modulo_atlas",
  strict: true,
  schema: {
    type: "object",
    properties: {
      identity: {
        type: "object",
        properties: {
          name: { type: "string" },
          purpose: { type: "string" },
          description: { type: "string" },
          category: { type: "string" },
        },
        required: ["name", "purpose", "description", "category"],
        additionalProperties: false,
      },
      inputs: {
        type: "array",
        items: {
          type: "object",
          properties: {
            name: { type: "string" },
            type: { type: "string" },
            required: { type: "boolean" },
            format: { type: "string" },
            description: { type: "string" },
          },
          required: ["name", "type", "required", "format", "description"],
          additionalProperties: false,
        },
      },
      processing: { type: "array", items: { type: "string" } },
      rules: {
        type: "array",
        items: {
          type: "object",
          properties: {
            name: { type: "string" },
            condition: { type: "string" },
            behavior: { type: "string" },
          },
          required: ["name", "condition", "behavior"],
          additionalProperties: false,
        },
      },
      outputs: {
        type: "array",
        items: {
          type: "object",
          properties: {
            name: { type: "string" },
            type: { type: "string" },
            format: { type: "string" },
            description: { type: "string" },
            condition: { type: "string" },
          },
          required: ["name", "type", "format", "description", "condition"],
          additionalProperties: false,
        },
      },
      flow: {
        type: "object",
        properties: {
          input: { type: "string" },
          processing: { type: "string" },
          rules: { type: "string" },
          result: { type: "string" },
        },
        required: ["input", "processing", "rules", "result"],
        additionalProperties: false,
      },
      dependencies: { type: "array", items: { type: "string" } },
      architecture: {
        type: "object",
        properties: { diagram: { type: "string" }, explanation: { type: "string" } },
        required: ["diagram", "explanation"],
        additionalProperties: false,
      },
      flowDiagram: { type: "string" },
      layers: {
        type: "array",
        items: {
          type: "object",
          properties: {
            name: { type: "string" },
            purpose: { type: "string" },
            responsibilities: { type: "array", items: { type: "string" } },
            risks: { type: "array", items: { type: "string" } },
          },
          required: ["name", "purpose", "responsibilities", "risks"],
          additionalProperties: false,
        },
      },
      decisions: {
        type: "array",
        items: {
          type: "object",
          properties: {
            decision: { type: "string" },
            alternatives: { type: "array", items: { type: "string" } },
            tradeoff: { type: "string" },
          },
          required: ["decision", "alternatives", "tradeoff"],
          additionalProperties: false,
        },
      },
      metrics: {
        type: "array",
        items: {
          type: "object",
          properties: { name: { type: "string" }, how: { type: "string" }, target: { type: "string" } },
          required: ["name", "how", "target"],
          additionalProperties: false,
        },
      },
      validation: {
        type: "object",
        properties: {
          completeInputs: { type: "boolean" },
          coherentProcessing: { type: "boolean" },
          completeRules: { type: "boolean" },
          matchingOutputs: { type: "boolean" },
          missingDependencies: { type: "array", items: { type: "string" } },
          runnable: { type: "boolean" },
          summary: { type: "string" },
        },
        required: ["completeInputs", "coherentProcessing", "completeRules", "matchingOutputs", "missingDependencies", "runnable", "summary"],
        additionalProperties: false,
      },
    },
    required: [
      "identity", "inputs", "processing", "rules", "outputs", "flow", "dependencies", "validation",
      "architecture", "flowDiagram", "layers", "decisions", "metrics",
    ],
    additionalProperties: false,
  },
};

/** Repetido no prompt porque nem todo modelo grátis respeita json_schema. */
export const ATLAS_SHAPE_INSTRUCTION = `Estrutura obrigatória, com estes nomes exatos de campo:
{"identity":{"name","purpose","description","category"},"inputs":[{"name","type","required","format","description"}],"processing":["etapa 1","etapa 2"],"rules":[{"name","condition","behavior"}],"outputs":[{"name","type","format","description","condition"}],"flow":{"input","processing","rules","result"},"dependencies":[],"validation":{"completeInputs","coherentProcessing","completeRules","matchingOutputs","missingDependencies","runnable","summary"}}
Use "name" e "purpose" em identity — não use "title" nem "moduleId". processing precisa de pelo menos duas etapas.

CAMADAS TÉCNICAS — é isto que faz o Atlas ser mais do que um resumo:
- "architecture.diagram": um diagrama MERMAID válido mostrando as partes do
  sistema e como se ligam. Use "graph TD" ou "graph LR", com rótulos curtos
  entre colchetes. Só o código do diagrama, SEM cercas de markdown.

  CADA LIGAÇÃO EM SUA PRÓPRIA LINHA, com quebra de linha DE VERDADE dentro da
  string JSON (o caractere de escape de nova linha). Não escreva a letra "n"
  no lugar da quebra: "graph TDn A --> B" está errado e não desenha nada.

  O diagrama certo tem esta forma, uma instrução por linha:
    graph TD
      A[Aluno] --> B[Interface]
      B --> C[(Banco)]

- "architecture.explanation": 2 ou 3 frases explicando o desenho.
- "flowDiagram": outro diagrama MERMAID, agora do FLUXO de uso, do começo ao
  fim, com as mesmas regras de quebra de linha. Prefira "flowchart TD" e
  coloque decisões entre chaves: C{Tem conta?}
- "layers": 3 a 5 camadas do sistema. Cada uma com nome, propósito, 2 a 4
  responsabilidades e 1 a 3 riscos concretos.
- "decisions": 3 a 4 decisões técnicas de verdade. Cada uma com as alternativas
  que existiam e o TRADE-OFF assumido — o que se perdeu ao escolher.
- "metrics": 3 a 4 formas de medir se está funcionando: nome, como medir e alvo.
Nada de encher linguiça: se uma camada não tem risco real, não invente um.`;

const registroAtlas = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
const textoAtlas = (value: unknown) => typeof value === "string" ? value.trim() : "";
const palavrasAtlas = (value: unknown) => Array.isArray(value) ? value.map(textoAtlas).filter(Boolean) : [];

/** A estrutura mínima para o Atlas virar módulo de verdade, no PC ou no celular. */
export function validateAtlasSpec(value: unknown) {
  const spec = registroAtlas(value);
  const identity = registroAtlas(spec?.identity);
  const flow = registroAtlas(spec?.flow);
  const validation = registroAtlas(spec?.validation);
  const inputs = Array.isArray(spec?.inputs) ? spec.inputs : [];
  const processing = palavrasAtlas(spec?.processing);
  const rules = Array.isArray(spec?.rules) ? spec.rules : [];
  const outputs = Array.isArray(spec?.outputs) ? spec.outputs : [];
  const missing = palavrasAtlas(validation?.missingDependencies);
  const issues: string[] = [];
  if (!textoAtlas(identity?.name) || !textoAtlas(identity?.purpose) || !textoAtlas(identity?.description)) issues.push("identity");
  if (!inputs.length) issues.push("inputs");
  if (processing.length < 2) issues.push("processing");
  if (!rules.length) issues.push("rules");
  if (!outputs.length) issues.push("outputs");
  if (!flow || !textoAtlas(flow.input) || !textoAtlas(flow.processing) || !textoAtlas(flow.rules) || !textoAtlas(flow.result)) issues.push("flow");
  return { valid: !issues.length && !missing.length, issues, missingDependencies: missing };
}
