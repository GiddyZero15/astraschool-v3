/**
 * A LIA estudando o código do aluno.
 *
 * Quatro coisas: a visão geral do projeto (o que é, como roda, onde estão os
 * problemas), a explicação de um arquivo parte por parte, a conversa sobre o
 * código e um curso para o aluno aprender a trabalhar nele.
 *
 * Ela ensina, não reescreve: aponta o erro com a linha, explica o porquê e
 * diz como consertar — quem conserta é o aluno, senão ele não aprende.
 *
 * Os problemas achados no código DELE entram no Cérebro: erro que aparece no
 * projeto do aluno e de novo no exercício vira "erro que se repete".
 */
import { completeWithLia, streamWithLia } from "./liaRuntime";
import { extractJson, generateOutline, saveCourse, type Course } from "./courseBuilder";
import { AREAS_DE_ESTUDO } from "./areas";
import { learnerContext } from "./learner";
import { mudarCerebro, registrarAula, registrarEvento } from "./cerebro";
import { talvezConsolidar } from "./cerebroLia";
import { numerarLinhas, type ArquivoDeCodigo, type ProjetoDeCodigo } from "@shared/codigoArquivos";
import {
  areaDoProjeto,
  linguagemPrincipal,
  salvarAnaliseDeArquivo,
  salvarVisaoGeral,
  type AnaliseDeArquivo,
  type Gravidade,
  type Problema,
  type VisaoGeral,
} from "./meuCodigo";

/** Quanto do código vai num pedido. Cabe no proxy (60 mil por mensagem) com folga para o resto. */
const CARACTERES_NO_PEDIDO = 45_000;
const CARACTERES_POR_ARQUIVO_NA_VISAO = 8_000;
const CARACTERES_DO_ARQUIVO_EXPLICADO = 40_000;

const problemaSchema = {
  type: "object",
  properties: {
    arquivo: { type: "string" },
    linha: { type: "integer" },
    gravidade: { type: "string", enum: ["erro", "risco", "melhoria"] },
    titulo: { type: "string" },
    explicacao: { type: "string" },
    comoCorrigir: { type: "string" },
  },
  required: ["arquivo", "linha", "gravidade", "titulo", "explicacao", "comoCorrigir"],
  additionalProperties: false,
} as const;

const textos = { type: "array", items: { type: "string" } } as const;

const visaoSchema = {
  name: "visao_do_projeto",
  strict: true,
  schema: {
    type: "object",
    properties: {
      resumo: { type: "string" },
      tecnologias: textos,
      estrutura: {
        type: "array",
        items: { type: "object", properties: { caminho: { type: "string" }, papel: { type: "string" } }, required: ["caminho", "papel"], additionalProperties: false },
      },
      comoRodar: textos,
      problemas: { type: "array", items: problemaSchema },
      proximosPassos: textos,
      conceitos: textos,
    },
    required: ["resumo", "tecnologias", "estrutura", "comoRodar", "problemas", "proximosPassos", "conceitos"],
    additionalProperties: false,
  },
} as const;

const arquivoSchema = {
  name: "explicacao_do_arquivo",
  strict: true,
  schema: {
    type: "object",
    properties: {
      resumo: { type: "string" },
      partes: {
        type: "array",
        items: { type: "object", properties: { linhas: { type: "string" }, explicacao: { type: "string" } }, required: ["linhas", "explicacao"], additionalProperties: false },
      },
      problemas: { type: "array", items: problemaSchema },
      conceitos: textos,
    },
    required: ["resumo", "partes", "problemas", "conceitos"],
    additionalProperties: false,
  },
} as const;

const REGRAS_DE_ENSINO = `Você está estudando o código do PRÓPRIO aluno, para ensinar:
- Aponte problemas reais com o arquivo e a LINHA (os números estão na frente de cada linha). Sem número certo, use 0.
- "erro": quebra ou dá resultado errado. "risco": funciona hoje mas vai dar problema (segurança, dado perdido, travamento). "melhoria": funciona, mas tem jeito melhor.
- Explique o PORQUÊ de cada problema e diga como consertar em palavras, com no máximo um trecho curto de exemplo. Não reescreva o arquivo: quem conserta é o aluno.
- Não invente problema para encher lista. Código bom merece ser dito bom.
- Português do Brasil, direto, sem enrolação.`;

function sistema(projeto: ProjetoDeCodigo): string {
  const area = AREAS_DE_ESTUDO[areaDoProjeto(projeto)];
  return [area.persona, REGRAS_DE_ENSINO, area.regras.join("\n"), learnerContext({ area: area.id }), "Responda SOMENTE com o JSON pedido."].filter(Boolean).join("\n\n");
}

