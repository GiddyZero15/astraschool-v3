import { describe, expect, it } from "vitest";
import { LAB_LANGUAGES, findLanguage, languageIdFromName } from "./labLanguages";

describe("catálogo de linguagens do laboratório", () => {
  it("toda linguagem marcada como executável tem um motor de verdade", () => {
    for (const language of LAB_LANGUAGES.filter((item) => item.runnable)) {
      expect(language.engine, `${language.name} diz que executa mas não tem motor`).toBeDefined();
    }
  });

  it("nenhuma linguagem sem motor se apresenta como executável", () => {
    for (const language of LAB_LANGUAGES.filter((item) => !item.runnable)) {
      expect(language.engine).toBeUndefined();
      expect(language.howToRun, `${language.name} não executa aqui e precisa dizer como rodar fora`).toBeTruthy();
    }
  });

  it("executa exatamente as quatro que rodam sem instalar nada", () => {
    expect(LAB_LANGUAGES.filter((item) => item.runnable).map((item) => item.id).sort()).toEqual(["javascript", "python", "sql", "typescript"]);
  });

  it("o exemplo inicial do SQL cria a própria tabela", () => {
    // O banco nasce vazio a cada execução: um starter que só faz SELECT
    // falharia de cara com "no such table" e pareceria defeito da plataforma.
    const sql = findLanguage("sql").starter;
    expect(sql).toMatch(/CREATE TABLE\s+notas/i);
    expect(sql).toMatch(/INSERT INTO\s+notas/i);
    expect(sql.indexOf("CREATE TABLE")).toBeLessThan(sql.indexOf("SELECT"));
  });

  it("todo exemplo inicial vem preenchido", () => {
    for (const language of LAB_LANGUAGES) {
      expect(language.starter.trim(), `${language.name} sem código inicial`).not.toBe("");
    }
  });

  it("reconhece a linguagem pelo nome usado no perfil", () => {
    expect(languageIdFromName("TypeScript")).toBe("typescript");
    expect(languageIdFromName("py")).toBe("python");
    expect(languageIdFromName("linguagem inventada")).toBe("javascript");
  });
});
