import { describe, expect, it } from "vitest";
import { parseRuntimeError } from "./runtimeError";

const pythonTraceback = `Traceback (most recent call last):
  File "/lib/python312.zip/_pyodide/_base.py", line 597, in eval_code_async
    await CodeRunner(
  File "<exec>", line 3
    asqs-9wdwdqwehioudqowiuhdqwhdiowqdhioqwh
        ^
SyntaxError: invalid decimal literal`;

describe("parseRuntimeError — Python", () => {
  it("encontra a linha do código do aluno, ignorando o traceback interno", () => {
    expect(parseRuntimeError(pythonTraceback, "python")?.line).toBe(3);
  });

  it("resume o erro em vez de despejar o traceback", () => {
    const issue = parseRuntimeError(pythonTraceback, "python")!;
    expect(issue.message).toContain("SyntaxError");
    expect(issue.message).toContain("confira a digitação");
    expect(issue.message.split("\n")).toHaveLength(1);
  });

  it("guarda o traceback completo para quem quiser ver", () => {
    expect(parseRuntimeError(pythonTraceback, "python")?.raw).toContain("_pyodide");
  });

  it("explica em português os erros mais comuns", () => {
    expect(parseRuntimeError("NameError: name 'x' is not defined", "python")?.message).toContain("ainda não existe");
    expect(parseRuntimeError("ZeroDivisionError: division by zero", "python")?.message).toContain("divisão por zero");
  });
});

describe("parseRuntimeError — JavaScript", () => {
  it("desconta a linha extra que o executor adiciona", () => {
    expect(parseRuntimeError("ReferenceError: x is not defined\n  at <anonymous>:4:1", "javascript")?.line).toBe(3);
  });

  it("traduz mensagens comuns", () => {
    expect(parseRuntimeError("TypeError: fn is not a function", "javascript")?.message).toContain("não é uma função");
  });

  it("não inventa linha quando não há informação", () => {
    expect(parseRuntimeError("Algo estranho aconteceu", "javascript")?.line).toBeNull();
  });
});

describe("parseRuntimeError — SQL", () => {
  it("explica a tabela inexistente lembrando que o banco começa vazio", () => {
    const issue = parseRuntimeError("no such table: notas", "sql")!;
    expect(issue.message).toContain("CREATE TABLE");
    expect(issue.line).toBeNull();
  });

  it("aponta o trecho onde o SQLite se perdeu", () => {
    expect(parseRuntimeError('near "SELCT": syntax error', "sql")?.message).toContain('perto de "SELCT"');
  });

  it("traduz coluna inexistente", () => {
    expect(parseRuntimeError("no such column: medias", "sql")?.message).toContain("coluna não existe");
  });

  it("mantém o texto original quando não conhece o erro", () => {
    const issue = parseRuntimeError("database is locked", "sql")!;
    expect(issue.message).toBe("database is locked");
    expect(issue.raw).toBe("database is locked");
  });
});

describe("sem erro", () => {
  it("não devolve nada quando a saída está limpa", () => {
    expect(parseRuntimeError("", "python")).toBeNull();
    expect(parseRuntimeError("   ", "javascript")).toBeNull();
    expect(parseRuntimeError("  ", "sql")).toBeNull();
  });
});
