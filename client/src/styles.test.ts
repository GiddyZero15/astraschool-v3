import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Regressão: `study-tools.css` (estilos do laboratório e do caderno) ficou sem
 * importação quando o componente que a trazia foi removido — as duas telas
 * apareceram completamente sem estilo. Este teste falha antes de chegar na tela.
 */
const srcDir = path.resolve(import.meta.dirname);

function allSourceText(): string {
  const parts: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== "node_modules") walk(full);
      } else if (/\.(tsx?|css)$/.test(entry.name)) {
        parts.push(readFileSync(full, "utf8"));
      }
    }
  };
  walk(srcDir);
  return parts.join("\n");
}

describe("folhas de estilo", () => {
  it("toda folha de estilo é realmente carregada por alguém", () => {
    const sheets = readdirSync(srcDir).filter((file) => file.endsWith(".css"));
    const source = allSourceText();
    const orphans = sheets.filter((sheet) => !source.includes(sheet));
    expect(orphans, `CSS sem importação (a tela ficaria sem estilo): ${orphans.join(", ")}`).toEqual([]);
  });

  it("as telas principais têm os estilos que usam", () => {
    const css = readdirSync(srcDir)
      .filter((file) => file.endsWith(".css"))
      .map((file) => readFileSync(path.join(srcDir, file), "utf8"))
      .join("\n");
    const required = ["code-lab", "lab-grid", "lab-actions", "notebook-layout", "richtext", "practice", "resources"];
    const missing = required.filter((cssClass) => !css.includes(`.${cssClass}`));
    expect(missing, `classes usadas na tela sem estilo definido: ${missing.join(", ")}`).toEqual([]);
  });
});