/** A árvore do projeto e o conteúdo do que importa, até o teto do pedido. */
export function pedidoDoProjeto(projeto: ProjetoDeCodigo): string {
  const arvore = projeto.arquivos.map((a) => `${a.caminho} (${a.linguagem}, ${a.linhas} linhas)`).join("\n");
  const blocos: string[] = [];
  let usado = arvore.length;
  for (const arquivo of projeto.arquivos) {
    const trecho = arquivo.conteudo.slice(0, CARACTERES_POR_ARQUIVO_NA_VISAO);
    const bloco = `===== ${arquivo.caminho} =====\n${numerarLinhas(trecho)}${trecho.length < arquivo.conteudo.length ? "\n[… continua]" : ""}`;
    if (usado + bloco.length > CARACTERES_NO_PEDIDO) break;
    blocos.push(bloco);
    usado += bloco.length;
  }
  const lidos = blocos.length;
  return `Projeto do aluno: ${projeto.origem.nome}
Arquivos (${projeto.arquivos.length}):
${arvore}

Conteúdo${lidos < projeto.arquivos.length ? ` dos ${lidos} arquivos mais importantes (os outros só pelo nome)` : ""}:
${blocos.join("\n\n")}

Faça a visão geral deste projeto para o aluno:
- "resumo": o que o projeto faz e como as partes conversam, em 3 a 5 frases.
- "tecnologias": linguagens, bibliotecas e ferramentas que aparecem.
- "estrutura": os arquivos e pastas principais e o papel de cada um (no máximo 12).
- "comoRodar": passos para rodar na máquina do aluno, pelo que o projeto mostra. Se não der para saber, diga o que falta.
- "problemas": os mais importantes do projeto (no máximo 12), do mais grave ao mais leve.
- "proximosPassos": o que o aluno deve estudar ou fazer a seguir para trabalhar bem neste projeto (3 a 6).
- "conceitos": os conceitos de programação que o projeto usa (5 a 12 nomes curtos).`;
}

const GRAVIDADES: Gravidade[] = ["erro", "risco", "melhoria"];

function lerProblemas(valor: unknown, arquivoPadrao?: string): Problema[] {
  if (!Array.isArray(valor)) return [];
  return valor.flatMap((p): Problema[] => {
    if (!p || typeof p !== "object") return [];
    const b = p as Record<string, unknown>;
    const titulo = typeof b.titulo === "string" ? b.titulo.trim() : "";
    if (!titulo) return [];
    return [{
      arquivo: arquivoPadrao ?? (typeof b.arquivo === "string" ? b.arquivo.replace(/\\/g, "/").replace(/^\.\//, "") : ""),
      linha: typeof b.linha === "number" && b.linha > 0 ? Math.round(b.linha) : 0,
      gravidade: GRAVIDADES.includes(b.gravidade as Gravidade) ? (b.gravidade as Gravidade) : "melhoria",
      titulo,
      explicacao: typeof b.explicacao === "string" ? b.explicacao : "",
      comoCorrigir: typeof b.comoCorrigir === "string" ? b.comoCorrigir : "",
    }];
  });
}

const listaDeTextos = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim().length > 0) : []);

export function lerVisaoGeral(valor: unknown): VisaoGeral | null {
  if (!valor || typeof valor !== "object") return null;
  const b = valor as Record<string, unknown>;
  if (typeof b.resumo !== "string" || !b.resumo.trim()) return null;
  return {
    resumo: b.resumo,
    tecnologias: listaDeTextos(b.tecnologias),
    estrutura: Array.isArray(b.estrutura)
      ? b.estrutura.flatMap((e) => (e && typeof e === "object" && typeof (e as Record<string, unknown>).caminho === "string" ? [{ caminho: String((e as Record<string, unknown>).caminho), papel: String((e as Record<string, unknown>).papel ?? "") }] : []))
      : [],
    comoRodar: listaDeTextos(b.comoRodar),
    problemas: lerProblemas(b.problemas),
    proximosPassos: listaDeTextos(b.proximosPassos),
    conceitos: listaDeTextos(b.conceitos),
    em: Date.now(),
  };
}

export function lerAnaliseDeArquivo(valor: unknown, caminho: string, cortado: boolean): AnaliseDeArquivo | null {
  if (!valor || typeof valor !== "object") return null;
  const b = valor as Record<string, unknown>;
  if (typeof b.resumo !== "string" || !b.resumo.trim()) return null;
  return {
    resumo: b.resumo,
    partes: Array.isArray(b.partes)
      ? b.partes.flatMap((p) => (p && typeof p === "object" && typeof (p as Record<string, unknown>).explicacao === "string" ? [{ linhas: String((p as Record<string, unknown>).linhas ?? ""), explicacao: String((p as Record<string, unknown>).explicacao) }] : []))
      : [],
    // O arquivo é o que foi explicado, diga a LIA o que disser.
    problemas: lerProblemas(b.problemas, caminho),
    conceitos: listaDeTextos(b.conceitos),
    cortado,
    em: Date.now(),
  };
}

