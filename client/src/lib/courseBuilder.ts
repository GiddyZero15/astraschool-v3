/**
 * Motor de módulos INTEIROS.
 *
 * A LIA não escreve uma aula solta: ela projeta o curso completo e depois
 * redige cada aula por inteiro, uma a uma, salvando conforme termina. O aluno
 * já pode ler a aula 1 enquanto o resto continua sendo escrito, e uma aula que
 * falhar não derruba o curso — ela fica marcada e pode ser refeita.
 */
import { completeWithLia, streamWithLia } from "./liaRuntime";
import { getProfile, learnerContext } from "./learner";
import { mudarCerebro, registrarAula } from "./cerebro";
import type { ExercicioDaAula, GeneratedLessonPayload, PerguntaAberta, PerguntaDoQuiz } from "./generatedLesson";
import { AREAS_DE_ESTUDO, areaDoCurso, type AreaId } from "./areas";

export type LessonStatus = "pendente" | "escrevendo" | "pronta" | "falhou";

export type CourseLesson = {
  id: string;
  title: string;
  objective: string;
  minutes: number;
  status: LessonStatus;
  content?: GeneratedLessonPayload;
  error?: string;
};

export type CourseUnit = {
  id: string;
  title: string;
  goal: string;
  lessons: CourseLesson[];
};

export type CourseProject = {
  title: string;
  brief: string;
  deliverables: string[];
  acceptance: string[];
};

export type Course = {
  id: string;
  topic: string;
  title: string;
  summary: string;
  language: string;
  level: string;
  createdAt: number;
  units: CourseUnit[];
  project: CourseProject;

  /**
   * O briefing do Atlas, quando o curso nasceu de um código de módulo.
   *
   * Guardado NO CURSO de propósito: o esqueleto é desenhado uma vez, mas cada
   * aula é escrita depois, numa chamada separada. Sem isto a estrutura saía com
   * a cara do Atlas e o conteúdo de cada aula era escrito no escuro — genérico,
   * sem as camadas nem as decisões que o Atlas levantou.
   */
  briefing?: string;

  /**
   * Modulo tirado da vista principal.
   *
   * O desenho traz um filtro "Arquivo" ao lado de "Todos" e "Em curso". Sem
   * este campo aquele filtro seria um botao que nao filtra nada — e filtro
   * morto e pior que filtro nenhum, porque promete.
   */
  arquivado?: boolean;

  /** Em que área o curso mora. Curso de antes das áreas não tem: é de engenharia. */
  area?: AreaId;
};

export type CourseProfile = {
  goal?: string;
  experience?: string;
  minutesPerSession?: number;
  language?: string;
  knownTopics?: string[];
};

export const COURSES_KEY = "astraschool.courses";

/* ---------------------------------- util --------------------------------- */

export function slug(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 48);
}

// Mora em shared/ para o servidor do Atlas usar o mesmo conserto já testado.
import { repairTruncatedJson } from "@shared/jsonRepair";
export { repairTruncatedJson };

/** Extrai JSON mesmo quando o modelo embrulha em texto, crases — ou corta no meio. */
export function extractJson(raw: string): unknown {
  let text = raw.trim();
  text = text.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  const start = text.indexOf("{");
  if (start > 0) text = text.slice(start);
  const end = text.lastIndexOf("}");
  const candidate = end > 0 ? text.slice(0, end + 1) : text;

  try {
    return JSON.parse(candidate);
  } catch {
    try {
      // resposta truncada pelo limite de tokens — salva o que deu
      return JSON.parse(repairTruncatedJson(text));
    } catch {
      // O aluno recebe uma frase que dá para agir; o console recebe o que
      // realmente chegou. Sem isto, "respondeu fora do formato" era um beco
      // sem saída: não dava para saber se veio prosa, veio cortado ou veio
      // vazio, e cada causa pede uma correção diferente.
      console.warn(
        `[curso] resposta da LIA ilegível (${raw.length} chars). Começo: ${JSON.stringify(raw.slice(0, 300))} | Fim: ${JSON.stringify(raw.slice(-150))}`,
      );
      throw new Error("A LIA respondeu fora do formato esperado e não deu para montar o módulo. Tente de novo, ou escolha outro motor em Motor da LIA.");
    }
  }
}

/* -------------------------------- persistência ---------------------------- */

const textoGuardado = (v: unknown): string => (typeof v === "string" ? v : "");
const textosGuardados = (v: unknown): string[] => (Array.isArray(v) ? v.filter((i): i is string => typeof i === "string" && i.trim().length > 0) : []);
const objetosGuardados = (v: unknown): Array<Record<string, unknown>> =>
  Array.isArray(v) ? v.filter((i): i is Record<string, unknown> => Boolean(i) && typeof i === "object" && !Array.isArray(i)) : [];

function perguntaAbertaGuardada(v: unknown): PerguntaAberta | undefined {
  if (!v || typeof v !== "object") return undefined;
  const p = v as Record<string, unknown>;
  return typeof p.question === "string" && p.question.trim() && typeof p.answer === "string" && p.answer.trim()
    ? { question: p.question, answer: p.answer }
    : undefined;
}

/**
 * O conteúdo de uma aula como está GUARDADO, conferido antes de chegar às telas.
 *
 * `normalizeLesson` confere o que a LIA manda; isto confere o que volta do
 * armazenamento — aula de versão antiga, backup importado, arquivo do cofre
 * editado à mão. As telas contam com as listas existirem (`reviewCards.forEach`,
 * `exercises.length`…), e a tela de hoje lê TODAS as aulas na abertura: uma
 * única aula sem `reviewCards` derrubava o app inteiro antes de o aluno ver
 * qualquer coisa. Aqui o que falta vira lista vazia e o item torto sai sozinho.
 *
 * Pergunta do teste com índice de resposta fora da lista também sai: ninguém
 * consegue acertá-la, e duas dessas tornavam a aula impossível de dominar.
 */
