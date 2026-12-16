import React, { useEffect, useMemo, useState } from "react";
import { AREAS, currentLevel, getProfile, getProgress } from "../lib/learner";
import { getLiaSettings, pickLiaModel } from "../lib/liaRuntime";
import {
  LIMITE_DIARIO,
  assinarTelemetria,
  caminhoDaLinha,
  formatarTokens,
  latenciaAtual,
  lerTelemetria,
  tendencia,
  type Telemetria,
} from "../lib/liaTelemetry";
import { DIAS_DA_SEMANA, indiceDaSemana, radarEixos, radarPontos, semanaDeEstudo } from "../lib/painel";

/**
 * A coluna da direita do redesenho: telemetria da LIA, radar de competências,
 * sequência e atalhos.
 *
 * Tudo aqui é dado medido. Na proposta os números eram fixos — "248ms",
 * "37/50", "28.4k" — e é justamente esse tipo de painel que perde a razão de
 * existir quando mostra número inventado.
 */

/** Acompanha a telemetria sem a tela ficar consultando de tempos em tempos. */
export function useTelemetria(): Telemetria {
  const [dados, setDados] = useState<Telemetria>(() => lerTelemetria());
  useEffect(() => assinarTelemetria(setDados), []);
  return dados;
}

function Telemetro({ dados }: { dados: Telemetria }) {
  // Quem respondeu por último (pode ter sido a reserva); antes da primeira
  // chamada, o motor que vai escrever as aulas.
  const previsto = useMemo(() => pickLiaModel(getLiaSettings(), "plan"), []);
  const modelo = dados.ultima?.modelo ?? previsto;
  const latencia = latenciaAtual(dados);
  const rumo = tendencia(dados);
  const linha = caminhoDaLinha(dados.latencias);
  // Só o nome do modelo: o caminho completo ("nvidia/nemotron-…:free") não
  // cabe na coluna e a parte útil é o fim.
  const nomeCurto = modelo.split("/").pop()?.replace(/:free$/, "") ?? modelo;

  return (
    <div>
      <div className="nx-panel-head">
        <span className="nx-label on">LIA · TELEMETRIA</span>
        <span className="nx-label">{dados.requisicoes ? "LIVE" : "EM REPOUSO"}</span>
      </div>

      <div className="nx-cells">
        <div className="nx-cell">
          <div className="nx-label">MODELO</div>
          <div className="nx-cell-value accent nx-mono" title={modelo}>{nomeCurto}</div>
        </div>
        <div className="nx-cell">
          <div className="nx-label">LATÊNCIA</div>
          <div className="nx-cell-value nx-mono">
            {latencia === null ? "—" : <>{latencia}<small>ms</small></>}
          </div>
        </div>
        <div className="nx-cell">
          <div className="nx-label">REQ HOJE</div>
          <div className="nx-cell-value nx-mono">
            {dados.requisicoes}<small>/{LIMITE_DIARIO}</small>
          </div>
        </div>
        <div className="nx-cell">
          <div className="nx-label">TOKENS</div>
          <div className="nx-cell-value nx-mono">{formatarTokens(dados.tokens)}</div>
        </div>
      </div>

      <div className="nx-spark">
        <header>
          <span className="nx-label" style={{ fontSize: 9, letterSpacing: "0.14em" }}>
            LAT · ÚLTIMAS {dados.latencias.length || 0}
          </span>
          {rumo !== "sem dados" && (
            <b className={rumo === "piorando" ? "warn" : undefined}>
              {rumo === "melhorando" ? "▼" : rumo === "piorando" ? "▲" : "▬"} {rumo}
            </b>
          )}
        </header>
        {linha ? (
          <svg width="100%" height="40" viewBox="0 0 280 40" preserveAspectRatio="none" role="img" aria-label="Latência das últimas respostas">
            <defs>
              <linearGradient id="nx-spark-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#9184d9" stopOpacity="0.35" />
                <stop offset="1" stopColor="#9184d9" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={`${linha} L280,40 L0,40 Z`} fill="url(#nx-spark-fill)" />
            <path
              d={linha}
              fill="none"
              stroke="#9184d9"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ filter: "drop-shadow(0 0 3px #9184d9)" }}
            />
          </svg>
        ) : (
          <p className="nx-spark-empty">A linha aparece depois de duas respostas da LIA.</p>
        )}
      </div>
    </div>
  );
}

