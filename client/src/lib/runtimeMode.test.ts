import { describe, expect, it } from "vitest";
import { detectarModoIndependente } from "./runtimeMode";

describe("modo independente", () => {
  it("a variável do build manda nos dois sentidos", () => {
    expect(detectarModoIndependente("1", "localhost")).toBe(true);
    expect(detectarModoIndependente("true", "localhost")).toBe(true);
    expect(detectarModoIndependente("0", "giddyzero15.github.io")).toBe(false);
  });

  it("GitHub Pages liga sozinho; PC local não", () => {
    expect(detectarModoIndependente(undefined, "giddyzero15.github.io")).toBe(true);
    expect(detectarModoIndependente(undefined, "localhost")).toBe(false);
    expect(detectarModoIndependente(undefined, "192.168.0.10")).toBe(false);
  });
});
