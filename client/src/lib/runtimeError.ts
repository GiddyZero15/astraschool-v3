/**
 * Traduz o erro bruto da execução em algo utilizável: a linha onde falhou e
 * uma mensagem curta. O traceback inteiro do Python é ilegível para quem está
 * aprendendo — o que importa é "linha 3, erro de sintaxe".
 */

export type RuntimeIssue = {
  line: number | null;
  message: string;
  /** Traceback completo, para quem quiser ver o detalhe. */
  raw: string;
};

const PY_LINE = /File "<exec>", line (\d+)/g;
const PY_FINAL = /^(\w*(?:Error|Exception|Warning))\s*:\s*(.+)$/m;
const JS_LINE = /(?:<anonymous>|Function code):(\d+)(?::\d+)?/;

const FRIENDLY: Array<[RegExp, string]> = [
  [/invalid decimal literal/i, "número ou nome escrito de forma inválida — confira a digitação desta linha."],
  [/invalid syntax/i, "a sintaxe desta linha não é válida."],
  [/unexpected indent/i, "o recuo (espaços no começo da linha) está inesperado."],
  [/is not defined|NameError/i, "você usou um nome que ainda não existe — confira se escreveu igual ao que criou."],
  [/unsupported operand type/i, "você está misturando tipos incompatíveis (por exemplo, texto com número)."],
  [/division by zero/i, "houve uma divisão por zero."],
  [/list index out of range/i, "você acessou uma posição que não existe na lista."],
  [/is not a function/i, "você chamou algo que não é uma função."],
  [/Cannot read propert/i, "você tentou ler uma propriedade de algo que está vazio (undefined/null)."],
  [/no such table:\s*(\S+)/i, "essa tabela não existe neste banco — o SQLite do laboratório começa vazio, então crie a tabela com CREATE TABLE antes de consultá-la."],
  [/no such column:\s*(\S+)/i, "essa coluna não existe na tabela — confira o nome escrito no SELECT."],
  [/UNIQUE constraint failed/i, "você tentou inserir um valor repetido numa coluna que exige valores únicos."],
];

function humanize(message: string): string {
  for (const [pattern, explanation] of FRIENDLY) {
    if (pattern.test(message)) return explanation;
  }
  return message;
}

export function parseRuntimeError(raw: string, language: "javascript" | "python" | "sql"): RuntimeIssue | null {
  if (!raw.trim()) return null;

  if (language === "sql") {
    // O SQLite não informa a linha; o que ele dá de útil é o trecho ("near ...").
    const near = /near "([^"]+)"/.exec(raw);
    const message = humanize(raw);
    return { line: null, message: near && message === raw ? `Erro de sintaxe perto de "${near[1]}".` : message, raw };
  }

  if (language === "python") {
    // a última ocorrência é a linha do código do aluno
    let line: number | null = null;
    let match: RegExpExecArray | null;
    PY_LINE.lastIndex = 0;
    while ((match = PY_LINE.exec(raw)) !== null) line = Number(match[1]);

    const final = PY_FINAL.exec(raw);
    const kind = final?.[1] ?? "Erro";
    const detail = final?.[2] ?? raw.split("\n").filter(Boolean).pop() ?? raw;
    return { line, message: `${kind}: ${humanize(detail)}`, raw };
  }

  const jsLine = JS_LINE.exec(raw);
  return {
    // o wrapper do executor adiciona uma linha antes do código do aluno
    line: jsLine ? Math.max(1, Number(jsLine[1]) - 1) : null,
    message: humanize(raw.split("\n")[0] ?? raw),
    raw,
  };
}