/**
 * O que o Cérebro aprende com o código do aluno: os conceitos que ele usa
 * entram no mapa, e cada erro e risco vira um evento para a LIA reler.
 * Melhoria não entra: estilo não é lacuna.
 */
function aprenderComOCodigo(projeto: ProjetoDeCodigo, conceitos: string[], problemas: Problema[], onde: string) {
  const area = areaDoProjeto(projeto);
  mudarCerebro((c) => {
    let cerebro = conceitos.length ? registrarAula(c, { area, aula: onde, conceitos }) : c;
    for (const p of problemas.filter((x) => x.gravidade !== "melhoria").slice(0, 8)) {
      cerebro = registrarEvento(cerebro, { tipo: "codigo", area, aula: onde, detalhe: `No código dele (${p.arquivo}${p.linha ? `:${p.linha}` : ""}): ${p.titulo} — ${p.explicacao}` });
    }
    return cerebro;
  });
  talvezConsolidar();
}

async function pedirJson(projeto: ProjetoDeCodigo, conteudo: string, schema: unknown): Promise<unknown> {
  const resposta = await completeWithLia({
    task: "plan",
    temperature: 0.2,
    maxTokens: 6000,
    responseFormat: { type: "json_schema", json_schema: schema },
    messages: [
      { role: "system", content: sistema(projeto) },
      { role: "user", content: conteudo },
    ],
  });
  try {
    return extractJson(resposta.text);
  } catch {
    return null;
  }
}

export async function analisarProjeto(projeto: ProjetoDeCodigo): Promise<VisaoGeral> {
  const visao = lerVisaoGeral(await pedirJson(projeto, pedidoDoProjeto(projeto), visaoSchema));
  if (!visao) throw new Error("A LIA não conseguiu analisar o projeto agora. Tente de novo em instantes.");
  salvarVisaoGeral(projeto.id, visao);
  aprenderComOCodigo(projeto, visao.conceitos, visao.problemas, `Projeto ${projeto.origem.nome}`);
  return visao;
}

export async function analisarArquivo(projeto: ProjetoDeCodigo, arquivo: ArquivoDeCodigo): Promise<AnaliseDeArquivo> {
  const trecho = arquivo.conteudo.slice(0, CARACTERES_DO_ARQUIVO_EXPLICADO);
  const cortado = trecho.length < arquivo.conteudo.length;
  const pedido = `Arquivo do projeto "${projeto.origem.nome}": ${arquivo.caminho} (${arquivo.linguagem}, ${arquivo.linhas} linhas)${cortado ? " — grande demais: abaixo vai só o começo" : ""}.

${numerarLinhas(trecho)}

Explique este arquivo para o aluno:
- "resumo": para que ele serve e como se encaixa no projeto, em 2 a 4 frases.
- "partes": o arquivo dividido em blocos, na ordem ("linhas": "1-12"); para cada um, o que faz e POR QUE foi escrito assim — o raciocínio, não a leitura do código.
- "problemas": os problemas deste arquivo, com a linha.
- "conceitos": os conceitos de programação que aparecem (nomes curtos).`;
  const analise = lerAnaliseDeArquivo(await pedirJson(projeto, pedido, arquivoSchema), arquivo.caminho, cortado);
  if (!analise) throw new Error("A LIA não conseguiu explicar este arquivo agora. Tente de novo em instantes.");
  salvarAnaliseDeArquivo(projeto.id, arquivo.caminho, analise);
  aprenderComOCodigo(projeto, analise.conceitos, analise.problemas, `${projeto.origem.nome}/${arquivo.caminho}`);
  return analise;
}

/**
 * O código que vai junto na conversa, numerado, até o teto do pedido.
 *
 * Antes ia só o arquivo aberto na tela — que por padrão é o README. No teste
 * real o aluno perguntou da "linha 13" do notas.py e a LIA respondeu que não
 * tinha o arquivo. Agora vão, nesta ordem: o arquivo aberto, os arquivos que
 * a pergunta cita pelo nome, e o resto por importância até caber.
 */
