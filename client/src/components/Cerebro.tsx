import React, { useEffect, useMemo, useState } from "react";
import { Brain, CheckCircle2, CircleX, LoaderCircle, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import {
  apagarLembranca,
  assinarCerebro,
  definirPerfil,
  lerPerfil,
  cerebroAtual,
  ensinar,
  eventosNovos,
  mudarCerebro,
  paraRevisar,
  type Cerebro as CerebroDados,
  type Conceito,
  type Lembranca,
  type TipoDeLembranca,
} from "../lib/cerebro";
import { JOB_CONSOLIDAR, consolidarCerebro, perguntasDeRevisao, registrarRevisao } from "../lib/cerebroLia";
import { startJob } from "../lib/backgroundJobs";
import { useJob } from "../lib/useJob";
import { AREAS_DE_ESTUDO, ORDEM_DAS_AREAS, ehArea, type AreaId } from "../lib/areas";
import type { PerguntaDoQuiz } from "../lib/generatedLesson";
import "../cerebro.css";

/**
 * A tela do Cérebro da LIA.
 *
 * O aluno vê o que a LIA aprendeu sobre ele e pode corrigir: apagar o que não
 * é verdade, contar o que ela não tinha como saber. Uma memória que o aluno
 * não enxerga nem corrige vira caixa-preta — e erra calada.
 */

function useCerebro(): CerebroDados {
  const [c, setC] = useState(cerebroAtual);
  useEffect(() => assinarCerebro(setC), []);
  return c;
}

const GRUPOS: Array<{ tipo: TipoDeLembranca; titulo: string; vazio: string }> = [
  { tipo: "erro", titulo: "Erros que se repetem", vazio: "Nenhum padrão de erro ainda." },
  { tipo: "lacuna", titulo: "Lacunas", vazio: "Nenhuma lacuna percebida ainda." },
  { tipo: "forca", titulo: "Pontos fortes", vazio: "Os pontos fortes aparecem com as notas altas." },
  { tipo: "preferencia", titulo: "Como você aprende melhor", vazio: "Ainda sem preferências percebidas." },
  { tipo: "aluno", titulo: "O que você contou", vazio: "Conte algo abaixo — a LIA guarda para sempre." },
];

const DIA = 24 * 60 * 60 * 1000;

function haQuanto(em: number | null, agora = Date.now()): string {
  if (!em) return "ainda não";
  const minutos = Math.floor((agora - em) / 60_000);
  if (minutos < 1) return "agora há pouco";
  if (minutos < 60) return `há ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `há ${horas} h`;
  return `há ${Math.floor(horas / 24)} dia(s)`;
}

function emQuantosDias(em: number, agora = Date.now()): string {
  const dias = Math.round((em - agora) / DIA);
  return dias <= 0 ? "hoje" : dias === 1 ? "amanhã" : `em ${dias} dias`;
}

function nivelDoDominio(dominio: number, vezes: number): string {
  if (vezes === 0) return "visto";
  return dominio >= 85 ? "forte" : dominio >= 55 ? "medio" : "fraco";
}

function rotuloDaArea(area: AreaId | null): string {
  return area ? AREAS_DE_ESTUDO[area].curto : "geral";
}

export function Cerebro() {
  const c = useCerebro();
  const trabalho = useJob(JOB_CONSOLIDAR);
  const aprendendo = trabalho?.status === "rodando";
  const [erro, setErro] = useState<string | null>(null);
  // O conceito inteiro, e não só o id: ao responder a última pergunta ele deixa
  // de estar vencido e sairia da lista — levando junto o resultado da revisão
  // antes de o aluno conseguir ler.
  const [revisando, setRevisando] = useState<Conceito | null>(null);
  const novos = eventosNovos(c).filter((e) => e.tipo !== "aula").length;
  const vencidos = useMemo(() => paraRevisar(c), [c]);
  const ultimoResumo = c.consolidacoes.at(-1) ?? null;

  function aprenderAgora() {
    setErro(null);
    void startJob(JOB_CONSOLIDAR, "A LIA está organizando o que aprendeu sobre você", () => consolidarCerebro())
      .catch((e: unknown) => setErro(e instanceof Error ? e.message : "A LIA não conseguiu aprender agora."));
  }

  const vazio = !c.lembrancas.length && !c.conceitos.length && !c.eventos.length;

  return (
    <section className="cerebro">
      <header className="cerebro-topo">
        <div>
          <span className="cerebro-selo"><Brain size={14} /> CÉREBRO DA LIA</span>
          <h1>O que a LIA aprendeu sobre você</h1>
          <p>
            A cada teste, exercício e pergunta, a LIA guarda o que percebeu: o que você domina, onde trava e
            que erro se repete. De tempos em tempos ela relê tudo e reorganiza a memória — e usa isso em
            toda aula, correção e conversa. O que deixar de ser verdade, ela esquece com o tempo.
          </p>
        </div>
      </header>

      <div className="cerebro-numeros">
        <div><b>{c.lembrancas.length}</b><span>lembranças</span></div>
        <div><b>{c.conceitos.length}</b><span>conceitos no mapa</span></div>
        <div><b className={vencidos.length ? "alerta" : ""}>{vencidos.length}</b><span>para revisar hoje</span></div>
        <div><b>{haQuanto(c.consolidadoEm)}</b><span>última vez que aprendeu</span></div>
      </div>

      <div className="cerebro-aprender">
        <div>
          {aprendendo
            ? <><LoaderCircle size={15} className="spin" /> A LIA está relendo o que aconteceu…</>
            : novos > 0
              ? <>{novos} {novos === 1 ? "coisa nova" : "coisas novas"} para a LIA reler. Ela faz isso sozinha de tempos em tempos.</>
              : <>Nada novo para reler agora. Faça os testes e exercícios das aulas.</>}
          {ultimoResumo && !aprendendo && <p className="cerebro-resumo">“{ultimoResumo.resumo}” <small>{haQuanto(ultimoResumo.em)}</small></p>}
          {erro && <p className="cerebro-erro">{erro}</p>}
        </div>
        <button type="button" onClick={aprenderAgora} disabled={aprendendo || novos === 0}>
          <Sparkles size={14} /> Aprender agora
        </button>
      </div>

      {vazio && (
        <div className="cerebro-vazio">
          <Brain size={28} />
          <h2>O cérebro começa vazio.</h2>
          <p>
            Ele aprende quando você faz o teste rápido e os exercícios das aulas, pergunta na conversa de
            prática, ou conta algo aqui embaixo. Quanto mais você pratica, mais a LIA ensina do seu jeito.
          </p>
        </div>
      )}

      {(vencidos.length > 0 || revisando) && (
        <section className="cerebro-bloco">
          <h2>Para revisar hoje</h2>
          <p className="cerebro-nota">Repetição espaçada: o que você mal sabe volta logo; o que você domina volta em semanas.</p>
          {revisando && (
            <div className="cerebro-revisando">
              <div className="cerebro-revisao-linha">
                <span className={`cerebro-ponto n-${nivelDoDominio(revisando.dominio, revisando.vezes)}`} />
                <b>Revisando: {revisando.nome}</b>
                <i>{rotuloDaArea(revisando.area)}</i>
              </div>
              <Revisao key={revisando.id} conceito={revisando} aoTerminar={() => setRevisando(null)} />
            </div>
          )}
          <ul className="cerebro-revisoes">
            {vencidos.filter((k) => k.id !== revisando?.id).slice(0, 8).map((k) => (
              <li key={k.id}>
                <div className="cerebro-revisao-linha">
                  <span className={`cerebro-ponto n-${nivelDoDominio(k.dominio, k.vezes)}`} />
                  <b>{k.nome}</b>
                  <i>{rotuloDaArea(k.area)}</i>
                  <span className="cerebro-dominio">{k.vezes ? `${k.dominio}%` : "nunca medido"}</span>
                  <button type="button" onClick={() => setRevisando(k)} disabled={Boolean(revisando)}><RotateCcw size={13} /> Revisar</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <PerfilDoAlunoNaTela cerebro={c} />

      <section className="cerebro-bloco">
        <h2>O que a LIA sabe sobre você</h2>
        <div className="cerebro-grupos">
          {GRUPOS.map((grupo) => {
            const itens = c.lembrancas.filter((l) => l.tipo === grupo.tipo).sort((a, b) => b.peso - a.peso);
            return (
              <div className="cerebro-grupo" key={grupo.tipo}>
                <h3>{grupo.titulo}</h3>
                {itens.length ? (
                  <ul>{itens.map((l) => <ItemDeLembranca key={l.id} lembranca={l} />)}</ul>
                ) : (
                  <p className="cerebro-nota">{grupo.vazio}</p>
                )}
              </div>
            );
          })}
        </div>
        <EnsinarALia />
      </section>

      {c.conceitos.length > 0 && <MapaDeConceitos conceitos={c.conceitos} />}

      {(c.consolidacoes.length > 0 || c.eventos.length > 0) && (
        <section className="cerebro-bloco">
          <h2>Diário do cérebro</h2>
          <ul className="cerebro-diario">
            {[...c.consolidacoes].reverse().slice(0, 6).map((x) => (
              <li key={`c-${x.em}`}><Sparkles size={12} /> <span>{x.resumo}</span> <small>{haQuanto(x.em)}</small></li>
            ))}
            {[...c.eventos].reverse().slice(0, 8).map((e, i) => (
              <li key={`e-${e.em}-${i}`} className="evento"><span>{e.detalhe}</span> <small>{haQuanto(e.em)}</small></li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}

function ItemDeLembranca({ lembranca }: { lembranca: Lembranca }) {
  return (
    <li className="cerebro-lembranca">
      <div>
        <span>{lembranca.texto}</span>
        <small>
          {rotuloDaArea(lembranca.area)}
          {lembranca.fixa ? " · você contou" : ` · confirmada ${lembranca.evidencias}x`}
        </small>
      </div>
      {!lembranca.fixa && (
        <span className="cerebro-forca" title={`Quanto a LIA confia nisto: ${Math.round(lembranca.peso * 100)}%`}>
          <i style={{ width: `${Math.round(lembranca.peso * 100)}%` }} />
        </span>
      )}
      <button
        type="button"
        aria-label={`Esquecer: ${lembranca.texto}`}
        title="Não é verdade? A LIA esquece."
        onClick={() => mudarCerebro((c) => apagarLembranca(c, lembranca.id))}
      >
        <Trash2 size={13} />
      </button>
    </li>
  );
}

function EnsinarALia() {
  const [texto, setTexto] = useState("");
  const [area, setArea] = useState<AreaId | "geral">("geral");
  function guardar() {
    if (!texto.trim()) return;
    mudarCerebro((c) => ensinar(c, texto, ehArea(area) ? area : null));
    setTexto("");
  }
  return (
    <div className="cerebro-ensinar">
      <label htmlFor="cerebro-ensinar">Conte algo para a LIA lembrar</label>
      <div>
        <input
          id="cerebro-ensinar"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") guardar(); }}
          placeholder="Ex.: Tenho prova de Java dia 10 · Entendo melhor com exemplo de jogo · Já trabalho com SQL"
          maxLength={300}
        />
        <select value={area} onChange={(e) => setArea(e.target.value as AreaId | "geral")} aria-label="Área da lembrança">
          <option value="geral">Geral</option>
          {ORDEM_DAS_AREAS.map((id) => <option key={id} value={id}>{AREAS_DE_ESTUDO[id].curto}</option>)}
        </select>
        <button type="button" onClick={guardar} disabled={!texto.trim()}>Guardar</button>
      </div>
    </div>
  );
}

function MapaDeConceitos({ conceitos }: { conceitos: Conceito[] }) {
  const [aberto, setAberto] = useState<string | null>(null);
  const porId = new Map(conceitos.map((k) => [k.id, k]));
  const selecionado = aberto ? porId.get(aberto) ?? null : null;
  return (
    <section className="cerebro-bloco">
      <h2>Mapa de conceitos</h2>
      <p className="cerebro-nota">Cada conceito que apareceu nas suas aulas, pela cor do domínio. Clique para ver as ligações.</p>
      <div className="cerebro-legenda">
        <span><i className="cerebro-ponto n-visto" /> só visto</span>
        <span><i className="cerebro-ponto n-fraco" /> fraco</span>
        <span><i className="cerebro-ponto n-medio" /> em progresso</span>
        <span><i className="cerebro-ponto n-forte" /> domina</span>
      </div>
      {ORDEM_DAS_AREAS.map((area) => {
        const daArea = conceitos.filter((k) => k.area === area).sort((a, b) => b.dominio - a.dominio || a.nome.localeCompare(b.nome));
        if (!daArea.length) return null;
        return (
          <div className="cerebro-mapa-area" key={area}>
            <h3 style={{ color: AREAS_DE_ESTUDO[area].cor }}>{AREAS_DE_ESTUDO[area].nome}</h3>
            <div className="cerebro-chips">
              {daArea.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  className={`cerebro-chip n-${nivelDoDominio(k.dominio, k.vezes)}${aberto === k.id ? " aberto" : ""}${selecionado?.ligacoes.includes(k.id) ? " ligado" : ""}`}
                  onClick={() => setAberto(aberto === k.id ? null : k.id)}
                >
                  {k.nome}{k.vezes > 0 && <small>{k.dominio}%</small>}
                </button>
              ))}
            </div>
          </div>
        );
      })}
      {selecionado && (
        <div className="cerebro-detalhe">
          <b>{selecionado.nome}</b>
          <span>
            {selecionado.vezes ? `${selecionado.dominio}% de domínio, medido ${selecionado.vezes}x` : "Visto numa aula, ainda não medido"}
            {selecionado.aula && ` · aula "${selecionado.aula}"`} · próxima revisão {emQuantosDias(selecionado.revisarEm)}
          </span>
          {selecionado.ligacoes.length > 0 && (
            <span>Ligado a: {selecionado.ligacoes.map((id) => porId.get(id)?.nome ?? id).join(", ")}</span>
          )}
        </div>
      )}
    </section>
  );
}

/** Mini-teste de 3 perguntas que a LIA monta na hora sobre um conceito. */
function Revisao({ conceito, aoTerminar }: { conceito: Conceito; aoTerminar: () => void }) {
  const [perguntas, setPerguntas] = useState<PerguntaDoQuiz[] | null>(null);
  const [respostas, setRespostas] = useState<Record<number, number>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [fechada, setFechada] = useState(false);

  useEffect(() => {
    let vivo = true;
    perguntasDeRevisao(conceito)
      .then((lista) => { if (vivo) setPerguntas(lista); })
      .catch((e: unknown) => { if (vivo) setErro(e instanceof Error ? e.message : "Não consegui montar a revisão."); });
    return () => { vivo = false; };
    // Uma revisão por abertura: o conceito não muda enquanto ela está aberta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const respondidas = Object.keys(respostas).length;
  const acertos = perguntas ? perguntas.filter((p, i) => respostas[i] === p.answer).length : 0;

  function responder(i: number, j: number) {
    if (respostas[i] !== undefined || !perguntas) return;
    const proximas = { ...respostas, [i]: j };
    setRespostas(proximas);
    if (Object.keys(proximas).length === perguntas.length && !fechada) {
      setFechada(true);
      registrarRevisao(conceito, perguntas.filter((p, k) => proximas[k] === p.answer).length, perguntas.length);
    }
  }

  if (erro) return <div className="cerebro-revisao"><p className="cerebro-erro">{erro}</p><button type="button" onClick={aoTerminar}>Fechar</button></div>;
  if (!perguntas) return <div className="cerebro-revisao"><p><LoaderCircle size={14} className="spin" /> A LIA está montando 3 perguntas sobre {conceito.nome}…</p></div>;

  return (
    <div className="cerebro-revisao">
      <ol>
        {perguntas.map((p, i) => (
          <li key={i}>
            <p>{p.question}</p>
            <div className="cerebro-alternativas">
              {p.options.map((opcao, j) => {
                const respondida = respostas[i] !== undefined;
                const classe = !respondida ? "" : j === p.answer ? " certa" : j === respostas[i] ? " errada" : " apagada";
                return (
                  <button key={j} type="button" className={classe} disabled={respondida} onClick={() => responder(i, j)}>
                    {opcao}
                    {respondida && j === p.answer && <CheckCircle2 size={13} />}
                    {respondida && j === respostas[i] && j !== p.answer && <CircleX size={13} />}
                  </button>
                );
              })}
            </div>
            {respostas[i] !== undefined && p.explanation && <small>{p.explanation}</small>}
          </li>
        ))}
      </ol>
      {respondidas === perguntas.length && (
        <div className="cerebro-revisao-fim">
          <b>{acertos} de {perguntas.length}.</b> O domínio de {conceito.nome} foi atualizado e a próxima revisão foi remarcada.
          <button type="button" onClick={aoTerminar}>Concluir</button>
        </div>
      )}
    </div>
  );
}

/**
 * Perfil explícito: o que o aluno declarou sobre si. Visível, corrigível e
 * sem gastar pedido — a LIA usa em toda aula, mas quem manda é o aluno.
 * Não é a LIA "virando uma IA": é memória declarada que o motor lê.
 */
function PerfilDoAlunoNaTela({ cerebro }: { cerebro: CerebroDados }) {
  const salvo = lerPerfil(cerebro.perfil);
  const [objetivo, setObjetivo] = useState(salvo.objetivo);
  const [minutos, setMinutos] = useState(salvo.minutosPorDia ? String(salvo.minutosPorDia) : "");
  const [jeito, setJeito] = useState(salvo.jeitoDeAprender);
  const [prazo, setPrazo] = useState(salvo.prazo);
  const [guardado, setGuardado] = useState(false);
  useEffect(() => {
    const atual = lerPerfil(cerebro.perfil);
    setObjetivo(atual.objetivo);
    setMinutos(atual.minutosPorDia ? String(atual.minutosPorDia) : "");
    setJeito(atual.jeitoDeAprender);
    setPrazo(atual.prazo);
    // Só quando o perfil salvo muda de verdade (ex.: backup importado).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cerebro.perfil?.atualizadoEm]);
  function guardar() {
    const numero = Number(minutos);
    mudarCerebro((c) => definirPerfil(c, {
      objetivo,
      minutosPorDia: Number.isFinite(numero) && numero > 0 ? numero : null,
      jeitoDeAprender: jeito,
      prazo,
    }));
    setGuardado(true);
    window.setTimeout(() => setGuardado(false), 2500);
  }
  return (
    <section className="cerebro-bloco" aria-label="Seu perfil de aluno">
      <h2>Seu perfil de aluno</h2>
      <p className="cerebro-nota">
        O que você declarar aqui a LIA usa em toda aula e conversa — objetivo, tempo, jeito de aprender e prazo.
        Fica neste aparelho, você corrige quando quiser e guardar não gasta pedido da cota.
      </p>
      <div className="cerebro-perfil">
        <label>Objetivo
          <input value={objetivo} onChange={(e) => setObjetivo(e.target.value)} maxLength={200}
            placeholder="Ex.: conseguir um estágio remoto de programação" />
        </label>
        <label>Tempo por dia (minutos)
          <input value={minutos} onChange={(e) => setMinutos(e.target.value.replace(/[^0-9]/g, ""))}
            inputMode="numeric" placeholder="Ex.: 60" />
        </label>
        <label>Jeito de aprender
          <input value={jeito} onChange={(e) => setJeito(e.target.value)} maxLength={200}
            placeholder="Ex.: exemplo prático antes da teoria, passo a passo" />
        </label>
        <label>Prazo
          <input value={prazo} onChange={(e) => setPrazo(e.target.value)} maxLength={80}
            placeholder="Ex.: prova em dezembro" />
        </label>
        <button type="button" onClick={guardar}>{guardado ? "Perfil salvo ✓" : "Salvar perfil"}</button>
      </div>
    </section>
  );
}
