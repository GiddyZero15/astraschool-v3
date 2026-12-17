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
 * subindo com moedas abstratas; Marketing é megafone genérico com ondas e
 * funil; Conhecimentos Gerais é globo com livro aberto e órbitas.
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
  marketing: (cor) => (
    <>
      {/* megafone genérico */}
      <path d="M52 62 L128 34 V104 L52 78 Z" fill="#232532" stroke={cor} strokeWidth="4" strokeLinejoin="round" />
      <path d="M128 34 V104" stroke={cor} strokeWidth="6" strokeLinecap="round" />
      <path d="M66 80 L78 112" stroke="#e9e8f4" strokeWidth="7" strokeLinecap="round" />
      {/* ondas saindo */}
      {[0, 1, 2].map((i) => (
        <path key={i} d={`M${148 + i * 20} ${48 - i * 8} Q ${162 + i * 20} 69 ${148 + i * 20} ${90 + i * 8}`} fill="none" stroke={cor} strokeWidth="5" strokeLinecap="round" opacity={0.9 - i * 0.25} />
      ))}
      {/* funil embaixo */}
      <path d="M168 108 H214 L196 124 V134 H186 V124 Z" fill={cor} opacity=".55" />
      <circle cx="42" cy="38" r="6" fill="#e9e8f4" opacity=".8" />
      <circle cx="216" cy="30" r="5" fill={cor} opacity=".8" />
    </>
  ),
  gerais: (cor) => (
    <>
      {/* globo */}
      <circle cx="104" cy="64" r="42" fill="#232532" stroke={cor} strokeWidth="4" />
      <ellipse cx="104" cy="64" rx="19" ry="42" fill="none" stroke={cor} strokeWidth="3" opacity=".7" />
      <path d="M62 64 H146 M70 42 H138 M70 86 H138" stroke={cor} strokeWidth="3" opacity=".7" />
      {/* órbita com satélite de conhecimento */}
      <ellipse cx="120" cy="70" rx="92" ry="30" fill="none" stroke="#e9e8f4" strokeWidth="2.5" opacity=".45" transform="rotate(-14 120 70)" />
      <circle cx="204" cy="38" r="7" fill={cor} />
      {/* livro aberto */}
      <path d="M150 104 Q172 92 194 104 V128 Q172 116 150 128 Z" fill="#161826" stroke="#e9e8f4" strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M172 98 V122" stroke={cor} strokeWidth="3.5" />
      {[[34, 30], [52, 112], [222, 96]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="4" fill="#e9e8f4" opacity=".75" />
      ))}
    </>
  ),
  economia: (cor) => (
    <>
      {/* balança de oferta e procura */}
      <path d="M120 24 V96" stroke="#e9e8f4" strokeWidth="5" strokeLinecap="round" />
      <path d="M52 40 H188" stroke={cor} strokeWidth="5" strokeLinecap="round" />
      <path d="M52 40 L34 74 H70 Z" fill="none" stroke={cor} strokeWidth="4" strokeLinejoin="round" />
      <path d="M188 40 L170 74 H206 Z" fill="none" stroke={cor} strokeWidth="4" strokeLinejoin="round" />
      <path d="M88 112 H152 M120 96 V112" stroke="#e9e8f4" strokeWidth="5" strokeLinecap="round" />
      <circle cx="120" cy="24" r="7" fill={cor} />
      {/* curva de procura */}
      <path d="M30 122 Q90 96 150 122 T222 108" fill="none" stroke={cor} strokeWidth="4" opacity=".55" />
    </>
  ),
  financas: (cor) => (
    <>
      {/* cofrinho abstrato: círculo com moeda entrando */}
      <ellipse cx="116" cy="86" rx="58" ry="40" fill="#232532" stroke={cor} strokeWidth="4" />
      <circle cx="158" cy="78" r="5" fill="#e9e8f4" />
      <path d="M172 86 q18 2 14 16" fill="none" stroke={cor} strokeWidth="4" strokeLinecap="round" />
      <path d="M92 50 h44" stroke={cor} strokeWidth="5" strokeLinecap="round" />
      <circle cx="114" cy="30" r="15" fill="none" stroke="#e9e8f4" strokeWidth="4" />
      <path d="M114 21 v18 M107 26 q7 -5 14 0 M107 36 q7 5 14 0" stroke={cor} strokeWidth="3.5" fill="none" strokeLinecap="round" />
      <path d="M84 122 v10 M146 122 v10" stroke={cor} strokeWidth="6" strokeLinecap="round" />
    </>
  ),
  administracao: (cor) => (
    <>
      {/* organograma */}
      <rect x="92" y="22" width="56" height="30" rx="6" fill="#232532" stroke={cor} strokeWidth="4" />
      <path d="M120 52 V70 M56 70 H184 M56 70 V88 M120 70 V88 M184 70 V88" stroke={cor} strokeWidth="4" fill="none" />
      {[28, 92, 156].map((x) => (
        <rect key={x} x={x} y="88" width="56" height="30" rx="6" fill="#161826" stroke="#e9e8f4" strokeWidth="3" opacity=".9" />
      ))}
      <circle cx="120" cy="37" r="7" fill={cor} />
    </>
  ),
  linguagens: (cor) => (
    <>
      {/* balões de conversa com letras */}
      <path d="M34 34 h104 v58 H78 l-24 22 v-22 H34 Z" fill="#232532" stroke={cor} strokeWidth="4" strokeLinejoin="round" />
      <text x="52" y="76" fontSize="34" fontWeight="700" fill="#e9e8f4">A</text>
      <text x="84" y="76" fontSize="34" fontWeight="700" fill={cor}>あ</text>
      <path d="M126 66 h80 v46 h-44 l-20 18 v-18 h-16 Z" fill="#161826" stroke="#e9e8f4" strokeWidth="3.5" strokeLinejoin="round" opacity=".95" />
      <text x="146" y="100" fontSize="28" fontWeight="700" fill={cor}>ñ</text>
      <text x="176" y="100" fontSize="28" fontWeight="700" fill="#e9e8f4">é</text>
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
