import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Boxes, Check, CircleAlert, Hammer, Loader2, Maximize2, Minimize2, RefreshCw, Save, Trash2, TrendingUp } from "lucide-react";
import { CourseLibrary } from "./CourseLibrary";
import { Resources } from "./Resources";
import { PracticePanel } from "./PracticePanel";
import { LiaProgress } from "./LiaProgress";
import { LessonReader, type AbaDaAula } from "./LessonReader";
import { ProjetoFinal } from "./ProjetoFinal";
import { assinarProjetos, lerProjeto, projetoAprovado, temProjeto } from "../lib/projetoFinal";
import { alternarFoco, useFoco } from "../lib/foco";
import { isRunning, startJob } from "../lib/backgroundJobs";
import { useActiveJobs, useJob } from "../lib/useJob";
import { formatGeneratedLesson } from "../lib/generatedLesson";
import { briefingParaLia, lerCodigoDaPonte } from "../lib/atlasBridge";
import { AREAS, completeItem, getProfile, getProgress, masteryKey, recordEvidence } from "../lib/learner";
import { AREAS_DE_ESTUDO, areaDoCurso, type AreaId } from "../lib/areas";
import { assinarPratica, chaveDaPratica, dominioDaAula, lerPratica, type DominioDaAula } from "../lib/pratica";
import {
  courseProgress,
  deleteCourse,
  escreverAulaInsistindo,
  evolveCourse,
  generateOutline,
  loadCourses,
  nextPendingLesson,
  noTopo,
  proximoNivel,
  saveCourse,
  type Course,
  type CourseLesson,
  type CourseProfile,
} from "../lib/courseBuilder";

type Props = {
  profile: { name: string; goal: string; minutes: number; experience: string; style: string };
  language: string;
  onSaveToNotebook: (entry: { title: string; body: string; tags: string[] }) => void;
  /** Abre um exercício da aula direto no laboratório. */
  onOpenLab?: (exercise: { title: string; brief: string; language: string; code?: string }) => void;
  /** Tempo desta sessão, mostrado no cabeçalho da biblioteca. */
  sessao?: string;
  /** A área cuja biblioteca esta tela mostra. */
  area?: AreaId;
  /**
   * Abre direto numa aula (vindo da tela de hoje). `pedido` muda a cada
   * clique: pedir a mesma aula duas vezes tem que abrir duas vezes.
   */
  abrir?: { courseId: string; lessonId: string; aba?: AbaDaAula; pedido: number } | null;
};

/** Chaves dos trabalhos de segundo plano desta tela. */
const MODULO_JOB = "curso:montar";
const AULA_JOB = "curso:aula";
/** Quantas vezes insistir numa aula antes de desistir dela. */
const TENTATIVAS_POR_AULA = 3;

