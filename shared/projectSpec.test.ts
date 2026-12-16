import { describe, expect, it } from "vitest";
import { normalizeProjectSpec } from "./projectSpec";

describe("normalizeProjectSpec", () => {
  it("aceita o formato canônico direto", () => {
    const spec = normalizeProjectSpec({
      identity: { name: "API de tarefas", purpose: "Ensinar REST", description: "CRUD simples", area: "engenharia", stack: "Node + Express" },
      structure: [{ path: "src", kind: "pasta", description: "código" }, { path: "src/index.js", kind: "arquivo", description: "entrada" }],
      files: [{ path: "src/index.js", content: "console.log(1)", description: "entrada" }],
      setup: ["npm install", "npm start"],
      risks: ["sem teste automatizado"],
      validation: { completeStructure: true, filesMatchStructure: true, runnable: true, missingSteps: [], summary: "ok" },
    });
    expect(spec?.identity).toMatchObject({ name: "API de tarefas", area: "engenharia", stack: "Node + Express" });
    expect(spec?.structure).toHaveLength(2);
    expect(spec?.files).toHaveLength(1);
  });

  it("aceita os sinônimos que os modelos costumam usar (title, caminho, codigo…)", () => {
    const spec = normalizeProjectSpec({
      identity: { title: "Placar UEFN", objective: "Ensinar Verse", category: "uefn" },
      estrutura: [{ caminho: "placar_device.verse", tipo: "arquivo", descricao: "dispositivo" }],
      arquivos: [{ caminho: "placar_device.verse", codigo: "placar_device := class(creative_device):", descricao: "cole no Verse Explorer" }],
      passos: ["Criar dispositivo Verse no UEFN", "Colar o conteúdo de placar_device.verse"],
    });
    expect(spec?.identity).toMatchObject({ name: "Placar UEFN", area: "uefn" });
    expect((spec?.structure as unknown[])).toHaveLength(1);
    expect((spec?.files as Array<{ content: string }>)[0]?.content).toContain("creative_device");
    expect(spec?.setup).toEqual(["Criar dispositivo Verse no UEFN", "Colar o conteúdo de placar_device.verse"]);
  });

  it("não inventa área: qualquer coisa que não comece com 'uefn' vira engenharia", () => {
    const spec = normalizeProjectSpec({ identity: { name: "X", purpose: "Y" } });
    expect((spec?.identity as { area: string }).area).toBe("engenharia");
  });

  it("descarta entrada de estrutura ou de arquivo sem caminho", () => {
    const spec = normalizeProjectSpec({
      identity: { name: "X", purpose: "Y" },
      structure: [{ kind: "arquivo", description: "sem path" }, { path: "ok.txt", kind: "arquivo", description: "válido" }],
      files: [{ content: "abc", description: "sem path" }],
    });
    expect(spec?.structure).toEqual([{ path: "ok.txt", kind: "arquivo", description: "válido" }]);
    expect(spec?.files).toEqual([]);
  });

  it("devolve null para qualquer coisa que não seja objeto", () => {
    expect(normalizeProjectSpec("string qualquer")).toBeNull();
    expect(normalizeProjectSpec(null)).toBeNull();
    expect(normalizeProjectSpec([1, 2, 3])).toBeNull();
  });

  it("validation.runnable só é true quando dito explicitamente (projeto UEFN quase nunca roda sozinho)", () => {
    const semValidation = normalizeProjectSpec({ identity: { name: "X", purpose: "Y" } });
    expect((semValidation?.validation as { runnable: boolean }).runnable).toBe(false);

    const comRunnableFalso = normalizeProjectSpec({ identity: { name: "X", purpose: "Y" }, validation: { runnable: false } });
    expect((comRunnableFalso?.validation as { runnable: boolean }).runnable).toBe(false);
  });
});
