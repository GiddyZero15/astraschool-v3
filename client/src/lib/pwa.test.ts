import { describe, expect, it } from "vitest";
import { isIosDevice, isStandaloneDisplay } from "./pwa";

describe("detecção PWA", () => {
  it("reconhece iPhone e iPad moderno", () => {
    expect(isIosDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe(true);
    expect(isIosDevice("Mozilla/5.0 (Macintosh)", "MacIntel", 5)).toBe(true);
    expect(isIosDevice("Mozilla/5.0 (Linux; Android 15)")).toBe(false);
  });

  it("reconhece modo instalado", () => {
    expect(isStandaloneDisplay(() => ({ matches: true }))).toBe(true);
    expect(isStandaloneDisplay(() => ({ matches: false }), true)).toBe(true);
    expect(isStandaloneDisplay(() => ({ matches: false }), false)).toBe(false);
  });
});
