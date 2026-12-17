// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./runtimeMode", () => ({ MODO_INDEPENDENTE: true, BASE_DO_APP: "/astraschool-v3/" }));

import { abrirCofre, desinstalarCofre, estadoDoCofre, restaurarDoServidor } from "./cofre";
import { sincronizarCerebro } from "./cerebro";

describe("dados independentes", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => { desinstalarCofre(); vi.unstubAllGlobals(); });

  it("cofre e cérebro abrem sem servidor", async () => {
    const buscar = vi.fn();
    vi.stubGlobal("fetch", buscar);
    await expect(abrirCofre()).resolves.toMatchObject({ independente: true, ligado: false });
    expect(estadoDoCofre().independente).toBe(true);
    await expect(sincronizarCerebro()).resolves.toBeDefined();
    await expect(restaurarDoServidor("backup")).rejects.toThrow(/não há backup no servidor/i);
    expect(buscar).not.toHaveBeenCalled();
  });
});
