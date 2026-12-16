import React, { useEffect, useId, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import "./diagram.css";

/**
 * Desenha um diagrama que a LIA escreveu em Mermaid.
 *
 * A biblioteca é pesada e só é baixada quando um diagrama aparece na tela —
 * mesmo tratamento dado ao compilador TypeScript no laboratório. Quem nunca
 * abre um módulo do Atlas não paga por isso.
 *
 * Se o código do diagrama estiver inválido — e modelo erra sintaxe de Mermaid
 * com frequência — a tela mostra o código como texto, com o aviso. Caixa
 * quebrada ou vazia faria o aluno achar que o app é que está com defeito.
 */
/**
 * Conserta o que o modelo costuma errar ao escrever o diagrama.
 *
 * Medido numa resposta real: as quebras de linha chegaram como a LETRA "n"
 * solta — `"graph TDn    A[Aluno] --> B"`. Sem quebra de linha, nenhum
 * diagrama Mermaid desenha. Também é comum vir embrulhado em cerca de
 * markdown, que o Mermaid não entende.
 */
export function limparDiagrama(bruto: string): string {
  let codigo = bruto.trim();

  // cerca de markdown em volta
  codigo = codigo.replace(/^```(?:mermaid)?\s*/i, "").replace(/\s*```$/, "").trim();

  // barra-n literal: nenhum diagrama de verdade contém isso
  if (codigo.includes("\\n")) codigo = codigo.replace(/\\n/g, "\n");

  // "graph TDn  A --> B": o modelo perdeu a barra e sobrou a letra n colada
  // no cabeçalho e antes de cada nó. Só mexemos quando NÃO há quebra alguma,
  // para não estragar diagrama que já está correto.
  if (!codigo.includes("\n")) {
    codigo = codigo.replace(/^(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram)\s*(TD|TB|LR|RL|BT)?n\s*/i,
      (_todo, tipo: string, direcao?: string) => `${tipo}${direcao ? ` ${direcao}` : ""}\n  `);
    // A ordem da alternância importa: "-->" antes de "--", senão a ligação
    // com rótulo (`D -- Sim --> A`) não é reconhecida e a linha fica colada.
    codigo = codigo.replace(/n\s{2,}(?=[A-Za-z0-9_]+\s*(?:-->|===|==>|---|--|\[|\(|\{))/g, "\n  ");
  }

  return codigo.trim();
}

let mermaidPromise: Promise<typeof import("mermaid").default> | null = null;

function carregarMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = import("mermaid").then(({ default: mermaid }) => {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        theme: "base",
        // Sem isto o Mermaid DESENHA um bonequinho de bomba com "Syntax error"
        // dentro da página quando o código está inválido — e não lança erro,
        // então o tratamento honesto aqui embaixo nunca era acionado.
        suppressErrorRendering: true,
        fontFamily: '"DM Sans", system-ui, sans-serif',
        flowchart: {
          curve: "basis",
          padding: 18,
          nodeSpacing: 46,
          rankSpacing: 62,
          useMaxWidth: true,
          htmlLabels: false,
        },
        themeVariables: {
          darkMode: true,
          background: "transparent",
          fontSize: "15px",
          // `mainBkg` é quem pinta o nó no fluxograma. Antes eu mexia só em
          // `primaryColor` e os nós saíam BRANCOS com texto claro por cima —
          // praticamente ilegíveis.
          mainBkg: "#1b1d31",
          nodeBorder: "#9184d9",
          nodeTextColor: "#e9e8f4",
          primaryColor: "#1b1d31",
          primaryTextColor: "#e9e8f4",
          primaryBorderColor: "#9184d9",
          secondaryColor: "#262a60",
          secondaryTextColor: "#e9e8f4",
          secondaryBorderColor: "#5d5294",
          tertiaryColor: "#161826",
          tertiaryTextColor: "#9d9bb5",
          lineColor: "#7a71ab",
          textColor: "#e9e8f4",
          edgeLabelBackground: "#12141f",
          clusterBkg: "rgba(145, 132, 217, 0.05)",
          clusterBorder: "rgba(145, 132, 217, 0.28)",
          titleColor: "#e9e8f4",
        },
        /*
         * O CSS do tema termina o serviço: canto arredondado, brilho suave na
         * borda e seta com ponta visível. O Mermaid sozinho desenha retângulo
         * seco de canto vivo, que destoa do resto do aplicativo.
         */
        themeCSS: `
          .node rect, .node polygon, .node circle, .node ellipse, .node path {
            rx: 10; ry: 10;
            filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.45)) drop-shadow(0 0 10px rgba(145, 132, 217, 0.18));
            stroke-width: 1.4px;
          }
          .nodeLabel, .edgeLabel, .label { font-weight: 600; letter-spacing: -0.01em; }
          .edgeLabel rect { fill: #12141f !important; opacity: 0.92; }
          .edgePath path.path { stroke-width: 1.7px; opacity: 0.85; }
          .flowchart-link { stroke-width: 1.7px; }
          marker path { fill: #7a71ab; stroke: none; }
          .cluster rect { rx: 14; ry: 14; }
        `,
      });
      return mermaid;
    });
  }
  return mermaidPromise;
}

export function Diagram({ code, title }: { code: string; title?: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  const [falhou, setFalhou] = useState(false);
  const idBruto = useId();
  const vivo = useRef(true);

  useEffect(() => () => { vivo.current = false; }, []);

  useEffect(() => {
    let cancelado = false;
    setSvg(null);
    setFalhou(false);
    void (async () => {
      try {
        const mermaid = await carregarMermaid();
        const codigo = limparDiagrama(code);
        // Confere a sintaxe ANTES de desenhar: `parse` lança em código
        // inválido, enquanto `render` sozinho podia devolver um SVG de erro.
        await mermaid.parse(codigo);
        // O id precisa ser válido como seletor CSS; o do React vem com ":".
        const { svg: desenhado } = await mermaid.render(`d${idBruto.replace(/[^a-zA-Z0-9]/g, "")}`, codigo);
        if (!cancelado && vivo.current) setSvg(desenhado);
      } catch {
        if (!cancelado && vivo.current) setFalhou(true);
      }
    })();
    return () => { cancelado = true; };
  }, [code, idBruto]);

  if (falhou) {
    return (
      <figure className="diagrama diagrama-falhou">
        {title && <figcaption>{title}</figcaption>}
        <p>A LIA escreveu este diagrama num formato que não deu para desenhar. O texto dele está abaixo.</p>
        <pre>{code.trim()}</pre>
      </figure>
    );
  }

  return (
    <figure className="diagrama">
      {title && <figcaption>{title}</figcaption>}
      {svg ? (
        // O SVG vem do Mermaid em modo estrito, que já remove script e evento.
        <div className="diagrama-tela" dangerouslySetInnerHTML={{ __html: svg }} />
      ) : (
        <p className="diagrama-esperando"><LoaderCircle size={14} className="spin" /> desenhando…</p>
      )}
    </figure>
  );
}
