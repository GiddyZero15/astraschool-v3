import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./runtimeMode", () => ({ MODO_INDEPENDENTE: true, BASE_DO_APP: "/astraschool-v3/" }));

import { lerPagina, paginaDeTextoColado } from "./readerRuntime";

describe("leitor independente", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lê direto quando o site permite e extrai texto sem executar HTML", async () => {
    const buscar = vi.fn(async () => new Response(
      "<html><head><title>Artigo</title><script>alert(1)</script></head><body><nav>menu</nav><article><p>Conteúdo principal para estudar.</p></article></body></html>",
      { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } },
    ));
    vi.stubGlobal("fetch", buscar);
    const pagina = await lerPagina("https://example.com/artigo");
    expect(pagina).toMatchObject({ title: "Artigo", embeddable: false });
    expect(pagina.text).toContain("Conteúdo principal");
    expect(pagina.text).not.toContain("alert");
    expect(buscar.mock.calls[0][0]).toBe("https://example.com/artigo");
  });

  it("quando CORS bloqueia, manda colar o texto em vez de fingir leitura", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("CORS"); }));
    await expect(lerPagina("https://example.com/bloqueado")).rejects.toThrow(/cole aqui/i);
    const colada = paginaDeTextoColado("https://example.com/bloqueado", "Texto", "x".repeat(80));
    expect(colada).toMatchObject({ url: "https://example.com/bloqueado", chars: 80 });
  });
});