export function conferirConteudo(bruto: unknown): GeneratedLessonPayload | null {
  if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return null;
  const c = bruto as Record<string, unknown>;
  const exemplo = (c.guidedExample && typeof c.guidedExample === "object" ? c.guidedExample : {}) as Record<string, unknown>;
  const predict = perguntaAbertaGuardada(exemplo.predict);

  const quiz = objetosGuardados(c.quiz).flatMap((q): PerguntaDoQuiz[] => {
    const options = Array.isArray(q.options) ? q.options.filter((o): o is string => typeof o === "string") : [];
    const answer = typeof q.answer === "number" ? Math.round(q.answer) : -1;
    if (!textoGuardado(q.question).trim() || options.length < 2 || answer < 0 || answer >= options.length) return [];
    return [{ question: textoGuardado(q.question), options, answer, explanation: textoGuardado(q.explanation) }];
  });
  const commonMistakes = objetosGuardados(c.commonMistakes)
    .filter((m) => textoGuardado(m.mistake).trim())
    .map((m) => ({ mistake: textoGuardado(m.mistake), why: textoGuardado(m.why), fix: textoGuardado(m.fix) }));
  const glossary = objetosGuardados(c.glossary)
    .filter((g) => textoGuardado(g.term).trim())
    .map((g) => ({ term: textoGuardado(g.term), meaning: textoGuardado(g.meaning) }));
  const checklist = textosGuardados(c.checklist);

  return {
    summary: textoGuardado(c.summary),
    concepts: objetosGuardados(c.concepts)
      .filter((k) => textoGuardado(k.name).trim())
      .map((k) => {
        const check = perguntaAbertaGuardada(k.check);
        return { name: textoGuardado(k.name), explanation: textoGuardado(k.explanation), ...(check ? { check } : {}) };
      }),
    guidedExample: {
      scenario: textoGuardado(exemplo.scenario),
      code: textoGuardado(exemplo.code),
      walkthrough: textoGuardado(exemplo.walkthrough),
      ...(predict ? { predict } : {}),
    },
    exercises: objetosGuardados(c.exercises)
      .filter((e) => textoGuardado(e.prompt).trim())
      .map((e) => ({
        prompt: textoGuardado(e.prompt),
        hint: textoGuardado(e.hint),
        expected: textoGuardado(e.expected),
        ...(e.kind === "codigo" || e.kind === "aberto" ? { kind: e.kind } : {}),
        ...(typeof e.starterCode === "string" && e.starterCode ? { starterCode: e.starterCode } : {}),
      })),
    ...(quiz.length ? { quiz } : {}),
    reviewCards: objetosGuardados(c.reviewCards)
      .filter((k) => typeof k.front === "string" && typeof k.back === "string")
      .map((k) => ({ front: k.front as string, back: k.back as string })),
    resources: objetosGuardados(c.resources)
      .filter((r) => typeof r.title === "string" && typeof r.url === "string")
      .map((r) => ({ title: r.title as string, url: r.url as string, reason: textoGuardado(r.reason) })),
    ...(textoGuardado(c.deepDive) ? { deepDive: textoGuardado(c.deepDive) } : {}),
    ...(textoGuardado(c.realWorld) ? { realWorld: textoGuardado(c.realWorld) } : {}),
    ...(commonMistakes.length ? { commonMistakes } : {}),
    ...(glossary.length ? { glossary } : {}),
    ...(checklist.length ? { checklist } : {}),
  };
}

const STATUS_CONHECIDOS: LessonStatus[] = ["pendente", "escrevendo", "pronta", "falhou"];

/** Um curso guardado, com tudo o que as telas contam encontrar. Sem id ou sem unidades, não é curso. */
function conferirCurso(bruto: unknown): Course | null {
  if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return null;
  const c = bruto as Record<string, unknown>;
  if (typeof c.id !== "string" || !c.id || !Array.isArray(c.units)) return null;

  const units = objetosGuardados(c.units).map((u, ui): CourseUnit => ({
    id: textoGuardado(u.id) || `u${ui + 1}`,
    title: textoGuardado(u.title) || `Unidade ${ui + 1}`,
    goal: textoGuardado(u.goal),
    lessons: objetosGuardados(u.lessons).flatMap((l, li): CourseLesson[] => {
      // Aula sem id não tem onde guardar prática nem cartão: não dá para estudar.
      if (typeof l.id !== "string" || !l.id) return [];
      const content = conferirConteudo(l.content);
      const lido = STATUS_CONHECIDOS.includes(l.status as LessonStatus) ? (l.status as LessonStatus) : "pendente";
      // "Pronta" sem conteúdo legível não está pronta: volta para a fila e a LIA escreve de novo.
      const status = lido === "pronta" && !content ? "pendente" : lido;
      return [{
        id: l.id,
        title: textoGuardado(l.title) || `Aula ${li + 1}`,
        objective: textoGuardado(l.objective),
        minutes: typeof l.minutes === "number" && l.minutes > 0 ? l.minutes : 20,
        status,
        // Conteúdo legível nunca é jogado fora, esteja a aula no estado que estiver.
        ...(content ? { content } : {}),
        ...(typeof l.error === "string" && status === "falhou" ? { error: l.error } : {}),
      }];
    }),
  }));

  const projeto = (c.project && typeof c.project === "object" ? c.project : {}) as Record<string, unknown>;
  return {
    // O que este arquivo não conhece viaja junto: um campo novo de outra versão não some ao salvar.
    ...(c as unknown as Course),
    id: c.id,
    topic: textoGuardado(c.topic),
    title: textoGuardado(c.title) || textoGuardado(c.topic) || "Módulo sem título",
    summary: textoGuardado(c.summary),
    language: textoGuardado(c.language) || "Python",
    level: textoGuardado(c.level) || "iniciante",
    createdAt: typeof c.createdAt === "number" ? c.createdAt : 0,
    units,
    project: {
      title: textoGuardado(projeto.title),
      brief: textoGuardado(projeto.brief),
      deliverables: textosGuardados(projeto.deliverables),
      acceptance: textosGuardados(projeto.acceptance),
    },
  };
}

export function parseCourses(raw: string | null): Course[] {
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((c) => {
      const curso = conferirCurso(c);
      return curso ? [curso] : [];
    });
  } catch {
    return [];
  }
}

/**
 * Aulas sendo escritas AGORA, nesta página.
 *
 * O "escrevendo" vai para o armazenamento no início da escrita. Se a página
 * fecha ou recarrega no meio, ele fica gravado para sempre: a aula aparecia
 * "escrevendo…" com o botão desligado, `ensureLesson` se recusava a tocar
 * nela e "Escrever as restantes" a contava como feita — não havia saída.
 * Quem está escrevendo de verdade está aqui, e isto morre junto com a página.
 */
const aulasEmEscrita = new Set<string>();
const chaveDaAula = (courseId: string, lessonId: string) => `${courseId}::${lessonId}`;

/** Devolve para "pendente" o "escrevendo" que ninguém desta página está escrevendo. */
function recuperarInterrompidas(courses: Course[]): Course[] {
  for (const course of courses) {
    for (const unit of course.units) {
      for (const lesson of Array.isArray(unit?.lessons) ? unit.lessons : []) {
        if (lesson?.status === "escrevendo" && !aulasEmEscrita.has(chaveDaAula(course.id, lesson.id))) lesson.status = "pendente";
      }
    }
  }
  return courses;
}

export function loadCourses(): Course[] {
  if (typeof window === "undefined") return [];
  return recuperarInterrompidas(parseCourses(window.localStorage.getItem(COURSES_KEY)));
}

export function saveCourse(course: Course): Course[] {
  const all = loadCourses();
  const index = all.findIndex((c) => c.id === course.id);
  if (index >= 0) all[index] = course;
  else all.unshift(course);
  if (typeof window !== "undefined") window.localStorage.setItem(COURSES_KEY, JSON.stringify(all));
  return all;
}

/** Arquiva ou desarquiva, guardando na mesma lista. */
export function toggleArquivado(id: string): Course[] {
  const all = loadCourses().map((c) => (c.id === id ? { ...c, arquivado: !c.arquivado } : c));
  if (typeof window !== "undefined") window.localStorage.setItem(COURSES_KEY, JSON.stringify(all));
  return all;
}

