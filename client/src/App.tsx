import React, { useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, BookMarked, Brain, Braces, CalendarCheck, CalendarDays, Code2, Compass, FileCode2, Gamepad2, Globe2, Hammer, Landmark, Languages, Megaphone, PiggyBank, BriefcaseBusiness, Menu, MessageCircle, NotebookPen, Palette, SlidersHorizontal, Sparkles, TrendingUp } from "lucide-react";
import { AtlasModuleBuilder } from "./components/AtlasModuleBuilder";
import { ProjectBuilder } from "./components/ProjectBuilder";
import { Notebook, type NotebookDraft } from "./components/Notebook";
import { CodeLab, type LabSeed } from "./components/CodeLab";
import { CourseStudio } from "./components/CourseStudio";
import { Diagnostic } from "./components/Diagnostic";
import { LinkStudy } from "./components/LinkStudy";
import { AgendaView } from "./components/AgendaView";
import { Alb5 } from "./components/Alb5";
import { LiaConfigPanel } from "./components/LiaConfigPanel";
import ErrorBoundary from "./components/ErrorBoundary";
import { RightRail, useTelemetria } from "./components/RightRail";
import { StatusStrip } from "./components/StatusStrip";
import { getProfile } from "./lib/learner";
import { Cerebro } from "./components/Cerebro";
import { MeuCodigo } from "./components/MeuCodigo";
import { Hoje, type DestinoDaAula } from "./components/Hoje";
import { SeusDados } from "./components/SeusDados";
import { LiaChat } from "./components/LiaChat";
import { BoasVindas } from "./components/BoasVindas";
import { TelaDoCriador } from "./components/Criador";
import { BarraInferior, BotaoVoltar, ChipsDeArea, FaixaDaArea, TelaMais, TelaProgresso, TopoMobile, type AbaMobile } from "./components/InterfaceMobile";
import { abaPorGesto, desempilhar, empilhar } from "./lib/navegacaoMobile";
import { aplicarTema, assinarTema, temaAtual, usaCamadaNova, type TemaId } from "./lib/temas";
import { useFoco } from "./lib/foco";
import { sincronizarCerebro } from "./lib/cerebro";
import { languageIdFromName } from "./lib/labLanguages";
import { AREAS_DE_ESTUDO, ehArea, type AreaId } from "./lib/areas";
import { useActiveJobs } from "./lib/useJob";
import { useAtalhos, type Atalho } from "./lib/useAtalhos";
import { LIMITE_DIARIO, latenciaAtual } from "./lib/liaTelemetry";
import { duracaoDaSessao, inicial } from "./lib/painel";
import { estimativa, fracaoDecorrida, type TrabalhoTipo } from "./lib/liaTiming";
import { LinkReader } from "./components/LinkReader";
import { MODO_INDEPENDENTE } from "./lib/runtimeMode";
import { closeReader, getReader, subscribeReader } from "./lib/readerStore";
import "./rebuild.css";
import "./hightech.css";
import "./atlas-json.css";
import "./project-builder.css";
// Estilos do laboratório e do caderno (o componente que os importava foi removido).
import "./study-tools.css";
import "./course-studio.css";
import "./diagnostic.css";
import "./practice.css";
import "./today.css";
import "./resources.css";
import "./lia-config.css";
import "./stats.css";
import "./agenda.css";
import "./alb5.css";
import "./motion.css";
import "./metodo.css";
// Por último: o redesenho manda na casca e na paleta de todas as telas.
import "./nocturne.css";
import "./nocturne-views.css";
// Por último de todos: o tema escolhido manda na casca (original = sem efeito).
import "./temas.css";

type View = AreaId | "criador" | "hoje" | "cerebro" | "codigo" | "perfil" | "agenda" | "atlas" | "construtor" | "caderno" | "laboratorio" | "lia" | "progresso" | "mais";
type Profile = { name: string; goal: string; minutes: number; experience: string; style: string; tracks: string[]; language: string };
const profileKey = "atlas-v2-profile";
const fallback: Profile = { name: "", goal: "", minutes: 60, experience: "iniciante", style: "passo a passo", tracks: [], language: "Python" };

