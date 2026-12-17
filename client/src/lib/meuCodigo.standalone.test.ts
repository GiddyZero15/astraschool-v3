// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./runtimeMode", () => ({ MODO_INDEPENDENTE: true, BASE_DO_APP: "/astraschool-v3/" }));

import { carregarGithub, carregarPasta, ultimaOrigem } from "./meuCodigo";

describe("Meu código independente", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it("lê GitHub público direto e pula segredo", async () => {
    const buscar = vi.fn(async (url: string) => {
      if (url === "https://api.github.com/repos/ana/projeto") {
        return new Response(JSON.stringify({ default_branch: "main" }), { status: 200 });
      }
      if (url.includes("/git/trees/main?recursive=1")) {
        return new Response(JSON.stringify({ tree: [
          { path: "src/main.ts", type: "blob", size: 20 },
          { path: ".env", type: "blob", size: 10 },
        ] }), { status: 200 });
      }
      if (url === "https://raw.githubusercontent.com/ana/projeto/main/src/main.ts") {
        return new Response("console.log(1)", { status: 200 });
      }
      throw new Error(`URL inesperada: ${url}`);
    });
    vi.stubGlobal("fetch", buscar);
    const projeto = await carregarGithub("https://github.com/ana/projeto");
    expect(projeto.arquivos.map((arquivo) => arquivo.caminho)).toEqual(["src/main.ts"]);
    expect(projeto.segredosPulados).toEqual([".env"]);
    expect(buscar.mock.calls.every(([url]) => !String(url).startsWith("/api/"))).toBe(true);
  });

  it("pasta do PC não ressuscita nem chama servidor", async () => {
    const buscar = vi.fn();
    vi.stubGlobal("fetch", buscar);
    localStorage.setItem("astraschool.meucodigo.ultima", JSON.stringify({ tipo: "pasta", nome: "x", raiz: "C:\\x" }));
    expect(ultimaOrigem()).toBeNull();
    await expect(carregarPasta("C:\\x")).rejects.toThrow(/não dá para ler uma pasta do PC/i);
    expect(buscar).not.toHaveBeenCalled();
  });
});