/**
 * Grava a mudança de UMA aula sobre a versão mais nova do curso.
 *
 * Antes cada escrita segurava a cópia do curso lida no começo e, no fim,
 * gravava o curso inteiro por cima. Duas aulas escritas ao mesmo tempo (o
 * aluno clica numa enquanto outra é adiantada em segundo plano) se apagavam:
 * a que terminava por último devolvia a outra ao estado antigo e jogava fora
 * o conteúdo dela. Relendo antes de gravar, cada escrita só toca a sua aula.
 */
function salvarAula(courseId: string, lessonId: string, mudanca: Partial<CourseLesson>): Course | null {
  const curso = loadCourses().find((c) => c.id === courseId);
  const aula = curso?.units.flatMap((u) => u.lessons).find((l) => l.id === lessonId);
  if (!curso || !aula) return null;
  Object.assign(aula, mudanca);
  if (aula.error === undefined) delete aula.error;
  saveCourse(curso);
  return curso;
}

export function deleteCourse(id: string): Course[] {
  const all = loadCourses().filter((c) => c.id !== id);
  if (typeof window !== "undefined") window.localStorage.setItem(COURSES_KEY, JSON.stringify(all));
  return all;
}

/* --------------------------------- progresso ------------------------------ */

export function courseProgress(course: Course) {
  const lessons = course.units.flatMap((u) => u.lessons);
  const ready = lessons.filter((l) => l.status === "pronta").length;
  const failed = lessons.filter((l) => l.status === "falhou").length;
  return {
    total: lessons.length,
    ready,
    failed,
    percent: lessons.length ? Math.round((ready / lessons.length) * 100) : 0,
    complete: lessons.length > 0 && ready === lessons.length,
  };
}

/* ---------------------------------- esquemas ------------------------------ */

const outlineSchema = {
  name: "curso",
  strict: true,
  schema: {
    type: "object",
    properties: {
      title: { type: "string" },
      summary: { type: "string" },
      level: { type: "string" },
      units: {
        type: "array",
        items: {
          type: "object",
          properties: {
            title: { type: "string" },
            goal: { type: "string" },
            lessons: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  objective: { type: "string" },
                  minutes: { type: "integer" },
                },
                required: ["title", "objective", "minutes"],
                additionalProperties: false,
              },
            },
          },
          required: ["title", "goal", "lessons"],
          additionalProperties: false,
        },
      },
      project: {
        type: "object",
        properties: {
          title: { type: "string" },
          brief: { type: "string" },
          deliverables: { type: "array", items: { type: "string" } },
          acceptance: { type: "array", items: { type: "string" } },
        },
        required: ["title", "brief", "deliverables", "acceptance"],
        additionalProperties: false,
      },
    },
    required: ["title", "summary", "level", "units", "project"],
    additionalProperties: false,
  },
} as const;

const perguntaAbertaSchema = {
  type: "object",
  properties: { question: { type: "string" }, answer: { type: "string" } },
  required: ["question", "answer"],
  additionalProperties: false,
} as const;

const lessonSchema = {
  name: "aula",
  strict: true,
  schema: {
    type: "object",
    properties: {
      summary: { type: "string" },
      concepts: {
        type: "array",
        items: {
          type: "object",
          properties: { name: { type: "string" }, explanation: { type: "string" }, check: perguntaAbertaSchema },
          required: ["name", "explanation", "check"],
          additionalProperties: false,
        },
      },
      guidedExample: {
        type: "object",
        properties: { scenario: { type: "string" }, code: { type: "string" }, predict: perguntaAbertaSchema, walkthrough: { type: "string" } },
        required: ["scenario", "code", "predict", "walkthrough"],
        additionalProperties: false,
      },
      exercises: {
        type: "array",
        items: {
          type: "object",
          properties: {
            kind: { type: "string", enum: ["codigo", "aberto"] },
            prompt: { type: "string" },
            starterCode: { type: "string" },
            hint: { type: "string" },
            expected: { type: "string" },
          },
          required: ["kind", "prompt", "starterCode", "hint", "expected"],
          additionalProperties: false,
        },
      },
      quiz: {
        type: "array",
        items: {
          type: "object",
          properties: {
            question: { type: "string" },
            options: { type: "array", items: { type: "string" } },
            answer: { type: "integer" },
            explanation: { type: "string" },
          },
          required: ["question", "options", "answer", "explanation"],
          additionalProperties: false,
        },
      },
      reviewCards: {
        type: "array",
        items: {
          type: "object",
          properties: { front: { type: "string" }, back: { type: "string" } },
          required: ["front", "back"],
          additionalProperties: false,
        },
      },
      resources: {
        type: "array",
        items: {
          type: "object",
          properties: { title: { type: "string" }, url: { type: "string" }, reason: { type: "string" } },
          required: ["title", "url", "reason"],
          additionalProperties: false,
        },
      },
      deepDive: { type: "string" },
      commonMistakes: {
        type: "array",
        items: {
          type: "object",
          properties: { mistake: { type: "string" }, why: { type: "string" }, fix: { type: "string" } },
          required: ["mistake", "why", "fix"],
          additionalProperties: false,
        },
      },
      realWorld: { type: "string" },
      glossary: {
        type: "array",
        items: {
          type: "object",
          properties: { term: { type: "string" }, meaning: { type: "string" } },
          required: ["term", "meaning"],
          additionalProperties: false,
        },
      },
      checklist: { type: "array", items: { type: "string" } },
    },
    required: [
      "summary", "concepts", "guidedExample", "exercises", "quiz", "reviewCards", "resources",
      "deepDive", "commonMistakes", "realWorld", "glossary", "checklist",
    ],
    additionalProperties: false,
  },
} as const;

/* --------------------------------- validação ------------------------------ */

/**
 * Compara nome de campo ignorando acento, maiúscula e separador.
 *
 * Some `_`, `-` e espaço de propósito: assim `projeto_final`, `projetoFinal`,
 * `Projeto Final` e `projeto-final` viram a mesma chave. Sem isso, cada
 * variação de escrita exigiria uma entrada nova na lista de sinônimos.
 */
const semAcento = (texto: string) =>
  texto.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[\s_-]/g, "").toLowerCase();

/**
 * Pega o primeiro campo presente entre os nomes aceitos.
 *
 * O modelo NÃO respeita o schema de forma confiável. Medido com o pedido real
 * "java para iniciantes": ele devolveu JSON perfeitamente válido, mas assim —
 * `{"modulo":{"titulo":...,"unidades":[{"aulas":[...]}]}}`. Nomes em
 * português, embrulhado num envelope. O código procurava `units`/`lessons`,
 * não achava nada e desistia com "respondeu fora do formato esperado".
 *
 * A resposta estava boa. Quem estava rígido era o leitor.
 */
function pegar(fonte: Record<string, unknown>, ...nomes: string[]): unknown {
  for (const nome of nomes) {
    const alvo = semAcento(nome);
    for (const [chave, valor] of Object.entries(fonte)) {
      if (semAcento(chave) === alvo && valor !== null && valor !== undefined) return valor;
    }
  }
  return undefined;
}

const textoDe = (fonte: Record<string, unknown>, ...nomes: string[]): string => {
  const valor = pegar(fonte, ...nomes);
  return typeof valor === "string" ? valor.trim() : "";
};