/** Versão mostrada na barra de estado. */
const VERSAO = "3.5";

type ItemDoMenu = { id: View; label: string; icon: typeof Sparkles };

/**
 * A navegação em blocos: a sessão de hoje, as áreas de estudo, cada uma com a
 * sua biblioteca, e as ferramentas que servem a todas. Antes era uma lista só,
 * com "Meus módulos" misturando tudo e o mercado solto como se fosse outra coisa.
 */
const SESSAO_NO_MENU: ItemDoMenu[] = [{ id: "hoje", label: "Hoje", icon: CalendarCheck }];
const AREAS_NO_MENU: ItemDoMenu[] = [
  { id: "engenharia", label: AREAS_DE_ESTUDO.engenharia.nome, icon: Code2 },
  { id: "uefn", label: AREAS_DE_ESTUDO.uefn.nome, icon: Gamepad2 },
  { id: "investimentos", label: AREAS_DE_ESTUDO.investimentos.nome, icon: TrendingUp },
  { id: "marketing", label: AREAS_DE_ESTUDO.marketing.nome, icon: Megaphone },
  { id: "gerais", label: AREAS_DE_ESTUDO.gerais.nome, icon: Globe2 },
  { id: "economia", label: AREAS_DE_ESTUDO.economia.nome, icon: Landmark },
  { id: "financas", label: AREAS_DE_ESTUDO.financas.nome, icon: PiggyBank },
  { id: "administracao", label: AREAS_DE_ESTUDO.administracao.nome, icon: BriefcaseBusiness },
  { id: "linguagens", label: AREAS_DE_ESTUDO.linguagens.nome, icon: Languages },
];
const FERRAMENTAS_NO_MENU: ItemDoMenu[] = [
  { id: "lia", label: "Conversar com a LIA", icon: MessageCircle },
  { id: "progresso", label: "Progresso", icon: BarChart3 },
  { id: "mais", label: "Temas e mais", icon: Palette },
  { id: "criador", label: "Versão do criador", icon: Sparkles },
  { id: "cerebro", label: "Cérebro da LIA", icon: Brain },
  { id: "codigo", label: "Meu código", icon: FileCode2 },
  { id: "atlas", label: "Atlas — construir módulo", icon: Sparkles },
  { id: "construtor", label: "Construtor de projeto", icon: Hammer },
  { id: "laboratorio", label: "Laboratório", icon: Braces },
  { id: "caderno", label: "Caderno", icon: NotebookPen },
  { id: "agenda", label: "Agenda", icon: CalendarDays },
  { id: "perfil", label: "Meu perfil", icon: Compass },
];

const TRILHA: Record<View, string> = {
  hoje: "HOJE",
  engenharia: "ENGENHARIA",
  uefn: "UEFN",
  investimentos: "INVESTIMENTOS",
  marketing: "MARKETING",
  gerais: "GERAIS",
  economia: "ECONOMIA",
  financas: "FINANÇAS",
  administracao: "ADMINISTRAÇÃO",
  linguagens: "IDIOMAS",
  cerebro: "CÉREBRO",
  codigo: "MEU CÓDIGO",
  perfil: "PERFIL",
  agenda: "AGENDA",
  atlas: "ATLAS",
  construtor: "CONSTRUTOR",
  caderno: "CADERNO",
  laboratorio: "LAB",
  lia: "LIA",
  progresso: "PROGRESSO",
  mais: "MAIS",
  criador: "CRIADOR",
};

/** Qual aba da navegação inferior (tema Meta) cada tela acende. */
function abaDaTela(view: View): AbaMobile {
  if (view === "hoje") return "inicio";
  if (ehArea(view)) return "estudar";
  if (view === "lia") return "lia";
  if (view === "progresso") return "progresso";
  return "mais";
}

