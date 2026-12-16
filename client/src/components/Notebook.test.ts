import { describe, expect, it } from "vitest";
import { readLegacyAtlasNotes, readLegacyCodeEntries, readLegacyGeneratedLessons, readNotebookEntries } from "./Notebook";

describe("readNotebookEntries", () => {
  it("recupera páginas válidas e normaliza etiquetas ausentes", () => {
    const entries = readNotebookEntries(JSON.stringify([{ id: "nota-1", title: "Funções", body: "Uma função organiza uma regra.", createdAt: 1, updatedAt: 2 }, { title: 3 }]));
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ id: "nota-1", title: "Funções", tags: [] });
  });
  it("retorna uma coleção vazia quando o armazenamento está corrompido", () => {
    expect(readNotebookEntries("{quebrado")).toEqual([]);
  });
  it("converte notas antigas de aula e revisão em páginas pesquisáveis do caderno", () => {
    const entries = readLegacyAtlasNotes(JSON.stringify({ "logica-0": "Entendi entradas, regras e saída.", scenario: "Revogar a sessão e preservar logs." }));
    expect(entries).toHaveLength(2);
    expect(entries[0]?.tags).toContain("anotação");
    expect(entries[1]?.title).toMatch(/cenário defensivo/i);
  });
  it("converte aulas já geradas pela LIA em páginas preservadas no caderno", () => {
    const entries = readLegacyGeneratedLessons(JSON.stringify([{ id: "aula-1", createdAt: 1, topic: "funções", title: "Funções com prática", estimatedMinutes: 50, markdown: "# Aula completa" }]));
    expect(entries[0]).toMatchObject({ id: "legacy-lesson-aula-1", title: "Funções com prática" });
    expect(entries[0]?.tags).toContain("lia");
  });
  it("recupera práticas e códigos legados que estavam fora do novo caderno", () => {
    const values = new Map([["atlas-v2-practice-code", JSON.stringify({ code: "console.log('oi')", output: "oi" })], ["outra-chave", "sem código"]]);
    const storage = { length: values.size, key: (index: number) => [...values.keys()][index] ?? null, getItem: (key: string) => values.get(key) ?? null };
    const entries = readLegacyCodeEntries(storage);
    expect(entries).toHaveLength(1);
    expect(entries[0]?.body).toContain("Saída registrada");
    expect(entries[0]?.tags).toContain("código");
  });
});
