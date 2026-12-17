import React, { useId } from "react";
import { AREAS_DE_ESTUDO, type AreaId } from "../lib/areas";

/**
 * Capa ilustrada de cada área, desenhada no próprio app (SVG inline).
 *
 * Nada de imagem externa e nada de marca, logo ou personagem de terceiro:
 * cada área ganha uma cena própria nas cores originais do AstraSchool
 * (fundo #161826, violeta #9184d9, texto #e9e8f4, ok #7ee1a8 e aviso
 * #e0a56e só em detalhe), com a cor da área como luz da cena.
 *
 * Cada cena é montada em camadas — fundo profundo com textura e brilho,
 * elementos distantes apagados, herói central com gradiente e luz, e
 * partículas na frente — para funcionar tanto no cartão pequeno da
 * prateleira mobile quanto na faixa grande da área. O herói fica no
 * centro do quadro (x 55–185, y 18–128) porque o `slice` recorta as
 * bordas conforme o formato do contêiner: o que importa nunca sai.
 *
 * Engenharia é um chip com </> e trilhas de circuito; UEFN é uma ilha
 * flutuante genérica com portal, torre e árvore (sem nada de Fortnite);
 * Investimentos é gráfico subindo com velas e moedas; Marketing é
 * megafone com ondas e alvo; Conhecimentos Gerais é globo com órbita e
 * livro aberto; Economia é balança entre moedas e casa sobre as curvas
 * de oferta e procura; Finanças é cofrinho com moeda caindo e selo de
 * reserva; Administração é quadro de gestão com gráfico, checklist,
 * equipe e engrenagem; Linguagens são balões de conversa com letras de
 * alfabetos diferentes.
 */

const FUNDO = "#161826";
const TEXTO = "#e9e8f4";
const VIOLETA = "#9184d9";
const OK = "#7ee1a8";
const AVISO = "#e0a56e";

/** Identificadores dos gradientes/recortes desta instância (únicos por capa). */
type Gradientes = {
  fundo: string;
  brilho: string;
  brilhoVioleta: string;
  cor: string;
  corSuave: string;
  superficie: string;
  vinheta: string;
  pontos: string;
  globo: string;
};

type Cena = { cor: string; g: Gradientes };

const url = (id: string) => `url(#${id})`;

/** Estrela de quatro pontas (brilho) centrada em (x, y). */
function Brilho({ x, y, r, cor = TEXTO, op = 0.85 }: { x: number; y: number; r: number; cor?: string; op?: number }) {
  const q = r * 0.16;
  return (
    <path
      d={`M${x} ${y - r} Q${x + q} ${y - q} ${x + r} ${y} Q${x + q} ${y + q} ${x} ${y + r} Q${x - q} ${y + q} ${x - r} ${y} Q${x - q} ${y - q} ${x} ${y - r} Z`}
      fill={cor}
      opacity={op}
    />
  );
}

/** Sombra macia no chão, para o herói não flutuar sem peso. */
function Sombra({ cx, cy, rx }: { cx: number; cy: number; rx: number }) {
  return <ellipse cx={cx} cy={cy} rx={rx} ry={rx * 0.13} fill="#07080f" opacity=".45" />;
}

/** Engrenagem genérica: dentes ao redor de um anel com furo. */
function Engrenagem({ cx, cy, r, cor, op = 1 }: { cx: number; cy: number; r: number; cor: string; op?: number }) {
  return (
    <g opacity={op}>
      {Array.from({ length: 8 }, (_, i) => (
        <rect
          key={i}
          x={cx - r * 0.17}
          y={cy - r}
          width={r * 0.34}
          height={r * 0.44}
          rx={r * 0.1}
          fill={cor}
          transform={`rotate(${i * 45} ${cx} ${cy})`}
        />
      ))}
      <circle cx={cx} cy={cy} r={r * 0.74} fill={cor} />
      <circle cx={cx} cy={cy} r={r * 0.36} fill={FUNDO} />
    </g>
  );
}

