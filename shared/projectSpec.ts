/**
 * O contrato do Construtor de projeto.
 *
 * Irmão do Atlas (`atlasSpec.ts`), mas com um objetivo diferente: o Atlas
 * disseca um SISTEMA para a LIA ensinar aula a aula; o Construtor de projeto
 * desenha um PROJETO de verdade — a árvore de pastas e arquivos que o aluno
 * baixa e usa fora da plataforma. Por isso o formato é outro (estrutura +
 * arquivos + passo a passo), não camadas/decisões/métricas.
 *
 * Mesma defesa do Atlas, nesta ordem:
 * 1. `PROJECT_SPEC_SCHEMA` vai como json_schema, para o modelo já responder no
 *    formato certo.
 * 2. `normalizeProjectSpec` aceita os sinônimos que os modelos escolhem, para
 *    uma resposta boa nunca ser descartada por causa do nome de um campo.
 */

export type ProjectSpec = Record<string, unknown>;

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

const asText = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

function pick(source: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const found = asText(source[key]);
    if (found) return found;
  }
  return "";
}

const stringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(asText).filter(Boolean) : [];

function pegarValor(fonte: Record<string, unknown>, ...nomes: string[]): unknown {
  for (const nome of nomes) {
    const valor = fonte[nome];
    if (valor !== null && valor !== undefined) return valor;
  }
  return undefined;
}

const listaDeObjetos = (valor: unknown): Array<Record<string, unknown>> =>
  Array.isArray(valor) ? valor.filter((i): i is Record<string, unknown> => Boolean(i) && typeof i === "object" && !Array.isArray(i)) : [];

/** "arquivo" é o padrão: um modelo que esqueceu "kind" quase sempre quis dizer arquivo, não pasta vazia. */
function normalizarKind(valor: unknown): "pasta" | "arquivo" {
  const texto = asText(valor).toLowerCase();
  return texto.startsWith("pasta") || texto.startsWith("dir") || texto.startsWith("folder") ? "pasta" : "arquivo";
}

function normalizarArea(valor: unknown): "engenharia" | "uefn" {
  return asText(valor).toLowerCase().startsWith("uefn") ? "uefn" : "engenharia";
}

export function normalizeProjectSpec(value: unknown): ProjectSpec | null {
  const spec = asRecord(value);
  if (!spec) return null;

  const identity = asRecord(spec.identity) ?? {};
  const validation = asRecord(spec.validation) ?? {};

  const name = pick(identity, "name", "title", "projectName", "nome", "titulo");
  const purpose = pick(identity, "purpose", "objective", "goal", "objetivo", "proposito");
  const description = pick(identity, "description", "summary", "descricao", "resumo");

  const structure = listaDeObjetos(pegarValor(spec, "structure", "estrutura", "tree", "arvore")).map((item) => ({
    path: pick(item, "path", "caminho"),
    kind: normalizarKind(pegarValor(item, "kind", "type", "tipo")),
    description: pick(item, "description", "descricao", "purpose", "proposito"),
  })).filter((item) => item.path);

  const files = listaDeObjetos(pegarValor(spec, "files", "arquivos")).map((item) => ({
    path: pick(item, "path", "caminho"),
    content: asText(pegarValor(item, "content", "conteudo", "code", "codigo")),
    description: pick(item, "description", "descricao"),
  })).filter((item) => item.path);

  return {
    ...spec,
    identity: {
      ...identity,
      name,
      purpose: purpose || description,
      description: description || purpose,
      area: normalizarArea(pegarValor(identity, "area", "categoria", "category")),
      stack: pick(identity, "stack", "technology", "tecnologia", "linguagem") || "Não informado",
    },
    structure,
    files,
    setup: stringList(pegarValor(spec, "setup", "passos", "howToRun", "comoRodar")),
    risks: stringList(pegarValor(spec, "risks", "riscos")),
    validation: {
      completeStructure: validation.completeStructure !== false,
      filesMatchStructure: validation.filesMatchStructure !== false,
      runnable: validation.runnable === true,
      missingSteps: stringList(pegarValor(validation, "missingSteps", "faltam", "missingDependencies")),
      summary: pick(validation, "summary", "resumo", "conclusion"),
    },
  };
}

