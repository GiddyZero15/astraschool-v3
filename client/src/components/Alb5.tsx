import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Activity, ArrowUpDown, Cog, LoaderCircle, Plus, RefreshCw, Sparkles, Trash2, TrendingDown, TrendingUp } from "lucide-react";
import { RichText } from "./RichText";
import { streamWithLia } from "../lib/liaRuntime";
import { startJob } from "../lib/backgroundJobs";
import { useJob } from "../lib/useJob";
import { PriceChart, Sparkline } from "./PriceChart";
import { Planilha } from "./Planilha";
import {
  addPosition,
  computeStats,
  classifyRisk,
  evaluate,
  formatMoney,
  getMoeda,
  setMoeda,
  setTaxas,
  temTaxa,
  MOEDAS,
  type Moeda,
  loadPositions,
  parseDecimal,
  removePosition,
  getView,
  saveView,
  totals,
  type AssetKind,
  type Position,
  type Quote,
  type Stats,
  emLotesDeCodigos,
} from "../lib/alb5";

const WATCH_DEFAULT = ["BTC", "ETH", "PETR4", "VALE3", "ITUB4"];

export function Alb5() {
  // retoma exatamente onde o aluno parou ao sair da aba
  const restored = getView();
  const [quotes, setQuotes] = useState<Quote[]>(restored.quotes);
  const [positions, setPositions] = useState<Position[]>(() => loadPositions());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(restored.updatedAt);
  const [selected, setSelected] = useState<string | null>(restored.selected);
  const [stats, setStats] = useState<Stats | null>(restored.stats);
  const [serie, setSerie] = useState<number[] | null>(null);

  /**
   * As cotacoes num mapa por codigo, para a funcao PRECO() da planilha.
   *
   * E o que liga a planilha ao mercado de verdade: sem isto ela seria uma
   * calculadora bonita com numero digitado a mao.
   */
  const precosPorSimbolo = useMemo(() => {
    const mapa: Record<string, number> = {};
    for (const q of quotes) mapa[q.symbol.toUpperCase()] = q.price;
    return mapa;
  }, [quotes]);
  const [statsLoading, setStatsLoading] = useState(false);

  const [symbol, setSymbol] = useState("");
  const [kind, setKind] = useState<AssetKind>("cripto");
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState("");

  // busca em todo o mercado, não numa lista fixa
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<Array<{ symbol: string; name: string; kind: AssetKind }>>([]);
  const [searching, setSearching] = useState(false);
  const [extra, setExtra] = useState<string[]>(restored.extra);
  const [moeda, setMoedaEstado] = useState<Moeda>(() => getMoeda());
  const [cambioPronto, setCambioPronto] = useState(false);
  const [filtro, setFiltro] = useState<"todos" | "cripto" | "acao">("todos");
  const [ordem, setOrdem] = useState<{ campo: "symbol" | "price" | "change24h"; desc: boolean }>({
    campo: "change24h",
    desc: true,
  });

  /** Clicar na mesma coluna inverte; clicar noutra começa decrescente. */
  const ordenarPor = (campo: "symbol" | "price" | "change24h") =>
    setOrdem((atual) => (atual.campo === campo ? { campo, desc: !atual.desc } : { campo, desc: true }));

  const quotesVisiveis = useMemo(() => {
    const lista = quotes.filter((q) => filtro === "todos" || q.kind === filtro);
    const sinal = ordem.desc ? -1 : 1;
    return [...lista].sort((a, b) => {
      if (ordem.campo === "symbol") return a.symbol.localeCompare(b.symbol) * -sinal;
      // Ativo sem variação vai para o fim, em vez de fingir que variou zero.
      const va = ordem.campo === "price" ? a.price : a.change24h ?? Number.NEGATIVE_INFINITY;
      const vb = ordem.campo === "price" ? b.price : b.change24h ?? Number.NEGATIVE_INFINITY;
      return (va - vb) * sinal;
    });
  }, [quotes, filtro, ordem]);
  const [board, setBoard] = useState<string[]>(restored.board);
  const [catalog, setCatalog] = useState<{ acoes: number; cripto: number } | null>(restored.catalog);

  // guarda o estado da tela a cada mudança, para não sumir na troca de aba
  useEffect(() => {
    saveView({ quotes, updatedAt, selected, stats, board, extra, catalog });
  }, [quotes, updatedAt, selected, stats, board, extra, catalog]);

  // Busca o cambio uma vez: sem ele a tela fica em real, que e o dado que
  // temos de verdade. Nada de taxa inventada so para o seletor funcionar.
  useEffect(() => {
    void (async () => {
      try {
        const resposta = await fetch("/api/market/rates");
        if (!resposta.ok) return;
        const dados = (await resposta.json()) as { rates?: { USD?: number; EUR?: number } };
        setTaxas({ USD: dados.rates?.USD, EUR: dados.rates?.EUR });
        setCambioPronto(true);
        setMoedaEstado(getMoeda());
      } catch {
        /* segue em real */
      }
    })();
  }, []);

  // descobre o mercado inteiro e abre o painel com os principais de cada lado
  useEffect(() => {
    void (async () => {
      try {
        const response = await fetch("/api/market/catalog");
        const data = (await response.json()) as { totals?: { acoes: number; cripto: number }; topCripto?: string[]; topAcoes?: string[] };
        setCatalog(data.totals ?? null);
        const list = [...(data.topCripto ?? []).slice(0, 8), ...(data.topAcoes ?? [])];
        if (list.length) setBoard(list);
      } catch {
        setBoard([]);
      }
    })();
  }, []);

  useEffect(() => {
    const term = search.trim();
    if (term.length < 2) { setFound([]); return; }
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/market/search?q=${encodeURIComponent(term)}`);
        const data = (await response.json()) as { results?: Array<{ symbol: string; name: string; kind: AssetKind }> };
        setFound(data.results ?? []);
      } catch {
        setFound([]);
      } finally {
        setSearching(false);
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  const analysisKey = selected ? `alb5:${selected}` : "alb5:vazio";
  const analysisJob = useJob(analysisKey);

  const watched = Array.from(new Set([...(board.length ? board : WATCH_DEFAULT), ...extra, ...positions.map((p) => p.symbol)]));

  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  /**
   * A lista do momento, lida na hora de buscar.
   *
   * Antes a busca guardava a lista do PRIMEIRO desenho: o relógio de um minuto
   * e o "atualizar" depois de adicionar um ativo pediam sempre os mesmos 5 da
   * abertura. O painel cheio do catálogo, o ativo buscado e a posição nova da
   * carteira nunca recebiam cotação.
   */
  const ativosRef = useRef(watched);
  ativosRef.current = watched;
  const ultimoPedido = useRef(0);

  const refresh = useCallback(async () => {
    const pedido = ++ultimoPedido.current;
    setLoading(true);
    setError(null);
    try {
      const lotes = emLotesDeCodigos(ativosRef.current);
      const respostas = await Promise.all(lotes.map(async (lote) => {
        const response = await fetch(`/api/market/quotes?symbols=${lote.join(",")}`);
        const data = (await response.json().catch(() => ({}))) as { quotes?: Quote[]; error?: string };
        return response.ok ? data.quotes ?? [] : Promise.reject(new Error(data.error || "Mercado indisponível."));
      }).map((p) => p.then((q) => ({ ok: true as const, q }), (e: unknown) => ({ ok: false as const, e }))));
      // saiu da aba, ou um pedido mais novo já respondeu: não mexe mais em estado
      if (!alive.current || pedido !== ultimoPedido.current) return;
      const cotadas = respostas.flatMap((r) => (r.ok ? r.q : []));
      if (!cotadas.length) {
        const falha = respostas.find((r) => !r.ok);
        throw falha && !falha.ok && falha.e instanceof Error ? falha.e : new Error("Mercado indisponível.");
      }
      setQuotes(cotadas);
      setUpdatedAt(Date.now());
    } catch (e) {
      if (alive.current && pedido === ultimoPedido.current) setError(e instanceof Error ? e.message : "Não consegui consultar o mercado.");
    } finally {
      if (alive.current && pedido === ultimoPedido.current) setLoading(false);
    }
  }, []);

  // Busca de novo sempre que a lista muda: o catálogo chegou, um ativo foi
  // buscado, uma posição entrou na carteira.
  const chaveDosAtivos = watched.join(",");
  useEffect(() => { void refresh(); }, [chaveDosAtivos, refresh]);

  // e a cada minuto — cotação parada não serve para nada
  useEffect(() => {
    const timer = window.setInterval(() => void refresh(), 60_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  async function openAsset(code: string) {
    setSelected(code);
    setStats(null);
    setSerie(null);
    setStatsLoading(true);
    try {
      const response = await fetch(`/api/market/history?symbol=${code}`);
      const data = (await response.json()) as { prices?: number[]; error?: string };
      if (!response.ok) throw new Error(data.error || "Sem histórico.");
      if (!alive.current) return;
      const computed = computeStats(data.prices ?? []);
      // A serie tambem alimenta o grafico: antes ela era descartada aqui e a
      // tela ficava so com os indicadores, sem a historia por tras deles.
      setSerie(data.prices ?? []);
      setStats(computed);
      // a leitura vem da IA, sobre estes números — nada de frase pronta
      if (computed) explain(code, computed);
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : "Não consegui carregar o histórico.");
    } finally {
      if (alive.current) setStatsLoading(false);
    }
  }

  /** A LIA explica o que os números medidos significam — sem dizer o que comprar. */
  function explain(code: string, current: Stats) {
    const quote = quotes.find((q) => q.symbol === code);
    void startJob(`alb5:${code}`, `Analisando ${code}`, async (onDelta) => {
      const result = await streamWithLia({
        task: "reasoning",
        messages: [
          {
            role: "system",
            content:
              "Você é o ALB5, analista didático da ASTRASCHOOL. Você EXPLICA indicadores de mercado para quem está aprendendo a investir. Regras invioláveis: nunca recomende comprar ou vender, nunca preveja preços futuros, nunca diga que algo vai subir ou cair. Descreva o que os números medidos indicam sobre risco e comportamento passado, explique cada conceito, e lembre que desempenho passado não garante o futuro. Português do Brasil.",
          },
          {
            role: "user",
            content: `Explique os indicadores medidos de ${code}${quote ? ` (preço atual ${formatMoney(quote.price * 100)})` : ""}:
- Variação do período (90 dias): ${current.periodChange.toFixed(2)}%
- Volatilidade diária: ${current.volatility.toFixed(2)}%
- Dias de alta: ${current.upDays.toFixed(0)}%
- Maior queda registrada: ${current.maxDrawdown.toFixed(1)}%
- Média de 7 dias: ${current.sma7.toFixed(2)} | média de 30 dias: ${current.sma30.toFixed(2)} | último: ${current.last.toFixed(2)}

Escreva:
## O que estes números dizem
## Cada indicador, explicado
## O que observar como risco
## Limite desta leitura
Não recomende operação alguma.`,
          },
        ],
        onDelta,
      });
      return result.text;
    });
  }

  function create() {
    const qty = parseDecimal(quantity);
    const unit = parseDecimal(price);
    if (!symbol.trim() || qty === null || unit === null) {
      setError("Informe código, quantidade e preço pago.");
      return;
    }
    setError(null);
    setPositions(addPosition({ symbol: symbol.trim(), kind, quantity: qty, avgPriceCents: Math.round(unit * 100) }));
    setSymbol("");
    setQuantity("");
    setPrice("");
    // A cotação da posição nova vem sozinha: a lista de ativos mudou.
  }

  const results = evaluate(positions, quotes);
  const resume = totals(results);
  // Posição sem cotação aparecia com "+0,0%", como se o resultado fosse real.
  const semCotacao = results.filter((r) => !r.quote).length;
  const risk = stats ? classifyRisk(stats) : null;

  return (
    <section className="alb5">
      <div className="alb5-gears" aria-hidden="true">
        <Cog className="gear gear-a" size={220} />
        <Cog className="gear gear-b" size={150} />
        <Cog className="gear gear-c" size={96} />
      </div>

      <header className="alb5-head">
        <div>
          <span>ALB5 · MERCADO</span>
          <h1>Investimentos em tempo real</h1>
          <p>Cotações de cripto e da B3, sua carteira e os indicadores medidos sobre o histórico real.</p>
        </div>
        <button onClick={() => void refresh()} disabled={loading}>
          <RefreshCw size={15} className={loading ? "spin" : ""} /> {loading ? "Atualizando" : "Atualizar"}
        </button>
      </header>

      <p className="alb5-disclaimer">
        O ALB5 <b>mede e explica</b> — ele não recomenda compra ou venda nem prevê preços. Desempenho passado
        não garante resultado futuro. Decisões de investimento são suas.
      </p>

      {error && <p className="alb5-error">{error}</p>}

      <div className="alb5-search">
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={
            catalog
              ? `Buscar entre ${catalog.acoes.toLocaleString("pt-BR")} ações da B3 e ${catalog.cripto} criptos — ex.: MGLU, SOL`
              : "Buscar qualquer ação da B3 ou cripto — ex.: MGLU3, SOL"
          }
          aria-label="Buscar ativo"
        />
        {searching && <LoaderCircle size={15} className="spin" />}
        {found.length > 0 && (
          <div className="alb5-found">
            {found.map((item) => (
              <button
                key={`${item.kind}-${item.symbol}`}
                onClick={() => {
                  setExtra((current) => Array.from(new Set([...current, item.symbol])));
                  setSearch("");
                  setFound([]);
                }}
              >
                <b>{item.symbol}</b>
                <span>{item.name}</span>
                <i className={`alb5-kind ${item.kind}`}>{item.kind}</i>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Tabela de mercado, no formato das corretoras: uma linha por ativo,
          colunas alinhadas e números em fonte tabular. Cartões soltos ficavam
          bonitos com 5 ativos e viravam bagunça com 20 — não dava para comparar
          preço entre eles, que é justamente o que se olha numa lista dessas. */}
      <div className="alb5-mercado">
        <div className="alb5-filtros">
          {([
            { id: "todos", rotulo: "Todos" },
            { id: "cripto", rotulo: "Cripto" },
            { id: "acao", rotulo: "Ações" },
          ] as const).map((f) => (
            <button
              key={f.id}
              type="button"
              className={filtro === f.id ? "ativo" : undefined}
              onClick={() => setFiltro(f.id)}
            >
              {f.rotulo}
              <i>{f.id === "todos" ? quotes.length : quotes.filter((q) => q.kind === f.id).length}</i>
            </button>
          ))}
        </div>

        <table className="alb5-tabela">
          <thead>
            <tr>
              {([
                { id: "symbol", rotulo: "Ativo", alinha: "esq" },
                { id: "price", rotulo: "Preço", alinha: "dir" },
                { id: "change24h", rotulo: "24h", alinha: "dir" },
              ] as const).map((coluna) => (
                <th key={coluna.id} className={coluna.alinha}>
                  <button type="button" onClick={() => ordenarPor(coluna.id)}>
                    {coluna.rotulo}
                    {ordem.campo === coluna.id && <ArrowUpDown size={11} aria-hidden="true" />}
                  </button>
                </th>
              ))}
              {/* Sem botao de ordenar: e desenho, nao numero para comparar. */}
              <th className="dir alb5-col-tendencia">90d</th>
            </tr>
          </thead>
          <tbody>
            {quotesVisiveis.map((quote) => {
              const up = (quote.change24h ?? 0) >= 0;
              return (
                <tr
                  key={quote.symbol}
                  className={selected === quote.symbol ? "ativa" : undefined}
                  onClick={() => void openAsset(quote.symbol)}
                  tabIndex={0}
                  role="button"
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); void openAsset(quote.symbol); } }}
                >
                  <td className="esq">
                    <b>{quote.symbol}</b>
                    <span className={`alb5-kind ${quote.kind}`}>{quote.kind}</span>
                    <small>{quote.name}</small>
                  </td>
                  <td className="dir preco">{formatMoney(quote.price * 100)}</td>
                  <td className="dir">
                    {quote.change24h === null ? (
                      <span className="alb5-sem-dado">—</span>
                    ) : (
                      <span className={`alb5-change ${up ? "up" : "down"}`}>
                        {up ? <TrendingUp size={12} /> : <TrendingDown size={12} />} {up ? "+" : ""}{quote.change24h.toFixed(2)}%
                      </span>
                    )}
                  </td>
                  <td className="dir alb5-col-tendencia">
                    <Sparkline symbol={quote.symbol} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {quotesVisiveis.length === 0 && !loading && (
          <p className="alb5-empty">{quotes.length === 0 ? "Sem cotações no momento." : "Nenhum ativo desse tipo no painel."}</p>
        )}
      </div>
      {/* Seletor de moeda, no estilo das corretoras: muda o que se vê, não o
          que está guardado — a carteira continua em real por baixo. Enquanto o
          câmbio não chega, só o real fica clicável: botão que não funciona
          confunde mais do que ajuda. */}
      <div className="alb5-moedas" role="group" aria-label="Moeda de exibição">
        {MOEDAS.map((m) => (
          <button
            key={m.id}
            type="button"
            className={moeda === m.id ? "ativa" : undefined}
            disabled={!temTaxa(m.id)}
            title={temTaxa(m.id) ? `Mostrar valores em ${m.id}` : "O câmbio ainda não carregou"}
            onClick={() => setMoedaEstado(setMoeda(m.id))}
          >
            {m.rotulo}
          </button>
        ))}
        {!cambioPronto && <small>buscando câmbio…</small>}
      </div>

      {updatedAt && (
        <small className="alb5-updated">
          {quotes.length} ativos no painel · atualizado às {new Date(updatedAt).toLocaleTimeString("pt-BR")} · renova a cada minuto
          {catalog && ` · ${catalog.acoes.toLocaleString("pt-BR")} ações e ${catalog.cripto} criptos disponíveis na busca`}
        </small>
      )}

      {selected && (
        <div className="alb5-panel">
          <div className="alb5-panel-head">
            <h2><Activity size={16} /> {selected} — 90 dias</h2>
            {stats && (
              <button onClick={() => explain(selected, stats)} disabled={analysisJob?.status === "rodando"}>
                <Sparkles size={14} /> {analysisJob?.status === "rodando" ? "Analisando…" : "Explicar indicadores"}
              </button>
            )}
          </div>

          {!statsLoading && <PriceChart symbol={selected} precos={serie} />}

          {statsLoading && <p className="alb5-empty">carregando histórico…</p>}

          {stats && (
            <>
              <div className="alb5-stats">
                <div><b className={stats.periodChange >= 0 ? "up" : "down"}>{stats.periodChange.toFixed(1)}%</b><span>no período</span></div>
                <div><b>{stats.volatility.toFixed(2)}%</b><span>oscilação diária</span></div>
                <div><b>{stats.upDays.toFixed(0)}%</b><span>dias de alta</span></div>
                <div><b className="down">{stats.maxDrawdown.toFixed(1)}%</b><span>maior queda</span></div>
              </div>
              {risk && (
                <p className={`alb5-risk risk-${risk.level}`}>
                  <b>Risco {risk.level}</b> · preço {risk.trend} da média de 30 dias
                  <i>medido, não opinião</i>
                </p>
              )}
            </>
          )}

          {analysisJob?.text && (
            <div className="alb5-analysis">
              <RichText text={analysisJob.text} />
            </div>
          )}
        </div>
      )}

      {/* A planilha come as cotacoes vivas: PRECO("PETR4") le daqui. */}
      <div className="alb5-panel">
        <Planilha precos={precosPorSimbolo} posicoes={positions} />
      </div>

      <div className="alb5-panel">
        <div className="alb5-panel-head">
          <h2>Minha carteira</h2>
          {positions.length > 0 && (
            <span className={`alb5-total ${resume.profit >= 0 ? "up" : "down"}`}>
              {formatMoney(resume.current)} · {resume.profit >= 0 ? "+" : ""}{resume.percent.toFixed(1)}%
            </span>
          )}
        </div>

        <div className="alb5-form">
          <select value={kind} onChange={(e) => setKind(e.target.value as AssetKind)} aria-label="Tipo de ativo">
            <option value="cripto">Cripto</option>
            <option value="acao">Ação</option>
          </select>
          <input value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder={kind === "cripto" ? "BTC" : "PETR4"} aria-label="Código" />
          <input value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="Quantidade" aria-label="Quantidade" inputMode="decimal" />
          <input value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Preço pago (un.)" aria-label="Preço pago" inputMode="decimal" />
          <button onClick={create}><Plus size={15} /> Adicionar</button>
        </div>

        {results.length === 0 ? (
          <p className="alb5-empty">Sua carteira está vazia. Adicione o que você já tem para acompanhar o resultado.</p>
        ) : (
          <>
            {semCotacao > 0 && (
              <p className="alb5-sem-cotacao">
                {semCotacao === 1 ? "1 ativo está" : `${semCotacao} ativos estão`} sem cotação agora — no total, {semCotacao === 1 ? "ele entra" : "eles entram"} pelo preço pago.
              </p>
            )}
            <div className="alb5-resume">
              <div><b>{formatMoney(resume.invested)}</b><span>investido</span></div>
              <div><b>{formatMoney(resume.current)}</b><span>valor hoje</span></div>
              <div><b className={resume.profit >= 0 ? "up" : "down"}>{resume.profit >= 0 ? "+" : ""}{formatMoney(resume.profit)}</b><span>resultado</span></div>
            </div>
            <div className="alb5-positions">
              {results.map((result) => (
                <div className="alb5-position" key={result.position.id}>
                  <b>{result.position.symbol}</b>
                  <small>{result.position.quantity} × {formatMoney(result.position.avgPriceCents)}</small>
                  {result.quote ? (
                    <>
                      <span>{formatMoney(result.currentCents)}</span>
                      <span className={result.profitCents >= 0 ? "up" : "down"}>
                        {result.profitCents >= 0 ? "+" : ""}{result.profitPercent.toFixed(1)}%
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="alb5-sem-dado">sem cotação</span>
                      <span className="alb5-sem-dado">—</span>
                    </>
                  )}
                  <button onClick={() => setPositions(removePosition(result.position.id))} aria-label="Remover">
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
