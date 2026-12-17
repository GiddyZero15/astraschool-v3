import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ArteDaArea } from "./ArteDaArea";
import { AREAS_DE_ESTUDO, ORDEM_DAS_AREAS } from "../lib/areas";

function renderizarTodas() {
  return render(
    <>
      {ORDEM_DAS_AREAS.map((area) => (
        <ArteDaArea key={area} area={area} />
      ))}
    </>,
  );
}

describe("capa ilustrada das áreas", () => {
  it("cada uma das 9 áreas tem capa própria, desenhada no app, sem imagem externa", () => {
    const { container } = renderizarTodas();
    for (const area of ORDEM_DAS_AREAS) {
      expect(
        screen.getByRole("img", { name: `Capa ilustrada de ${AREAS_DE_ESTUDO[area].nome}` }),
      ).toBeInTheDocument();
    }
    // SVG inline: nenhum <img>, <image>, link ou endereço de fora.
    expect(container.querySelectorAll("img, image, a, foreignObject")).toHaveLength(0);
    expect(container.innerHTML).not.toMatch(/https?:\/\//);
    // Nenhuma marca de terceiro desenhada na cena (o nome da área só vive
    // no rótulo acessível, que vem de areas.ts).
    for (const svg of Array.from(container.querySelectorAll("svg"))) {
      expect(svg.textContent ?? "").not.toMatch(/fortnite|epic|unreal/i);
    }
  });

  it("as 9 cenas são diferentes entre si e têm detalhe de verdade", () => {
    const { container } = renderizarTodas();
    const svgs = Array.from(container.querySelectorAll("svg"));
    expect(svgs).toHaveLength(ORDEM_DAS_AREAS.length);
    // Cena repetida (copiar e colar trocando a cor) não passa.
    expect(new Set(svgs.map((svg) => svg.innerHTML)).size).toBe(svgs.length);
    for (const svg of svgs) {
      // Camadas de fundo, herói e partículas: bem mais que um ícone solto.
      const formas = svg.querySelectorAll("path, circle, ellipse, rect, text");
      expect(formas.length).toBeGreaterThan(24);
      // Profundidade vem de gradiente, não de cor chapada.
      expect(svg.querySelectorAll("linearGradient, radialGradient").length).toBeGreaterThanOrEqual(4);
    }
  });

  it("gradientes e recortes têm ids únicos e toda referência resolve", () => {
    const { container } = renderizarTodas();
    const ids = Array.from(container.querySelectorAll("[id]")).map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
    // Uma capa não rouba o gradiente da outra: cada url(#…) aponta para um
    // id que existe nesta mesma renderização.
    const referencias = Array.from(container.innerHTML.matchAll(/url\(#([^)]+)\)/g)).map((m) => m[1]);
    expect(referencias.length).toBeGreaterThan(0);
    for (const ref of referencias) {
      expect(ids).toContain(ref);
    }
  });

  it("mantém o contrato de quem usa: viewBox, recorte e className", () => {
    const { container } = render(<ArteDaArea area="uefn" className="mt-cartao-arte" />);
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("viewBox", "0 0 240 140");
    expect(svg).toHaveAttribute("preserveAspectRatio", "xMidYMid slice");
    expect(svg).toHaveClass("mt-cartao-arte");
    // A cena em si é decorativa: quem lê a tela ouve só o rótulo da capa.
    expect(svg?.querySelector("g")).toHaveAttribute("aria-hidden", "true");
  });
});
