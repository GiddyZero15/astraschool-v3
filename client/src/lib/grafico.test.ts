import { describe, expect, it } from "vitest";
import { amostrar, areaDoPreco, caminhoDoPreco, faixaDaSerie, rumoDaSerie, variacaoDaSerie } from "./grafico";

const pontos = (caminho: string) =>
  caminho.split(/[ML]/).filter(Boolean).map((par) => par.split(",").map(Number) as [number, number]);

describe("faixa da série", () => {
  it("acha o menor e o maior", () => {
    expect(faixaDaSerie([10, 4, 30, 22])).toEqual({ menor: 4, maior: 30 });
  });

  it("série constante abre uma faixa em vez de dividir por zero", () => {
    // Sem isto o caminho sairia com NaN e o gráfico simplesmente sumia.
    const faixa = faixaDaSerie([50, 50, 50]);
    expect(faixa.menor).toBeLessThan(50);
    expect(faixa.maior).toBeGreaterThan(50);
    expect(caminhoDoPreco([50, 50, 50], 100, 40)).not.toContain("NaN");
  });

  it("série vazia não quebra", () => {
    expect(faixaDaSerie([])).toEqual({ menor: 0, maior: 1 });
  });
});

describe("caminho do preço", () => {
  it("preço maior desenha mais alto — o eixo do SVG cresce para baixo", () => {
    const [baixo, alto] = pontos(caminhoDoPreco([10, 90], 100, 40));
    expect(baixo![1]).toBeGreaterThan(alto![1]);
  });

  it("um ponto por preço, do zero até a largura pedida", () => {
    const p = pontos(caminhoDoPreco([1, 2, 3, 4, 5], 200, 40));
    expect(p).toHaveLength(5);
    expect(p[0]![0]).toBe(0);
    expect(p[4]![0]).toBe(200);
  });

  it("respeita a margem para a linha não encostar na borda", () => {
    const p = pontos(caminhoDoPreco([10, 90], 100, 40, 3));
    const ys = p.map((ponto) => ponto[1]);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(3);
    expect(Math.max(...ys)).toBeLessThanOrEqual(37);
  });

  it("com menos de dois preços não há linha", () => {
    expect(caminhoDoPreco([], 100, 40)).toBe("");
    expect(caminhoDoPreco([42], 100, 40)).toBe("");
    expect(areaDoPreco([42], 100, 40)).toBe("");
  });

  it("a área fecha até a base, senão o preenchimento vaza", () => {
    const area = areaDoPreco([10, 20], 100, 40);
    expect(area.endsWith("L100,40 L0,40 Z")).toBe(true);
  });
});

describe("variação e rumo", () => {
  it("mede do primeiro ao último preço", () => {
    expect(variacaoDaSerie([100, 110])).toBeCloseTo(10);
    expect(variacaoDaSerie([100, 80])).toBeCloseTo(-20);
  });

  it("dá a cor do traço", () => {
    expect(rumoDaSerie([100, 120])).toBe("alta");
    expect(rumoDaSerie([100, 80])).toBe("baixa");
    // Oscilação mínima não é tendência: pintar de verde por 0,01% mente.
    expect(rumoDaSerie([100, 100.01])).toBe("lado");
    expect(rumoDaSerie([100])).toBe("lado");
  });

  it("preço inicial zerado não vira divisão por zero", () => {
    expect(variacaoDaSerie([0, 10])).toBeNull();
    expect(rumoDaSerie([0, 10])).toBe("lado");
  });
});

describe("amostragem", () => {
  it("reduz a série ao tamanho pedido", () => {
    const serie = Array.from({ length: 90 }, (_, i) => i);
    expect(amostrar(serie, 24)).toHaveLength(24);
  });

  it("preserva o ÚLTIMO preço — é o atual, e o fim da linha tem que bater", () => {
    const serie = Array.from({ length: 90 }, (_, i) => i * 3);
    const reduzida = amostrar(serie, 24);
    expect(reduzida[reduzida.length - 1]).toBe(serie[serie.length - 1]);
    expect(reduzida[0]).toBe(serie[0]);
  });

  it("série já pequena passa intacta", () => {
    expect(amostrar([1, 2, 3], 24)).toEqual([1, 2, 3]);
  });

  it("não perde o rumo da série ao reduzir", () => {
    const subindo = Array.from({ length: 90 }, (_, i) => 100 + i);
    expect(rumoDaSerie(amostrar(subindo, 24))).toBe("alta");
  });
});
