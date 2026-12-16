import React, { Fragment, useState, type ReactNode } from "react";
import { isReadableLink, openReader } from "../lib/readerStore";

/**
 * Renderizador de texto da LIA. Constrói elementos React (nunca injeta HTML),
 * e cobre o que as aulas realmente usam: títulos, listas, tabelas, citações,
 * links que abrem, código inline e blocos de código com botão de copiar.
 */
/**
 * Memoizado de propósito: durante o streaming o componente pai redesenha
 * várias vezes, e reprocessar o texto inteiro a cada vez travava a página.
 */
export const RichText = React.memo(function RichText({ text }: { text: string }) {
  const blocks = React.useMemo(() => renderBlocks(text), [text]);
  return <div className="richtext">{blocks}</div>;
});

function renderBlocks(source: string): ReactNode[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let key = 0;

  const isTableRow = (line: string) => line.trim().startsWith("|") && line.trim().endsWith("|");
  const isDivider = (line: string) => /^\s*\|?[\s:|-]+\|?\s*$/.test(line) && line.includes("-");

  while (i < lines.length) {
    const line = lines[i] ?? "";

    // bloco de código ```lang
    if (line.trim().startsWith("```")) {
      const lang = line.trim().slice(3).trim();
      const code: string[] = [];
      i++;
      while (i < lines.length && !(lines[i] ?? "").trim().startsWith("```")) {
        code.push(lines[i] ?? "");
        i++;
      }
      i++;
      blocks.push(<CodeBlock key={key++} language={lang} code={code.join("\n")} />);
      continue;
    }

    // tabela
    if (isTableRow(line) && isDivider(lines[i + 1] ?? "")) {
      const cells = (row: string) =>
        row.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const head = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && isTableRow(lines[i] ?? "")) {
        rows.push(cells(lines[i] ?? ""));
        i++;
      }
      blocks.push(
        <div className="rt-tablewrap" key={key++}>
          <table className="rt-table">
            <thead>
              <tr>{head.map((h, hi) => <th key={hi}>{renderInline(h)}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((row, ri) => (
                <tr key={ri}>{row.map((cell, ci) => <td key={ci}>{renderInline(cell)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // título
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      const level = Math.min(6, (heading[1] ?? "#").length);
      blocks.push(
        <p className={`rt-h rt-h${level}`} key={key++}>
          {renderInline(heading[2] ?? "")}
        </p>,
      );
      i++;
      continue;
    }

    // citação / destaque
    if (/^\s*>\s?/.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i] ?? "")) {
        quote.push((lines[i] ?? "").replace(/^\s*>\s?/, ""));
        i++;
      }
      blocks.push(
        <blockquote className="rt-quote" key={key++}>
          {renderInline(quote.join(" "))}
        </blockquote>,
      );
      continue;
    }

    // lista com marcadores
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i] ?? "")) {
        items.push((lines[i] ?? "").replace(/^\s*[-*+]\s+/, ""));
        i++;
      }
      blocks.push(
        <ul className="rt-ul" key={key++}>
          {items.map((item, idx) => <li key={idx}>{renderInline(item)}</li>)}
        </ul>,
      );
      continue;
    }

    // lista numerada
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i] ?? "")) {
        items.push((lines[i] ?? "").replace(/^\s*\d+[.)]\s+/, ""));
        i++;
      }
      blocks.push(
        <ol className="rt-ol" key={key++}>
          {items.map((item, idx) => <li key={idx}>{renderInline(item)}</li>)}
        </ol>,
      );
      continue;
    }

    // régua
    if (/^\s*(---|\*\*\*|___)\s*$/.test(line)) {
      blocks.push(<hr className="rt-hr" key={key++} />);
      i++;
      continue;
    }

    if (line.trim() === "") {
      i++;
      continue;
    }

    // parágrafo
    //
    // A primeira linha é consumida SEMPRE, antes de qualquer condição. Sem
    // isto o laço podia não avançar nunca: uma linha que parece tabela
    // (começa e termina com "|") mas não tem a linha divisora logo abaixo não
    // era tratada como tabela lá em cima, caía aqui, e a condição
    // `!isTableRow(...)` barrava a própria linha — `i` ficava parado e a aba
    // congelava de vez, sem erro nenhum no console. Acontecia o tempo todo
    // durante o streaming, quando o cabeçalho da tabela chega antes do divisor.
    const para: string[] = [lines[i] ?? ""];
    i++;
    while (
      i < lines.length &&
      (lines[i] ?? "").trim() !== "" &&
      !/^\s*[-*+]\s+/.test(lines[i] ?? "") &&
      !/^\s*\d+[.)]\s+/.test(lines[i] ?? "") &&
      !/^#{1,6}\s+/.test(lines[i] ?? "") &&
      !/^\s*>\s?/.test(lines[i] ?? "") &&
      !(lines[i] ?? "").trim().startsWith("```") &&
      !isTableRow(lines[i] ?? "")
    ) {
      para.push(lines[i] ?? "");
      i++;
    }
    blocks.push(
      <p className="rt-p" key={key++}>
        {renderInline(para.join(" "))}
      </p>,
    );
  }

  return blocks;
}

/** Trata **negrito**, *itálico*, `código` e [links](url) dentro de um trecho. */
export function renderInline(text: string): ReactNode {
  const parts: ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*|\[[^\]]+\]\([^)\s]+\))/g;
  let last = 0;
  let key = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const token = match[0];

    if (token.startsWith("`")) {
      parts.push(<code className="rt-code" key={key++}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith("**")) {
      parts.push(<strong key={key++}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("[")) {
      const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token);
      const href = link?.[2] ?? "";
      if (link && isReadableLink(href)) {
        // Abre o leitor interno em vez de jogar o aluno para fora do app.
        parts.push(
          <a
            className="rt-link"
            key={key++}
            href={href}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey) return; // respeita "abrir em nova aba"
              event.preventDefault();
              openReader(href, link[1]);
            }}
          >
            {link[1]}
          </a>,
        );
      } else {
        parts.push(token);
      }
    } else {
      parts.push(<em key={key++}>{token.slice(1, -1)}</em>);
    }
    last = match.index + token.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <Fragment>{parts}</Fragment>;
}

function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="rt-pre">
      <div className="rt-pre-bar">
        <span className="rt-lang">{language || "código"}</span>
        <button type="button" className="rt-copy" onClick={copy}>
          {copied ? "copiado" : "copiar"}
        </button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}