const listaDe = (fonte: Record<string, unknown>, ...nomes: string[]): unknown[] => {
  const valor = pegar(fonte, ...nomes);
  return Array.isArray(valor) ? valor : [];
};

const NOMES_UNIDADES = ["units", "unidades", "modulos", "capitulos", "sections", "secoes", "etapas"];
const NOMES_AULAS = ["lessons", "aulas", "licoes", "topicos", "topics", "conteudos"];

/**
 * Desembrulha envelopes como `{"modulo":{...}}` ou `{"curso":{...}}`.
 *
 * Se o objeto de fora não tem as unidades mas contém um único objeto dentro,
 * o curso está lá dentro. Descer é melhor que recusar.
 */
function desembrulhar(raw: Record<string, unknown>, profundidade = 0): Record<string, unknown> {
  if (profundidade > 3) return raw;
  if (listaDe(raw, ...NOMES_UNIDADES).length) return raw;
  const internos = Object.values(raw).filter(
    (v): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v),
  );
  if (internos.length === 1) return desembrulhar(internos[0]!, profundidade + 1);
  return raw;
}

export function normalizeOutline(value: unknown, topic: string, language: string): Course | null {
  if (!value || typeof value !== "object") return null;
  const raw = desembrulhar(value as Record<string, unknown>);
  const units = listaDe(raw, ...NOMES_UNIDADES);
  if (!units.length) return null;

  const builtUnits: CourseUnit[] = [];
  units.forEach((u, ui) => {
    if (!u || typeof u !== "object") return;
    const unit = u as Record<string, unknown>;
    const lessons = listaDe(unit, ...NOMES_AULAS);
    const builtLessons: CourseLesson[] = [];
    lessons.forEach((l, li) => {
      if (!l || typeof l !== "object") return;
      const lesson = l as Record<string, unknown>;
      const title = textoDe(lesson, "title", "titulo", "nome", "name", "tema");
      if (!title) return;
      const minutos = pegar(lesson, "minutes", "minutos", "duracao", "tempo");
      builtLessons.push({
        id: `u${ui + 1}-l${li + 1}-${slug(title)}`,
        title,
        objective: textoDe(lesson, "objective", "objetivo", "meta", "goal", "descricao", "description"),
        minutes: typeof minutos === "number" && minutos > 0 ? Math.round(minutos) : 20,
        status: "pendente",
      });
    });
    const unitTitle = textoDe(unit, "title", "titulo", "nome", "name", "tema");
    if (!unitTitle || !builtLessons.length) return;
    builtUnits.push({
      id: `u${ui + 1}-${slug(unitTitle)}`,
      title: unitTitle,
      goal: textoDe(unit, "goal", "meta", "objetivo", "objective", "descricao", "description"),
      lessons: builtLessons,
    });
  });

  if (!builtUnits.length) return null;

  const projetoBruto = pegar(raw, "project", "projeto", "projetoFinal", "finalProject", "desafioFinal");
  const project = (projetoBruto && typeof projetoBruto === "object" ? projetoBruto : {}) as Record<string, unknown>;
  const textos = (...nomes: string[]) => listaDe(project, ...nomes).filter((d): d is string => typeof d === "string");

  return {
    id: `${Date.now().toString(36)}-${slug(topic)}`,
    topic,
    title: textoDe(raw, "title", "titulo", "nome", "name") || topic,
    summary: textoDe(raw, "summary", "resumo", "descricao", "description", "sinopse"),
    language,
    level: textoDe(raw, "level", "nivel", "dificuldade") || "iniciante",
    createdAt: Date.now(),
    units: builtUnits,
    project: {
      title: textoDe(project, "title", "titulo", "nome", "name") || "Projeto final",
      brief: textoDe(project, "brief", "descricao", "description", "resumo", "summary", "objetivo"),
      deliverables: textos("deliverables", "entregaveis", "entregas", "artefatos"),
      acceptance: textos("acceptance", "criterios", "criteriosDeAceitacao", "aceitacao", "requisitos"),
    },
  };
}

/**
 * Um exercício como a LIA mandou, já no formato da tela.
 *
 * O tipo só é aceito se for um dos dois conhecidos; o código inicial só vale
 * para exercício de código. Exercício sem enunciado é descartado — um cartão
 * vazio pedindo resposta é pior que um exercício a menos.
 */
function lerExercicio(e: Record<string, unknown>): ExercicioDaAula | null {
  const prompt = textoDe(e, "prompt", "enunciado", "pergunta");
  if (!prompt) return null;
  const tipo = textoDe(e, "kind", "tipo").toLowerCase();
  const kind = tipo === "codigo" || tipo === "código" || tipo === "code" ? "codigo" : tipo === "aberto" || tipo === "open" ? "aberto" : undefined;
  const starterCode = textoDe(e, "starterCode", "codigoInicial", "esqueleto");
  return {
    prompt,
    hint: textoDe(e, "hint", "dica"),
    expected: textoDe(e, "expected", "criterio", "esperado"),
    ...(kind ? { kind } : {}),
    ...(starterCode && kind !== "aberto" ? { starterCode } : {}),
  };
}

/**
 * Uma pergunta de múltipla escolha, conferida antes de ir para a tela.
 *
 * O índice da certa vem do modelo e já chegou fora da lista: pergunta assim
 * marcaria errado quem acertou. Melhor descartar a pergunta.
 */
export function lerPergunta(q: Record<string, unknown>): PerguntaDoQuiz | null {
  const question = textoDe(q, "question", "pergunta", "enunciado");
  const bruto = pegar(q, "options", "alternativas", "opcoes");
  const options = Array.isArray(bruto) ? bruto.filter((o): o is string => typeof o === "string" && o.trim().length > 0).map((o) => o.trim()) : [];
  const indice = pegar(q, "answer", "correta", "resposta");
  const answer = typeof indice === "number" ? Math.round(indice) : typeof indice === "string" && /^\d+$/.test(indice.trim()) ? Number(indice) : -1;
  if (!question || options.length < 2 || answer < 0 || answer >= options.length) return null;
  return { question, options, answer, explanation: textoDe(q, "explanation", "explicacao", "porque") };
}

/**
 * A pergunta de "pare e responda" ou de previsão.
 *
 * Só vale inteira: pergunta sem resposta deixaria o aluno sem como se
 * conferir, e resposta sem pergunta não é nada. Faltou uma, some as duas.
 */
export function lerPerguntaAberta(valor: unknown): PerguntaAberta | undefined {
  if (!valor || typeof valor !== "object") return undefined;
  const p = valor as Record<string, unknown>;
  const question = textoDe(p, "question", "pergunta");
  const answer = textoDe(p, "answer", "resposta");
  return question && answer ? { question, answer } : undefined;
}

