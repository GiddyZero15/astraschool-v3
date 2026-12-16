import { describe, expect, it, vi } from "vitest";
import { diagnosticText, formatSqlTable, lineOfOffset, runSql, runTypeScript } from "./labRunners";

/** Compilador de mentira: devolve o que o teste mandar, sem baixar nada. */
function fakeCompiler(result: { outputText: string; diagnostics?: Array<{ start?: number; category?: number; messageText?: unknown }> }) {
  return async () => ({ transpileModule: () => result });
}

function fakeSqlEngine(behaviour: { tables?: Array<{ columns: string[]; values: unknown[][] }>; rowsModified?: number; throws?: Error }) {
  const close = vi.fn();
  const engine = {
    Database: class {
      exec() { if (behaviour.throws) throw behaviour.throws; return behaviour.tables ?? []; }
      getRowsModified() { return behaviour.rowsModified ?? 0; }
      close() { close(); }
    },
  };
  return { load: async () => engine as never, close };
}

describe("runTypeScript", () => {
  it("apaga os tipos e executa o JavaScript resultante", async () => {
    const runJs = vi.fn().mockResolvedValue({ output: "Média: 8.166666666666666", error: null });
    const result = await runTypeScript("const n: number = 1; console.log(n);", {
      loadCompiler: fakeCompiler({ outputText: "const n = 1; console.log(n);" }),
      runJs,
    });
    expect(runJs).toHaveBeenCalledWith("const n = 1; console.log(n);");
    expect(result.output).toContain("Média");
    expect(result.error).toBeNull();
  });

  it("não executa nada quando o código não compila e aponta a linha", async () => {
    const runJs = vi.fn();
    const code = "const a = 1;\nconst b: = 2;\n";
    const result = await runTypeScript(code, {
      loadCompiler: fakeCompiler({ outputText: "", diagnostics: [{ start: code.indexOf("b:"), category: 1, messageText: "Type expected." }] }),
      runJs,
    });
    expect(runJs).not.toHaveBeenCalled();
    expect(result.error).toContain("Type expected.");
    expect(result.line).toBe(2);
  });

  it("ignora avisos que não são erro", async () => {
    const runJs = vi.fn().mockResolvedValue({ output: "ok", error: null });
    const result = await runTypeScript("const a = 1;", {
      loadCompiler: fakeCompiler({ outputText: "const a = 1;", diagnostics: [{ start: 0, category: 2, messageText: "só um aviso" }] }),
      runJs,
    });
    expect(runJs).toHaveBeenCalled();
    expect(result.error).toBeNull();
  });

  it("falha com franqueza quando o compilador não carrega", async () => {
    const result = await runTypeScript("const a = 1;", {
      loadCompiler: async () => { throw new Error("rede indisponível"); },
      runJs: vi.fn(),
    });
    expect(result.error).toContain("rede indisponível");
    expect(result.output).toBe("");
  });
});

describe("runSql", () => {
  it("devolve o resultado da consulta como tabela", async () => {
    const { load } = fakeSqlEngine({ tables: [{ columns: ["aluno_id", "media"], values: [[1, 8.17], [2, 6.17]] }] });
    const result = await runSql("SELECT 1;", load);
    expect(result.error).toBeNull();
    expect(result.output).toContain("aluno_id");
    expect(result.output).toContain("8.17");
    expect(result.output).toContain("2 linha(s)");
  });

  it("relata linhas afetadas quando o comando não devolve tabela", async () => {
    const { load } = fakeSqlEngine({ tables: [], rowsModified: 3 });
    const result = await runSql("INSERT INTO notas VALUES (1, 7);", load);
    expect(result.output).toContain("3 linha(s) afetada(s)");
    expect(result.error).toBeNull();
  });

  it("devolve o erro do banco e fecha a conexão mesmo assim", async () => {
    const { load, close } = fakeSqlEngine({ throws: new Error("no such table: notas") });
    const result = await runSql("SELECT * FROM notas;", load);
    expect(result.error).toContain("no such table");
    expect(close).toHaveBeenCalled();
  });
});

describe("formatSqlTable", () => {
  it("alinha as colunas e marca valores nulos", () => {
    const drawn = formatSqlTable({ columns: ["nome", "nota"], values: [["Ana", 10], ["Bartolomeu", null]] });
    const [header, separator, first] = drawn.split("\n");
    expect(header).toBe("nome       | nota");
    expect(separator).toBe("-----------+-----");
    expect(first).toBe("Ana        | 10");
    expect(drawn).toContain("NULL");
  });

  it("sobrevive a um resultado sem nenhuma linha", () => {
    const drawn = formatSqlTable({ columns: ["nome"], values: [] });
    expect(drawn).toContain("0 linha(s)");
  });
});

describe("auxiliares do compilador", () => {
  it("achata a cadeia de mensagens do TypeScript", () => {
    expect(diagnosticText({ messageText: "Erro externo", next: [{ messageText: "causa interna" }] })).toBe("Erro externo causa interna");
    expect(diagnosticText("simples")).toBe("simples");
  });

  it("converte posição em caractere para número de linha", () => {
    expect(lineOfOffset("a\nb\nc", 0)).toBe(1);
    expect(lineOfOffset("a\nb\nc", 4)).toBe(3);
    expect(lineOfOffset("a\nb", undefined)).toBeNull();
  });
});