export const PROJECT_SPEC_SCHEMA = {
  name: "projeto_construtor",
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
          area: { type: "string", enum: ["engenharia", "uefn"] },
          stack: { type: "string" },
        },
        required: ["name", "purpose", "description", "area", "stack"],
        additionalProperties: false,
      },
      structure: {
        type: "array",
        items: {
          type: "object",
          properties: {
            path: { type: "string" },
            kind: { type: "string", enum: ["pasta", "arquivo"] },
            description: { type: "string" },
          },
          required: ["path", "kind", "description"],
          additionalProperties: false,
        },
      },
      files: {
        type: "array",
        items: {
          type: "object",
          properties: {
            path: { type: "string" },
            content: { type: "string" },
            description: { type: "string" },
          },
          required: ["path", "content", "description"],
          additionalProperties: false,
        },
      },
      setup: { type: "array", items: { type: "string" } },
      risks: { type: "array", items: { type: "string" } },
      validation: {
        type: "object",
        properties: {
          completeStructure: { type: "boolean" },
          filesMatchStructure: { type: "boolean" },
          runnable: { type: "boolean" },
          missingSteps: { type: "array", items: { type: "string" } },
          summary: { type: "string" },
        },
        required: ["completeStructure", "filesMatchStructure", "runnable", "missingSteps", "summary"],
        additionalProperties: false,
      },
    },
    required: ["identity", "structure", "files", "setup", "risks", "validation"],
    additionalProperties: false,
  },
};

/** Repetido no prompt porque nem todo modelo grátis respeita json_schema. */
export const PROJECT_SHAPE_INSTRUCTION = `Estrutura obrigatória, com estes nomes exatos de campo:
{"identity":{"name","purpose","description","area","stack"},"structure":[{"path","kind","description"}],"files":[{"path","content","description"}],"setup":["passo 1","passo 2"],"risks":["risco 1"],"validation":{"completeStructure","filesMatchStructure","runnable","missingSteps","summary"}}

"identity.area" é exatamente "engenharia" ou "uefn" — nunca outra palavra.

"structure" é a árvore COMPLETA do projeto, pasta por pasta e arquivo por
arquivo, cada entrada com "kind":"pasta" ou "kind":"arquivo". "files" traz o
CONTEÚDO só dos arquivos que valem a pena escrever de verdade — não repita
pasta vazia nem arquivo que só existiria em branco.

Regra por área, porque misturar as duas é o erro mais comum:
- "engenharia": cada arquivo em "files" é código completo, executável, sem
  TODO escondido — o aluno abre a pasta e roda.
- "uefn": Verse não roda fora do UEFN. Cada arquivo ".verse" em "files" é o
  CÓDIGO PARA COLAR no Verse Explorer, nunca um projeto para abrir direto — diga
  isso na "description" do arquivo e repita em "setup" (que dispositivo Verse
  criar no UEFN, onde colar cada arquivo, nessa ordem). "validation.runnable"
  quase nunca é true numa área uefn, porque sempre depende desse passo manual
  no editor.

"setup" é o passo a passo real para ir do zip a algo funcionando (ex.:
"npm install", "npm run dev", ou os passos no editor do UEFN). "risks" é o que
pode dar errado ou limitar esse projeto — nada de encher linguiça: se não há
risco real, a lista fica menor, não inventada.`;

const registroProjeto = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
const textoProjeto = (value: unknown) => typeof value === "string" ? value.trim() : "";
const palavrasProjeto = (value: unknown) => Array.isArray(value) ? value.map(textoProjeto).filter(Boolean) : [];

/** A estrutura mínima para o projeto poder ser baixado e usado. */
export function validateProjectSpec(value: unknown) {
  const spec = registroProjeto(value);
  const identity = registroProjeto(spec?.identity);
  const validation = registroProjeto(spec?.validation);
  const structure = Array.isArray(spec?.structure) ? spec.structure : [];
  const files = Array.isArray(spec?.files) ? spec.files : [];
  const missing = palavrasProjeto(validation?.missingSteps);
  const issues: string[] = [];
  if (!textoProjeto(identity?.name) || !textoProjeto(identity?.purpose) || !textoProjeto(identity?.description)) issues.push("identity");
  if (!structure.length) issues.push("structure");
  if (!files.length) issues.push("files");
  const caminhosDaArvore = new Set(structure.map((item) => textoProjeto(registroProjeto(item)?.path)));
  if (files.some((item) => !caminhosDaArvore.has(textoProjeto(registroProjeto(item)?.path)))) issues.push("filesMatchStructure");
  return { valid: !issues.length && !missing.length, issues, missingSteps: missing };
}
