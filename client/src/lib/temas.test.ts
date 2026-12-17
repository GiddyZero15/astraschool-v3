// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { aplicarTema, assinarTema, ehTema, escolherTema, temaAtual, TEMAS } from "./temas";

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
});
