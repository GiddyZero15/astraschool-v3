import React, { useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, FileCode2, FolderOpen, Github, GraduationCap, LoaderCircle, MessageSquare, RefreshCw, Send, ShieldCheck, Sparkles, Upload } from "lucide-react";
import { RichText } from "./RichText";
import { startJob } from "../lib/backgroundJobs";
import { useJob } from "../lib/useJob";
import { AREAS_DE_ESTUDO, type AreaId } from "../lib/areas";
import {
  areaDoProjeto,
  assinarProjeto,
  carregarArquivosDoNavegador,
  carregarGithub,
  carregarPasta,
  definirProjeto,
  lerAnalises,
  linkParaLinha,
  projetoAtual,
  ultimaOrigem,
  type AnalisesDoProjeto,
  type Problema,
} from "../lib/meuCodigo";
import { analisarArquivo, analisarProjeto, cursoDoProjeto, perguntarSobreOCodigo } from "../lib/meuCodigoLia";
import type { ProjetoDeCodigo } from "@shared/codigoArquivos";
import "../meu-codigo.css";
import { MODO_INDEPENDENTE } from "../lib/runtimeMode";

/**
 * "Meu código": o aluno manda o código DELE e a LIA estuda, explica, aponta
 * os erros e ensina a trabalhar nele.
 *
 * No PC: arquivos/pasta pelo navegador, caminho da pasta do VS Code ou GitHub.
 * No celular independente: arquivos deste aparelho ou GitHub público direto.
 */

type Fonte = "arquivos" | "pasta" | "github";
type Aba = "visao" | "arquivo" | "conversa";
type Turno = { role: "user" | "assistant"; content: string };

/** A conversa de cada projeto, viva enquanto a página vive (trocar de tela não apaga). */
const conversas = new Map<string, Turno[]>();

const ROTULO_DA_GRAVIDADE: Record<Problema["gravidade"], string> = { erro: "Erro", risco: "Risco", melhoria: "Melhoria" };

function useProjeto(): ProjetoDeCodigo | null {
  const [p, setP] = useState(projetoAtual);
  useEffect(() => assinarProjeto(setP), []);
  return p;
}

export function MeuCodigo({ onAbrirArea }: { onAbrirArea?: (area: AreaId) => void }) {
  const projeto = useProjeto();
  const [trocando, setTrocando] = useState(false);
  return (
    <section className="meucodigo">
      <header className="meucodigo-topo">
        <span className="meucodigo-selo"><FileCode2 size={14} /> MEU CÓDIGO</span>
        <h1>A LIA estuda o seu código</h1>
        <p>
          {MODO_INDEPENDENTE ? "Mande arquivos deste aparelho ou um repositório público do GitHub. " : "Mande um arquivo, uma pasta ou um repositório do GitHub. "}A LIA explica o que cada parte faz, aponta
          os erros com a linha e o porquê, responde suas perguntas e monta um curso para você aprender a
          trabalhar nele. Arquivos de senha e chave (<code>.env</code>, <code>.pem</code>…) nunca são lidos.
        </p>
      </header>
      {!projeto || trocando ? (
        <EscolherFonte aoCarregar={() => setTrocando(false)} podeCancelar={Boolean(projeto)} aoCancelar={() => setTrocando(false)} />
      ) : (
        <Projeto projeto={projeto} aoTrocar={() => setTrocando(true)} onAbrirArea={onAbrirArea} />
      )}
    </section>
  );
}

