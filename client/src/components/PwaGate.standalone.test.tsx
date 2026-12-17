import React from "react";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/runtimeMode", () => ({ MODO_INDEPENDENTE: true, BASE_DO_APP: "/astraschool-v3/" }));

import PwaGate from "./PwaGate";

describe("PwaGate independente", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("abre direto, sem status/pareamento em /api", () => {
    const buscar = vi.fn();
    vi.stubGlobal("fetch", buscar);
    render(<PwaGate><p>conteúdo do aluno</p></PwaGate>);
    expect(screen.getByText("conteúdo do aluno")).toBeInTheDocument();
    expect(buscar).not.toHaveBeenCalled();
  });
});