function Radar({ onExpandir }: { onExpandir?: () => void }) {
  const perfil = getProfile();
  // Sem diagnóstico não há competência medida. Desenhar o polígono no zero
  // sugeriria que o aluno foi avaliado e não sabe nada.
  if (!perfil) {
    return (
      <div>
        <div className="nx-panel-head">
          <span className="nx-label on">RADAR · COMPETÊNCIAS</span>
        </div>
        <div className="nx-radar">
          <p className="nx-spark-empty">
            O radar se desenha depois do diagnóstico, em <b>Meu perfil</b>. São 14 áreas.
          </p>
        </div>
      </div>
    );
  }

  const valores = AREAS.map((area) => Math.max(0, Math.min(100, Number(perfil.areas[area.id]) || 0)));
  const eixos = radarEixos(AREAS.length);
  const pontos = radarPontos(valores);
  const ordenadas = AREAS.map((area, i) => ({ area, valor: valores[i]! }))
    .sort((a, b) => b.valor - a.valor);
  // As três mais fortes e as duas mais fracas: é a leitura que ajuda a decidir
  // o que estudar. Listar as catorze viraria tabela.
  const destaque = [...ordenadas.slice(0, 3), ...ordenadas.slice(-2)];

  return (
    <div>
      <div className="nx-panel-head">
        <span className="nx-label on">RADAR · {AREAS.length} COMPETÊNCIAS</span>
        {onExpandir && <button type="button" className="link" onClick={onExpandir}>EXPANDIR</button>}
      </div>
      <div className="nx-radar">
        <svg width="120" height="120" viewBox="0 0 200 200" role="img" aria-label="Radar de competências">
          <g transform="translate(100 100)">
            {[80, 60, 40, 20].map((r) => (
              <circle key={r} r={r} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
            ))}
            <g stroke="rgba(255,255,255,0.05)" strokeWidth="1">
              {eixos.map((ponto, i) => <line key={i} x1="0" y1="0" x2={ponto.x} y2={ponto.y} />)}
            </g>
            <polygon
              points={pontos}
              fill="rgba(145,132,217,0.2)"
              stroke="#9184d9"
              strokeWidth="1.5"
              style={{ filter: "drop-shadow(0 0 4px #9184d9)" }}
            />
            <g fill="#9184d9">
              {pontos.split(" ").filter(Boolean).map((par, i) => {
                const [x, y] = par.split(",");
                return <circle key={i} cx={x} cy={y} r="1.8" />;
              })}
            </g>
          </g>
        </svg>
        <div className="nx-radar-list">
          {destaque.map(({ area, valor }, i) => (
            <div key={area.id}>
              <span title={area.label}>{area.short}</span>
              <b className={i === 0 ? "top" : valor < 45 ? "low" : undefined}>{valor}</b>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Sequencia() {
  const progresso = getProgress();
  const hoje = new Date();
  const semana = semanaDeEstudo(progresso, hoje);
  const diaDeHoje = indiceDaSemana(hoje);

  return (
    <div className="nx-streak">
      <div className="nx-streak-top">
        <b className="nx-mono">{progresso.streak}</b>
        <span className="nx-label">{progresso.streak === 1 ? "DIA · SEQUÊNCIA" : "DIAS · SEQUÊNCIA"}</span>
      </div>
      <div className="nx-week">
        {semana.map((aceso, i) => <span key={i} className={aceso ? "on" : undefined} />)}
      </div>
      <div className="nx-week-days">
        {DIAS_DA_SEMANA.map((dia, i) => (
          <span key={dia} className={i === diaDeHoje ? "nx-hoje" : undefined}>{dia}</span>
        ))}
      </div>
      <div className="nx-streak-foot">
        <div>
          <span className="nx-label">XP TOTAL</span>
          <b className="nx-mono">{progresso.xp.toLocaleString("pt-BR")}</b>
        </div>
        <div>
          <span className="nx-label">NÍVEL</span>
          <b className="nx-mono accent">{`${currentLevel(progresso.xp)}`.padStart(2, "0")}</b>
        </div>
      </div>
    </div>
  );
}

/** Os atalhos que o `useAtalhos` do App realmente escuta. */
export const ATALHOS: Array<{ rotulo: string; teclas: string[] }> = [
  { rotulo: "Ir para módulos", teclas: ["Ctrl", "M"] },
  { rotulo: "Construir", teclas: ["Ctrl", "B"] },
  { rotulo: "Construtor de projeto", teclas: ["Ctrl", "P"] },
  { rotulo: "Laboratório", teclas: ["Ctrl", "K"] },
  { rotulo: "Caderno", teclas: ["Ctrl", "J"] },
];

export function RightRail({ onExpandirRadar }: { onExpandirRadar?: () => void }) {
  const telemetria = useTelemetria();
  return (
    <aside className="nx-rail nx-rail-right">
      <Telemetro dados={telemetria} />
      <Radar onExpandir={onExpandirRadar} />
      <Sequencia />
      <div>
        <div className="nx-label" style={{ marginBottom: 8 }}>ATALHOS</div>
        <div className="nx-keys">
          {ATALHOS.map((atalho) => (
            <div key={atalho.rotulo}>
              <span className="nx-dim">{atalho.rotulo}</span>
              <span>{atalho.teclas.map((t) => <span className="nx-kbd" key={t}>{t}</span>)}</span>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