function EscolherFonte({ aoCarregar, podeCancelar, aoCancelar }: { aoCarregar: () => void; podeCancelar: boolean; aoCancelar: () => void }) {
  const [fonte, setFonte] = useState<Fonte>("arquivos");
  const [caminho, setCaminho] = useState(() => { const u = ultimaOrigem(); return u?.tipo === "pasta" ? u.raiz : ""; });
  const [url, setUrl] = useState(() => { const u = ultimaOrigem(); return u?.tipo === "github" ? u.url : ""; });
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const seletorDePasta = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Atributo fora do padrão do React: escolher uma PASTA inteira.
    seletorDePasta.current?.setAttribute("webkitdirectory", "");
  }, [fonte]);

  async function carregar(acao: () => Promise<ProjetoDeCodigo>) {
    setCarregando(true);
    setErro(null);
    try {
      definirProjeto(await acao());
      aoCarregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não consegui ler esse código.");
    } finally {
      setCarregando(false);
    }
  }

  const escolher = (lista: FileList | null) => {
    if (lista?.length) void carregar(() => carregarArquivosDoNavegador(Array.from(lista)));
  };

  return (
    <div className="meucodigo-fonte">
      <div className="meucodigo-abas" role="tablist" aria-label="De onde vem o código">
        {(MODO_INDEPENDENTE
          ? ([["arquivos", "Arquivos deste aparelho", Upload], ["github", "GitHub público", Github]] as const)
          : ([["arquivos", "Arquivos do computador", Upload], ["pasta", "Pasta do VS Code", FolderOpen], ["github", "GitHub", Github]] as const)).map(([id, rotulo, Icone]) => (
          <button key={id} role="tab" aria-selected={fonte === id} className={fonte === id ? "on" : ""} onClick={() => setFonte(id)}>
            <Icone size={14} /> {rotulo}
          </button>
        ))}
      </div>

      {fonte === "arquivos" && (
        <div
          className="meucodigo-soltar"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); escolher(e.dataTransfer.files); }}
        >
          <Upload size={22} />
          <p>Arraste arquivos, uma pasta ou um .zip para cá, ou escolha:</p>
          <div>
            <label className="meucodigo-botao">
              Escolher arquivos
              <input type="file" multiple hidden onChange={(e) => escolher(e.target.files)} disabled={carregando} />
            </label>
            <label className="meucodigo-botao">
              Escolher uma pasta
              <input ref={seletorDePasta} type="file" multiple hidden onChange={(e) => escolher(e.target.files)} disabled={carregando} />
            </label>
            <label className="meucodigo-botao">
              Escolher um .zip
              <input type="file" accept=".zip,application/zip" hidden onChange={(e) => escolher(e.target.files)} disabled={carregando} />
            </label>
          </div>
        </div>
      )}

      {!MODO_INDEPENDENTE && fonte === "pasta" && (
        <div className="meucodigo-campo">
          <label htmlFor="meucodigo-caminho">Caminho da pasta do projeto</label>
          <div>
            <input
              id="meucodigo-caminho"
              value={caminho}
              onChange={(e) => setCaminho(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && caminho.trim()) void carregar(() => carregarPasta(caminho)); }}
              placeholder="Ex.: C:\Projetos\meu-jogo"
            />
            <button type="button" className="meucodigo-botao forte" onClick={() => void carregar(() => carregarPasta(caminho))} disabled={carregando || !caminho.trim()}>
              {carregando ? <LoaderCircle size={14} className="spin" /> : <FolderOpen size={14} />} Ler pasta
            </button>
          </div>
          <small>No VS Code: botão direito na pasta, no Explorer → <b>Copiar Caminho</b>. Os erros vão abrir direto no VS Code, na linha.</small>
        </div>
      )}

      {fonte === "github" && (
        <div className="meucodigo-campo">
          <label htmlFor="meucodigo-github">Link do repositório (público)</label>
          <div>
            <input
              id="meucodigo-github"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && url.trim()) void carregar(() => carregarGithub(url)); }}
              placeholder="Ex.: https://github.com/usuario/projeto"
            />
            <button type="button" className="meucodigo-botao forte" onClick={() => void carregar(() => carregarGithub(url))} disabled={carregando || !url.trim()}>
              {carregando ? <LoaderCircle size={14} className="spin" /> : <Github size={14} />} Ler repositório
            </button>
          </div>
          <small>{MODO_INDEPENDENTE ? "Também aceita link de pasta ou arquivo. Só repositório público: sem conta/token, o GitHub limita consultas por hora." : "Também aceita o link de uma pasta ou de um arquivo do repositório. Repositório privado precisa de um GITHUB_TOKEN no .env.local."}</small>
        </div>
      )}

      {carregando && fonte === "arquivos" && <p className="meucodigo-nota"><LoaderCircle size={14} className="spin" /> Lendo os arquivos…</p>}
      {erro && <p className="meucodigo-erro">{erro}</p>}
      {podeCancelar && <button type="button" className="meucodigo-botao" onClick={aoCancelar}>Voltar ao projeto aberto</button>}
    </div>
  );
}

