import React, { useId } from "react";
import { AREAS_DE_ESTUDO, type AreaId } from "../lib/areas";

/**
 * Capa ilustrada de cada área, desenhada no próprio app (SVG inline).
 *
 * Nada de imagem externa e nada de marca de terceiro: cada área ganha uma
 * cena própria nas cores originais do AstraSchool (#161826 fundo, #232532
 * superfície, #9184d9 acento), com a cor da área como luz da cena.
 * Engenharia é circuito e código; UEFN é uma ilha flutuante genérica com
 * portal (sem logo nem personagem de ninguém); Investimentos é gráfico
 * subindo com moedas abstratas.
 */

const CENAS: Record<AreaId, (cor: string) => React.ReactNode> = {
  engenharia: (cor) => (
    <>
      {/* trilhas de circuito ligando nós */}
      <path d="M18 92 H86 L112 66 H196" fill="none" stroke={cor} strokeWidth="3" strokeLinecap="round" opacity=".85" />
      <path d="M40 118 V76 L70 46 H150" fill="none" stroke={cor} strokeWidth="3" strokeLinecap="round" opacity=".5" />
      <path d="M196 118 V84 L226 54" fill="none" stroke={cor} strokeWidth="3" strokeLinecap="round" opacity=".5" />
      {[[18, 92], [112, 66], [196, 66], [40, 118], [150, 46], [226, 54]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="6" fill="#161826" stroke={cor} strokeWidth="3" />
      ))}
      {/* chaves de código no centro */}
      <path d="M104 38 L84 62 L104 86" fill="none" stroke="#e9e8f4" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M140 38 L160 62 L140 86" fill="none" stroke="#e9e8f4" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M130 34 L114 90" stroke={cor} strokeWidth="7" strokeLinecap="round" />
    </>
  ),
  uefn: (cor) => (
    <>
      {/* ilha flutuante genérica */}
      <path d="M52 74 H188 L158 104 L120 128 L84 104 Z" fill="#232532" stroke={cor} strokeWidth="3" strokeLinejoin="round" />
      <path d="M52 74 H188" stroke={cor} strokeWidth="5" strokeLinecap="round" />
      {/* portal sobre a ilha */}
      <ellipse cx="120" cy="46" rx="24" ry="30" fill="none" stroke={cor} strokeWidth="5" />
      <ellipse cx="120" cy="46" rx="12" ry="19" fill={cor} opacity=".35" />
      {/* blocos do cenário */}
      <rect x="66" y="52" width="18" height="22" rx="3" fill={cor} opacity=".75" />
      <rect x="158" y="58" width="14" height="16" rx="3" fill="#e9e8f4" opacity=".55" />
      {/* estrelas */}
      {[[36, 34], [206, 28], [222, 66], [26, 96], [196, 112]].map(([x, y]) => (
        <path key={`${x}-${y}`} d={`M${x} ${y - 7} L${x + 2} ${y - 2} L${x + 7} ${y} L${x + 2} ${y + 2} L${x} ${y + 7} L${x - 2} ${y + 2} L${x - 7} ${y} L${x - 2} ${y - 2} Z`} fill="#e9e8f4" opacity=".8" />
      ))}
    </>
  ),
  investimentos: (cor) => (
    <>
      {/* grade do gráfico */}
      {[38, 66, 94].map((y) => (
        <path key={y} d={`M22 ${y} H218`} stroke="#e9e8f4" strokeWidth="1.5" opacity=".14" />
      ))}
      {/* curva subindo */}
      <path d="M24 108 L72 84 L104 96 L152 52 L206 30" fill="none" stroke={cor} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M24 108 L72 84 L104 96 L152 52 L206 30 V124 H24 Z" fill={cor} opacity=".16" />
      {[[72, 84], [104, 96], [152, 52], [206, 30]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="6" fill="#161826" stroke={cor} strokeWidth="3" />
      ))}
      {/* seta no topo */}
      <path d="M188 26 H208 V46" fill="none" stroke="#e9e8f4" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      {/* moedas abstratas */}
      <circle cx="52" cy="44" r="15" fill="none" stroke={cor} strokeWidth="4" opacity=".8" />
      <circle cx="52" cy="44" r="7" fill={cor} opacity=".45" />
    </>
  ),
};

export function ArteDaArea({ area, className }: { area: AreaId; className?: string }) {
  const bruto = useId().replace(/[^a-zA-Z0-9]/g, "");
  const fundo = `arte-fundo-${bruto}`;
  const brilho = `arte-brilho-${bruto}`;
  const cor = AREAS_DE_ESTUDO[area].cor;
  return (
    <svg
      className={className}
      viewBox="0 0 240 140"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={`Capa ilustrada de ${AREAS_DE_ESTUDO[area].nome}`}
    >
      <defs>
        <linearGradient id={fundo} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#262a60" />
          <stop offset="55%" stopColor="#161826" />
          <stop offset="100%" stopColor="#232532" />
        </linearGradient>
        <radialGradient id={brilho} cx="78%" cy="12%" r="75%">
          <stop offset="0%" stopColor={cor} stopOpacity=".42" />
          <stop offset="100%" stopColor={cor} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="240" height="140" fill={`url(#${fundo})`} />
      <rect width="240" height="140" fill={`url(#${brilho})`} />
      {CENAS[area](cor)}
    </svg>
  );
}
