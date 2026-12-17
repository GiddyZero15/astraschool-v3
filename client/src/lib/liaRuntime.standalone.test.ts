// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./runtimeMode", () => ({ MODO_INDEPENDENTE: true, BASE_DO_APP: "/astraschool-v3/" }));
vi.mock("./motoresCatalogo", () => ({ catalogoDeMotoresAtual: () => null }));

import { completeWithLia, getLiaSettings, saveLiaSettings, streamWithLia, V1_SETTINGS_KEY } from "./liaRuntime";
import { apagarChaveOpenRouter, chaveOpenRouter, salvarChaveOpenRouter } from "./openRouterKey";

const CHAVE_FALSA = "sk-or-v1-chave-de-teste-sem-valor-real";
const pergunta = { task: "chat" as const, messages: [{ role: "user" as const, content: "oi" }] };

afterEach(() => {
  apagarChaveOpenRouter();
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("LIA independente no celular", () => {
  it("sem chave, explica onde configurar e não chama a rede", async () => {
    const buscar = vi.fn();
    vi.stubGlobal("fetch", buscar);
    await expect(completeWithLia(pergunta)).rejects.toThrow(/configure a sua chave/i);
    expect(buscar).not.toHaveBeenCalled();
  });

  it("chama o OpenRouter direto, sem /api, e não registra a chave", async () => {
    salvarChaveOpenRouter(CHAVE_FALSA, "sessao");
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const buscar = vi.fn(async () =>
      new Response(JSON.stringify({ model: "modelo:free", choices: [{ message: { content: "olá" } }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", buscar);

    await expect(completeWithLia(pergunta)).resolves.toMatchObject({ text: "olá" });
    expect(buscar).toHaveBeenCalledTimes(1);
    const [url, init] = buscar.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(url).not.toContain("/api/lia");
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${CHAVE_FALSA}`);
    expect(JSON.stringify([log.mock.calls, warn.mock.calls])).not.toContain(CHAVE_FALSA);
  });

  it("troca de motor quando o primeiro devolve erro dentro do fluxo", async () => {
    salvarChaveOpenRouter(CHAVE_FALSA, "aparelho");
    const buscar = vi
      .fn()
      .mockResolvedValueOnce(new Response(`data: ${JSON.stringify({ error: { code: 429, message: "upstream overloaded" } })}\n\n`, { status: 200 }))
      .mockResolvedValueOnce(
        new Response(`data: ${JSON.stringify({ model: "reserva:free", choices: [{ delta: { content: "resposta" } }] })}\n\ndata: [DONE]\n\n`, { status: 200 }),
      );
    vi.stubGlobal("fetch", buscar);
    const partes: string[] = [];
    await expect(streamWithLia({ ...pergunta, onDelta: (texto) => partes.push(texto) })).resolves.toMatchObject({ text: "resposta" });
    expect(partes.join("")).toBe("resposta");
    expect(buscar).toHaveBeenCalledTimes(2);
  });

  it("chave recusada e cota acabada param sem tentar todos os motores", async () => {
    salvarChaveOpenRouter(CHAVE_FALSA, "aparelho");
    const recusada = vi.fn(async () => new Response(JSON.stringify({ error: { message: "invalid api key" } }), { status: 401 }));
    vi.stubGlobal("fetch", recusada);
    await expect(completeWithLia(pergunta)).rejects.toThrow(/recusou a sua chave/i);
    expect(recusada).toHaveBeenCalledTimes(1);

    const cota = vi.fn(async () => new Response(JSON.stringify({ error: { message: "daily quota exceeded" } }), { status: 429 }));
    vi.stubGlobal("fetch", cota);
    await expect(completeWithLia(pergunta)).rejects.toThrow(/cota gratuita/i);
    expect(cota).toHaveBeenCalledTimes(1);
  });

  it("chave antiga sai das configurações exportáveis e vai para a casa própria", () => {
    localStorage.setItem(V1_SETTINGS_KEY, JSON.stringify({ apiKey: CHAVE_FALSA, model: "modelo:free" }));
    expect(getLiaSettings()).toEqual({ model: "modelo:free" });
    expect(localStorage.getItem(V1_SETTINGS_KEY)).not.toContain(CHAVE_FALSA);
    expect(chaveOpenRouter()).toBe(CHAVE_FALSA);

    saveLiaSettings({ apiKey: "outra-chave-que-nao-deve-ficar", model: "outro:free" });
    expect(localStorage.getItem(V1_SETTINGS_KEY)).not.toContain("outra-chave");
  });

  it("429 por minuto espera o Retry-After e tenta uma vez, avisando a tela", async () => {
    salvarChaveOpenRouter(CHAVE_FALSA, "aparelho");
    const buscar = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { message: "Rate limit exceeded: free-models-per-min" } }), {
          status: 429,
          headers: { "Retry-After": "1" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(`data: ${JSON.stringify({ model: "motor:free", choices: [{ delta: { content: "resposta" } }] })}\n\ndata: [DONE]\n\n`, { status: 200 }),
      );
    vi.stubGlobal("fetch", buscar);
    const avisos: string[] = [];
    const partes: string[] = [];
    await expect(
      streamWithLia({ ...pergunta, onDelta: (t) => partes.push(t), onThinking: (t) => avisos.push(t) }),
    ).resolves.toMatchObject({ text: "resposta" });
    expect(buscar).toHaveBeenCalledTimes(2);
    expect(avisos.join(" ")).toMatch(/esperando a fila/i);
  });

  it("resposta cacheável idêntica não gasta um segundo pedido", async () => {
    salvarChaveOpenRouter(CHAVE_FALSA, "aparelho");
    const buscar = vi.fn(async () =>
      new Response(JSON.stringify({ model: "modelo:free", choices: [{ message: { content: "explicação" } }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", buscar);
    const pedido = { ...pergunta, cacheavel: true };
    await expect(completeWithLia(pedido)).resolves.toMatchObject({ text: "explicação" });
    await expect(completeWithLia(pedido)).resolves.toMatchObject({ text: "explicação" });
    expect(buscar).toHaveBeenCalledTimes(1);
  });
});