export function normalizeLesson(value: unknown): GeneratedLessonPayload | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const guided = (raw.guidedExample ?? {}) as Record<string, unknown>;
  const list = <T>(v: unknown, map: (item: Record<string, unknown>) => T | null): T[] =>
    Array.isArray(v) ? v.flatMap((i) => (i && typeof i === "object" ? [map(i as Record<string, unknown>)] : [])).filter((x): x is T => x !== null) : [];

  const concepts = list(raw.concepts, (c) => {
    if (typeof c.name !== "string" || typeof c.explanation !== "string") return null;
    const check = lerPerguntaAberta(pegar(c, "check", "checagem", "pareEResponda"));
    return { name: c.name, explanation: c.explanation, ...(check ? { check } : {}) };
  });
  if (!concepts.length) return null;
  const predict = lerPerguntaAberta(pegar(guided, "predict", "previsao", "preveja"));

  return {
    summary: typeof raw.summary === "string" ? raw.summary : "",
    concepts,
    guidedExample: {
      scenario: typeof guided.scenario === "string" ? guided.scenario : "",
      code: typeof guided.code === "string" ? guided.code : "",
      walkthrough: typeof guided.walkthrough === "string" ? guided.walkthrough : "",
      ...(predict ? { predict } : {}),
    },
    exercises: list(raw.exercises, lerExercicio),
    quiz: (() => {
      const perguntas = list(pegar(raw, "quiz", "questionario", "perguntas", "teste"), lerPergunta);
      return perguntas.length ? perguntas : undefined;
    })(),
    reviewCards: list(raw.reviewCards, (c) =>
      typeof c.front === "string" && typeof c.back === "string" ? { front: c.front, back: c.back } : null,
    ),
    resources: list(raw.resources, (r) =>
      typeof r.title === "string" && typeof r.url === "string" ? { title: r.title, url: r.url, reason: typeof r.reason === "string" ? r.reason : "" } : null,
    ),

    // As partes novas aceitam sinônimos e ficam ausentes quando o modelo não
    // as escreve — a aba some, em vez de aparecer vazia fingindo conteúdo.
    deepDive: textoDe(raw, "deepDive", "aprofundamento", "porDentro", "detalhes") || undefined,
    realWorld: textoDe(raw, "realWorld", "mundoReal", "naPratica", "aplicacao") || undefined,
    commonMistakes:
      list(pegar(raw, "commonMistakes", "errosComuns", "armadilhas"), (m) => {
        const erro = textoDe(m, "mistake", "erro", "problema");
        return erro
          ? { mistake: erro, why: textoDe(m, "why", "porque", "motivo", "causa"), fix: textoDe(m, "fix", "correcao", "solucao", "conserto") }
          : null;
      }), 
    glossary:
      list(pegar(raw, "glossary", "glossario", "termos"), (g) => {
        const termo = textoDe(g, "term", "termo", "nome");
        return termo ? { term: termo, meaning: textoDe(g, "meaning", "significado", "definicao", "descricao") } : null;
      }) || undefined,
    checklist: (() => {
      const itens = listaDe(raw, "checklist", "verificacao", "competencias", "objetivos")
        .filter((i): i is string => typeof i === "string" && i.trim().length > 0);
      return itens.length ? itens : undefined;
    })(),
  };
}

/* --------------------------------- geração -------------------------------- */

function profileLine(profile: CourseProfile, opcoes: { area?: AreaId; assunto?: string } = {}): string {
  // O diagnóstico, quando existe, é a fonte mais rica: lacunas, o que já é
  // dominado, objetivo e ritmo. Sem ele, usamos o que veio por parâmetro. Nos
  // dois casos vai junto a memória do Cérebro, filtrada para a área e o assunto.
  const contexto = learnerContext(opcoes);
  if (getProfile()) return contexto;

  const bits = [
    profile.goal ? `objetivo: ${profile.goal}` : "",
    profile.experience ? `experiência: ${profile.experience}` : "",
    profile.minutesPerSession ? `sessões de ~${profile.minutesPerSession} min` : "",
    profile.knownTopics?.length ? `já domina: ${profile.knownTopics.join(", ")}` : "",
  ].filter(Boolean);
  const base = bits.length ? bits.join("; ") : "sem informações adicionais";
  return contexto ? `${base}\n\n${contexto}` : base;
}

/** Quem a LIA é ao projetar o curso, na área dele. */
function sistemaDoCurso(area: AreaId): string {
  return `${AREAS_DE_ESTUDO[area].persona} Agora você é a projetista de currículo: desenha cursos completos, progressivos e sem enrolação. Responda SOMENTE com o JSON pedido.`;
}

/** As regras da área, como lista para o prompt. */
function regrasDaArea(area: AreaId): string {
  return AREAS_DE_ESTUDO[area].regras.map((regra) => `- ${regra}`).join("\n");
}

/**
 * O formato, escrito por extenso no pedido.
 *
 * Nem todo modelo respeita o `json_schema` — medido: um deles devolveu
 * `{"modulo":{"titulo":...,"unidades":[...]}}`, em português e embrulhado.
 * O leitor agora aceita isso, mas pedir certo custa uma linha e evita a
 * tradução. As duas defesas juntas: pede-se claro E lê-se com tolerância.
 */
const OUTLINE_SHAPE = `Formato exato da resposta, sem nada em volta e com estes nomes de campo em inglês:
{"title":"","summary":"","level":"","units":[{"title":"","goal":"","lessons":[{"title":"","objective":"","minutes":20}]}],"project":{"title":"","brief":"","deliverables":[],"acceptance":[]}}
Não embrulhe em outra chave (nada de {"modulo":...}) e não traduza os nomes dos campos. O TEXTO é em português; os NOMES DOS CAMPOS, em inglês.
O "title" de fora nomeia o CURSO pelo assunto estudado — nunca repita ali o nome do projeto final, que já tem o campo dele.`;

/**
 * Quando o próprio assunto nomeia uma linguagem, ela manda.
 *
 * Antes o curso usava sempre a linguagem do PERFIL do aluno: quem pedia "JAVA"
 * recebia um curso de Java com o rótulo "exemplos em Python", e a prática, o
 * laboratório e os recursos vinham todos em Python. Pedir uma coisa e receber
 * outra é pior do que não ter o recurso.
 */
