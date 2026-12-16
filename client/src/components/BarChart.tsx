import React from "react";
import "./bar-chart.css";

/**
 * Gráfico de barras no idioma Nocturne.
 *
 * Barra é fio grosso, não bloco colorido: o desenho manda o acento aparecer
 * como traço. Serve a qualquer tela com contagem por categoria — minutos por
 * dia na agenda, aulas por semana, o que vier.
 */

export type Barra = { rotulo: string; valor: number; destaque?: boolean };

/**
 * Altura de cada barra, em porcentagem do maior valor.
 *
 * Exportada para teste: escala errada é o defeito que não aparece — as barras
 * continuam sendo desenhadas, só que descrevendo outra proporção.
 */
export function alturasDasBarras(valores: number[]): number[] {
  const maior = Math.max(0, ...valores);
  // Tudo zerado desenha a linha de base, não barras de altura cheia.
  if (maior <= 0) return valores.map(() => 0);
  return valores.map((v) => Math.max(0, Math.round((v / maior) * 100)));
}

export function BarChart({
  barras,
  unidade = "",
  altura = 96,
  vazio = "Nada registrado ainda.",
}: {
  barras: Barra[];
  /** Sufixo do número no topo da barra: "min", "aulas". */
  unidade?: string;
  altura?: number;
  vazio?: string;
}) {
  if (!barras.length) return <p className="bc-vazio">{vazio}</p>;

  const alturas = alturasDasBarras(barras.map((b) => b.valor));
  const tudoZero = alturas.every((a) => a === 0);

  return (
    <div className="bc-caixa">
      <div className="bc-barras" style={{ height: altura }} role="img" aria-label={`Gráfico de barras: ${barras.map((b) => `${b.rotulo} ${b.valor}${unidade}`).join(", ")}`}>
        {barras.map((barra, i) => (
          <div className="bc-coluna" key={`${barra.rotulo}-${i}`} title={`${barra.rotulo}: ${barra.valor}${unidade ? ` ${unidade}` : ""}`}>
            <span className="bc-valor nx-mono">{barra.valor > 0 ? barra.valor : ""}</span>
            <div className="bc-trilho">
              <i
                className={barra.destaque ? "nx-hoje" : undefined}
                style={{ height: `${alturas[i]}%` }}
              />
            </div>
          </div>
        ))}
      </div>
      <div className="bc-rotulos">
        {barras.map((barra, i) => (
          <span key={`${barra.rotulo}-r-${i}`} className={barra.destaque ? "nx-hoje" : undefined}>{barra.rotulo}</span>
        ))}
      </div>
      {tudoZero && <p className="bc-vazio">{vazio}</p>}
    </div>
  );
}
