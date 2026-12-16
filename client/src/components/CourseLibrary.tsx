import React, { useMemo, useState } from "react";
import { ArrowRight, Boxes, Loader2, Plus, Sparkles } from "lucide-react";
import { courseProgress, type Course } from "../lib/courseBuilder";
import { codigoDoModulo } from "../lib/painel";
import type { AreaDeEstudo } from "../lib/areas";

/**
 * A biblioteca de módulos — a tela "1a" do redesenho.
 *
 * Traz o módulo em curso em destaque, com o mostrador de progresso e o trajeto
 * das aulas, e a grade do resto embaixo. É o que se vê antes de entrar num
 * módulo; ao abrir um, o estúdio assume a tela.
 */

export type FiltroDaBiblioteca = "todos" | "curso" | "escritos" | "arquivo";

/** Em que estado o módulo está, para a etiqueta e para o filtro. */
export function estadoDoModulo(course: Course, escrevendo: boolean): "tecendo" | "escrito" | "curso" | "planejado" {
  if (escrevendo) return "tecendo";
  const p = courseProgress(course);
  if (p.total > 0 && p.ready === p.total) return "escrito";
  return p.ready > 0 ? "curso" : "planejado";
}

const ETIQUETA: Record<ReturnType<typeof estadoDoModulo>, { texto: string; classe: string }> = {
  tecendo: { texto: "TECENDO", classe: "live" },
  escrito: { texto: "ESCRITO", classe: "neutral" },
  curso: { texto: "EM CURSO", classe: "accent" },
  planejado: { texto: "PLANEJADO", classe: "outline" },
};

/**
 * Qual módulo merece o destaque.
 *
 * O mais recente que ainda não terminou; se todos terminaram, o mais recente.
 * Destacar um curso concluído enquanto outro está pela metade mandaria o aluno
 * para o lugar errado.
 */
export function moduloEmDestaque(courses: Course[]): Course | null {
  const ativos = courses.filter((c) => !c.arquivado);
  if (!ativos.length) return null;
  const emAndamento = ativos.filter((c) => {
    const p = courseProgress(c);
    return p.total === 0 || p.ready < p.total;
  });
  return (emAndamento[0] ?? ativos[0])!;
}

/** O trajeto do destaque: uma conta por aula, a atual em movimento. */
function Trajeto({ total, prontas }: { total: number; prontas: number }) {
  // Mais de 14 contas viram poeira na tela; a barra sozinha diz o mesmo.
  if (total === 0 || total > 14) return null;
  const atual = Math.min(prontas, total - 1);
  return (
    <div className="nx-path">
      <span className="nx-label">TRAJETO</span>
      <div className="nx-path-line">
        {Array.from({ length: total }, (_, i) => (
          <React.Fragment key={i}>
            <i className={i <= prontas ? "done" : ""} />
            <b className={i === atual ? "now nx-pulse" : i < prontas ? "done" : ""} />
          </React.Fragment>
        ))}
        <i />
      </div>
    </div>
  );
}

/** O mostrador: anel de progresso e agulha de varredura. */
function Mostrador({ porcento, prontas, total }: { porcento: number; prontas: number; total: number }) {
  // 2πr com r = 78. O deslocamento é o que ainda falta.
  const volta = 490;
  return (
    <div className="nx-dial">
      <svg width="200" height="200" viewBox="0 0 200 200" role="img" aria-label={`Progresso: ${porcento}%`}>
        <defs>
          <linearGradient id="nx-dial-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#9184d9" />
            <stop offset="1" stopColor="#5d5294" />
          </linearGradient>
        </defs>
        <g stroke="rgba(255,255,255,0.12)" strokeWidth="1">
          <line x1="100" y1="6" x2="100" y2="14" />
          <line x1="100" y1="186" x2="100" y2="194" />
          <line x1="6" y1="100" x2="14" y2="100" />
          <line x1="186" y1="100" x2="194" y2="100" />
        </g>
        <circle cx="100" cy="100" r="78" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <circle cx="100" cy="100" r="68" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" strokeDasharray="2 4" />
        <circle
          cx="100" cy="100" r="78" fill="none"
          stroke="url(#nx-dial-grad)" strokeWidth="3" strokeLinecap="round"
          strokeDasharray={volta}
          strokeDashoffset={volta * (1 - porcento / 100)}
          transform="rotate(-90 100 100)"
          style={{ filter: "drop-shadow(0 0 6px #9184d9)", transition: "stroke-dashoffset 600ms ease" }}
        />
        <g className="nx-sweep">
          <line x1="100" y1="100" x2="100" y2="26" stroke="rgba(145,132,217,0.3)" strokeWidth="1" />
          <circle cx="100" cy="26" r="2" fill="#9184d9" />
        </g>
      </svg>
      <div className="nx-dial-read">
        <div className="nx-label on">PROGRESSO</div>
        <b className="nx-mono">{porcento}<span>%</span></b>
        <div className="nx-label" style={{ letterSpacing: "0.14em", marginTop: 8 }}>{prontas} · {total} AULAS</div>
      </div>
    </div>
  );
}