const CENAS: Record<AreaId, (c: Cena) => React.ReactNode> = {
  engenharia: ({ cor, g }) => (
    <>
      {/* fundo distante: órbita tracejada e linhas de código apagadas */}
      <circle cx="120" cy="70" r="60" fill="none" stroke={cor} strokeWidth="1.6" strokeDasharray="3 8" opacity=".3" />
      <circle cx="120" cy="70" r="60" fill="none" stroke={cor} strokeWidth="7" opacity=".06" />
      {[30, 46, 62].map((y, i) => (
        <rect key={y} x="16" y={y} width={34 - i * 8} height="5" rx="2.5" fill={TEXTO} opacity=".1" />
      ))}
      {[84, 100, 116].map((y, i) => (
        <rect key={y} x={196 + i * 6} y={y} width={30 - i * 7} height="5" rx="2.5" fill={TEXTO} opacity=".1" />
      ))}
      {/* trilhas de circuito saindo do chip */}
      <g fill="none" stroke={cor} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M86 54 H58 L44 40 H20" opacity=".85" />
        <path d="M86 86 H52 L38 100 H16" opacity=".55" />
        <path d="M154 52 H184 L198 38 H222" opacity=".85" />
        <path d="M154 88 H188 L202 102 H226" opacity=".55" />
        <path d="M104 36 V20 L94 10" opacity=".5" />
        <path d="M136 104 V120 L148 131" opacity=".5" />
      </g>
      {[[20, 40], [16, 100], [222, 38], [226, 102]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="5" fill={FUNDO} stroke={cor} strokeWidth="3" />
      ))}
      <circle cx="58" cy="54" r="3.4" fill={OK} />
      <circle cx="188" cy="88" r="3.4" fill={OK} />
      <Sombra cx={120} cy={124} rx={54} />
      {/* pinos do chip */}
      {[96, 108, 120, 132, 144].map((x) => (
        <g key={x} fill={cor} opacity=".9">
          <rect x={x - 3} y="25" width="6" height="12" rx="2" />
          <rect x={x - 3} y="103" width="6" height="12" rx="2" />
        </g>
      ))}
      {[48, 60, 72, 84, 96].map((y) => (
        <g key={y} fill={cor} opacity=".9">
          <rect x="75" y={y - 3} width="12" height="6" rx="2" />
          <rect x="153" y={y - 3} width="12" height="6" rx="2" />
        </g>
      ))}
      {/* corpo do chip com núcleo aceso */}
      <rect x="86" y="36" width="68" height="68" rx="13" fill={url(g.superficie)} stroke={cor} strokeWidth="2.6" />
      <path d="M86 49 a13 13 0 0 1 13 -13 h42 l-34 34 H86 Z" fill="#ffffff" opacity=".06" />
      <circle cx="120" cy="70" r="27" fill={cor} opacity=".2" />
      <rect x="97" y="47" width="46" height="46" rx="9" fill={FUNDO} stroke={cor} strokeWidth="1.8" opacity=".96" />
      <path d="M113 58 L101 70 L113 82" fill="none" stroke={TEXTO} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M127 58 L139 70 L127 82" fill="none" stroke={TEXTO} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M124 56 L116 84" stroke={cor} strokeWidth="5" strokeLinecap="round" />
      <Brilho x={176} y={22} r={7} />
      <Brilho x={36} y={124} r={5} cor={cor} op={0.8} />
      <circle cx="208" cy="122" r="3" fill={TEXTO} opacity=".6" />
    </>
  ),

  uefn: ({ cor, g }) => (
    <>
      {/* céu: estrelas, lua e ilhotas distantes */}
      {[[30, 26], [66, 16], [188, 20], [224, 52], [20, 74], [214, 118]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="2" fill={TEXTO} opacity=".75" />
      ))}
      <path d="M206 14 a13 13 0 1 0 8 22 a16 16 0 0 1 -8 -22 Z" fill={TEXTO} opacity=".9" />
      <g opacity=".55">
        <path d="M14 52 H48 L38 64 L28 72 L20 62 Z" fill={url(g.superficie)} stroke={cor} strokeWidth="1.6" strokeLinejoin="round" />
        <ellipse cx="31" cy="52" rx="17" ry="4" fill={OK} opacity=".75" />
        <path d="M196 104 H226 L216 114 L208 120 L201 112 Z" fill={url(g.superficie)} stroke={cor} strokeWidth="1.6" strokeLinejoin="round" />
        <ellipse cx="211" cy="104" rx="15" ry="3.6" fill={OK} opacity=".75" />
      </g>
      {/* nuvens baixas */}
      <g fill={TEXTO}>
        <ellipse cx="34" cy="122" rx="30" ry="9" opacity=".1" />
        <ellipse cx="52" cy="116" rx="20" ry="8" opacity=".12" />
        <ellipse cx="208" cy="130" rx="32" ry="9" opacity=".1" />
      </g>
      {/* ilha: rocha em camadas sob o topo verde */}
      <path d="M58 80 H182 L154 106 L128 132 L104 112 L76 96 Z" fill={url(g.superficie)} stroke={cor} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M120 84 L182 80 L154 106 L128 132 Z" fill="#000000" opacity=".26" />
      <path d="M76 96 L104 112 L128 132 L112 96 Z" fill="#ffffff" opacity=".09" />
      <path d="M70 90 H168 M88 102 H148" stroke={cor} strokeWidth="2" opacity=".32" strokeLinecap="round" />
      <ellipse cx="120" cy="79" rx="60" ry="11" fill={OK} opacity=".88" />
      <ellipse cx="120" cy="76.5" rx="60" ry="10" fill="#ffffff" opacity=".14" />
      <path d="M60 79 a60 11 0 0 0 120 0 l0 3 a60 11 0 0 1 -120 0 Z" fill="#000000" opacity=".18" />
      {/* portal: halo, anel e arcos de luz, plantado no topo da ilha */}
      <ellipse cx="120" cy="47" rx="37" ry="39" fill={cor} opacity=".16" />
      <ellipse cx="120" cy="47" rx="21" ry="30" fill={cor} opacity=".16" stroke={cor} strokeWidth="4.6" />
      <ellipse cx="120" cy="47" rx="12.5" ry="21.5" fill={url(g.cor)} opacity=".62" />
      <path d="M112 32 a16 16 0 0 1 14 8 M128 62 a16 16 0 0 1 -14 -8" fill="none" stroke={TEXTO} strokeWidth="2.8" strokeLinecap="round" opacity=".9" />
      <ellipse cx="120" cy="78" rx="17" ry="4" fill={cor} opacity=".55" />
      <Brilho x={148} y={22} r={6} />
      <Brilho x={92} y={64} r={4.6} cor={cor} />
      {/* torre com janela acesa, árvore e cristal sobre a ilha */}
      <rect x="74" y="50" width="17" height="26" rx="2.5" fill={url(g.superficie)} stroke={cor} strokeWidth="2" />
      <path d="M70 52 L82.5 38 L95 52 Z" fill={cor} opacity=".9" strokeLinejoin="round" />
      <rect x="79" y="59" width="7" height="9" rx="3.5" fill={AVISO} />
      <path d="M160 76 v-10" stroke={AVISO} strokeWidth="4" strokeLinecap="round" />
      <path d="M160 42 L172 64 H148 Z" fill={OK} opacity=".92" strokeLinejoin="round" />
      <path d="M160 52 L169 68 H151 Z" fill="#000000" opacity=".16" strokeLinejoin="round" />
      <path d="M140 78 l5 -13 l6 13 l-5.5 5 Z" fill={cor} opacity=".9" strokeLinejoin="round" />
      <path d="M145 65 v18" stroke={TEXTO} strokeWidth="1.6" opacity=".7" />
      {/* pedrinhas caindo e fio de cachoeira */}
      <path d="M66 88 q-3 16 1 28" fill="none" stroke={cor} strokeWidth="2.6" strokeDasharray="1 6" strokeLinecap="round" opacity=".65" />
      {[[96, 124], [150, 120], [118, 136]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="2.6" fill={TEXTO} opacity=".55" />
      ))}
    </>
  ),

  investimentos: ({ cor, g }) => (
    <>
      {/* painel do gráfico */}
      <rect x="14" y="14" width="212" height="114" rx="15" fill="#ffffff" opacity=".035" />
      <rect x="14" y="14" width="212" height="114" rx="15" fill="none" stroke={TEXTO} strokeWidth="1.4" opacity=".1" />
      {[42, 68, 94].map((y) => (
        <path key={y} d={`M26 ${y} H214`} stroke={TEXTO} strokeWidth="1.3" strokeDasharray="2 6" opacity=".16" />
      ))}
      {/* velas do fundo, subindo */}
      {[
        { x: 36, topo: 88, base: 108, sobe: true },
        { x: 62, topo: 76, base: 98, sobe: false },
        { x: 88, topo: 66, base: 90, sobe: true },
        { x: 114, topo: 54, base: 78, sobe: true },
        { x: 140, topo: 46, base: 66, sobe: false },
        { x: 166, topo: 34, base: 56, sobe: true },
      ].map(({ x, topo, base, sobe }) => (
        <g key={x} opacity=".34">
          <path d={`M${x + 7} ${topo - 9} V${base + 9}`} stroke={sobe ? cor : AVISO} strokeWidth="2.6" strokeLinecap="round" />
          <rect x={x} y={topo} width="14" height={base - topo} rx="2.5" fill={sobe ? cor : AVISO} />
        </g>
      ))}
      {/* área e linha da curva, com halo */}
      <path d="M24 110 C44 100 56 92 70 88 C84 84 92 98 104 96 C122 93 134 66 150 54 C170 39 190 33 208 30 L208 124 L24 124 Z" fill={url(g.corSuave)} />
      <path d="M24 110 C44 100 56 92 70 88 C84 84 92 98 104 96 C122 93 134 66 150 54 C170 39 190 33 208 30" fill="none" stroke={cor} strokeWidth="12" strokeLinecap="round" opacity=".16" />
      <path d="M24 110 C44 100 56 92 70 88 C84 84 92 98 104 96 C122 93 134 66 150 54 C170 39 190 33 208 30" fill="none" stroke={cor} strokeWidth="5.6" strokeLinecap="round" />
      {[[70, 88], [104, 96], [150, 54]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="5.6" fill={FUNDO} stroke={cor} strokeWidth="3.2" />
      ))}
      <path d="M193 29 H209 V45" fill="none" stroke={TEXTO} strokeWidth="5.4" strokeLinecap="round" strokeLinejoin="round" />
      {/* moedas: uma dourada em destaque e pilha no canto */}
      <circle cx="48" cy="42" r="16" fill={AVISO} />
      <circle cx="48" cy="42" r="16" fill="#ffffff" opacity=".12" />
      <circle cx="48" cy="42" r="10" fill="none" stroke={FUNDO} strokeWidth="2.6" opacity=".4" />
      <path d="M40 31 a13 13 0 0 1 9 -5" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" opacity=".75" />
      <circle cx="79" cy="27" r="9.5" fill={AVISO} opacity=".85" />
      <circle cx="79" cy="27" r="5.4" fill="none" stroke={FUNDO} strokeWidth="2" opacity=".4" />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <ellipse cx="194" cy={118 - i * 8} rx="15" ry="5.4" fill={AVISO} opacity={0.95 - i * 0.14} />
          <ellipse cx="194" cy={116.4 - i * 8} rx="15" ry="5.4" fill="#ffffff" opacity=".14" />
        </g>
      ))}
      <Brilho x={118} y={28} r={6} />
      <Brilho x={30} y={122} r={4.6} cor={cor} op={0.8} />
    </>
  ),

  marketing: ({ cor, g }) => (
    <>
      {/* alvo ao fundo, à direita */}
      <g fill="none" stroke={cor}>
        <circle cx="184" cy="62" r="46" strokeWidth="2" opacity=".22" />
        <circle cx="184" cy="62" r="33" strokeWidth="2.4" opacity=".3" />
        <circle cx="184" cy="62" r="20" strokeWidth="2.4" opacity=".42" />
      </g>
      <circle cx="184" cy="62" r="7" fill={cor} opacity=".85" />
      {/* confetes e balãozinho de conversa */}
      {[
        { x: 30, y: 26, r: 24, c: AVISO },
        { x: 64, y: 16, r: -18, c: OK },
        { x: 216, y: 118, r: 30, c: TEXTO },
        { x: 196, y: 22, r: -26, c: cor },
      ].map(({ x, y, r, c }) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="9" height="4.6" rx="2.3" fill={c} opacity=".85" transform={`rotate(${r} ${x + 4} ${y + 2})`} />
      ))}
      <path d="M24 52 h34 v24 H40 l-10 10 v-10 h-6 Z" fill={url(g.superficie)} stroke={TEXTO} strokeWidth="2.2" strokeLinejoin="round" opacity=".95" />
      {[34, 41, 48].map((x) => (
        <circle key={x} cx={x} cy="64" r="2.8" fill={cor} />
      ))}
      <Sombra cx={102} cy={126} rx={56} />
      {/* megafone inclinado, boca virada para o alvo */}
      <g transform="rotate(-7 102 72)">
        <path d="M72 86 L84 118" stroke={TEXTO} strokeWidth="9" strokeLinecap="round" />
        <path d="M72 86 L84 118" stroke={cor} strokeWidth="3.4" strokeLinecap="round" opacity=".7" />
        <path d="M58 56 L136 28 Q147 70 136 112 L58 86 Z" fill={url(g.superficie)} stroke={cor} strokeWidth="3" strokeLinejoin="round" />
        <path d="M58 56 L136 28 Q141 48 141 70 L58 70 Z" fill="#ffffff" opacity=".07" />
        <path d="M84 47 L84 95 M108 38 L108 104" stroke={cor} strokeWidth="2.6" opacity=".45" />
        <rect x="42" y="54" width="18" height="34" rx="6" fill={url(g.cor)} />
        <ellipse cx="139" cy="70" rx="10.5" ry="42" fill={url(g.cor)} />
        <ellipse cx="140.5" cy="70" rx="5.6" ry="31" fill={FUNDO} opacity=".6" />
        <path d="M133 36 a42 42 0 0 1 4 20" fill="none" stroke="#ffffff" strokeWidth="3.4" strokeLinecap="round" opacity=".55" />
      </g>
      {/* ondas saindo da boca em direção ao alvo */}
      {[0, 1, 2].map((i) => (
        <path
          key={i}
          d={`M${158 + i * 17} ${50 - i * 7} Q ${170 + i * 17} 62 ${158 + i * 17} ${74 + i * 7}`}
          fill="none"
          stroke={cor}
          strokeWidth="5"
          strokeLinecap="round"
          opacity={0.95 - i * 0.28}
        />
      ))}
      {/* coração de curtida subindo */}
      <path d="M206 34 c-3 -7 -16 -7 -16 2 c0 7 9 11 16 17 c7 -6 16 -10 16 -17 c0 -9 -13 -9 -16 -2 Z" fill={cor} opacity=".95" />
      <Brilho x={40} y={112} r={5.4} />
      <circle cx="126" cy="20" r="3" fill={TEXTO} opacity=".65" />
    </>
  ),

  gerais: ({ cor, g }) => (
    <>
      {[[28, 24], [52, 112], [224, 26], [214, 84]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="2" fill={TEXTO} opacity=".7" />
      ))}
      <Brilho x={196} y={112} r={5.4} cor={cor} op={0.8} />
      {/* órbita inclinada com satélite */}
      <ellipse cx="118" cy="70" rx="98" ry="33" fill="none" stroke={TEXTO} strokeWidth="2.2" strokeDasharray="2 7" strokeLinecap="round" opacity=".4" transform="rotate(-15 118 70)" />
      <g transform="rotate(24 208 34)">
        <rect x="201" y="28" width="14" height="12" rx="2.5" fill={url(g.superficie)} stroke={TEXTO} strokeWidth="2" />
        <rect x="184" y="30.5" width="15" height="7" rx="1.6" fill={cor} opacity=".9" />
        <rect x="217" y="30.5" width="15" height="7" rx="1.6" fill={cor} opacity=".9" />
        <circle cx="208" cy="34" r="2.6" fill={AVISO} />
      </g>
      <Sombra cx={108} cy={122} rx={50} />
      {/* globo com continentes abstratos */}
      <circle cx="108" cy="66" r="45" fill={url(g.superficie)} />
      <circle cx="108" cy="66" r="45" fill={cor} opacity=".14" />
      <g clipPath={url(g.globo)}>
        <path d="M70 48 q4 -14 20 -16 q15 -2 17 8 q1 8 -8 11 l-6 8 q-3 5 -9 2 l-4 -6 q-12 -1 -10 -7 Z" fill={OK} opacity=".8" />
        <path d="M94 82 q13 -9 25 -2 q10 6 5 15 l-7 12 q-4 6 -11 2 q-13 -6 -14 -16 q0 -8 2 -11 Z" fill={OK} opacity=".65" />
        <path d="M126 38 q12 -5 18 4 q5 9 -5 14 q-11 5 -16 -4 q-4 -9 3 -14 Z" fill={cor} opacity=".85" />
        <ellipse cx="108" cy="66" rx="19" ry="45" fill="none" stroke={cor} strokeWidth="2.4" opacity=".55" />
        <ellipse cx="108" cy="66" rx="36" ry="45" fill="none" stroke={cor} strokeWidth="2" opacity=".35" />
        <path d="M63 66 H153 M70 42 Q108 54 146 42 M70 90 Q108 78 146 90" fill="none" stroke={cor} strokeWidth="2.2" opacity=".5" />
        <ellipse cx="86" cy="40" rx="19" ry="10" fill="#ffffff" opacity=".13" transform="rotate(-24 86 40)" />
      </g>
      <circle cx="108" cy="66" r="45" fill="none" stroke={cor} strokeWidth="3.2" />
      {/* livro aberto na frente, à direita */}
      <path d="M168 108 Q146 96 124 106 V130 Q146 120 168 132 Q190 120 212 130 V106 Q190 96 168 108 Z" fill={cor} opacity=".9" strokeLinejoin="round" />
      <path d="M168 104 Q148 93 128 102 V126 Q148 117 168 128 Q188 117 208 126 V102 Q188 93 168 104 Z" fill={TEXTO} strokeLinejoin="round" />
      <path d="M168 104 V128" stroke={cor} strokeWidth="3" />
      <g stroke={FUNDO} strokeWidth="2.6" strokeLinecap="round" opacity=".32">
        <path d="M136 108 q12 -5 24 0 M136 116 q12 -5 24 0" fill="none" />
        <path d="M176 108 q12 -5 24 0 M176 116 q12 -5 24 0" fill="none" />
      </g>
      <path d="M196 102 v16 l-5 -4.6 l-5 4.6 v-16 Z" fill={AVISO} />
    </>
  ),

  economia: ({ cor, g }) => (
    <>
      {/* curvas de oferta e procura cruzando atrás da balança */}
      <path d="M30 22 V118 H214" fill="none" stroke={TEXTO} strokeWidth="2.2" opacity=".18" strokeLinecap="round" />
      <path d="M36 104 C84 96 140 52 206 34" fill="none" stroke={cor} strokeWidth="4" strokeLinecap="round" opacity=".5" />
      <path d="M36 38 C84 48 140 92 206 106" fill="none" stroke={AVISO} strokeWidth="4" strokeLinecap="round" opacity=".5" />
      <circle cx="121" cy="70" r="13" fill={cor} opacity=".18" />
      <circle cx="121" cy="70" r="4.6" fill={TEXTO} opacity=".9" />
      <Sombra cx={120} cy={128} rx={52} />
      {/* prato esquerdo, mais baixo: pilha de moedas */}
      <path d="M54 42 L36 82 M54 42 L72 82" stroke={TEXTO} strokeWidth="2.6" opacity=".8" />
      <path d="M30 82 Q54 100 78 82 Z" fill={url(g.superficie)} stroke={cor} strokeWidth="3" strokeLinejoin="round" />
      {[0, 1, 2].map((i) => (
        <ellipse key={i} cx="54" cy={80 - i * 7} rx={15 - i * 2.4} ry="4.8" fill={AVISO} opacity={0.95 - i * 0.13} />
      ))}
      {/* prato direito, mais alto: casinha */}
      <path d="M186 34 L168 66 M186 34 L204 66" stroke={TEXTO} strokeWidth="2.6" opacity=".8" />
      <path d="M162 66 Q186 84 210 66 Z" fill={url(g.superficie)} stroke={cor} strokeWidth="3" strokeLinejoin="round" />
      <path d="M172 64 V50 h28 v14 Z" fill={url(g.superficie)} stroke={TEXTO} strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M168 52 L186 38 L204 52 Z" fill={cor} strokeLinejoin="round" />
      <rect x="181" y="55" width="10" height="9" rx="1.6" fill={AVISO} />
      {/* travessão inclinado, pilar e pedestal */}
      <path d="M46 44 L194 30" stroke={url(g.cor)} strokeWidth="7.5" strokeLinecap="round" />
      <circle cx="54" cy="42" r="4.6" fill={TEXTO} />
      <circle cx="186" cy="33" r="4.6" fill={TEXTO} />
      <rect x="115.5" y="34" width="9" height="68" rx="4" fill={url(g.superficie)} stroke={cor} strokeWidth="2.2" />
      <circle cx="120" cy="26" r="8" fill={url(g.cor)} />
      <circle cx="120" cy="26" r="3.2" fill={FUNDO} opacity=".55" />
      <path d="M120 40 l9 12 h-18 Z" fill={cor} opacity=".9" strokeLinejoin="round" />
      <path d="M94 122 H146 L137 102 H103 Z" fill={url(g.superficie)} stroke={cor} strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M86 122 H154" stroke={cor} strokeWidth="5" strokeLinecap="round" />
      <Brilho x={98} y={22} r={5.4} />
      <circle cx="222" cy="122" r="3" fill={TEXTO} opacity=".6" />
    </>
  ),

  financas: ({ cor, g }) => (
    <>
      {/* anel de fundo e trajetória da moeda */}
      <circle cx="118" cy="80" r="58" fill="none" stroke={cor} strokeWidth="2" strokeDasharray="3 9" strokeLinecap="round" opacity=".35" />
      <circle cx="118" cy="80" r="58" fill={cor} opacity=".05" />
      <path d="M38 26 Q78 6 112 22" fill="none" stroke={TEXTO} strokeWidth="2.6" strokeDasharray="1 8" strokeLinecap="round" opacity=".5" />
      <Sombra cx={118} cy={132} rx={58} />
      {/* rabo enrolado e pernas */}
      <path d="M64 82 q-17 -3 -14 -16 q2 -10 12 -8 q8 2 6 9" fill="none" stroke={cor} strokeWidth="4.4" strokeLinecap="round" />
      <rect x="86" y="114" width="13" height="15" rx="4.5" fill={url(g.superficie)} stroke={cor} strokeWidth="2.6" />
      <rect x="136" y="114" width="13" height="15" rx="4.5" fill={url(g.superficie)} stroke={cor} strokeWidth="2.6" />
      {/* corpo do cofrinho */}
      <ellipse cx="118" cy="86" rx="57" ry="39" fill={url(g.superficie)} stroke={cor} strokeWidth="3" />
      <ellipse cx="118" cy="86" rx="57" ry="39" fill={cor} opacity=".13" />
      <ellipse cx="96" cy="70" rx="30" ry="16" fill="#ffffff" opacity=".07" transform="rotate(-14 96 70)" />
      <path d="M82 58 L70 38 Q92 38 99 53 Z" fill={cor} opacity=".4" stroke={cor} strokeWidth="2.8" strokeLinejoin="round" />
      <path d="M83 52 L77 43 Q88 43 92 51 Z" fill={cor} opacity=".7" />
      {/* focinho, olho e bochecha */}
      <ellipse cx="167" cy="89" rx="14.5" ry="17.5" fill={cor} opacity=".28" stroke={cor} strokeWidth="3" />
      <circle cx="163" cy="89" r="2.7" fill={FUNDO} opacity=".65" />
      <circle cx="172" cy="89" r="2.7" fill={FUNDO} opacity=".65" />
      <circle cx="145" cy="76" r="4.4" fill={TEXTO} />
      <circle cx="146.6" cy="74.4" r="1.5" fill={FUNDO} />
      <circle cx="152" cy="94" r="7" fill={cor} opacity=".32" />
      {/* fenda e moeda caindo */}
      <path d="M97 52 Q118 45 139 52" fill="none" stroke={TEXTO} strokeWidth="5.4" strokeLinecap="round" />
      <path d="M88 30 q-5 8 0 16 M148 30 q5 8 0 16" fill="none" stroke={cor} strokeWidth="3.4" strokeLinecap="round" opacity=".75" />
      <circle cx="118" cy="31" r="16.5" fill={AVISO} />
      <circle cx="118" cy="31" r="16.5" fill="#ffffff" opacity=".1" />
      <circle cx="118" cy="31" r="10.4" fill="none" stroke={FUNDO} strokeWidth="2.6" opacity=".4" />
      <path d="M109 20 a13 13 0 0 1 9 -5" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" opacity=".8" />
      {/* selo de reserva protegida */}
      <circle cx="190" cy="112" r="18" fill={OK} />
      <circle cx="190" cy="112" r="18" fill="none" stroke={FUNDO} strokeWidth="3" opacity=".35" />
      <path d="M181 112.5 L187.5 119 L200 105" fill="none" stroke={FUNDO} strokeWidth="4.6" strokeLinecap="round" strokeLinejoin="round" />
      <Brilho x={44} y={104} r={5.4} cor={cor} op={0.85} />
      <circle cx="204" cy="34" r="3" fill={TEXTO} opacity=".65" />
    </>
  ),

  administracao: ({ cor, g }) => (
    <>
      {/* prédios apagados ao fundo */}
      <g fill={url(g.superficie)} opacity=".65">
        <rect x="8" y="66" width="30" height="62" rx="3" />
        <rect x="202" y="54" width="30" height="74" rx="3" />
      </g>
      <g fill={AVISO} opacity=".65">
        {[78, 92, 106].map((y) => (
          <rect key={y} x="16" y={y} width="6" height="6" rx="1.4" />
        ))}
        {[68, 84, 100].map((y) => (
          <rect key={y} x="212" y={y} width="6" height="6" rx="1.4" />
        ))}
      </g>
      <Engrenagem cx={204} cy={30} r={19} cor={cor} op={0.5} />
      {/* relógio de prazo, canto esquerdo */}
      <circle cx="36" cy="34" r="15" fill={url(g.superficie)} stroke={TEXTO} strokeWidth="2.6" />
      <path d="M36 34 V25 M36 34 L43 38" stroke={AVISO} strokeWidth="3.2" strokeLinecap="round" />
      <Sombra cx={120} cy={130} rx={58} />
      {/* quadro de gestão */}
      <rect x="60" y="22" width="120" height="84" rx="13" fill={url(g.superficie)} stroke={cor} strokeWidth="3" />
      <path d="M60 35 a13 13 0 0 1 13 -13 h94 a13 13 0 0 1 13 13 v7 H60 Z" fill="#ffffff" opacity=".06" />
      <circle cx="74" cy="34" r="3.4" fill={AVISO} />
      <circle cx="86" cy="34" r="3.4" fill={OK} />
      <rect x="98" y="31" width="42" height="6" rx="3" fill={TEXTO} opacity=".55" />
      {/* barras subindo com linha de tendência */}
      {[
        { x: 74, h: 18, c: cor },
        { x: 92, h: 28, c: cor },
        { x: 110, h: 40, c: OK },
      ].map(({ x, h, c }) => (
        <rect key={x} x={x} y={100 - h} width="13" height={h} rx="3" fill={c} opacity=".92" />
      ))}
      <path d="M72 84 L98 70 L122 56" fill="none" stroke={TEXTO} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M112 54 H124 V66" fill="none" stroke={TEXTO} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      {/* checklist à direita */}
      {[58, 76, 94].map((y, i) => (
        <g key={y}>
          <circle cx="142" cy={y} r="7.4" fill={i === 2 ? "none" : OK} stroke={i === 2 ? TEXTO : "none"} strokeWidth="2.2" opacity={i === 2 ? 0.55 : 1} />
          {i < 2 && <path d={`M138.4 ${y} l2.6 2.8 l4.6 -5.4`} fill="none" stroke={FUNDO} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />}
          <rect x="155" y={y - 3} width={i === 1 ? 15 : 19} height="6" rx="3" fill={TEXTO} opacity=".6" />
        </g>
      ))}
      {/* equipe na frente do quadro */}
      {[84, 120, 156].map((cx, i) => (
        <g key={cx}>
          <circle cx={cx} cy="114" r="15.5" fill={i === 1 ? url(g.cor) : FUNDO} stroke={cor} strokeWidth="2.8" />
          <circle cx={cx} cy="109.5" r="5" fill={i === 1 ? FUNDO : TEXTO} opacity={i === 1 ? 0.75 : 1} />
          <path d={`M${cx - 8.5} 126 a9.5 9.5 0 0 1 17 0 Z`} fill={i === 1 ? FUNDO : TEXTO} opacity={i === 1 ? 0.75 : 1} />
        </g>
      ))}
      <Brilho x={44} y={96} r={5} cor={cor} op={0.85} />
    </>
  ),

  linguagens: ({ cor, g }) => (
    <>
      {/* globo apagado ao fundo, à direita */}
      <g fill="none" stroke={cor} opacity=".26">
        <circle cx="192" cy="52" r="38" strokeWidth="2.4" />
        <ellipse cx="192" cy="52" rx="17" ry="38" strokeWidth="2" />
        <path d="M154 52 H230 M162 30 Q192 40 222 30 M162 74 Q192 64 222 74" strokeWidth="2" />
      </g>
      <Sombra cx={112} cy={132} rx={62} />
      {/* balão principal com letras de alfabetos diferentes */}
      <path
        d="M54 28 H136 a18 18 0 0 1 18 18 V84 a18 18 0 0 1 -18 18 H86 L58 126 V102 H54 a18 18 0 0 1 -18 -18 V46 a18 18 0 0 1 18 -18 Z"
        fill={url(g.superficie)}
        stroke={cor}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path d="M54 28 H136 a18 18 0 0 1 18 18 v6 H36 v-6 a18 18 0 0 1 18 -18 Z" fill="#ffffff" opacity=".06" />
      <text x="56" y="86" fontSize="42" fontWeight="800" fill={TEXTO}>A</text>
      <text x="96" y="86" fontSize="38" fontWeight="800" fill={cor}>あ</text>
      <path d="M54 94 q10 6 20 0 q10 -6 20 0 q10 6 20 0 q10 -6 20 0" fill="none" stroke={cor} strokeWidth="2.8" strokeLinecap="round" opacity=".65" />
      {/* balão da frente, na cor da área */}
      <path
        d="M140 76 h52 a15 15 0 0 1 15 15 v22 a15 15 0 0 1 -15 15 h-30 l-19 12 v-12 h-3 a15 15 0 0 1 -15 -15 V91 a15 15 0 0 1 15 -15 Z"
        fill={url(g.cor)}
        strokeLinejoin="round"
      />
      <text x="142" y="118" fontSize="31" fontWeight="800" fill={FUNDO}>ñ</text>
      <text x="174" y="118" fontSize="31" fontWeight="800" fill={TEXTO}>é</text>
      {/* balãozinho de reticências */}
      <path d="M158 22 h40 v24 h-22 l-10 10 v-10 h-8 Z" fill={url(g.superficie)} stroke={TEXTO} strokeWidth="2.4" strokeLinejoin="round" />
      {[169, 178, 187].map((x) => (
        <circle key={x} cx={x} cy="34" r="3" fill={cor} />
      ))}
      <Brilho x={24} y={40} r={5.4} cor={cor} op={0.85} />
      <Brilho x={222} y={112} r={6} />
      <circle cx="30" cy="118" r="3" fill={TEXTO} opacity=".65" />
    </>
  ),
};

