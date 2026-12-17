// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  apagarChaveOpenRouter,
  chaveOpenRouter,
  persistenciaDaChave,
  salvarChaveOpenRouter,
  testarChaveOpenRouter,
} from "./openRouterKey";

const CHAVE_FALSA = "sk-or-v1-chave-de-teste-sem-valor-real";

afterEach(() => {
  apagarChaveOpenRouter();
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe("chave OpenRouter da pessoa", () => {
  it("guarda no aparelho ou só na sessão, sem deixar cópia nos dois", () => {
    salvarChaveOpenRouter(CHAVE_FALSA, "aparelho");
    expect(chaveOpenRouter()).toBe(CHAVE_FALSA);
    expect(persistenciaDaChave()).toBe("aparelho");

    salvarChaveOpenRouter(CHAVE_FALSA, "sessao");
    expect(persistenciaDaChave()).toBe("sessao");
    expect(Object.values(localStorage).join(" ")).not.toContain(CHAVE_FALSA);

    apagarChaveOpenRouter();
    expect(chaveOpenRouter()).toBeNull();
  });

  it("recusa chave vazia ou com espaços sem ecoar o valor no erro", () => {
    expect(() => salvarChaveOpenRouter("  ", "aparelho")).toThrow(/cole/i);
    expect(() => salvarChaveOpenRouter("abc def", "aparelho")).toThrow(/não parece completa/i);
    try {
      salvarChaveOpenRouter("abc def", "aparelho");
    } catch (erro) {
      expect(String(erro)).not.toContain("abc");
    }
  });

  it("testa sem registrar a chave em console", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const buscar = vi.fn(async () => new Response("{}", { status: 200 }));
    await testarChaveOpenRouter(CHAVE_FALSA, buscar as typeof fetch);
    expect(buscar).toHaveBeenCalledWith(
      "https://openrouter.ai/api/v1/key",
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: `Bearer ${CHAVE_FALSA}` }) }),
    );
    expect(JSON.stringify([log.mock.calls, warn.mock.calls])).not.toContain(CHAVE_FALSA);
  });
});