function Projeto({ projeto, aoTrocar, onAbrirArea }: { projeto: ProjetoDeCodigo; aoTrocar: () => void; onAbrirArea?: (area: AreaId) => void }) {
  const [analises, setAnalises] = useState<AnalisesDoProjeto>(() => lerAnalises(projeto.id));
  const [aba, setAba] = useState<Aba>("visao");
  const [aberto, setAberto] = useState<string>(projeto.arquivos[0]?.caminho ?? "");
  const [linhaAlvo, setLinhaAlvo] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [recarregando, setRecarregando] = useState(false);
  const atualizar = () => setAnalises(lerAnalises(projeto.id));
  useEffect(() => { setAnalises(lerAnalises(projeto.id)); }, [projeto.id]);

  const jobVisao = useJob(`codigo:visao:${projeto.id}`);
  const area = areaDoProjeto(projeto);
  const arquivoAberto = projeto.arquivos.find((a) => a.caminho === aberto) ?? projeto.arquivos[0]!;
  const visao = analises.visaoGeral;

  // Problemas por arquivo: os da visão geral e os da explicação do arquivo, sem repetir.
  const problemasPorArquivo = useMemo(() => {
    const mapa = new Map<string, Problema[]>();
    const todos = [...(visao?.problemas ?? []), ...Object.values(analises.arquivos).flatMap((a) => a.problemas)];
    for (const p of todos) {
      const lista = mapa.get(p.arquivo) ?? [];
      if (!lista.some((x) => x.titulo === p.titulo && x.linha === p.linha)) lista.push(p);
      mapa.set(p.arquivo, lista);
    }
    return mapa;
  }, [visao, analises.arquivos]);

  function irParaProblema(p: Problema) {
    if (!projeto.arquivos.some((a) => a.caminho === p.arquivo)) return;
    setAberto(p.arquivo);
    setLinhaAlvo(p.linha || null);
    setAba("arquivo");
  }

  function analisar() {
    setErro(null);
    void startJob(`codigo:visao:${projeto.id}`, `Estudando o projeto ${projeto.origem.nome}`, async () => (await analisarProjeto(projeto)).resumo)
      .then(atualizar)
      .catch((e: unknown) => setErro(e instanceof Error ? e.message : "A LIA não conseguiu analisar agora."));
  }

  async function recarregar() {
    if (projeto.origem.tipo === "arquivos") return;
    setRecarregando(true);
    setErro(null);
    try {
      definirProjeto(projeto.origem.tipo === "pasta" ? await carregarPasta(projeto.origem.raiz) : await carregarGithub(projeto.origem.url));
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não consegui recarregar.");
    } finally {
      setRecarregando(false);
    }
  }

  const linkDaPasta = projeto.origem.tipo === "pasta" && !MODO_INDEPENDENTE ? `vscode://file/${encodeURI(projeto.origem.raiz.replace(/\\/g, "/"))}` : projeto.origem.tipo === "github" ? projeto.origem.url : null;

  return (
    <div className="meucodigo-projeto">
      <div className="meucodigo-barra">
        <div>
          <b>{projeto.origem.nome}</b>
          <span>
            {projeto.origem.tipo === "github" ? `GitHub · ramo ${projeto.origem.ramo}` : projeto.origem.tipo === "pasta" ? "pasta deste computador" : "arquivos enviados"}
            {" · "}{projeto.arquivos.length} arquivo(s) · área {AREAS_DE_ESTUDO[area].curto}
          </span>
        </div>
        {linkDaPasta && (
          <a className="meucodigo-botao" href={linkDaPasta} target={projeto.origem.tipo === "github" ? "_blank" : undefined} rel="noreferrer">
            <ExternalLink size={13} /> {projeto.origem.tipo === "github" ? "Abrir no GitHub" : "Abrir pasta no VS Code"}
          </a>
        )}
        {projeto.origem.tipo !== "arquivos" && !(MODO_INDEPENDENTE && projeto.origem.tipo === "pasta") && (
          <button type="button" className="meucodigo-botao" onClick={() => void recarregar()} disabled={recarregando} title="Leu de novo depois de mudar o código">
            <RefreshCw size={13} className={recarregando ? "spin" : undefined} /> Ler de novo
          </button>
        )}
        <button type="button" className="meucodigo-botao" onClick={aoTrocar}>Trocar de código</button>
      </div>

      {projeto.avisos.length > 0 && (
        <ul className="meucodigo-avisos">
          {projeto.avisos.map((a) => <li key={a}><ShieldCheck size={13} /> {a}</li>)}
        </ul>
      )}
      {erro && <p className="meucodigo-erro">{erro}</p>}

      <div className="meucodigo-corpo">
        <aside className="meucodigo-arquivos" aria-label="Árvore de arquivos do projeto">
          {projeto.arquivos.map((a, indice) => {
            const pasta = a.caminho.includes("/") ? a.caminho.slice(0, a.caminho.lastIndexOf("/")) : "";
            const pastaAnterior = indice > 0 && projeto.arquivos[indice - 1]!.caminho.includes("/")
              ? projeto.arquivos[indice - 1]!.caminho.slice(0, projeto.arquivos[indice - 1]!.caminho.lastIndexOf("/"))
              : "";
            return (
              <React.Fragment key={a.caminho}>
                {pasta && pasta !== pastaAnterior && <div className="meucodigo-pasta" aria-hidden="true">{pasta}/</div>}
                {(() => {
            const n = problemasPorArquivo.get(a.caminho)?.length ?? 0;
            return (
              <button key={a.caminho} className={a.caminho === arquivoAberto.caminho && aba === "arquivo" ? "on" : ""} onClick={() => { setAberto(a.caminho); setLinhaAlvo(null); setAba("arquivo"); }} title={`${a.linguagem} · ${a.linhas} linhas`}>
                <span style={{ paddingLeft: `${(a.caminho.split("/").length - 1) * 12}px` }}>{a.caminho.split("/").pop()}</span>
                {n > 0 && <i>{n}</i>}
              </button>
                ); })()}
              </React.Fragment>
            );
          })}
        </aside>

        <div className="meucodigo-painel">
          <div className="meucodigo-abas" role="tablist">
            <button role="tab" aria-selected={aba === "visao"} className={aba === "visao" ? "on" : ""} onClick={() => setAba("visao")}><Sparkles size={13} /> Visão geral</button>
            <button role="tab" aria-selected={aba === "arquivo"} className={aba === "arquivo" ? "on" : ""} onClick={() => setAba("arquivo")}><FileCode2 size={13} /> {arquivoAberto.caminho.split("/").pop()}</button>
            <button role="tab" aria-selected={aba === "conversa"} className={aba === "conversa" ? "on" : ""} onClick={() => setAba("conversa")}><MessageSquare size={13} /> Perguntar</button>
          </div>

          {aba === "visao" && (
            visao ? (
              <VisaoGeralDoProjeto projeto={projeto} analises={analises} aoIrParaProblema={irParaProblema} aoReanalisar={analisar} reanalisando={jobVisao?.status === "rodando"} onAbrirArea={onAbrirArea} />
            ) : (
              <div className="meucodigo-vazio">
                <p>A LIA lê o projeto inteiro e devolve: o que ele faz, como rodar, a estrutura, os problemas com a linha e o que estudar a seguir.</p>
                <p className="meucodigo-nota">
                  Antes de gastar pedido: são {projeto.arquivos.length} arquivo(s),{" "}
                  {projeto.arquivos.reduce((soma, a) => soma + a.linhas, 0)} linhas, em{" "}
                  {Array.from(new Set(projeto.arquivos.map((a) => a.linguagem))).join(", ")}.
                  A análise usa 1 pedido da sua cota e fica guardada neste aparelho.
                </p>
                <button type="button" className="meucodigo-botao forte" onClick={analisar} disabled={jobVisao?.status === "rodando"}>
                  {jobVisao?.status === "rodando" ? <><LoaderCircle size={14} className="spin" /> A LIA está estudando o projeto…</> : <><Sparkles size={14} /> Analisar o projeto</>}
                </button>
              </div>
            )
          )}

          {aba === "arquivo" && (
            <ArquivoAberto
              key={arquivoAberto.caminho}
              projeto={projeto}
              caminho={arquivoAberto.caminho}
              analise={analises.arquivos[arquivoAberto.caminho]}
              problemas={problemasPorArquivo.get(arquivoAberto.caminho) ?? []}
              linhaAlvo={linhaAlvo}
              aoAnalisar={atualizar}
            />
          )}

          {aba === "conversa" && <Conversa projeto={projeto} arquivoAberto={arquivoAberto.caminho} analises={analises} />}
        </div>
      </div>
    </div>
  );
}