export function CourseLibrary({
  courses,
  building,
  topic,
  onTopic,
  onBuild,
  ponteNome,
  sessao,
  competencias,
  escrevendo,
  onOpen,
  onPraticar,
  area,
  onTrilha,
}: {
  courses: Course[];
  building: boolean;
  topic: string;
  onTopic: (valor: string) => void;
  onBuild: () => void;
  ponteNome: string | null;
  sessao: string;
  competencias: number;
  /** Aulas sendo escritas agora, como "idDoCurso::idDaAula" — vira a etiqueta "TECENDO". */
  escrevendo: Set<string>;
  /** A área desta biblioteca: nome, exemplo do campo e trilhas para começar. */
  area: AreaDeEstudo;
  /** Começa um módulo direto de uma trilha sugerida. */
  onTrilha: (topico: string) => void;
  onOpen: (courseId: string) => void;
  /** Leva o assunto do módulo direto para o laboratório. */
  onPraticar?: (curso: Course) => void;
}) {
  const [filtro, setFiltro] = useState<FiltroDaBiblioteca>("todos");
  const [compondo, setCompondo] = useState(false);

  const destaque = useMemo(() => moduloEmDestaque(courses), [courses]);
  // Por curso E aula: o id da aula ("u1-l1-…") se repete entre cursos de mesmo assunto.
  const estaEscrevendo = (curso: Course) => curso.units.some((u) => u.lessons.some((l) => escrevendo.has(`${curso.id}::${l.id}`) || l.status === "escrevendo"));

  const visiveis = useMemo(() => courses.filter((curso) => {
    // Arquivado so aparece no proprio filtro: e para isso que ele serve.
    if (filtro === "arquivo") return Boolean(curso.arquivado);
    if (curso.arquivado) return false;
    if (filtro === "todos") return true;
    const estado = estadoDoModulo(curso, estaEscrevendo(curso));
    return filtro === "escritos" ? estado === "escrito" : estado !== "escrito";
  }), [courses, filtro, escrevendo]);

  const progressoDoDestaque = destaque ? courseProgress(destaque) : null;
  const aulaAtual = destaque
    ? destaque.units.flatMap((u) => u.lessons).find((l) => l.status !== "pronta") ?? null
    : null;

  return (
    <div className="nx-page">
      <div>
        <div className="nx-page-rule">
          <span className="nx-label on">
            SESSÃO {sessao} · {competencias ? `${competencias} COMPETÊNCIAS MAPEADAS` : "DIAGNÓSTICO PENDENTE"}
          </span>
          <div />
          <span className="nx-label">↳ assunto → curso completo, aula por aula</span>
        </div>
        <div className="nx-page-head">
          <div>
            <h1 style={{ color: area.cor }}>{area.nome}</h1>
            <p className="nx-area-desc">{area.descricao}</p>
          </div>
          <div className="nx-page-tools">
            <div className="nx-seg" role="group" aria-label="Filtrar módulos">
              {([["todos", "Todos"], ["curso", "Em curso"], ["escritos", "Escritos"], ["arquivo", "Arquivo"]] as const).map(([id, texto]) => (
                <button key={id} className={filtro === id ? "on" : ""} onClick={() => setFiltro(id)}>{texto}</button>
              ))}
            </div>
            <button className="nx-btn primary" onClick={() => setCompondo((v) => !v)} aria-expanded={compondo}>
              <Plus size={12} /> NOVO MÓDULO
            </button>
          </div>
        </div>
      </div>

      {/* O campo de assunto só ocupa espaço quando é pedido. Aberto o tempo
          todo, ele empurrava o módulo em curso para fora da primeira tela. */}
      {(compondo || courses.length === 0) && (
        <div className="nx-compose">
          <input
            value={topic}
            onChange={(e) => onTopic(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") onBuild(); }}
            placeholder={area.exemplo}
            disabled={building}
            aria-label="Assunto do módulo"
            autoFocus={compondo}
          />
          <button className="nx-btn primary" onClick={onBuild} disabled={building || !topic.trim()}>
            {building ? <Loader2 className="spin" size={13} /> : ponteNome ? <Boxes size={13} /> : <Sparkles size={13} />}
            {building ? "CONSTRUINDO…" : ponteNome ? "CRIAR DESTE MÓDULO" : "CRIAR MÓDULO INTEIRO"}
          </button>
        </div>
      )}

      {/* Trilhas da área: um clique e a LIA monta o módulo. Para quem ainda
          não sabe por onde começar, um campo em branco é a pior tela. */}
      {(compondo || courses.length === 0) && area.trilhas.length > 0 && (
        <div className="nx-trilhas">
          <span className="nx-label">COMECE POR UMA TRILHA</span>
          <div>
            {area.trilhas.map((trilha) => (
              <button key={trilha} type="button" className="nx-trilha" onClick={() => onTrilha(trilha)} disabled={building}>
                <Plus size={12} /> {trilha}
              </button>
            ))}
          </div>
        </div>
      )}

      {destaque && progressoDoDestaque && (
        <div className="nx-hero">
          <div className="nx-ticks inset"><span /><span /><span /><span /></div>
          <div className="nx-hero-grid">
            <div>
              <div className="nx-hero-tags">
                <span className="nx-code">{codigoDoModulo(courses.indexOf(destaque), destaque.level, destaque.language)}</span>
                <span className="nx-label">
                  {progressoDoDestaque.ready === progressoDoDestaque.total && progressoDoDestaque.total > 0
                    ? "CONCLUÍDO"
                    : `EM CURSO · AULA ${Math.min(progressoDoDestaque.ready + 1, progressoDoDestaque.total)} DE ${progressoDoDestaque.total}`}
                </span>
                {destaque.briefing && <span className="nx-label">· NASCIDO NO ATLAS</span>}
              </div>
              <h2>{destaque.title}</h2>
              <p>{destaque.summary}</p>

              <Trajeto total={progressoDoDestaque.total} prontas={progressoDoDestaque.ready} />

              <div className="nx-hero-foot">
                <div>
                  <div className="nx-label">{aulaAtual ? "PRÓXIMA AULA" : "TUDO ESCRITO"}</div>
                  <div className="nx-hero-now">
                    {aulaAtual
                      ? <>{`${progressoDoDestaque.ready + 1}`.padStart(2, "0")} · <span>{aulaAtual.title}</span></>
                      : <span>Abra para revisar ou criar o próximo nível.</span>}
                  </div>
                </div>
                <button className="nx-btn primary" onClick={() => onOpen(destaque.id)}>
                  ABRIR AULA <ArrowRight size={13} />
                </button>
                {/* O segundo botão do desenho. Vai para o laboratório com o
                    assunto do módulo — se abrisse o mesmo módulo, seria um
                    botão repetido com outro nome. */}
                {onPraticar && (
                  <button className="nx-btn" onClick={() => onPraticar(destaque)}>Praticar</button>
                )}
              </div>
            </div>

            <Mostrador
              porcento={progressoDoDestaque.percent}
              prontas={progressoDoDestaque.ready}
              total={progressoDoDestaque.total}
            />
          </div>
        </div>
      )}

      <div>
        <div className="nx-page-rule">
          <span className="nx-label">
            BIBLIOTECA · {courses.length} {courses.length === 1 ? "MÓDULO" : "MÓDULOS"}
          </span>
          <div style={{ background: "rgba(255,255,255,0.06)" }} />
          <span className="nx-label">MAIS RECENTE PRIMEIRO ↓</span>
        </div>

        {courses.length === 0 ? (
          <div className="nx-empty">
            <Sparkles size={26} color="#9184d9" />
            <h2>Seu primeiro módulo de {area.curto} começa com uma frase.</h2>
            <p>
              Escreva o assunto no campo acima ou escolha uma trilha. A LIA projeta o curso inteiro —
              unidades, aulas e projeto final — e escreve cada aula, com teste e exercícios para você
              fazer, quando você chega nela.
            </p>
          </div>
        ) : (
          <div className="nx-grid">
            {visiveis.map((curso) => {
              const p = courseProgress(curso);
              const estado = estadoDoModulo(curso, estaEscrevendo(curso));
              const etiqueta = ETIQUETA[estado];
              return (
                <button className="nx-card" key={curso.id} onClick={() => onOpen(curso.id)}>
                  <div className="nx-card-top">
                    <span className="nx-label" style={{ letterSpacing: "0.14em" }}>
                      {codigoDoModulo(courses.indexOf(curso), curso.level, curso.language)}
                    </span>
                    <span className={`nx-tag ${etiqueta.classe}`}>{etiqueta.texto}</span>
                  </div>
                  <div className="nx-card-title">{curso.title}</div>
                  <div className="nx-card-sub">{curso.summary}</div>
                  <div className="nx-card-fill" />
                  <div className="nx-card-foot">
                    <div><i className={estado === "escrito" ? "done" : ""} style={{ width: `${p.percent}%` }} /></div>
                    {estado === "tecendo"
                      ? <span className="live">GERANDO</span>
                      : <span className={estado === "escrito" ? "dim" : ""}>{p.ready}·{p.total}</span>}
                  </div>
                </button>
              );
            })}

            <button className="nx-card new" onClick={() => setCompondo(true)}>
              <Plus size={20} />
              <span>CONSTRUIR NOVO MÓDULO</span>
              <span className="nx-label">ATLAS → LIA → CURSO</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