export function CourseStudio({ profile, language, onSaveToNotebook, onOpenLab, sessao = "00:00", area = "engenharia", abrir = null }: Props) {
  const infoDaArea = AREAS_DE_ESTUDO[area];
  /** Só os cursos desta área. */
  const carregarDaArea = () => loadCourses().filter((curso) => areaDoCurso(curso) === area);
  // Um trabalho de montagem por área: montar um módulo de UEFN não pode
  // travar o botão de criar na área de investimentos.
  const moduloJobKey = `${MODULO_JOB}:${area}`;
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [lessonId, setLessonId] = useState<string | null>(null);
  const [topic, setTopic] = useState("");
  const [erroLocal, setErroLocal] = useState<string | null>(null);
  // A biblioteca e o estudo são duas telas, não duas metades: o redesenho
  // mostra o mural de módulos e só entra no curso quando um é escolhido.
  const [naBiblioteca, setNaBiblioteca] = useState(true);
  // Em que aba a aula abre, e um contador para o mesmo pedido valer de novo.
  const [abaPedida, setAbaPedida] = useState<{ aba: AbaDaAula; pedido: number }>({ aba: "aprender", pedido: 0 });
  // Sobe quando a prática ou a conclusão mudam: os sinais da trilha são recalculados.
  const [praticaMudou, setPraticaMudou] = useState(0);
  useEffect(() => assinarPratica(() => setPraticaMudou((n) => n + 1)), []);
  // O projeto final abre no lugar da aula; a trilha mostra em que pé ele está.
  const [noProjeto, setNoProjeto] = useState(false);
  const [projetoMudou, setProjetoMudou] = useState(0);
  useEffect(() => assinarProjetos(() => setProjetoMudou((n) => n + 1)), []);
  const leitor = useRef<HTMLElement | null>(null);
  const foco = useFoco();

  // Um código do Atlas colado aqui não é assunto: é um módulo inteiro já
  // projetado. Reconhecer enquanto o aluno digita evita que ele mande o curso
  // ser criado sem saber se o código foi copiado por completo.
  const ponte = useMemo(() => lerCodigoDaPonte(topic), [topic]);

  // O estado do trabalho vem do motor global, não de useState local: é isso
  // que faz a tela reencontrar a LIA trabalhando depois de trocar de aba.
  const moduloJob = useJob(moduloJobKey);
  const trabalhos = useActiveJobs();
  const building = moduloJob?.status === "rodando";
  // A falha também precisa sobreviver à navegação: guardada só no componente,
  // ela sumia junto quando o aluno trocava de aba e voltava — a tela ficava
  // sem módulo novo e sem explicação nenhuma.
  const error = erroLocal ?? (moduloJob?.status === "erro" ? moduloJob.error ?? null : null);
  const setError = setErroLocal;
  // "idDoCurso::idDaAula": o id da aula sozinho se repete entre cursos.
  const writing = useMemo(
    () => new Set(trabalhos.filter((j) => j.key.startsWith(`${AULA_JOB}:`)).map((j) => j.key.slice(AULA_JOB.length + 1))),
    [trabalhos],
  );
  const escrevendoAula = (courseId: string, lessonId: string) => writing.has(`${courseId}::${lessonId}`);
  const aulaEmEscrita = useMemo(() => trabalhos.find((j) => j.key.startsWith(`${AULA_JOB}:`)) ?? null, [trabalhos]);

  useEffect(() => {
    const stored = carregarDaArea();
    setCourses(stored);
    if (stored[0]) setSelectedId(stored[0].id);
  }, []);

  // Pedido de fora (a tela de hoje): entra direto na aula, na aba pedida.
  useEffect(() => {
    if (!abrir) return;
    const curso = carregarDaArea().find((c) => c.id === abrir.courseId);
    if (!curso) return;
    setSelectedId(curso.id);
    setNaBiblioteca(false);
    setNoProjeto(false);
    setLessonId(abrir.lessonId);
    setAbaPedida((atual) => ({ aba: abrir.aba ?? "aprender", pedido: atual.pedido + 1 }));
    const aula = curso.units.flatMap((u) => u.lessons).find((l) => l.id === abrir.lessonId);
    if (aula && aula.status !== "pronta") writeLesson(curso.id, aula.id);
  }, [abrir?.pedido]);

  const selected = useMemo(() => courses.find((c) => c.id === selectedId) ?? null, [courses, selectedId]);
  const projetoSalvo = useMemo(() => (selectedId ? lerProjeto(selectedId) : null), [selectedId, projetoMudou]);
  const lesson = useMemo(() => {
    if (!selected) return null;
    const all = selected.units.flatMap((u) => u.lessons);
    return all.find((l) => l.id === lessonId) ?? all.find((l) => l.status === "pronta") ?? null;
  }, [selected, lessonId]);

  const studentProfile: CourseProfile = {
    goal: profile.goal || undefined,
    experience: profile.experience || undefined,
    minutesPerSession: profile.minutes || undefined,
    language,
  };

  /**
   * Cria o módulo.
   *
   * Roda como trabalho de segundo plano, FORA do React: antes isto vivia no
   * componente e, ao trocar de aba, o indicador sumia e a tela voltava fingindo
   * que nada estava acontecendo. Agora o aluno pode navegar à vontade que a
   * LIA continua escrevendo e a tela reencontra o trabalho no ponto certo.
   */
  function build(assuntoEscolhido?: string) {
    const subject = (assuntoEscolhido ?? topic).trim();
    if (!subject || isRunning(moduloJobKey)) return;
    setError(null);
    // Código do Atlas colado no mesmo campo: o assunto passa a ser o nome do
    // sistema e todo o estudo do Atlas segue junto como briefing.
    // Trilha clicada não passa pelo campo: o código do Atlas só vale para o que foi colado.
    const ponteAtiva = assuntoEscolhido ? null : ponte;
    const assunto = ponteAtiva ? ponteAtiva.nome : subject;
    const briefing = ponteAtiva ? briefingParaLia(ponteAtiva) : "";
    void startJob(
      moduloJobKey,
      ponteAtiva ? `Lendo o módulo do Atlas: ${ponteAtiva.nome}…` : "Desenhando a estrutura do curso…",
      async (_onDelta, reporter) => {
        const course = await generateOutline(assunto, studentProfile, language, reporter.onThinking, [], briefing, area);
        saveCourse(course);
        setCourses(carregarDaArea());
        setSelectedId(course.id);
        setTopic("");
        reporter.setLabel(`Escrevendo a primeira aula de ${course.title}…`);
        // já adianta a primeira aula enquanto o aluno olha a estrutura
        void writeLesson(course.id, course.units[0]?.lessons[0]?.id);
        return course.title;
      },
      { kind: "modulo" },
    ).catch((e: unknown) => setError(e instanceof Error ? e.message : "Não consegui montar o módulo agora."));
  }

  /**
   * Escreve uma aula, insistindo quando a LIA falha. Antes cada tropeço virava
   * "a refazer" e sobrava para o aluno clicar de novo — e ele não tem como
   * saber que era só insistir.
   */
  function escreverAula(courseId: string, lessonId: string, onThinking?: (t: string) => void) {
    return escreverAulaInsistindo(courseId, lessonId, studentProfile, { tentativas: TENTATIVAS_POR_AULA, onThinking });
  }

  /** Escreve uma aula específica e, ao terminar, adianta a próxima em segundo plano. */
  function writeLesson(courseId: string, lessonId?: string, prefetch = true) {
    if (!lessonId) return;
    const chave = `${AULA_JOB}:${courseId}::${lessonId}`;
    if (isRunning(chave)) return;
    void startJob(
      chave,
      "Escrevendo a aula…",
      async (_onDelta, reporter) => {
        const updated = await escreverAula(courseId, lessonId, reporter.onThinking);
        setCourses(carregarDaArea());
        if (prefetch && updated) {
          const next = nextPendingLesson(updated);
          if (next) writeLesson(courseId, next.lesson.id, false);
        }
        return lessonId;
      },
      { kind: "aula" },
    ).catch((e: unknown) => setError(e instanceof Error ? e.message : "Não consegui escrever esta aula agora."));
  }

  /**
   * Escreve tudo o que falta, uma aula por vez (pode demorar bastante).
   *
   * Também em segundo plano: são vários minutos, e ninguém vai ficar parado
   * numa aba só esperando. Aqui o progresso é contável — a barra mostra
   * aulas prontas de verdade, não tempo estimado.
   *
   * Uma aula que falha NÃO interrompe as outras. Antes era um laço com
   * `await` solto: a primeira falha derrubava o laço inteiro e as aulas
   * seguintes nem chegavam a ser tentadas — o aluno via "4 a refazer" e tinha
   * que clicar de novo, sem saber que bastava insistir. Agora cada aula tem
   * suas tentativas, o laço segue em frente, e no fim há uma última passada
   * pelas que sobraram.
   */
  function writeAll() {
    if (!selected || building) return;
    const curso = selected;
    const pending = curso.units.flatMap((u) => u.lessons).filter((l) => l.status !== "pronta");
    if (!pending.length) return;
    void startJob(
      moduloJobKey,
      "Escrevendo as aulas que faltam…",
      async (_onDelta, reporter) => {
        let prontas = 0;
        const sobraram: typeof pending = [];

        const passada = async (fila: typeof pending, rotulo: (aula: (typeof pending)[number]) => string) => {
          for (const aula of fila) {
            reporter.setLabel(rotulo(aula));
            try {
              const atualizado = await escreverAula(curso.id, aula.id, reporter.onThinking);
              // Só conta o que ficou pronto: uma aula que outro trabalho ainda
              // está escrevendo volta daqui sem estar escrita.
              const estado = atualizado?.units.flatMap((u) => u.lessons).find((l) => l.id === aula.id)?.status;
              if (estado === "pronta") prontas += 1;
            } catch {
              sobraram.push(aula);
            }
            setCourses(carregarDaArea());
            reporter.setProgress(prontas, pending.length);
          }
        };

        await passada(pending, (aula) => `Escrevendo: ${aula.title}`);

        // Última chance para as teimosas, agora com o modelo mais descansado.
        const teimosas = [...sobraram];
        sobraram.length = 0;
        await passada(teimosas, (aula) => `Tentando de novo: ${aula.title}`);

        if (sobraram.length) {
          throw new Error(
            `Escrevi ${prontas} de ${pending.length} aulas. ${sobraram.length} não saíram nem depois de insistir — a LIA deve estar congestionada. Clique de novo daqui a pouco.`,
          );
        }
        return `${prontas} aulas escritas`;
      },
      { total: pending.length },
    ).catch((e: unknown) => setError(e instanceof Error ? e.message : "Não consegui escrever as aulas agora."));
  }

  /** Monta a continuação do módulo, um degrau acima, sem repetir o que já foi visto. */
  function evoluir(curso: Course) {
    if (isRunning(moduloJobKey)) return;
    setError(null);
    void startJob(
      moduloJobKey,
      `Montando ${curso.topic} em nível ${proximoNivel(curso.level)}…`,
      async (_onDelta, reporter) => {
        const avancado = await evolveCourse(curso, studentProfile, reporter.onThinking);
        saveCourse(avancado);
        setCourses(carregarDaArea());
        setSelectedId(avancado.id);
        setLessonId(null);
        reporter.setLabel(`Escrevendo a primeira aula de ${avancado.title}…`);
        writeLesson(avancado.id, avancado.units[0]?.lessons[0]?.id);
        return avancado.title;
      },
      { kind: "modulo" },
    ).catch((e: unknown) => setError(e instanceof Error ? e.message : "Não consegui montar o próximo nível agora."));
  }

  function remove(id: string) {
    const remaining = deleteCourse(id).filter((curso) => areaDoCurso(curso) === area);
    setCourses(remaining);
    if (selectedId === id) setSelectedId(remaining[0]?.id ?? null);
  }

  /** Marca a aula como concluída: conta XP, sequência e evidência de leitura. */
  function finishLesson(title: string) {
    completeItem(masteryKey(title));
    recordEvidence(masteryKey(title), "leu");
    setPraticaMudou((n) => n + 1);
  }

  /** Abre uma aula da trilha; se ainda não foi escrita, a LIA escreve na hora. */
  function abrirAula(id: string) {
    if (!selected) return;
    const aula = selected.units.flatMap((u) => u.lessons).find((l) => l.id === id);
    setLessonId(id);
    setNoProjeto(false);
    setAbaPedida((atual) => ({ aba: "aprender", pedido: atual.pedido + 1 }));
    if (aula && aula.status !== "pronta") void writeLesson(selected.id, id);
    // A aula nova começa do começo, não do ponto em que a anterior estava rolada.
    leitor.current?.scrollIntoView?.({ block: "start" });
  }

  /** Ao abrir um módulo: a primeira aula escrita ainda não dominada — é onde o aluno parou. */
  function aulaParaRetomar(courseId: string): string | null {
    const curso = courses.find((c) => c.id === courseId);
    if (!curso) return null;
    const feitas = new Set(getProgress().completed);
    const escritas = curso.units.flatMap((u) => u.lessons).filter((l) => l.status === "pronta" && l.content);
    const parou = escritas.find(
      (l) => dominioDaAula(lerPratica(chaveDaPratica(curso.id, l.id)), l.content!, feitas.has(masteryKey(l.title))).estado !== "dominada",
    );
    return (parou ?? escritas[0])?.id ?? null;
  }

  function pedirAba(aba: AbaDaAula) {
    setAbaPedida((atual) => ({ aba, pedido: atual.pedido + 1 }));
    leitor.current?.scrollIntoView?.({ block: "start" });
  }

  /**
   * Em que pé o aluno está em cada aula escrita do módulo aberto.
   * É o que pinta os sinais da trilha e o cartão do fim da aula.
   */
  const concluidas = useMemo(() => new Set(getProgress().completed), [praticaMudou]);
  const dominios = useMemo(() => {
    const mapa = new Map<string, DominioDaAula>();
    if (!selected) return mapa;
    for (const aula of selected.units.flatMap((u) => u.lessons)) {
      if (aula.status !== "pronta" || !aula.content) continue;
      mapa.set(aula.id, dominioDaAula(lerPratica(chaveDaPratica(selected.id, aula.id)), aula.content, concluidas.has(masteryKey(aula.title))));
    }
    return mapa;
  }, [selected, concluidas, praticaMudou]);

  const todasAsAulas = useMemo(() => selected?.units.flatMap((u) => u.lessons) ?? [], [selected]);
  const posicaoDaAula = lesson ? todasAsAulas.findIndex((l) => l.id === lesson.id) : -1;
  const numeroDaAula = posicaoDaAula >= 0 ? posicaoDaAula + 1 : 0;
  const proximaAula = posicaoDaAula >= 0 ? todasAsAulas[posicaoDaAula + 1] ?? null : null;
  const dominioAtual = lesson ? dominios.get(lesson.id) ?? null : null;
  const aulaConcluida = lesson ? concluidas.has(masteryKey(lesson.title)) : false;
  const placar = selected
    ? { dominadas: todasAsAulas.filter((l) => dominios.get(l.id)?.estado === "dominada").length, total: todasAsAulas.length }
    : null;

  // Dominou: a aula conta como concluída sozinha, com a evidência mais forte.
  // O aluno não precisa lembrar de clicar em nada depois de provar que sabe.
  useEffect(() => {
    if (!lesson || dominioAtual?.estado !== "dominada") return;
    recordEvidence(masteryKey(lesson.title), "dominou");
    if (!aulaConcluida) finishLesson(lesson.title);
  }, [lesson?.id, dominioAtual?.estado]);

  function saveLesson() {
    if (!selected || !lesson?.content) return;
    onSaveToNotebook({
      title: `${selected.title} — ${lesson.title}`,
      body: formatGeneratedLesson(lesson.content),
      tags: [selected.topic, "aula", selected.language],
    });
  }

  const progress = selected ? courseProgress(selected) : null;

  // Quantas areas o diagnostico realmente mediu. O desenho traz "14 SKILLS
  // MAPPED" fixo; aqui o numero so aparece se existir avaliacao por tras.
  const competenciasMapeadas = useMemo(() => {
    const perfil = getProfile();
    if (!perfil) return 0;
    return AREAS.filter((area) => Number(perfil.areas[area.id]) > 0).length;
  }, []);

  return (
    <section className={naBiblioteca ? "" : "nova-view course-studio"}>
      {naBiblioteca ? (
        <CourseLibrary
          courses={courses}
          building={building}
          topic={topic}
          onTopic={setTopic}
          onBuild={() => build()}
          area={infoDaArea}
          onTrilha={(trilha) => build(trilha)}
          ponteNome={ponte?.nome ?? null}
          sessao={sessao}
          competencias={competenciasMapeadas}
          escrevendo={writing}
          onOpen={(id) => { setSelectedId(id); setLessonId(aulaParaRetomar(id)); setNoProjeto(false); setNaBiblioteca(false); }}
          onPraticar={(curso) => onOpenLab?.({
            title: `Praticar ${curso.title}`,
            brief: curso.summary || `Exercite o que você viu em ${curso.title}.`,
            language: curso.language,
          })}
        />
      ) : (
        <button className="nx-btn nx-back" onClick={() => setNaBiblioteca(true)}>
          <ArrowLeft size={13} /> BIBLIOTECA
        </button>
      )}

      {/* O aluno acabou de colar um código ilegível de propósito. Sem este
          reconhecimento ele não teria como saber se copiou tudo. */}
      {ponte && !building && (
        <div className="course-ponte" role="status">
          <Boxes size={17} />
          <div>
            <b>Módulo do Atlas reconhecido: {ponte.nome}</b>
            <p>
              A LIA vai escrever o curso completo sobre este sistema
              {ponte.camadas.length > 0 && <> — {ponte.camadas.length} {ponte.camadas.length > 1 ? "camadas" : "camada"}</>}
              {ponte.decisoes.length > 0 && <>, {ponte.decisoes.length} {ponte.decisoes.length > 1 ? "decisões técnicas" : "decisão técnica"}</>}
              {ponte.etapas.length > 0 && <> e {ponte.etapas.length} etapas</>} do Atlas entram nas aulas.
            </p>
          </div>
        </div>
      )}

      {/* Etapa, tempo decorrido/estimado e o raciocínio da LIA. */}
      <LiaProgress job={moduloJob} />
      {!moduloJob && <LiaProgress job={aulaEmEscrita} compact />}

      {error && <p className="course-error"><CircleAlert size={16} /> {error}</p>}

      {!naBiblioteca && selected && (
        <div className="curso-estudo">
          {/* A trilha do módulo: sempre à vista ao lado da aula. Antes a lista
              de unidades ficava EM CIMA do texto, e a aula começava mais de mil
              pixels abaixo — toda troca de aula era uma rolagem. */}
          <aside className="curso-trilha" aria-label="Aulas do módulo">
            <header className="curso-trilha-topo">
              <span className="nx-label on">{selected.level} · {selected.language}</span>
              <h2>{selected.title}</h2>
              {placar && (
                <>
                  <div className="curso-trilha-barra" role="img" aria-label={`${placar.dominadas} de ${placar.total} aulas dominadas`}>
                    <i style={{ width: `${placar.total ? Math.round((placar.dominadas / placar.total) * 100) : 0}%` }} />
                  </div>
                  <small>
                    <b>{placar.dominadas}</b> de {placar.total} dominadas
                    {progress && progress.ready < progress.total ? ` · ${progress.ready} escritas` : ""}
                    {progress?.failed ? ` · ${progress.failed} a refazer` : ""}
                  </small>
                </>
              )}
              <div className="curso-trilha-acoes">
                {progress && progress.ready < progress.total && (
                  <button onClick={() => writeAll()} disabled={building} title="A LIA escreve todas as aulas que faltam — pode levar vários minutos por aula">
                    <RefreshCw size={13} /> Escrever as {progress.total - progress.ready} restantes
                  </button>
                )}
                <button onClick={() => remove(selected.id)} disabled={building} aria-label="Excluir módulo" title="Excluir módulo">
                  <Trash2 size={13} />
                </button>
              </div>
            </header>

            {selected.units.map((unit, u) => (
              <div className="curso-unidade" key={unit.id}>
                <div className="curso-unidade-topo" title={unit.goal}>
                  <span>{`${u + 1}`.padStart(2, "0")}</span>
                  <b>{unit.title}</b>
                </div>
                {unit.lessons.map((l) => {
                  const isWriting = escrevendoAula(selected.id, l.id) || l.status === "escrevendo";
                  const dominio = dominios.get(l.id);
                  const situacao = isWriting ? "escrevendo" : l.status !== "pronta" ? (l.status === "falhou" ? "falhou" : "pendente") : dominio?.estado ?? "nova";
                  return (
                    <button
                      key={l.id}
                      className={`curso-aula s-${situacao}${l.id === lesson?.id && !noProjeto ? " ativa" : ""}`}
                      onClick={() => abrirAula(l.id)}
                      disabled={isWriting}
                      aria-current={l.id === lesson?.id && !noProjeto ? "true" : undefined}
                      title={l.status === "pronta" ? l.objective : "Clique para a LIA escrever esta aula"}
                    >
                      <SinalDaAula situacao={situacao} />
                      <span className="curso-aula-titulo">{l.title}</span>
                      <span className="curso-aula-meta">{ROTULO_DA_SITUACAO[situacao](dominio?.porcento ?? 0, l.minutes)}</span>
                    </button>
                  );
                })}
              </div>
            ))}

            {/* O projeto é o último passo da trilha, não uma nota de rodapé: abre
                na área da aula, com os critérios, a entrega e a avaliação da LIA. */}
            {temProjeto(selected) && (
              <div className="curso-unidade">
                <div className="curso-unidade-topo">
                  <span>{`${selected.units.length + 1}`.padStart(2, "0")}</span>
                  <b>Projeto final</b>
                </div>
                <button
                  className={`curso-aula curso-projeto-botao${projetoAprovado(projetoSalvo?.avaliacao) ? " s-dominada" : projetoSalvo?.avaliacao ? " s-praticando" : ""}${noProjeto ? " ativa" : ""}`}
                  onClick={() => { setNoProjeto(true); leitor.current?.scrollIntoView?.({ block: "start" }); }}
                  aria-current={noProjeto ? "true" : undefined}
                  title={selected.project.brief}
                >
                  <Hammer size={13} aria-hidden="true" />
                  <span className="curso-aula-titulo">{selected.project.title || "Projeto final"}</span>
                  <span className="curso-aula-meta">
                    {projetoAprovado(projetoSalvo?.avaliacao) ? "aprovado" : projetoSalvo?.avaliacao ? `${projetoSalvo.avaliacao.nota}/100` : "abrir"}
                  </span>
                </button>
              </div>
            )}

            {/* Terminou o módulo? Então tem para onde ir. O convite só aparece
                com tudo escrito — oferecer o nível seguinte no meio do caminho
                empurraria o aluno para longe do que ele ainda não terminou. */}
            {progress && progress.ready === progress.total && progress.total > 0 && (
              <section className="course-evoluir">
                <div>
                  <b>{placar && placar.dominadas === placar.total ? "Você dominou este módulo." : "Todas as aulas estão escritas."}</b>
                  {noTopo(selected.level) ? (
                    <p>Este é o nível mais alto de {selected.topic}. Daqui em diante, o caminho é praticar em projetos seus.</p>
                  ) : (
                    <p>A LIA pode montar a continuação em nível <strong>{proximoNivel(selected.level)}</strong>, sem repetir o que você já viu.</p>
                  )}
                </div>
                {!noTopo(selected.level) && (
                  <button onClick={() => evoluir(selected)} disabled={building}>
                    <TrendingUp size={15} /> Criar o nível {proximoNivel(selected.level)}
                  </button>
                )}
              </section>
            )}
          </aside>

          <article className="course-reader" ref={leitor}>
            {noProjeto && temProjeto(selected) ? (
              <ProjetoFinal curso={selected} placar={placar ?? { dominadas: 0, total: 0 }} onOpenLab={onOpenLab} />
            ) : lesson?.content ? (
              <>
                <div className="course-reader-head">
                  <div>
                    <span>AULA {numeroDaAula ? `${numeroDaAula} DE ${todasAsAulas.length}` : ""} · {lesson.minutes} MIN</span>
                    <h3>{lesson.title}</h3>
                    <p>{lesson.objective}</p>
                  </div>
                  <div className="course-reader-botoes">
                    <button onClick={alternarFoco} aria-pressed={foco} title={foco ? "Mostrar o painel da direita" : "Esconder o painel da direita para ler com mais espaço"}>
                      {foco ? <Minimize2 size={14} /> : <Maximize2 size={14} />} {foco ? "Sair do foco" : "Modo foco"}
                    </button>
                    <button onClick={saveLesson}><Save size={14} /> Guardar no caderno</button>
                  </div>
                </div>
                {/* Cada parte da aula com o formato que combina com ela. O
                    botão do laboratório mora dentro do exercício: antes os
                    exercícios apareciam duas vezes, no texto e numa lista
                    solta logo abaixo. */}
                <LessonReader
                  content={lesson.content}
                  lessonTitle={lesson.title}
                  language={selected.language}
                  onOpenLab={onOpenLab}
                  chavePratica={chaveDaPratica(selected.id, lesson.id)}
                  area={areaDoCurso(selected)}
                  abaInicial={abaPedida.aba}
                  pedidoDeAba={abaPedida.pedido}
                />

                {dominioAtual && (
                  <section className={`aula-fim e-${dominioAtual.estado}`} aria-label="Domínio desta aula">
                    <div className="aula-fim-topo">
                      <b>{dominioAtual.estado === "dominada" ? "Aula dominada" : "Seu domínio desta aula"}</b>
                      <span className="nx-mono">{dominioAtual.porcento}%</span>
                    </div>
                    <div className="aula-fim-barra" aria-hidden="true"><i style={{ width: `${dominioAtual.porcento}%` }} /></div>
                    {dominioAtual.estado === "dominada" ? (
                      <p>Você provou que sabe: teste e exercícios feitos. Os cartões desta aula entram na sua revisão e voltam nas datas certas.</p>
                    ) : (
                      <>
                        <p>Ler não basta para dominar. Falta:</p>
                        <ul>{dominioAtual.faltas.map((falta) => <li key={falta}>{falta}</li>)}</ul>
                      </>
                    )}
                    <div className="aula-fim-acoes">
                      {dominioAtual.estado !== "dominada" && (lesson.content.quiz?.length || lesson.content.exercises.length) ? (
                        <button className="principal" onClick={() => pedirAba("praticar")}>
                          Ir para a prática <ArrowRight size={14} />
                        </button>
                      ) : null}
                      {!aulaConcluida && dominioAtual.estado !== "dominada" && (
                        <button onClick={() => finishLesson(lesson.title)} title="Conta como lida. Dominar ainda pede a prática.">
                          <Check size={14} /> Marcar como lida
                        </button>
                      )}
                      {aulaConcluida && dominioAtual.estado !== "dominada" && <span className="aula-fim-lida"><Check size={13} /> lida</span>}
                      {proximaAula && (
                        <button className={dominioAtual.estado === "dominada" ? "principal" : undefined} onClick={() => abrirAula(proximaAula.id)}>
                          Próxima: {proximaAula.title} <ArrowRight size={14} />
                        </button>
                      )}
                    </div>
                  </section>
                )}

                {infoDaArea.fontes.length > 0 ? (
                  <section className="area-fontes">
                    <b>Fontes oficiais de {infoDaArea.curto}</b>
                    <ul>
                      {infoDaArea.fontes.map((fonte) => (
                        <li key={fonte.url}>
                          <a href={fonte.url} target="_blank" rel="noreferrer">{fonte.titulo}</a>
                          <span>{fonte.porque}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : (
                  <Resources topic={lesson.title} language={selected.language} />
                )}
                <PracticePanel subject={lesson.title} language={selected.language} area={areaDoCurso(selected)} />
              </>
            ) : lesson && (escrevendoAula(selected.id, lesson.id) || lesson.status === "escrevendo") ? (
              <p className="course-empty">
                <Loader2 size={16} className="spin" /> A LIA está escrevendo “{lesson.title}”. Modelos gratuitos
                levam de alguns segundos a poucos minutos — pode navegar, o texto fica salvo.
              </p>
            ) : lesson?.status === "falhou" ? (
              <p className="course-empty">
                <CircleAlert size={16} /> A LIA não conseguiu escrever “{lesson.title}”{lesson.error ? `: ${lesson.error}` : "."} Clique na aula ao lado para tentar de novo.
              </p>
            ) : (
              <p className="course-empty">
                <BookOpen size={16} /> Clique numa aula ao lado. Se ela ainda não estiver escrita, a LIA escreve na hora.
              </p>
            )}
          </article>
        </div>
      )}

      {!naBiblioteca && !selected && (
        <p className="course-empty">Nenhum módulo aqui ainda. Volte à biblioteca e escreva um assunto para a LIA construir o primeiro.</p>
      )}
    </section>
  );
}

type SituacaoDaAula = "pendente" | "escrevendo" | "falhou" | "nova" | "lida" | "praticando" | "dominada";

/** O texto pequeno à direita de cada aula da trilha. */
const ROTULO_DA_SITUACAO: Record<SituacaoDaAula, (porcento: number, minutos: number) => string> = {
  pendente: () => "escrever",
  escrevendo: () => "escrevendo…",
  falhou: () => "refazer",
  nova: (_p, minutos) => `${minutos} min`,
  lida: () => "lida",
  praticando: (porcento) => `${porcento}%`,
  dominada: () => "dominada",
};

const DESCRICAO_DA_SITUACAO: Record<SituacaoDaAula, string> = {
  pendente: "ainda não escrita",
  escrevendo: "sendo escrita",
  falhou: "falhou ao escrever",
  nova: "escrita, não começada",
  lida: "lida, falta praticar",
  praticando: "praticando",
  dominada: "dominada",
};

/** O sinal de cada aula na trilha: vazio, meio, cheio — o olho acha onde parou. */
function SinalDaAula({ situacao }: { situacao: SituacaoDaAula }) {
  return (
    <i className={`curso-sinal s-${situacao}`} title={DESCRICAO_DA_SITUACAO[situacao]} aria-label={DESCRICAO_DA_SITUACAO[situacao]}>
      {situacao === "dominada" && <Check size={10} strokeWidth={3} aria-hidden="true" />}
      {situacao === "escrevendo" && <Loader2 size={10} className="spin" aria-hidden="true" />}
    </i>
  );
}