/** Lembra a aba de Investimentos entre uma visita e outra, enquanto a página vive. */
let abaDeInvestimentos: "modulos" | "mercado" = "modulos";

/**
 * A tela de uma área. Investimentos tem duas metades: os módulos, como as
 * outras áreas, e o mercado ao vivo com a carteira (o ALB5) — antes o mercado
 * era uma tela à parte e os módulos de investimento caíam junto com os de
 * programação.
 */
function TelaDaArea({ area, estudio }: { area: AreaId; estudio: React.ReactNode }) {
  const [aba, setAba] = useState(abaDeInvestimentos);
  if (area !== "investimentos") return <>{estudio}</>;
  const trocar = (nova: typeof aba) => { abaDeInvestimentos = nova; setAba(nova); };
  return (
    <>
      <div className="area-abas" role="tablist" aria-label="Investimentos">
        <button role="tab" aria-selected={aba === "modulos"} className={aba === "modulos" ? "on" : ""} onClick={() => trocar("modulos")}>
          Módulos e aulas
        </button>
        <button role="tab" aria-selected={aba === "mercado"} className={aba === "mercado" ? "on" : ""} onClick={() => trocar("mercado")}>
          Mercado e carteira · ALB5
        </button>
      </div>
      {aba === "modulos" ? estudio : <Alb5 />}
    </>
  );
}

/** Qualquer link do app abre aqui dentro, em qualquer tela. */
function GlobalReader({ onSaveToNotebook }: { onSaveToNotebook: (entry: { title: string; body: string; tags: string[] }) => void }) {
  const [request, setRequest] = useState(() => getReader());
  useEffect(() => subscribeReader(setRequest), []);
  if (!request) return null;
  return (
    <LinkReader
      url={request.url}
      title={request.title}
      onClose={closeReader}
      onSaveToNotebook={(entry) => { onSaveToNotebook(entry); closeReader(); }}
    />
  );
}

function loadProfile(): Profile { try { return { ...fallback, ...JSON.parse(localStorage.getItem(profileKey) ?? "") }; } catch { return fallback; } }

/**
 * Os medidores da barra do topo.
 *
 * Componente próprio porque assina a telemetria: deixando no App, cada
 * resposta da LIA redesenharia a aplicação inteira uma vez por segundo.
 */
function Readouts() {
  const telemetria = useTelemetria();
  const trabalhos = useActiveJobs();
  const latencia = latenciaAtual(telemetria);
  const ocupada = trabalhos.length > 0;
  // No PC, a porta ajuda no socorro. No celular independente não há servidor:
  // o medidor diz o modo em vez de fingir uma porta.
  const porta = typeof window !== "undefined" ? window.location.port || "80" : "—";

  return (
    <div className="nx-readouts">
      <div className="nx-live">
        <span className={`nx-dot ${ocupada ? "accent nx-pulse" : ""}`} />
        <span className="nx-readout">LIA · {ocupada ? "TRABALHANDO" : "PRONTA"}</span>
      </div>
      <div className="nx-readout">LAT <b>{latencia === null ? "—" : `${latencia}ms`}</b></div>
      <div className="nx-readout">REQ <b>{telemetria.requisicoes}/{LIMITE_DIARIO}</b></div>
      {MODO_INDEPENDENTE ? <div className="nx-readout">MODO <b>CELULAR</b></div> : <div className="nx-readout">PORT <b>{porta}</b></div>}
    </div>
  );
}

/**
 * O cartão de execução no pé da coluna esquerda.
 *
 * A fração vem do tempo decorrido contra a estimativa que o próprio histórico
 * do aluno produziu — a mesma conta que a barra de progresso da LIA usa. Uma
 * barra que anda sozinha em velocidade fixa mentiria sobre o que falta.
 */
