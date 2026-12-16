import React, { useEffect, useId, useRef, useState } from "react";
import { amostrar, areaDoPreco, caminhoDoPreco, faixaDaSerie, rumoDaSerie, variacaoDaSerie } from "../lib/grafico";
import { formatMoney } from "../lib/alb5";
import "./price-chart.css";

/**
 * O gráfico de preço do mercado.
 *
 * O servidor já servia `/api/market/history` desde sempre; a tela nunca
 * chamava, então o painel de investimentos mostrava número sem nenhuma
 * história por trás. Aqui a série vira linha — miúda dentro da tabela, grande
 * no detalhe do ativo.
 *
 * A cor sai do RUMO da série, não de gosto: subiu é verde, caiu é âmbar, de
 * lado é o acento. Pintar de verde uma queda seria mentir em silêncio.
 */

const COR = { alta: "var(--nx-ok, #7ee1a8)", baixa: "var(--nx-warn, #e0a56e)", lado: "var(--nx-accent, #9184d9)" };

/** Guarda o histórico já buscado: a tabela pede o mesmo papel a cada redesenho. */
const cache = new Map<string, number[]>();
const emVoo = new Map<string, Promise<number[]>>();

export async function buscarHistorico(symbol: string): Promise<number[]> {
  const chave = symbol.toUpperCase();
  const guardado = cache.get(chave);
  if (guardado) return guardado;
  // Sem esta trava, vinte linhas na tela viram vinte pedidos do mesmo papel.
  const andando = emVoo.get(chave);
  if (andando) return andando;

  const pedido = (async () => {
    try {
      const resposta = await fetch(`/api/market/history?symbol=${encodeURIComponent(chave)}`);
      if (!resposta.ok) return [];
      const dados = (await resposta.json()) as { prices?: unknown };
      const precos = Array.isArray(dados.prices)
        ? dados.prices.filter((n): n is number => typeof n === "number" && Number.isFinite(n))
        : [];
      cache.set(chave, precos);
      return precos;
    } catch {
      // Rede caiu ou a fonte recusou: a tela mostra o aviso, não um gráfico falso.
      return [];
    } finally {
      emVoo.delete(chave);
    }
  })();
  emVoo.set(chave, pedido);
  return pedido;
}

/** Zera o cache — usado pelo botão de atualizar da tela. */
export function limparHistorico(): void {
  cache.clear();
}

/**
 * Fila de pedidos, três de cada vez.
 *
 * A tabela tem dezenas de linhas e a fonte de dados tem limite: disparar tudo
 * junto derruba metade dos gráficos. A primeira versão usava
 * `IntersectionObserver` para só pedir o que estivesse à vista, mas medindo no
 * navegador ele NÃO disparava — nem observando um elemento comprovadamente
 * visível. Fila é menos esperta e funciona em todo lugar.
 */
const LIMITE_SIMULTANEO = 3;
let emAndamento = 0;
const espera: Array<() => void> = [];

async function naFila<T>(tarefa: () => Promise<T>): Promise<T> {
  if (emAndamento >= LIMITE_SIMULTANEO) {
    await new Promise<void>((libera) => espera.push(libera));
  }
  emAndamento++;
  try {
    return await tarefa();
  } finally {
    emAndamento--;
    espera.shift()?.();
  }
}

/** Linha miúda, para caber numa célula da tabela. */
export function Sparkline({ symbol, largura = 96, altura = 28 }: { symbol: string; largura?: number; altura?: number }) {
  const [precos, setPrecos] = useState<number[] | null>(null);
  const caixa = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    let vivo = true;
    void naFila(() => buscarHistorico(symbol)).then((serie) => { if (vivo) setPrecos(serie); });
    return () => { vivo = false; };
  }, [symbol]);

  const serie = precos ? amostrar(precos, 32) : [];
  const linha = caminhoDoPreco(serie, largura, altura);
  const cor = COR[rumoDaSerie(serie)];

  return (
    <span className="pc-spark" ref={caixa} style={{ width: largura, height: altura }}>
      {linha ? (
        <svg width={largura} height={altura} viewBox={`0 0 ${largura} ${altura}`} role="img" aria-label={`Variação de ${symbol} em 90 dias`}>
          <path d={linha} fill="none" stroke={cor} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <span className="pc-spark-vazio" aria-hidden="true" />
      )}
    </span>
  );
}

