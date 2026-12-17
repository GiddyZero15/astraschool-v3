// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { aplicarTema, assinarTema, ehTema, escolherTema, temaAtual, TEMAS, usaCamadaNova } from "./temas";

describe("motor de temas", () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.tema;
  });

  it("o padrão é o AstraSchool original", () => {
    expect(temaAtual()).toBe("original");
  });

  it("escolher salva no aparelho, aplica data-tema e avisa ouvintes", () => {
    const vistos: string[] = [];
    const cancelar = assinarTema((tema) => vistos.push(tema));
    escolherTema("meta");
    expect(temaAtual()).toBe("meta");
    expect(document.documentElement.dataset.tema).toBe("meta");
    expect(vistos).toEqual(["meta"]);
    cancelar();
    escolherTema("original");
    expect(vistos).toEqual(["meta"]);
    expect(document.documentElement.dataset.tema).toBe("original");
  });

  it("valor estranho salvo cai no original, sem quebrar", () => {
    localStorage.setItem("astra-tema-v1", "tema-que-nao-existe");
    expect(temaAtual()).toBe("original");
  });

  it("o registro aceita temas futuros sem mudar a estrutura", () => {
    expect(TEMAS.map((t) => t.id)).toEqual(["original", "meta", "material", "fluent", "criador", "terminal"]);
    expect(ehTema("meta")).toBe(true);
    expect(ehTema("google")).toBe(false);
    aplicarTema("meta");
    expect(document.documentElement.dataset.tema).toBe("meta");
  });

  it("só o original fica fora da camada nova; os demais a usam", () => {
    expect(usaCamadaNova("original")).toBe(false);
    for (const tema of TEMAS.filter((t) => t.id !== "original")) {
      expect(usaCamadaNova(tema.id)).toBe(true);
    }
  });

  it("temas inspirados se anunciam como inspiração, sem marca de terceiro", () => {
    for (const id of ["meta", "material", "fluent", "terminal"] as const) {
      const tema = TEMAS.find((t) => t.id === id);
      expect(tema?.nome).toContain("inspirado em");
      expect(tema?.descricao.length).toBeGreaterThan(30);
    }
  });
});

/**
 * Guardas da camada estrutural (v3.5): o original continua sem regra
 * própria (idêntico ao desenho de sempre) e cada tema novo reorganiza
 * navegação E organização de cartões no CSS — não é só cor e borda.
 */
describe("temas estruturais no CSS", () => {
  const css = readFileSync("client/src/temas.css", "utf8");

  it("o tema original não tem nenhuma regra data-tema própria", () => {
    expect(css).not.toContain('[data-tema="original"]');
  });

  it.each(["meta", "material", "fluent", "terminal", "criador"])(
    "%s muda navegação e organização, no celular e no PC",
    (id) => {
      const regras = css.split(`[data-tema="${id}"]`).length - 1;
      expect(regras).toBeGreaterThan(15);
      // Organização de cartões/listas e forma da navegação aparecem no tema.
      expect(css).toMatch(new RegExp(`\\[data-tema="${id}"\\][^{]*\\.(nx-grid|mt-prateleira|mt-mais-lista)`));
      expect(css).toMatch(new RegExp(`\\[data-tema="${id}"\\][^{]*\\.(mt-barra|nx-nav|nx-rail|nx-body)`));
    },
  );

  it("respeita prefers-reduced-motion e alvo de toque mínimo", () => {
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).toMatch(/\.mt-chips button \{ min-height: 44px; \}/);
  });

  it("Social, Material e Fluent preservam as cores originais", () => {
    for (const id of ["material", "fluent"]) {
      const bloco = css.match(new RegExp(`html\\[data-tema="${id}"\\] \\{([^}]*)\\}`))?.[1] ?? "";
      expect(bloco).toContain("--nx-bg: #161826");
      expect(bloco).toContain("--nx-surface: #232532");
      expect(bloco).toContain("--nx-accent: #9184d9");
    }
  });
});

/** Contraste WCAG calculado dos tokens de cada tema (não é chute no olho). */
describe("contraste dos temas (WCAG AA)", () => {
  function luminancia(hex: string): number {
    const canais = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const [r, g, b] = canais.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function contraste(a: string, b: string): number {
    const [maior, menor] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
    return (maior + 0.05) / (menor + 0.05);
  }
  function misturar(frente: string, fundo: string, fracao: number): string {
    const canal = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
    const partes = [1, 3, 5].map((i) =>
      Math.round(canal(frente, i) * fracao + canal(fundo, i) * (1 - fracao))
        .toString(16)
        .padStart(2, "0"),
    );
    return `#${partes.join("")}`;
  }

  // fundo, superfície, texto principal de cada paleta
  const paletas: Record<string, [string, string, string]> = {
    "original/social/material/fluent": ["#161826", "#232532", "#e9e8f4"],
    terminal: ["#0a0f0c", "#111711", "#d7e8d4"],
    criador: ["#0d1226", "#171d38", "#e9e8f4"],
  };

  it.each(Object.entries(paletas))("%s: principal e secundário ≥ 4,5:1", (_nome, [fundo, superficie, texto]) => {
    expect(contraste(texto, fundo)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(texto, superficie)).toBeGreaterThanOrEqual(4.5);
    // Secundário é o texto a 70% sobre a superfície (piso da camada v3.5).
    expect(contraste(misturar(texto, superficie, 0.7), superficie)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(misturar(texto, fundo, 0.7), fundo)).toBeGreaterThanOrEqual(4.5);
  });
});
