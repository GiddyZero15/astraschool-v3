import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ArteDaArea } from "./ArteDaArea";
import { ORDEM_DAS_AREAS } from "../lib/areas";

describe("capa ilustrada das áreas", () => {
  it("cada área tem capa própria, desenhada no app, sem imagem externa", () => {
    const { container } = render(
      <>
        {ORDEM_DAS_AREAS.map((area) => (
          <ArteDaArea key={area} area={area} />
        ))}
      </>,
    );
    expect(screen.getByRole("img", { name: /capa ilustrada de engenharia de software/i })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /capa ilustrada de fortnite/i })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /capa ilustrada de investimentos/i })).toBeInTheDocument();
    // SVG inline: nenhum <img>, nenhum endereço de fora.
    expect(container.querySelectorAll("img")).toHaveLength(0);
    expect(container.innerHTML).not.toMatch(/https?:\/\//);
    // Gradientes com ids únicos: uma capa não rouba a cor da outra.
    const ids = Array.from(container.querySelectorAll("linearGradient")).map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