function RuntimeCard({ job }: { job: { label: string; startedAt: number; kind?: TrabalhoTipo; estimateMs?: number } | null }) {
  const [, tique] = useState(0);
  useEffect(() => {
    // Só conta o tempo quando há trabalho: um relógio girando à toa gasta
    // bateria e não diz nada.
    if (!job) return;
    const id = window.setInterval(() => tique((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [job]);

  const estimado = job ? job.estimateMs ?? estimativa(job.kind ?? "aula") : 0;
  const porcento = job ? Math.round(fracaoDecorrida(Date.now() - job.startedAt, estimado) * 100) : 0;

  return (
    <div className={job ? "nx-runtime" : "nx-runtime parado"}>
      <div className="nx-ticks"><span /><span /><span /><span /></div>
      <div className="nx-label on">RUNTIME · V{VERSAO}</div>
      <p>{job ? job.label : "A LIA está em repouso, esperando seu próximo pedido."}</p>
      <div className="nx-runtime-bar">
        <div><i style={{ width: `${porcento}%` }} /></div>
        <span>{job ? `${porcento}%` : "—"}</span>
      </div>
    </div>
  );
}

export default function App() {
  const [profile, setProfile] = useState<Profile>(loadProfile);
  // Quem ainda não fez o diagnóstico começa por ele; quem já fez cai na sessão
  // de hoje — "o que eu faço agora" vem antes de "o que eu tenho".
  const [view, setView] = useState<View>(() => (getProfile() ? "hoje" : "perfil"));
  // A aula que a tela de hoje mandou abrir, entregue à biblioteca da área dela.
  const [destino, setDestino] = useState<(DestinoDaAula & { pedido: number }) | null>(null);
  const foco = useFoco();
  const [menuOpen, setMenuOpen] = useState(false);
  const [draft, setDraft] = useState<NotebookDraft | null>(null);
  const [labSeed, setLabSeed] = useState<LabSeed | null>(null);
  const [configOpen, setConfigOpen] = useState(false);
  const [tema, setTema] = useState<TemaId>(temaAtual);
  // A aba Estudar volta para a última área aberta, não sempre para Engenharia.
  const [ultimaArea, setUltimaArea] = useState<AreaId>("engenharia");
  const [sessaoDesde] = useState(() => Date.now());
  // Pilha do voltar da camada mobile e o ponto onde o deslize começou.
  const [pilha, setPilha] = useState<View[]>([]);
  const telaAtual = useRef(view);
  telaAtual.current = view;
  const gesto = useRef<{ x: number; y: number } | null>(null);
  const trabalhos = useActiveJobs();

  /**
   * Leva um exercício da aula para o laboratório, já com o enunciado à vista.
   *
   * Antes só existiam dois destinos: Python ou JavaScript. Um exercício de um
   * curso de Java, Go ou Verse abria o laboratório em JavaScript.
   */
  function openInLab(exercise: { title: string; brief: string; language: string; code?: string }) {
    const linguagem = languageIdFromName(exercise.language);
    const comentario = ["python", "ruby", "bash"].includes(linguagem) ? "#" : linguagem === "sql" ? "--" : "//";
    setLabSeed({
      language: linguagem,
      title: exercise.title,
      brief: exercise.brief,
      code: exercise.code?.trim() ? exercise.code : `${comentario} Escreva sua solução aqui\n\n`,
      createdAt: Date.now(),
    });
    setView("laboratorio");
  }

  useEffect(() => { localStorage.setItem(profileKey, JSON.stringify(profile)); }, [profile]);

  // No PC, o cérebro também mora num arquivo do servidor e a abertura fica
  // com o mais novo. No modo independente, sincronizarCerebro é só local.
  useEffect(() => { void sincronizarCerebro(); }, []);

  // O tema salvo neste aparelho entra antes da primeira pintura útil e
  // qualquer troca (seletor na tela Mais) reflete na hora.
  useEffect(() => { aplicarTema(temaAtual()); return assinarTema(setTema); }, []);

  function saveToNotebook(entry: { title: string; body: string; tags: string[] }) {
    setDraft({ ...entry, createdAt: Date.now() });
    setView("caderno");
  }

  function irPara(tela: View, registrando = true) {
    // Navegar pelo menu abre a biblioteca da área, não a última aula pedida pela tela de hoje.
    setDestino(null);
    if (ehArea(tela)) setUltimaArea(tela);
    if (registrando && tela !== telaAtual.current) {
      setPilha((anterior) => empilhar(anterior, telaAtual.current));
    }
    setView(tela);
    setMenuOpen(false);
  }

  /** Voltar previsível: sempre para a tela de onde a pessoa veio. */
  function voltar() {
    const { pilha: resto, destino } = desempilhar(pilha);
    if (!destino) return;
    setPilha(resto);
    irPara(destino, false);
  }

  /**
   * Deslizar para trocar de aba na camada mobile. Campo de texto, rolagem
   * horizontal (prateleira, chips, tabela, código) e seleção de texto não
   * são gesto de navegação — neles o dedo está fazendo outra coisa.
   */
  function gestoComecou(e: React.TouchEvent) {
    if (!usaCamadaNova(tema)) return;
    const alvo = e.target as HTMLElement;
    if (alvo.closest("input, textarea, select, [contenteditable], .mt-prateleira, .mt-chips, pre, table")) {
      gesto.current = null;
      return;
    }
    const toque = e.touches[0];
    gesto.current = { x: toque.clientX, y: toque.clientY };
  }

  function gestoTerminou(e: React.TouchEvent) {
    if (!usaCamadaNova(tema) || !gesto.current) return;
    const toque = e.changedTouches[0];
    const destino = abaPorGesto(
      abaDaTela(telaAtual.current),
      toque.clientX - gesto.current.x,
      toque.clientY - gesto.current.y,
    );
    gesto.current = null;
    if (destino) {
      navigator.vibrate?.(8);
      irParaAba(destino);
    }
  }

  function irParaAba(aba: AbaMobile) {
    if (aba === "inicio") irPara("hoje");
    else if (aba === "estudar") irPara(ultimaArea);
    else irPara(aba);
  }

  function abrirAula(aula: DestinoDaAula) {
    if (aula.area !== telaAtual.current) {
      setPilha((anterior) => empilhar(anterior, telaAtual.current));
    }
    setDestino((anterior) => ({ ...aula, pedido: (anterior?.pedido ?? 0) + 1 }));
    setView(aula.area);
    setMenuOpen(false);
  }

  // Os mesmos atalhos que a coluna da direita anuncia. `useMemo` porque o
  // `useAtalhos` reassina o teclado quando a lista muda de identidade.
  const atalhos = useMemo<Atalho[]>(() => [
    { tecla: "m", acao: () => irPara("engenharia") },
    { tecla: "b", acao: () => irPara("atlas") },
    { tecla: "p", acao: () => irPara("construtor") },
    { tecla: "k", acao: () => irPara("laboratorio") },
    { tecla: "j", acao: () => irPara("caderno") },
  ], []);
  useAtalhos(atalhos);

  const trabalhando = trabalhos[0];

  return (
    <ErrorBoundary>
    <div className={foco ? "nx-shell foco" : "nx-shell"}>
      <header className="nx-topbar">
        <button className="nx-menu" onClick={() => setMenuOpen((v) => !v)} aria-label="Abrir menu">
          <Menu size={20} />
        </button>

        <div className="nx-lights" aria-hidden="true"><span /><span /><span /></div>

        <div className="nx-brand">
          <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true">
            <path d="M11 1L13.4 8.6L21 11L13.4 13.4L11 21L8.6 13.4L1 11L8.6 8.6L11 1Z" stroke="#9184d9" strokeWidth="1.2" strokeLinejoin="round" />
            <circle cx="11" cy="11" r="2.4" fill="#9184d9" />
          </svg>
          <div>
            <div className="nx-brand-name">ASTRA<span>SCHOOL</span></div>
            <div className="nx-brand-sub">COGNITIVE ATLAS · V3</div>
          </div>
        </div>

        <div className="nx-crumb">
          <span>SYS</span><i>/</i>
          <span>{ehArea(view) ? "ÁREAS" : view === "hoje" ? "SESSÃO" : "APP"}</span><i>/</i>
          <b>{TRILHA[view]}</b>
        </div>

        <div style={{ flex: 1 }} />

        <Readouts />

        <button className="nx-btn primary" onClick={() => setConfigOpen(true)} title={MODO_INDEPENDENTE ? "Configurar sua chave e o motor da LIA" : "Escolher qual motor a LIA usa"} aria-label={MODO_INDEPENDENTE ? "Chave e motor da LIA" : "Motor da LIA"}>
          <SlidersHorizontal size={13} /> {MODO_INDEPENDENTE ? "CHAVE E MOTOR" : "MOTOR DA LIA"}
        </button>
      </header>

      <div className="nx-body">
        <aside className={`nx-rail ${menuOpen ? "open" : ""}`}>
          <div className="nx-who">
            <div className="nx-who-face">
              {inicial(profile.name)}
              <span className="nx-dot" />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="nx-who-name">{profile.name || "Seu espaço"}</div>
              <div className="nx-who-meta">{profile.experience.toLocaleUpperCase("pt-BR")} · {profile.language.toLocaleUpperCase("pt-BR")}</div>
            </div>
          </div>

          <nav className="nx-nav">
            {([
              ["SESSÃO", SESSAO_NO_MENU, 0],
              ["ÁREAS DE ESTUDO", AREAS_NO_MENU, SESSAO_NO_MENU.length],
              ["FERRAMENTAS", FERRAMENTAS_NO_MENU, SESSAO_NO_MENU.length + AREAS_NO_MENU.length],
            ] as const).map(([titulo, itens, inicio]) => (
              <React.Fragment key={titulo}>
                <div className="nx-label">{titulo}</div>
                {itens.map((item, i) => (
                  <button
                    key={item.id}
                    className={view === item.id ? "on" : ""}
                    onClick={() => irPara(item.id)}
                    aria-current={view === item.id ? "page" : undefined}
                  >
                    <item.icon size={16} />
                    <span>{item.label}</span>
                    <em>{`${inicio + i + 1}`.padStart(2, "0")}</em>
                  </button>
                ))}
              </React.Fragment>
            ))}
          </nav>

          {/* No desenho o cartão está sempre no pé da coluna. Escondido quando
              não havia trabalho, a coluna esquerda terminava num vazio e a tela
              deixava de bater com a proposta. Em repouso ele diz o estado, que
              também é informação. */}
          <RuntimeCard job={trabalhando ?? null} />
        </aside>

        <main className="nx-main" onTouchStart={gestoComecou} onTouchEnd={gestoTerminou}>
          {usaCamadaNova(tema) && (
            <TopoMobile
              nome={profile.name}
              onAbrirAula={abrirAula}
              onAbrirConfig={() => setConfigOpen(true)}
              onIrPara={irParaAba}
              onAbrirArea={(area) => irPara(area)}
            />
          )}
          {/* Cada tela com a sua rede: a que quebrar não leva o menu junto. */}
          <ErrorBoundary tela={view}>
          {view === "hoje" && (
            <>
            <BoasVindas
              onAbrirConfig={() => setConfigOpen(true)}
              onCriarModulo={() => irPara("atlas")}
              onAbrirDados={() => irPara("perfil")}
            />
            <Hoje
              nome={profile.name}
              onAbrirAula={abrirAula}
              onAbrirCerebro={() => irPara("cerebro")}
              onAbrirArea={(area) => irPara(area)}
              onAbrirAtlas={() => irPara("atlas")}
            />
            </>
          )}

          {view === "criador" && <TelaDoCriador />}

          {view === "perfil" && (
            <>
              <Diagnostic
                onDone={(learner) => {
                  setProfile((current) => ({ ...current, name: learner.name ?? current.name, language: learner.language }));
                  setView("hoje");
                }}
              />
              <SeusDados />
            </>
          )}

          {ehArea(view) && <FaixaDaArea area={view} />}

          {usaCamadaNova(tema) && ehArea(view) && <ChipsDeArea area={view} onTrocar={(area) => irPara(area)} />}

          {ehArea(view) && (
            <TelaDaArea
              key={view}
              area={view}
              estudio={
                <CourseStudio
                  key={view}
                  area={view}
                  profile={profile}
                  language={profile.language}
                  onSaveToNotebook={saveToNotebook}
                  onOpenLab={openInLab}
                  sessao={duracaoDaSessao(sessaoDesde)}
                  abrir={destino && destino.area === view ? destino : null}
                />
              }
            />
          )}

          {view === "lia" && <LiaChat nome={profile.name} />}

          {view === "progresso" && <TelaProgresso onAbrirCerebro={() => irPara("cerebro")} />}

          {view === "mais" && (
            <TelaMais
              tema={tema}
              onTrocarTema={setTema}
              onIrPara={(destino) => irPara(destino)}
              onAbrirConfig={() => setConfigOpen(true)}
            />
          )}

          {view === "agenda" && <AgendaView />}

          {view === "cerebro" && <Cerebro />}

          {view === "codigo" && <MeuCodigo onAbrirArea={(area) => irPara(area)} />}

          {view === "atlas" && <AtlasModuleBuilder profile={profile} onSaveToNotebook={saveToNotebook} />}

          {view === "construtor" && <ProjectBuilder profile={profile} onSaveToNotebook={saveToNotebook} />}

          {view === "caderno" && (
            <section className="nova-view">
              <header className="nova-page-head">
                <div>
                  <span>DEFINIÇÕES PRESERVADAS</span>
                  <h1>Caderno de construção</h1>
                  <p>Guarde módulos, decisões, saídas e evidências que precisam ser reutilizadas.</p>
                </div>
                <BookMarked size={28} />
              </header>
              <LinkStudy onSaveToNotebook={saveToNotebook} />
              <Notebook seed={draft} />
            </section>
          )}

          {view === "laboratorio" && (
            <section className="nova-view">
              <header className="nova-page-head">
                <div>
                  <span>TESTE UMA IDEIA</span>
                  <h1>Laboratório</h1>
                  <p>
                    {labSeed?.brief
                      ? `Exercício de "${labSeed.title}" aberto. Escreva sua solução, execute e peça a análise da LIA.`
                      : "Escreva, execute, peça a análise da LIA e guarde o resultado no caderno."}
                  </p>
                </div>
              </header>
              <CodeLab seed={labSeed} onSaveToNotebook={saveToNotebook} />
            </section>
          )}
          </ErrorBoundary>
        </main>

        <ErrorBoundary tela="painel-da-direita">
          <RightRail onExpandirRadar={() => irPara("perfil")} />
        </ErrorBoundary>
      </div>

      <StatusStrip versao={VERSAO} temDiagnostico={Boolean(getProfile())} />

      {usaCamadaNova(tema) && pilha.length > 0 && <BotaoVoltar onVoltar={voltar} />}

      {usaCamadaNova(tema) && <BarraInferior aba={abaDaTela(view)} onIrPara={irParaAba} />}

      <GlobalReader onSaveToNotebook={saveToNotebook} />

      <LiaConfigPanel
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        onSaved={() => setConfigOpen(false)}
      />
    </div>
    </ErrorBoundary>
  );
}