/** O gráfico grande, com eixo de preço e faixa de datas. */
export function PriceChart({
  symbol,
  /**
   * A série, quando quem chama já a tem.
   *
   * A tela do mercado já buscava este histórico para calcular os indicadores e
   * jogava fora depois — passar aqui evita um segundo pedido à mesma fonte,
   * que tem limite de requisições.
   */
  precos: precosProntos,
  altura = 180,
}: {
  symbol: string;
  precos?: number[] | null;
  altura?: number;
}) {
  const [precos, setPrecos] = useState<number[] | null>(precosProntos ?? null);
  const [carregando, setCarregando] = useState(!precosProntos);
  const gradiente = useId().replace(/[^a-zA-Z0-9]/g, "");

  useEffect(() => {
    if (precosProntos) {
      setPrecos(precosProntos);
      setCarregando(false);
      return;
    }
    let vivo = true;
    setCarregando(true);
    void buscarHistorico(symbol).then((serie) => {
      if (!vivo) return;
      setPrecos(serie);
      setCarregando(false);
    });
    return () => { vivo = false; };
  }, [symbol, precosProntos]);

  const largura = 640;
  const serie = precos ?? [];
  const linha = caminhoDoPreco(serie, largura, altura, 8);
  const area = areaDoPreco(serie, largura, altura, 8);
  const rumo = rumoDaSerie(serie);
  const cor = COR[rumo];
  const variacao = variacaoDaSerie(serie);
  const { menor, maior } = faixaDaSerie(serie);

  if (carregando) {
    return <div className="pc-caixa pc-vazio"><span className="nx-label">CARREGANDO HISTÓRICO…</span></div>;
  }

  // Fonte fora do ar ou papel sem série: o aviso é honesto e diz o porquê.
  if (!linha) {
    return (
      <div className="pc-caixa pc-vazio">
        <span className="nx-label">SEM HISTÓRICO</span>
        <p>A fonte de dados não devolveu a série deste ativo agora. O preço ao lado continua valendo.</p>
      </div>
    );
  }

  return (
    <div className="pc-caixa">
      <header className="pc-topo">
        <span className="nx-label">90 DIAS · FECHAMENTO</span>
        {variacao !== null && (
          <b className={`pc-var ${rumo}`}>
            {variacao > 0 ? "▲" : variacao < 0 ? "▼" : "▬"} {Math.abs(variacao).toFixed(2)}%
          </b>
        )}
      </header>

      <div className="pc-tela">
        <svg viewBox={`0 0 ${largura} ${altura}`} preserveAspectRatio="none" role="img" aria-label={`Preço de ${symbol} nos últimos 90 dias`}>
          <defs>
            <linearGradient id={`pc${gradiente}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={cor} stopOpacity="0.28" />
              <stop offset="1" stopColor={cor} stopOpacity="0" />
            </linearGradient>
          </defs>
          {/* Três linhas de grade: o suficiente para ler altura sem virar papel milimetrado. */}
          {[0.25, 0.5, 0.75].map((f) => (
            <line key={f} x1="0" x2={largura} y1={altura * f} y2={altura * f} stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
          ))}
          <path d={area} fill={`url(#pc${gradiente})`} />
          <path d={linha} fill="none" stroke={cor} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>

        {/* O eixo fica FORA do SVG: com `preserveAspectRatio="none"` o texto
            dentro dele sairia esticado junto com o desenho. */}
        <div className="pc-eixo">
          {/* formatMoney recebe CENTAVOS e já converte a moeda por dentro; a
              série vem em reais. Converter aqui também dobraria o câmbio. */}
          <span className="nx-mono">{formatMoney(maior * 100)}</span>
          <span className="nx-mono">{formatMoney(menor * 100)}</span>
        </div>
      </div>

      <footer className="pc-rodape">
        <span className="nx-label">HÁ 90 DIAS</span>
        <span className="nx-label">HOJE</span>
      </footer>
    </div>
  );
}