function CartaoDeProblema({ projeto, problema, aoIr }: { projeto: ProjetoDeCodigo; problema: Problema; aoIr?: () => void }) {
  const link = linkParaLinha(projeto.origem, problema.arquivo, problema.linha);
  return (
    <article className={`meucodigo-problema g-${problema.gravidade}`}>
      <header>
        <i>{ROTULO_DA_GRAVIDADE[problema.gravidade]}</i>
        <b>{problema.titulo}</b>
      </header>
      <div className="meucodigo-onde">
        {aoIr ? (
          <button type="button" onClick={aoIr}>{problema.arquivo}{problema.linha ? `:${problema.linha}` : ""}</button>
        ) : (
          <span>{problema.arquivo}{problema.linha ? `:${problema.linha}` : ""}</span>
        )}
        {link && <a href={link.url} target={projeto.origem.tipo === "github" ? "_blank" : undefined} rel="noreferrer"><ExternalLink size={12} /> {link.rotulo}</a>}
      </div>
      {problema.explicacao && <RichText text={`**Por quê:** ${problema.explicacao}`} />}
      {problema.comoCorrigir && <RichText text={`**Como consertar:** ${problema.comoCorrigir}`} />}
    </article>
  );
}

function VisaoGeralDoProjeto({ projeto, analises, aoIrParaProblema, aoReanalisar, reanalisando, onAbrirArea }: {
  projeto: ProjetoDeCodigo;
  analises: AnalisesDoProjeto;
  aoIrParaProblema: (p: Problema) => void;
  aoReanalisar: () => void;
  reanalisando: boolean;
  onAbrirArea?: (area: AreaId) => void;
}) {
  const visao = analises.visaoGeral!;
  const jobCurso = useJob(`codigo:curso:${projeto.id}`);
  const [cursoCriado, setCursoCriado] = useState<{ titulo: string; area: AreaId } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const contagem = { erro: 0, risco: 0, melhoria: 0 };
  for (const p of visao.problemas) contagem[p.gravidade] += 1;

  function criarCurso() {
    setErro(null);
    void startJob(`codigo:curso:${projeto.id}`, `Montando um curso sobre ${projeto.origem.nome}`, async () => {
      const curso = await cursoDoProjeto(projeto, visao);
      setCursoCriado({ titulo: curso.title, area: areaDoProjeto(projeto) });
      return curso.title;
    }, { kind: "modulo" }).catch((e: unknown) => setErro(e instanceof Error ? e.message : "Não consegui montar o curso agora."));
  }

  return (
    <div className="meucodigo-visao">
      <p className="meucodigo-resumo">{visao.resumo}</p>
      {visao.tecnologias.length > 0 && <div className="meucodigo-chips">{visao.tecnologias.map((t) => <span key={t}>{t}</span>)}</div>}

      <section>
        <h3>Problemas encontrados <small>{contagem.erro} erro(s) · {contagem.risco} risco(s) · {contagem.melhoria} melhoria(s)</small></h3>
        {visao.problemas.length ? (
          <div className="meucodigo-problemas">
            {visao.problemas.map((p, i) => <CartaoDeProblema key={i} projeto={projeto} problema={p} aoIr={projeto.arquivos.some((a) => a.caminho === p.arquivo) ? () => aoIrParaProblema(p) : undefined} />)}
          </div>
        ) : <p className="meucodigo-nota">A LIA não achou problema que valesse apontar. Abra um arquivo e peça a explicação para ver mais de perto.</p>}
      </section>

      {visao.comoRodar.length > 0 && (
        <section>
          <h3>Como rodar</h3>
          <ol>{visao.comoRodar.map((p, i) => <li key={i}><RichText text={p} /></li>)}</ol>
        </section>
      )}

      {visao.estrutura.length > 0 && (
        <section>
          <h3>Como o projeto está organizado</h3>
          <dl className="meucodigo-estrutura">
            {visao.estrutura.map((e) => <div key={e.caminho}><dt>{e.caminho}</dt><dd>{e.papel}</dd></div>)}
          </dl>
        </section>
      )}

      {visao.proximosPassos.length > 0 && (
        <section>
          <h3>O que estudar a seguir</h3>
          <ul>{visao.proximosPassos.map((p, i) => <li key={i}>{p}</li>)}</ul>
        </section>
      )}

      <section>
        <h3>Roteiro para refazer este projeto</h3>
        <ol>
          <li>Comece pela estrutura: recrie as pastas e os arquivos vazios, na ordem da árvore ao lado.</li>
          {visao.estrutura.slice(0, 5).map((e) => (
            <li key={e.caminho}>Refaça <b>{e.caminho}</b> — {e.papel} Abra o arquivo, peça a explicação e reescreva com suas palavras antes de olhar de novo.</li>
          ))}
          {visao.comoRodar.length > 0 && <li>Faça rodar cedo: {visao.comoRodar[0]}</li>}
          {visao.problemas.length > 0 && <li>Depois conserte os {visao.problemas.length} problema(s) apontados acima, um por vez, entendendo o porquê de cada um.</li>}
          <li>Por fim, mude uma coisa sua no projeto — é aí que ele vira seu.</li>
        </ol>
      </section>

      <section className="meucodigo-ensinar">
        <div>
          <b><GraduationCap size={15} /> Me ensine a trabalhar neste projeto</b>
          <p>A LIA monta um módulo com aulas sobre ESTE código: entender cada parte, rodar, consertar os problemas acima e evoluir — com teste e exercícios. Ele aparece em {AREAS_DE_ESTUDO[areaDoProjeto(projeto)].nome}.</p>
          {cursoCriado && (
            <p className="meucodigo-ok">
              Módulo “{cursoCriado.titulo}” criado.{" "}
              {onAbrirArea && <button type="button" onClick={() => onAbrirArea(cursoCriado.area)}>Abrir em {AREAS_DE_ESTUDO[cursoCriado.area].curto}</button>}
            </p>
          )}
          {erro && <p className="meucodigo-erro">{erro}</p>}
        </div>
        <button type="button" className="meucodigo-botao forte" onClick={criarCurso} disabled={jobCurso?.status === "rodando"}>
          {jobCurso?.status === "rodando" ? <><LoaderCircle size={14} className="spin" /> Montando o curso…</> : <><GraduationCap size={14} /> Criar o curso</>}
        </button>
      </section>

      <button type="button" className="meucodigo-botao" onClick={aoReanalisar} disabled={reanalisando}>
        {reanalisando ? <><LoaderCircle size={13} className="spin" /> Analisando de novo…</> : <><RefreshCw size={13} /> Analisar de novo (depois de mudar o código)</>}
      </button>
    </div>
  );
}

