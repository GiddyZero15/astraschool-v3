// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buscarCotaOficial,
  cotaRestanteConhecida,
  ehCotaDiaria,
  ehLimitePorMinuto,
  esperaDoRetryAfter,
  guardarNoCache,
  lerCotaDoCorpo,
  pedidosLocaisHoje,
  registrarPedidoLocal,
  respostaDoCache,
} from "./cotaLia";
import { salvarChaveOpenRouter, apagarChaveOpenRouter } from "./openRouterKey";

afterEach(() => {
  apagarChaveOpenRouter();
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe("cota oficial do OpenRouter", () => {
  it("lê free_model_daily_requests do corpo de /api/v1/key", () => {
    expect(
      lerCotaDoCorpo({ data: { free_model_daily_requests: { used: 37, limit: 50, remaining: 13 } } }),
    ).toEqual({ usados: 37, limite: 50, restantes: 13 });
    expect(lerCotaDoCorpo({ data: {} })).toBeNull();
    expect(lerCotaDoCorpo(null)).toBeNull();
    expect(lerCotaDoCorpo({ data: { free_model_daily_requests: { used: "x", limit: 50 } } })).toBeNull();
  });

  it("busca sem gastar modelo e guarda a leitura do dia", async () => {
    salvarChaveOpenRouter("sk-or-v1-chave-de-teste-1234567890", "sessao");
    const buscar = vi.fn(async () =>
      new Response(JSON.stringify({ data: { free_model_daily_requests: { used: 40, limit: 50, remaining: 10 } } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    await expect(buscarCotaOficial(undefined, buscar as unknown as typeof fetch)).resolves.toEqual({
      usados: 40,
      limite: 50,
      restantes: 10,
    });
    expect(buscar).toHaveBeenCalledTimes(1);
    expect(cotaRestanteConhecida()).toBe(10);
  });

  it("sem contador na resposta, devolve null em vez de inventar número", async () => {
    salvarChaveOpenRouter("sk-or-v1-chave-de-teste-1234567890", "sessao");
    const buscar = vi.fn(async () => new Response(JSON.stringify({ data: { label: "chave" } }), { status: 200 }));
    await expect(buscarCotaOficial(undefined, buscar as unknown as typeof fetch)).resolves.toBeNull();
  });
});

describe("contador local e reserva do aluno", () => {
  it("conta tentativas do dia UTC e estima o restante sem leitura oficial", () => {
    expect(cotaRestanteConhecida()).toBeNull();
    registrarPedidoLocal();
    registrarPedidoLocal();
    expect(pedidosLocaisHoje()).toBe(2);
    expect(cotaRestanteConhecida()).toBe(48);
  });

  it("contador e cache ficam fora dos prefixos do backup", () => {
    registrarPedidoLocal();
    guardarNoCache("pedido", "resposta", "modelo:free");
    const chaves = Object.keys(localStorage);
    expect(chaves.length).toBeGreaterThan(0);
    for (const chave of chaves) {
      expect(chave.startsWith("astraschool.")).toBe(false);
      expect(chave.startsWith("atlas-v2-")).toBe(false);
    }
  });
});

describe("429: minuto x dia", () => {
  it("separa limite por minuto de cota diária", () => {
    expect(ehLimitePorMinuto("Rate limit exceeded: free-models-per-min")).toBe(true);
    expect(ehCotaDiaria("Rate limit exceeded: free-models-per-min")).toBe(false);
    expect(ehCotaDiaria("Rate limit exceeded: free-models-per-day")).toBe(true);
    expect(ehCotaDiaria("daily quota exceeded")).toBe(true);
    expect(ehLimitePorMinuto("upstream overloaded")).toBe(false);
  });

  it("respeita Retry-After em segundos e em data, com teto", () => {
    expect(esperaDoRetryAfter("5")).toBe(5000);
    expect(esperaDoRetryAfter("600")).toBe(65_000);
    expect(esperaDoRetryAfter(null)).toBe(15_000);
    const agora = Date.parse("2026-12-16T23:00:00Z");
    expect(esperaDoRetryAfter(new Date(agora + 8000).toUTCString(), agora)).toBe(8000);
  });
});

describe("cache de respostas repetíveis", () => {
  it("reaproveita pedido idêntico e ignora pedido diferente", () => {
    guardarNoCache("explique recursão", "Recursão é…", "modelo:free");
    expect(respostaDoCache("explique recursão")?.texto).toBe("Recursão é…");
    expect(respostaDoCache("explique outra coisa")).toBeNull();
  });

  it("resposta velha sai do cache", () => {
    const agora = Date.now();
    guardarNoCache("resumo", "texto", "modelo:free", agora - 8 * 24 * 60 * 60 * 1000);
    expect(respostaDoCache("resumo", agora)).toBeNull();
  });
});
