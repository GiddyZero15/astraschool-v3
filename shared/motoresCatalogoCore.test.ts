import { describe, expect, it, vi } from "vitest";
import { buscarCatalogoOpenRouter } from "./motoresCatalogoCore";

describe("catálogo direto do OpenRouter", () => {
  it("busca modelos públicos sem chave e ignora pago/roteador", async () => {
    const buscar = vi.fn(async (url: string, init?: RequestInit) => {
      expect(JSON.stringify(init?.headers ?? {})).not.toMatch(/authorization/i);
      if (url.endsWith("/models")) {
        return new Response(JSON.stringify({ data: [
          { id: "empresa/modelo:free", name: "Modelo (free)", context_length: 1000, supported_parameters: ["structured_outputs"], architecture: { input_modalities: ["text"], output_modalities: ["text"] } },
          { id: "empresa/pago", name: "Pago" },
          { id: "openrouter/free", name: "Roteador" },
        ] }), { status: 200 });
      }
      return new Response(JSON.stringify({ data: { endpoints: [{ uptime_last_30m: 99 }] } }), { status: 200 });
    });
    const catalogo = await buscarCatalogoOpenRouter(buscar as typeof fetch);
    expect(catalogo.motores).toEqual([expect.objectContaining({ id: "empresa/modelo:free", saude: "no-ar", json: true })]);
    expect(buscar.mock.calls.every(([url]) => String(url).startsWith("https://openrouter.ai/api/v1/models"))).toBe(true);
  });
});
