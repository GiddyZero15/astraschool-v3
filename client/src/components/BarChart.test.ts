import { describe, expect, it } from "vitest";
import { alturasDasBarras } from "./BarChart";

describe("altura das barras", () => {
  it("o maior valor ocupa a altura toda e o resto é proporcional", () => {
    expect(alturasDasBarras([50, 100, 25])).toEqual([50, 100, 25]);
  });

  it("tudo zerado desenha a linha de base, não barras cheias", () => {
    // Dividir por zero daria NaN e o CSS receberia "height: NaN%".
    expect(alturasDasBarras([0, 0, 0])).toEqual([0, 0, 0]);
    expect(alturasDasBarras([])).toEqual([]);
  });

  it("valor negativo não desenha barra invertida", () => {
    expect(alturasDasBarras([-10, 100])).toEqual([0, 100]);
  });

  it("uma barra só ocupa a altura toda", () => {
    expect(alturasDasBarras([42])).toEqual([100]);
  });
});