export function codigoParaConversa(projeto: ProjetoDeCodigo, aberto: ArquivoDeCodigo | null, perguntas: string): string {
  const texto = perguntas.toLowerCase();
  const citado = (a: ArquivoDeCodigo) => {
    const nome = a.caminho.split("/").pop()!.toLowerCase();
    return texto.includes(nome) || texto.includes(nome.replace(/\.[^.]+$/, ""));
  };
  const ordem = [
    ...(aberto ? [aberto] : []),
    ...projeto.arquivos.filter((a) => a !== aberto && citado(a)),
    ...projeto.arquivos.filter((a) => a !== aberto && !citado(a)),
  ];
  const blocos: string[] = [];
  let usado = 0;
  for (const a of ordem) {
    const trecho = a.conteudo.slice(0, 30_000);
    const bloco = `===== ${a.caminho} =====\n${numerarLinhas(trecho)}${trecho.length < a.conteudo.length ? "\n[… continua]" : ""}`;
    if (usado + bloco.length > CARACTERES_NO_PEDIDO) continue;
    blocos.push(bloco);
    usado += bloco.length;
  }
  return blocos.length ? `Código do projeto (cada linha com o número na frente):\n${blocos.join("\n\n")}` : "";
}

/** A conversa sobre o código, em fluxo. O código do projeto vai junto, numerado. */
export async function perguntarSobreOCodigo(entrada: {
  projeto: ProjetoDeCodigo;
  arquivo: ArquivoDeCodigo | null;
  visao: VisaoGeral | undefined;
  historico: Array<{ role: "user" | "assistant"; content: string }>;
  onDelta: (texto: string) => void;
}): Promise<string> {
  const { projeto, arquivo, visao, historico } = entrada;
  const area = AREAS_DE_ESTUDO[areaDoProjeto(projeto)];
  const ultima = historico.at(-1);
  if (ultima?.role === "user") {
    mudarCerebro((c) => registrarEvento(c, { tipo: "pergunta", area: area.id, aula: `Projeto ${projeto.origem.nome}`, detalhe: `Perguntou sobre o próprio código: ${ultima.content}` }));
  }
  const contexto = [
    `Projeto do aluno: ${projeto.origem.nome}. Arquivos: ${projeto.arquivos.map((a) => a.caminho).slice(0, 80).join(", ")}`,
    visao ? `Visão geral que você já fez: ${visao.resumo}` : "",
    arquivo ? `Arquivo aberto na tela agora: ${arquivo.caminho}` : "",
    codigoParaConversa(projeto, arquivo, historico.filter((t) => t.role === "user").map((t) => t.content).join(" ")),
  ].filter(Boolean).join("\n\n");
  const resultado = await streamWithLia({
    task: "code",
    messages: [
      {
        role: "system",
        content: [area.persona, REGRAS_DE_ENSINO, "Responda em markdown, citando arquivo e linha quando falar de um trecho.", learnerContext({ area: area.id }), contexto].filter(Boolean).join("\n\n"),
      },
      ...historico,
    ],
    onDelta: entrada.onDelta,
  });
  return resultado.text;
}

/**
 * O resumo do projeto no formato que o curso usa como briefing.
 *
 * Vai como bloco separado (igual ao código do Atlas): cada aula depois é
 * escrita sobre ESTE projeto, com os nomes dele, em vez de um curso genérico.
 */
export function briefingDoProjeto(projeto: ProjetoDeCodigo, visao: VisaoGeral): string {
  return `===== O PROJETO DO ALUNO (código real, estudado pela LIA) =====
Projeto: ${projeto.origem.nome}
O que é: ${visao.resumo}
Tecnologias: ${visao.tecnologias.join(", ") || "—"}
Estrutura:
${visao.estrutura.map((e) => `- ${e.caminho}: ${e.papel}`).join("\n") || "—"}
Como rodar:
${visao.comoRodar.map((p) => `- ${p}`).join("\n") || "—"}
Problemas encontrados no código dele:
${visao.problemas.map((p) => `- [${p.gravidade}] ${p.arquivo}${p.linha ? `:${p.linha}` : ""} — ${p.titulo}`).join("\n") || "—"}
===== fim do projeto =====

O curso ensina o aluno a TRABALHAR NESTE PROJETO: entender cada parte, rodar, consertar os problemas acima (a aula explica; o aluno conserta) e evoluir o código. Use os nomes reais dos arquivos e das funções.`;
}

/** Um curso para o aluno aprender a trabalhar no próprio projeto, na área certa. */
export async function cursoDoProjeto(projeto: ProjetoDeCodigo, visao: VisaoGeral): Promise<Course> {
  const curso = await generateOutline(
    `Trabalhar no projeto ${projeto.origem.nome}`,
    {},
    linguagemPrincipal(projeto),
    undefined,
    [],
    briefingDoProjeto(projeto, visao),
    areaDoProjeto(projeto),
    { linguagemFixa: true },
  );
  saveCourse(curso);
  return curso;
}
