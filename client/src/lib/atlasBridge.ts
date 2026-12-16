/**
 * A ponte entre o Atlas e a LIA.
 *
 * O Atlas disseca um sistema — arquitetura, camadas, decisões, métricas — mas
 * não escreve aula. A LIA escreve aula, só que partindo de uma frase solta do
 * aluno, sem nada daquele estudo. O código gerado aqui carrega o módulo do
 * Atlas inteiro para dentro do pedido da LIA: ela deixa de adivinhar o recorte
 * e passa a ensinar exatamente o sistema que o Atlas projetou.
 *
 * O código é autossuficiente de propósito. Guardar só um identificador seria
 * menor, mas então colar o código em outra máquina — a do amigo — não acharia
 * módulo nenhum e o aluno veria um erro sem entender por quê.
 */

import { deBase64, paraBase64 } from "./base64Utf8";

export type PonteAtlas = {
  v: 1;
  nome: string;
  proposito: string;
  categoria: string;
  objetivo: string;
  resultado: string;
  etapas: string[];
  camadas: Array<{ nome: string; proposito: string; responsabilidades: string[]; riscos: string[] }>;
  decisoes: Array<{ decisao: string; tradeoff: string }>;
  metricas: Array<{ nome: string; alvo: string }>;
};

export const PREFIXO_PONTE = "ATLAS1-";

/** O que o Atlas guarda no código. Só o que muda a aula que a LIA vai escrever. */
type ModuloParaPonte = {
  identity: { name: string; purpose: string; category: string };
  intent?: { objective?: string; expectedResult?: string };
  processing?: string[];
  layers?: Array<{ name: string; purpose: string; responsibilities: string[]; risks: string[] }>;
  decisions?: Array<{ decision: string; tradeoff: string }>;
  metrics?: Array<{ name: string; target: string }>;
};

const texto = (valor: unknown): string => (typeof valor === "string" ? valor.trim() : "");
const lista = (valor: unknown): string[] => (Array.isArray(valor) ? valor.map(texto).filter(Boolean) : []);

/** Transforma o módulo do Atlas no código que o aluno cola na LIA. */
export function gerarCodigoDaPonte(modulo: ModuloParaPonte): string {
  const ponte: PonteAtlas = {
    v: 1,
    nome: texto(modulo.identity?.name),
    proposito: texto(modulo.identity?.purpose),
    categoria: texto(modulo.identity?.category),
    objetivo: texto(modulo.intent?.objective),
    resultado: texto(modulo.intent?.expectedResult),
    etapas: lista(modulo.processing),
    camadas: (modulo.layers ?? []).map((c) => ({
      nome: texto(c?.name),
      proposito: texto(c?.purpose),
      responsabilidades: lista(c?.responsibilities),
      riscos: lista(c?.risks),
    })).filter((c) => c.nome),
    decisoes: (modulo.decisions ?? []).map((d) => ({
      decisao: texto(d?.decision),
      tradeoff: texto(d?.tradeoff),
    })).filter((d) => d.decisao),
    metricas: (modulo.metrics ?? []).map((m) => ({
      nome: texto(m?.name),
      alvo: texto(m?.target),
    })).filter((m) => m.nome),
  };
  return PREFIXO_PONTE + paraBase64(JSON.stringify(ponte));
}

/**
 * Lê o código colado. Devolve `null` para qualquer texto que não seja um código
 * — é assim que a LIA distingue "ATLAS1-..." de um pedido normal do aluno.
 */
export function lerCodigoDaPonte(bruto: string): PonteAtlas | null {
  // O aluno cola com espaço, quebra de linha e às vezes aspas em volta.
  const limpo = bruto.trim().replace(/^["'`]+|["'`]+$/g, "").replace(/\s+/g, "");
  if (!limpo.toUpperCase().startsWith(PREFIXO_PONTE)) return null;
  try {
    const dados = JSON.parse(deBase64(limpo.slice(PREFIXO_PONTE.length))) as PonteAtlas;
    // Sem nome não há o que ensinar: melhor recusar do que mandar a LIA
    // escrever um curso sobre coisa nenhuma.
    if (!dados || typeof dados !== "object" || !texto(dados.nome)) return null;
    return {
      v: 1,
      nome: texto(dados.nome),
      proposito: texto(dados.proposito),
      categoria: texto(dados.categoria),
      objetivo: texto(dados.objetivo),
      resultado: texto(dados.resultado),
      etapas: lista(dados.etapas),
      camadas: Array.isArray(dados.camadas) ? dados.camadas : [],
      decisoes: Array.isArray(dados.decisoes) ? dados.decisoes : [],
      metricas: Array.isArray(dados.metricas) ? dados.metricas : [],
    };
  } catch {
    // Código truncado na cópia, ou texto que só começa parecido.
    return null;
  }
}

/**
 * O briefing que vai junto do pedido para a LIA.
 *
 * Escrito como instrução, não como despejo de dados: o modelo precisa entender
 * que aquilo é o recorte do curso, senão ele resume o Atlas em vez de ensinar.
 */
export function briefingParaLia(ponte: PonteAtlas): string {
  const partes: string[] = [
    `Este curso nasce de um módulo já projetado no Atlas. Ensine o aluno a construir e entender ESTE sistema — não escreva um curso genérico sobre o assunto.`,
    ``,
    `Sistema: ${ponte.nome}`,
  ];
  if (ponte.proposito) partes.push(`Para que serve: ${ponte.proposito}`);
  if (ponte.objetivo) partes.push(`O que o aluno pediu: ${ponte.objetivo}`);
  if (ponte.resultado) partes.push(`Onde ele precisa chegar: ${ponte.resultado}`);

  if (ponte.etapas.length) {
    partes.push(``, `Caminho que o Atlas traçou:`, ...ponte.etapas.map((e, i) => `${i + 1}. ${e}`));
  }

  if (ponte.camadas.length) {
    partes.push(``, `Camadas do sistema — cada uma merece pelo menos uma aula própria:`);
    for (const camada of ponte.camadas) {
      const responsa = camada.responsabilidades?.length ? ` Responsabilidades: ${camada.responsabilidades.join("; ")}.` : "";
      const riscos = camada.riscos?.length ? ` Riscos a ensinar: ${camada.riscos.join("; ")}.` : "";
      partes.push(`- ${camada.nome}: ${camada.proposito}.${responsa}${riscos}`);
    }
  }

  if (ponte.decisoes.length) {
    partes.push(``, `Decisões técnicas que o aluno precisa saber justificar:`);
    for (const d of ponte.decisoes) {
      partes.push(`- ${d.decisao}${d.tradeoff ? ` (o que se perde: ${d.tradeoff})` : ""}`);
    }
  }

  if (ponte.metricas.length) {
    partes.push(``, `Ao final o aluno deve conseguir medir: ${ponte.metricas.map((m) => `${m.nome} (alvo: ${m.alvo})`).join("; ")}.`);
  }

  partes.push(
    ``,
    `Cubra TODAS as camadas e TODAS as decisões acima ao longo das unidades.`,
    `O projeto final deve ser este sistema funcionando, não um exercício solto.`,
  );
  return partes.join("\n");
}
