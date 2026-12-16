/**
 * A ponte entre o Construtor de projeto e a LIA.
 *
 * Irmã de `atlasBridge.ts`, mas para o resultado do Construtor de projeto. O
 * Construtor desenha a árvore e os arquivos; quando o aluno quer que a LIA
 * ensine a MONTAR isso aula a aula (em vez de só baixar o .zip e seguir por
 * conta própria), esta ponte leva a árvore, os passos e os riscos para dentro
 * do pedido da LIA — nunca o conteúdo dos arquivos: a LIA explica e o aluno
 * escreve, como em qualquer aula; despejar o código pronto venceria o próprio
 * propósito de ensinar.
 */

import { deBase64, paraBase64 } from "./base64Utf8";

export type PonteProjeto = {
  v: 1;
  nome: string;
  proposito: string;
  area: "engenharia" | "uefn";
  stack: string;
  estrutura: Array<{ caminho: string; tipo: "pasta" | "arquivo"; descricao: string }>;
  passos: string[];
  riscos: string[];
};

export const PREFIXO_PONTE_PROJETO = "PROJ1-";

/** O que o Construtor guarda no código. Só o que muda a aula que a LIA vai escrever — nunca o conteúdo dos arquivos. */
type ProjetoParaPonte = {
  identity: { name: string; purpose: string; area: string; stack: string };
  structure?: Array<{ path: string; kind: string; description: string }>;
  setup?: string[];
  risks?: string[];
};

const texto = (valor: unknown): string => (typeof valor === "string" ? valor.trim() : "");
const lista = (valor: unknown): string[] => (Array.isArray(valor) ? valor.map(texto).filter(Boolean) : []);
const area = (valor: unknown): "engenharia" | "uefn" => (valor === "uefn" ? "uefn" : "engenharia");
const tipo = (valor: unknown): "pasta" | "arquivo" => (valor === "pasta" ? "pasta" : "arquivo");

/** Transforma o projeto do Construtor no código que o aluno cola na LIA. */
export function gerarCodigoDaPonteProjeto(projeto: ProjetoParaPonte): string {
  const ponte: PonteProjeto = {
    v: 1,
    nome: texto(projeto.identity?.name),
    proposito: texto(projeto.identity?.purpose),
    area: area(projeto.identity?.area),
    stack: texto(projeto.identity?.stack),
    estrutura: (projeto.structure ?? []).map((item) => ({
      caminho: texto(item?.path),
      tipo: tipo(item?.kind),
      descricao: texto(item?.description),
    })).filter((item) => item.caminho),
    passos: lista(projeto.setup),
    riscos: lista(projeto.risks),
  };
  return PREFIXO_PONTE_PROJETO + paraBase64(JSON.stringify(ponte));
}

/**
 * Lê o código colado. Devolve `null` para qualquer texto que não seja um
 * código — é assim que a LIA distingue "PROJ1-..." de um pedido normal.
 */
export function lerCodigoDaPonteProjeto(bruto: string): PonteProjeto | null {
  const limpo = bruto.trim().replace(/^["'`]+|["'`]+$/g, "").replace(/\s+/g, "");
  if (!limpo.toUpperCase().startsWith(PREFIXO_PONTE_PROJETO)) return null;
  try {
    const dados = JSON.parse(deBase64(limpo.slice(PREFIXO_PONTE_PROJETO.length))) as PonteProjeto;
    // Sem nome não há o que construir: melhor recusar do que mandar a LIA
    // escrever um curso sobre projeto nenhum.
    if (!dados || typeof dados !== "object" || !texto(dados.nome)) return null;
    return {
      v: 1,
      nome: texto(dados.nome),
      proposito: texto(dados.proposito),
      area: area(dados.area),
      stack: texto(dados.stack),
      estrutura: Array.isArray(dados.estrutura) ? dados.estrutura : [],
      passos: lista(dados.passos),
      riscos: lista(dados.riscos),
    };
  } catch {
    // Código truncado na cópia, ou texto que só começa parecido.
    return null;
  }
}

/**
 * O briefing que vai junto do pedido para a LIA.
 *
 * Escrito como instrução, não como despejo de dados: sem isto o modelo
 * resumiria a árvore do projeto em vez de ensinar o aluno a construí-la.
 */
export function briefingParaLiaDoProjeto(ponte: PonteProjeto): string {
  const partes: string[] = [
    `Este curso nasce de um projeto já desenhado no Construtor de projeto. Ensine o aluno a CONSTRUIR este projeto, pasta por pasta e arquivo por arquivo — não escreva um curso genérico sobre o assunto, e não entregue o código pronto: o aluno escreve, você explica o porquê.`,
    ``,
    `Projeto: ${ponte.nome}`,
    `Área: ${ponte.area}${ponte.stack ? ` · ${ponte.stack}` : ""}`,
  ];
  if (ponte.proposito) partes.push(`Para que serve: ${ponte.proposito}`);

  if (ponte.estrutura.length) {
    partes.push(``, `Árvore do projeto — cubra cada entrada, na ordem que fizer sentido construir:`);
    for (const item of ponte.estrutura) {
      partes.push(`- [${item.tipo}] ${item.caminho}${item.descricao ? `: ${item.descricao}` : ""}`);
    }
  }

  if (ponte.passos.length) {
    partes.push(``, `Passo a passo para rodar ou montar fora daqui:`, ...ponte.passos.map((p, i) => `${i + 1}. ${p}`));
  }

  if (ponte.riscos.length) {
    partes.push(``, `Riscos que o aluno precisa saber: ${ponte.riscos.join("; ")}.`);
  }

  if (ponte.area === "uefn") {
    partes.push(``, `Verse não roda no navegador: cada aula termina com o aluno testando o dispositivo dentro do próprio UEFN, nunca aqui.`);
  }

  partes.push(``, `Cubra TODA a árvore acima ao longo das unidades. O projeto final deve ser este projeto funcionando, não um exercício solto.`);
  return partes.join("\n");
}