function ArquivoAberto({ projeto, caminho, analise, problemas, linhaAlvo, aoAnalisar }: {
  projeto: ProjetoDeCodigo;
  caminho: string;
  analise: AnalisesDoProjeto["arquivos"][string] | undefined;
  problemas: Problema[];
  linhaAlvo: number | null;
  aoAnalisar: () => void;
}) {
  const arquivo = projeto.arquivos.find((a) => a.caminho === caminho)!;
  const job = useJob(`codigo:arquivo:${projeto.id}:${caminho}`);
  const [erro, setErro] = useState<string | null>(null);
  const codigoRef = useRef<HTMLDivElement>(null);
  const linhasComProblema = useMemo(() => new Map(problemas.filter((p) => p.linha > 0).map((p) => [p.linha, p])), [problemas]);
  const link = linkParaLinha(projeto.origem, caminho, 0);

  useEffect(() => {
    if (!linhaAlvo) return;
    codigoRef.current?.querySelector(`[data-linha="${linhaAlvo}"]`)?.scrollIntoView({ block: "center" });
  }, [linhaAlvo, caminho]);

  function explicar() {
    setErro(null);
    void startJob(`codigo:arquivo:${projeto.id}:${caminho}`, `Explicando ${caminho}`, async () => (await analisarArquivo(projeto, arquivo)).resumo)
      .then(aoAnalisar)
      .catch((e: unknown) => setErro(e instanceof Error ? e.message : "A LIA não conseguiu explicar agora."));
  }

  return (
    <div className="meucodigo-arquivo">
      <div className="meucodigo-arquivo-topo">
        <div><b>{caminho}</b><span>{arquivo.linguagem} · {arquivo.linhas} linhas</span></div>
        {link && <a className="meucodigo-botao" href={link.url} target={projeto.origem.tipo === "github" ? "_blank" : undefined} rel="noreferrer"><ExternalLink size={13} /> {link.rotulo}</a>}
        <button type="button" className="meucodigo-botao forte" onClick={explicar} disabled={job?.status === "rodando"}>
          {job?.status === "rodando" ? <><LoaderCircle size={14} className="spin" /> Explicando…</> : <><Sparkles size={14} /> {analise ? "Explicar de novo" : "Explicar este arquivo"}</>}
        </button>
      </div>
      {erro && <p className="meucodigo-erro">{erro}</p>}

      {analise && (
        <div className="meucodigo-explicacao">
          <p className="meucodigo-resumo">{analise.resumo}</p>
          {analise.cortado && <p className="meucodigo-nota">O arquivo é grande: a LIA explicou só o começo.</p>}
          {analise.partes.length > 0 && (
            <ol className="meucodigo-partes">
              {analise.partes.map((p, i) => <li key={i}><span>linhas {p.linhas}</span><RichText text={p.explicacao} /></li>)}
            </ol>
          )}
          {analise.problemas.length > 0 && (
            <div className="meucodigo-problemas">
              {analise.problemas.map((p, i) => <CartaoDeProblema key={i} projeto={projeto} problema={p} />)}
            </div>
          )}
        </div>
      )}

      <div className="meucodigo-codigo" ref={codigoRef} aria-label={`Código de ${caminho}`}>
        {arquivo.conteudo.split("\n").map((linha, i) => {
          const numero = i + 1;
          const problema = linhasComProblema.get(numero);
          return (
            <div key={i} data-linha={numero} className={`${problema ? `marcada g-${problema.gravidade}` : ""}${linhaAlvo === numero ? " alvo" : ""}`} title={problema ? `${ROTULO_DA_GRAVIDADE[problema.gravidade]}: ${problema.titulo}` : undefined}>
              <span>{numero}</span>
              <code>{linha || " "}</code>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Conversa({ projeto, arquivoAberto, analises }: { projeto: ProjetoDeCodigo; arquivoAberto: string; analises: AnalisesDoProjeto }) {
  const [turnos, setTurnos] = useState<Turno[]>(() => conversas.get(projeto.id) ?? []);
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const chave = `codigo:conversa:${projeto.id}`;
  const job = useJob(chave);
  const respondendo = job?.status === "rodando";
  const arquivo = projeto.arquivos.find((a) => a.caminho === arquivoAberto) ?? null;

  function guardar(lista: Turno[]) {
    conversas.set(projeto.id, lista);
    setTurnos(lista);
  }

  function perguntar() {
    const pergunta = texto.trim();
    if (!pergunta || respondendo) return;
    setErro(null);
    setTexto("");
    const historico: Turno[] = [...turnos, { role: "user", content: pergunta }];
    guardar(historico);
    void startJob(chave, "Respondendo sobre o seu código", (onDelta) =>
      perguntarSobreOCodigo({ projeto, arquivo, visao: analises.visaoGeral, historico, onDelta }),
    )
      .then((resposta) => guardar([...historico, { role: "assistant", content: resposta }]))
      .catch((e: unknown) => setErro(e instanceof Error ? e.message : "A LIA não conseguiu responder agora."));
  }

  return (
    <div className="meucodigo-conversa">
      <p className="meucodigo-nota">A LIA responde olhando o projeto{arquivo ? ` e o arquivo aberto (${arquivo.caminho})` : ""}. Pergunte o que quiser: “por que isso dá erro?”, “como eu adiciono X?”, “o que essa função faz?”.</p>
      <div className="meucodigo-turnos">
        {turnos.map((t, i) => (
          <div key={i} className={`meucodigo-turno ${t.role}`}>
            {t.role === "assistant" ? <RichText text={t.content} /> : <p>{t.content}</p>}
          </div>
        ))}
        {respondendo && <div className="meucodigo-turno assistant">{job?.text ? <RichText text={job.text} /> : <p><LoaderCircle size={14} className="spin" /> pensando…</p>}</div>}
      </div>
      {erro && <p className="meucodigo-erro">{erro}</p>}
      <div className="meucodigo-perguntar">
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); perguntar(); } }}
          placeholder="Pergunte sobre o seu código…"
          rows={2}
          aria-label="Pergunta sobre o código"
        />
        <button type="button" className="meucodigo-botao forte" onClick={perguntar} disabled={respondendo || !texto.trim()}><Send size={14} /> Perguntar</button>
      </div>
    </div>
  );
}