export function ArteDaArea({ area, className }: { area: AreaId; className?: string }) {
  const bruto = useId().replace(/[^a-zA-Z0-9]/g, "");
  const p = `arte-${bruto}`;
  const g: Gradientes = {
    fundo: `${p}-fundo`,
    brilho: `${p}-brilho`,
    brilhoVioleta: `${p}-violeta`,
    cor: `${p}-cor`,
    corSuave: `${p}-cor-suave`,
    superficie: `${p}-superficie`,
    vinheta: `${p}-vinheta`,
    pontos: `${p}-pontos`,
    globo: `${p}-globo`,
  };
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
        <linearGradient id={g.fundo} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#262a60" />
          <stop offset="52%" stopColor={FUNDO} />
          <stop offset="100%" stopColor="#1e2033" />
        </linearGradient>
        <radialGradient id={g.brilho} cx="78%" cy="6%" r="82%">
          <stop offset="0%" stopColor={cor} stopOpacity=".42" />
          <stop offset="62%" stopColor={cor} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={g.brilhoVioleta} cx="10%" cy="96%" r="68%">
          <stop offset="0%" stopColor={VIOLETA} stopOpacity=".3" />
          <stop offset="65%" stopColor={VIOLETA} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={g.cor} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={cor} />
          <stop offset="100%" stopColor={cor} stopOpacity=".7" />
        </linearGradient>
        <linearGradient id={g.corSuave} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={cor} stopOpacity=".5" />
          <stop offset="100%" stopColor={cor} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={g.superficie} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2e3148" />
          <stop offset="100%" stopColor="#1c1e2e" />
        </linearGradient>
        <radialGradient id={g.vinheta} cx="50%" cy="46%" r="74%">
          <stop offset="58%" stopColor="#0a0b14" stopOpacity="0" />
          <stop offset="100%" stopColor="#0a0b14" stopOpacity=".52" />
        </radialGradient>
        <pattern id={g.pontos} width="22" height="22" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.3" fill={TEXTO} opacity=".07" />
        </pattern>
        <clipPath id={g.globo}>
          <circle cx="108" cy="66" r="45" />
        </clipPath>
      </defs>
      <rect width="240" height="140" fill={url(g.fundo)} />
      <rect width="240" height="140" fill={url(g.pontos)} />
      <rect width="240" height="140" fill={url(g.brilho)} />
      <rect width="240" height="140" fill={url(g.brilhoVioleta)} />
      <g aria-hidden="true">{CENAS[area]({ cor, g })}</g>
      <rect width="240" height="140" fill={url(g.vinheta)} />
    </svg>
  );
}