export function languageForTopic(topic: string, profileLanguage: string): string {
  const texto = topic.toLocaleLowerCase("pt-BR");
  const conhecidas: Array<[RegExp, string]> = [
    // Sem \b no fim: "#" e "+" não são caracteres de palavra, então um \b
    // depois deles nunca casa e "curso de C#" caía na linguagem do perfil.
    [/\bc\+\+|\bcpp\b/, "C++"],
    [/\bc#|\bcsharp\b|\bc sharp\b/, "C#"],
    [/\btypescript\b|\bts\b/, "TypeScript"],
    [/\bjavascript\b|\bjs\b/, "JavaScript"],
    [/\bjava\b/, "Java"],
    [/\bpython\b/, "Python"],
    [/\bgolang\b|\bgo\b/, "Go"],
    [/\brust\b/, "Rust"],
    [/\bkotlin\b/, "Kotlin"],
    [/\bswift\b/, "Swift"],
    [/\bruby\b/, "Ruby"],
    [/\bphp\b/, "PHP"],
    [/\bsql\b/, "SQL"],
  ];
  for (const [padrao, nome] of conhecidas) if (padrao.test(texto)) return nome;
  return profileLanguage;
}

export async function generateOutline(
  topic: string,
  profile: CourseProfile,
  language: string,
  onThinking?: (chunk: string) => void,
  /**
   * Aulas que o aluno já teve e que a continuação NÃO deve repetir.
   *
   * Vai numa linha própria do prompt de propósito: `profileLine` devolve o
   * diagnóstico quando ele existe e descarta `knownTopics`, então confiar nele
   * faria a lista sumir justamente para quem já se avaliou.
   */
  jaVisto: string[] = [],
  /**
   * Briefing vindo do Atlas, quando o aluno colou um código de módulo.
   *
   * Entra como bloco separado de propósito: `topic` também vira título e
   * endereço do curso, então despejar o briefing inteiro ali daria a um curso
   * sério um nome de parágrafo.
   */
  briefing = "",
  /** A área onde o curso vai morar — muda quem ensina, a linguagem e as regras. */
  area: AreaId = "engenharia",
  /**
   * `linguagemFixa`: a linguagem já é conhecida (o código do próprio aluno) e
   * não deve ser adivinhada pelo texto — um projeto em Verse cujo resumo cita
   * TypeScript nas ferramentas virava curso de TypeScript.
   */
  opcoes: { linguagemFixa?: boolean } = {},
): Promise<Course> {
  // O assunto tem prioridade sobre a linguagem da área ou do perfil. O briefing
  // participa da detecção porque a linguagem costuma estar nas camadas.
  const idioma = opcoes.linguagemFixa ? language : languageForTopic(`${topic} ${briefing}`, AREAS_DE_ESTUDO[area].linguagem ?? language);
  const prompt = `Projete um MÓDULO COMPLETO de estudo sobre: ${topic}.
Perfil do aluno: ${profileLine(profile, { area, assunto: topic })}.${briefing ? `

${briefing}` : ""}
Linguagem de programação para todos os exemplos: ${idioma}.${jaVisto.length ? `

O aluno JÁ CONCLUIU as aulas abaixo. Não repita nenhuma delas: continue de onde
elas pararam, aprofundando e cobrindo o que ficou de fora.
${jaVisto.map((titulo) => `- ${titulo}`).join("\n")}` : ""}

Regras:
- ${briefing ? "Entre 5 e 7 unidades, cada uma com 3 a 5 aulas: o projeto acima tem camadas e decisões demais para caber em menos" : "Entre 4 e 6 unidades, cada uma com 3 a 4 aulas"} — o curso inteiro, do começo ao fim.
- Ordene da base até a aplicação avançada; nada de repetir o que o aluno já domina.
- Cada aula precisa de um objetivo verificável (o que o aluno saberá fazer depois).
- Termine com um projeto final que exija juntar o que foi aprendido.
${regrasDaArea(area)}

IMPORTANTE — este é só o ESQUELETO do curso, não o conteúdo:
- "summary": no máximo 2 frases.
- "title" de unidade e aula: no máximo 8 palavras.
- "objective": UMA frase curta, no máximo 15 palavras.
- "brief" do projeto: no máximo 2 frases; 3 a 4 itens em cada lista.
Nada de explicar conceitos aqui — o conteúdo de cada aula vem depois.
Escreva tudo em português do Brasil.

${OUTLINE_SHAPE}`;

  // Em fluxo, para o aluno ver o raciocínio da LIA enquanto ela projeta o
  // curso. Se o modelo não entregar nada em fluxo, `streamWithLia` refaz o
  // pedido sem streaming sozinho — o resultado é o mesmo, só sem o pensamento.
  const response = await streamWithLia({
    task: "plan",
    messages: [
      { role: "system", content: sistemaDoCurso(area) },
      { role: "user", content: prompt },
    ],
    onDelta: () => undefined,
    onThinking,
    maxTokens: 8000,
    responseFormat: { type: "json_schema", json_schema: outlineSchema },
  });

  // Guarda a linguagem que o curso realmente usa — é ela que a tela mostra e
  // que a prática, o laboratório e os recursos vão seguir.
  const course = normalizeOutline(extractJson(response.text), topic, idioma);
  if (!course) throw new Error("A LIA não conseguiu desenhar o curso agora. Tente novamente.");
  // Viaja junto com o curso para chegar em cada aula depois.
  return { ...course, area, ...(briefing ? { briefing } : {}) };
}

/** Quem a LIA é ao escrever a aula, na área do curso. */
function sistemaDaAula(area: AreaId): string {
  return `${AREAS_DE_ESTUDO[area].persona} Escreve aulas profundas, corretas e práticas, sempre explicando o porquê. Responda SOMENTE com o JSON pedido.`;
}

/**
 * Onde a aula fica no curso: o que veio antes e o que vem depois.
 *
 * Sem isto cada aula era escrita como se fosse a única: reexplicava variável
 * na aula de funções e adiantava o assunto da seguinte. Com a vizinhança, a
 * LIA se apoia no que já foi dado e faz a ponte.
 */
export function vizinhancaDaAula(course: Course, lessonId: string): { anteriores: string[]; proxima: string | null } {
  const aulas = course.units.flatMap((u) => u.lessons);
  const posicao = aulas.findIndex((l) => l.id === lessonId);
  if (posicao < 0) return { anteriores: [], proxima: null };
  return {
    // As seis mais próximas bastam: a lista inteira de um curso longo só gasta o pedido.
    anteriores: aulas.slice(Math.max(0, posicao - 6), posicao).map((l) => l.title),
    proxima: aulas[posicao + 1]?.title ?? null,
  };
}

export async function generateLessonContent(
  course: Course,
  unit: CourseUnit,
  lesson: CourseLesson,
  profile: CourseProfile,
  onThinking?: (chunk: string) => void,
): Promise<GeneratedLessonPayload> {
  const area = areaDoCurso(course);
  const { anteriores, proxima } = vizinhancaDaAula(course, lesson.id);
  const prompt = `Escreva a aula COMPLETA abaixo, parte do curso "${course.title}".
Unidade: ${unit.title} — meta: ${unit.goal}
Aula: ${lesson.title}
Objetivo da aula: ${lesson.objective}
Duração alvo: ${lesson.minutes} minutos
Linguagem dos exemplos: ${course.language}
Perfil do aluno: ${profileLine(profile, { area, assunto: lesson.title })}
${anteriores.length ? `Aulas que o aluno já fez neste curso, em ordem: ${anteriores.join(" · ")}.
Apoie-se nelas sem reexplicar e diga, onde couber, "como você viu em…".` : "Esta é a primeira aula do curso: não presuma nada além do perfil."}${proxima ? `
A próxima aula é "${proxima}": não adiante o conteúdo dela.` : ""}${course.briefing ? `

===== O SISTEMA QUE ESTE CURSO CONSTRÓI (projetado no Atlas) =====
${course.briefing}
===== fim do projeto =====

Esta aula é uma peça DESTE sistema, não uma aula solta do assunto:
- Amarre cada conceito à camada ou à decisão do projeto acima em que ele é usado.
- O exemplo guiado tem que ser código DESTE sistema, com os nomes reais dele —
  nada de "foo", "bar" ou exemplo de calculadora genérico.
- Os exercícios constroem um pedaço real do sistema, que se encaixa no próximo.
- Onde o projeto acima aponta um risco ou um trade-off que toca esta aula,
  explique o risco e mostre como o código lida com ele.` : ""}

Exigências — esta é uma aula longa, de profundidade, não um resumo:
- 5 a 7 conceitos, na ordem em que um depende do outro. Cada explicação com
  2 ou 3 parágrafos, NESTA ordem: (1) uma situação concreta em que o conceito faz
  falta — o aluno sente o problema antes de receber o nome; (2) o que é e POR
  QUE existe, com um trecho curto de exemplo; (3) o que acontece se for usado
  errado. Abrir com definição seca não ensina.
- Em cada conceito, "check": a pergunta de "pare e responda", que o aluno
  responde DE CABEÇA antes de seguir, e a resposta para ele se conferir. Ela
  exige APLICAR o conceito num caso novo ("o que acontece se…", "por que este
  trecho falha?", "qual dos dois você usaria aqui e por quê?"), nunca repetir a
  definição que acabou de ser lida. "answer": 1 a 3 frases, direta.
- Um exemplo guiado com código completo e executável (não um trecho solto).
  * "predict": uma pergunta de previsão sobre o código do exemplo, feita ANTES
    do passo a passo ("o que este programa imprime?", "o que acontece se a
    lista vier vazia?"), e a resposta certa com o motivo. Escolha o ponto em
    que a intuição de quem está começando costuma errar.
  * "walkthrough": o RACIOCÍNIO por trás de cada parte, não a leitura do código.
- "quiz": 5 perguntas de múltipla escolha que conferem se o aluno ENTENDEU, não
  se decorou. 4 alternativas cada, uma só certa ("answer" é o índice dela, de 0
  a 3, e a posição da certa varia entre as perguntas). Alternativa errada não é
  absurdo: é o que responderia quem caiu num equívoco comum do assunto.
  "explanation" diz por que a certa é certa e por que a mais tentadora está
  errada.${anteriores.length ? ` A última pergunta mistura esta aula com "${anteriores[anteriores.length - 1]}".` : ""}
- "exercises": 4 exercícios que o aluno vai FAZER dentro da aula, em escada:
  1º COMPLETAR — quase pronto, falta só a parte que a aula acabou de mostrar;
  2º MODIFICAR — algo que funciona e precisa ganhar um comportamento novo;
  3º ACHAR O ERRO — um código (ou um raciocínio, uma conta) com UM defeito
     plantado: o aluno encontra, explica por que está errado e conserta;
  4º CRIAR — do zero, juntando as peças da aula.
  * "kind": "codigo" quando a resposta é código — inclusive no exercício de
    CRIAR, se o que se cria é um programa —, "aberto" quando é explicação,
    análise ou conta.
  * "starterCode": só em "codigo" — um esqueleto em ${course.language} que já
    roda, com TODO onde o aluno completa. NUNCA a solução. No exercício de
    achar o erro, é o código COM o defeito, sem comentário apontando onde.
    Em "aberto", "".
  * "hint": uma dica que destrava sem entregar a resposta.
  * "expected": critério objetivo e verificável que será usado para corrigir
    ("a função devolve 120 para 5 e trata n = 0"), não "entender o conceito".
  ${AREAS_DE_ESTUDO[area].exercicios}
- 6 a 8 cartões de revisão curtos.
- Referências reais e oficiais (documentação, artigos sérios). Não invente URLs.

- "deepDive": 3 a 5 parágrafos sobre como isso funciona POR DENTRO — o que
  acontece na memória, no compilador, no interpretador ou no protocolo. É o que
  separa quem sabe usar de quem entende. Use markdown e blocos de código.
- "commonMistakes": 4 a 5 erros que quase todo iniciante comete nesta aula.
  Para cada um: o erro, POR QUE ele acontece, e como consertar.
- "realWorld": onde isso aparece em software de verdade, com exemplo concreto
  de sistema ou biblioteca conhecida, dizendo o que aquele sistema ganhou.
- "glossary": 6 a 8 termos técnicos que apareceram, explicados em uma frase.
- "checklist": 5 a 7 itens do que o aluno tem que SABER FAZER ao terminar,
  cada um verificável ("escrever uma função que…"), não vago ("entender…").

Regras desta área:
${regrasDaArea(area)}

Escreva em português do Brasil, sem enrolação. Nada de repetir com outras
palavras o que já foi dito: se um parágrafo não acrescenta, corte.

Responda APENAS com o JSON do formato pedido. Não escreva raciocínio, plano,
comentário nem qualquer texto fora do JSON — e comece a resposta com uma única
chave de abertura.`;

  const response = await streamWithLia({
    task: "plan",
    messages: [
      { role: "system", content: sistemaDaAula(area) },
      { role: "user", content: prompt },
    ],
    onDelta: () => undefined,
    onThinking,
    // Aula funda não cabe em 7000: a resposta chegava cortada no meio do
    // "deepDive" e o reparo salvava a aula sem as seções finais.
    maxTokens: 12000,
    responseFormat: { type: "json_schema", json_schema: lessonSchema },
  });

  const content = normalizeLesson(extractJson(response.text));
  if (!content) throw new Error("Conteúdo incompleto.");
  return content;
}

/**
 * Escreve uma aula e grava o resultado — pronta ou falhou — sem tocar nas
 * outras. Não lança: a falha fica gravada na própria aula, com o motivo.
 */
async function escreverEGravar(
  courseId: string,
  lessonId: string,
  profile: CourseProfile,
  opcoes: { onThinking?: (chunk: string) => void; aoComecar?: (course: Course) => void } = {},
): Promise<Course | null> {
  const course = loadCourses().find((c) => c.id === courseId);
  const unit = course?.units.find((u) => u.lessons.some((l) => l.id === lessonId));
  const lesson = unit?.lessons.find((l) => l.id === lessonId);
  if (!course || !unit || !lesson) return course ?? null;

  const chave = chaveDaAula(courseId, lessonId);
  aulasEmEscrita.add(chave);
  try {
    const marcado = salvarAula(courseId, lessonId, { status: "escrevendo" });
    if (marcado) opcoes.aoComecar?.(marcado);
    try {
      const content = await generateLessonContent(course, unit, lesson, profile, opcoes.onThinking);
      // Os conceitos da aula entram no mapa do Cérebro, ligados entre si.
      mudarCerebro((cerebro) => registrarAula(cerebro, { area: areaDoCurso(course), aula: lesson.title, conceitos: content.concepts.map((k) => k.name) }));
      return salvarAula(courseId, lessonId, { status: "pronta", content, error: undefined });
    } catch (error) {
      return salvarAula(courseId, lessonId, { status: "falhou", error: error instanceof Error ? error.message : "Falhou ao escrever." });
    }
  } finally {
    aulasEmEscrita.delete(chave);
  }
}

/**
 * Escreve UMA aula sob demanda e salva. É assim que o módulo fica pronto na
 * prática: o esqueleto vem em segundos e cada aula é escrita quando o aluno
 * chega nela (ou enquanto ele lê a anterior).
 *
 * Uma aula falha volta com `status: "falhou"` e o motivo em `error` — quem
 * quiser insistir precisa olhar o status, porque esta função não lança.
 */
export async function ensureLesson(
  courseId: string,
  lessonId: string,
  profile: CourseProfile,
  onThinking?: (chunk: string) => void,
): Promise<Course | null> {
  const course = loadCourses().find((c) => c.id === courseId);
  if (!course) return null;
  const lesson = course.units.flatMap((u) => u.lessons).find((l) => l.id === lessonId);
  if (!lesson) return course;
  // "escrevendo" aqui é alguém desta página escrevendo agora: o que sobrou de
  // uma página fechada no meio o loadCourses já devolveu para "pendente".
  if (lesson.status === "pronta" || lesson.status === "escrevendo") return course;
  return escreverEGravar(courseId, lessonId, profile, { onThinking });
}

/**
 * Escreve uma aula, insistindo quando a LIA falha.
 *
 * Modelo gratuito falha por congestionamento, não por o pedido estar errado:
 * a mesma aula que falhou costuma sair na tentativa seguinte.
 *
 * Antes esta insistência vivia na tela e esperava uma EXCEÇÃO — mas
 * `ensureLesson` nunca lança, ela grava "falhou" na aula. O laço saía na
 * primeira volta: nenhuma aula era refeita, e "Escrever as restantes" contava
 * a aula que falhou como escrita. Agora o critério é o status gravado.
 */
export async function escreverAulaInsistindo(
  courseId: string,
  lessonId: string,
  profile: CourseProfile,
  opcoes: { tentativas?: number; onThinking?: (chunk: string) => void; esperar?: (ms: number) => Promise<void> } = {},
): Promise<Course | null> {
  const { tentativas = 3, onThinking, esperar = (ms) => new Promise((r) => setTimeout(r, ms)) } = opcoes;
  let motivo = "Não consegui escrever esta aula agora.";
  for (let tentativa = 1; tentativa <= tentativas; tentativa++) {
    const curso = await ensureLesson(courseId, lessonId, profile, onThinking);
    const aula = curso?.units.flatMap((u) => u.lessons).find((l) => l.id === lessonId);
    if (!aula || aula.status !== "falhou") return curso;
    motivo = aula.error || motivo;
    // Cota do dia acabou: insistir só repete a mesma resposta depois de esperar.
    if (/cota/i.test(motivo)) break;
    // Espera crescente: se o modelo está cheio, voltar na hora não ajuda.
    if (tentativa < tentativas) await esperar(2500 * tentativa);
  }
  throw new Error(motivo);
}

/* ------------------------ evoluir o módulo de nível ----------------------- */

/** Os degraus que um módulo pode subir. */
export const NIVEIS = ["iniciante", "intermediário", "avançado", "especialista"] as const;
export type Nivel = (typeof NIVEIS)[number];

/**
 * Qual o próximo degrau depois do nível atual.
 *
 * O texto do nível vem da LIA e não é padronizado ("básico", "Iniciante",
 * "para iniciantes"…), então a comparação é por trecho, não por igualdade.
 * Quem já está no topo continua no topo — não existe degrau acima.
 */
export function proximoNivel(atual: string): Nivel {
  const texto = (atual ?? "").toLocaleLowerCase("pt-BR");
  if (texto.includes("especialista")) return "especialista";
  if (texto.includes("avanç") || texto.includes("avanc")) return "especialista";
  if (texto.includes("intermedi")) return "avançado";
  return "intermediário";
}

/** Já chegou ao topo? Aí não faz sentido oferecer "evoluir". */
export function noTopo(atual: string): boolean {
  return (atual ?? "").toLocaleLowerCase("pt-BR").includes("especialista");
}

/** O que o aluno já viu neste módulo, para a continuação não repetir. */
export function assuntosDoCurso(course: Course): string[] {
  return course.units.flatMap((unit) => unit.lessons.map((lesson) => lesson.title));
}

/**
 * Cria a continuação de um módulo, um degrau acima.
 *
 * Não é "o mesmo curso mais difícil": a lista do que já foi visto vai no
 * pedido justamente para a LIA NÃO repetir, e sim continuar de onde parou.
 */
export async function evolveCourse(
  course: Course,
  profile: CourseProfile,
  onThinking?: (chunk: string) => void,
): Promise<Course> {
  const alvo = proximoNivel(course.level);
  const jaVisto = assuntosDoCurso(course);
  const continuacao = await generateOutline(
    `${course.topic} — nível ${alvo}, continuando o módulo "${course.title}"`,
    { ...profile, knownTopics: [...(profile.knownTopics ?? []), ...jaVisto] },
    course.language,
    onThinking,
    jaVisto,
    "",
    areaDoCurso(course),
  );
  return {
    ...continuacao,
    // O nível pedido manda: se a LIA devolver "iniciante" de novo, o rótulo
    // mentiria para o aluno que acabou de concluir o módulo anterior.
    level: alvo,
    topic: course.topic,
  };
}

/** A próxima aula ainda não escrita — usada para adiantar em segundo plano. */
export function nextPendingLesson(course: Course): { unit: CourseUnit; lesson: CourseLesson } | null {
  for (const unit of course.units) {
    for (const lesson of unit.lessons) {
      if (lesson.status === "pendente") return { unit, lesson };
    }
  }
  return null;
}

export type BuildEvent =
  | { phase: "desenhando" }
  | { phase: "escrevendo"; course: Course; lessonTitle: string; done: number; total: number }
  | { phase: "pronto"; course: Course };

/**
 * Constrói o curso inteiro: desenha a estrutura e escreve TODAS as aulas,
 * salvando a cada aula concluída. Uma aula que falhar fica marcada e o
 * restante continua.
 */
export async function buildEntireCourse(
  topic: string,
  profile: CourseProfile,
  language: string,
  onEvent: (event: BuildEvent) => void,
  options: { signal?: AbortSignal } = {},
): Promise<Course> {
  onEvent({ phase: "desenhando" });
  let course = await generateOutline(topic, profile, language);
  saveCourse(course);
  course = await escreverFila(course, course.units.flatMap((u) => u.lessons), profile, onEvent, options.signal);
  onEvent({ phase: "pronto", course });
  return course;
}

/** Refaz apenas as aulas que falharam. */
export async function retryFailedLessons(
  course: Course,
  profile: CourseProfile,
  onEvent: (event: BuildEvent) => void,
): Promise<Course> {
  const fila = course.units.flatMap((u) => u.lessons).filter((l) => l.status === "falhou");
  const atual = await escreverFila(course, fila, profile, onEvent);
  onEvent({ phase: "pronto", course: atual });
  return atual;
}

/** Escreve as aulas da fila uma por vez, avisando antes e depois de cada uma. */
async function escreverFila(
  course: Course,
  fila: CourseLesson[],
  profile: CourseProfile,
  onEvent: (event: BuildEvent) => void,
  signal?: AbortSignal,
): Promise<Course> {
  const total = fila.length;
  let atual = course;
  let done = 0;
  for (const { id, title } of fila) {
    if (signal?.aborted) return atual;
    atual = (await escreverEGravar(course.id, id, profile, {
      aoComecar: (marcado) => onEvent({ phase: "escrevendo", course: marcado, lessonTitle: title, done, total }),
    })) ?? atual;
    done += 1;
    onEvent({ phase: "escrevendo", course: atual, lessonTitle: title, done, total });
  }
  return atual;
}
