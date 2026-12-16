// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const completeWithLia = vi.fn();
vi.mock("./liaRuntime", () => ({
  completeWithLia: (...args: unknown[]) => completeWithLia(...args),
  // O courseBuilder pede em fluxo para expor o raciocínio da LIA; para o teste
  // o resultado é o mesmo objeto { text }, então as duas apontam para o mock.
  streamWithLia: (...args: unknown[]) => completeWithLia(...args),
}));

import {
  buildEntireCourse,
  courseProgress,
  ensureLesson,
  escreverAulaInsistindo,
  assuntosDoCurso,
  evolveCourse,
  extractJson,
  generateOutline,
  languageForTopic,
  loadCourses,
  noTopo,
  proximoNivel,
  nextPendingLesson,
  normalizeLesson,
  normalizeOutline,
  repairTruncatedJson,
  retryFailedLessons,
  saveCourse,
  vizinhancaDaAula,
  COURSES_KEY,
} from "./courseBuilder";

const outline = {
  title: "Fundamentos de APIs",
  summary: "Do zero ao primeiro serviço em produção.",
  level: "iniciante",
  units: [
    { title: "HTTP na prática", goal: "Entender o protocolo", lessons: [
      { title: "Requisição e resposta", objective: "Explicar o ciclo", minutes: 20 },
      { title: "Status codes", objective: "Escolher o código certo", minutes: 15 },
    ] },
    { title: "Desenhando rotas", goal: "Modelar recursos", lessons: [
      { title: "REST na medida", objective: "Modelar um recurso", minutes: 25 },
    ] },
  ],
  project: { title: "API de tarefas", brief: "Construa uma API completa", deliverables: ["código"], acceptance: ["testes passam"] },
};

const lesson = {
  summary: "resumo",
  concepts: [{ name: "Idempotência", explanation: "explicação profunda" }],
  guidedExample: { scenario: "cenário", code: "print(1)", walkthrough: "passo a passo" },
  exercises: [{ prompt: "faça x", hint: "pense em y", expected: "z funciona" }],
  reviewCards: [{ front: "o que é", back: "é isso" }],
  resources: [{ title: "Docs", url: "https://developer.mozilla.org", reason: "referência oficial" }],
};

function reply(payload: unknown) {
  return { text: JSON.stringify(payload), model: "modelo-teste" };
}

describe("evoluir o módulo de nível", () => {
  const curso = {
    id: "c1", topic: "Go", title: "Fundamentos do Go", summary: "", language: "Go", level: "iniciante", createdAt: 1,
    units: [{ id: "u1", title: "Base", goal: "", lessons: [
      { id: "l1", title: "Variáveis e tipos", objective: "", minutes: 20, status: "pronta" as const },
      { id: "l2", title: "Structs", objective: "", minutes: 20, status: "pronta" as const },
    ] }],
    project: { title: "", brief: "", deliverables: [], acceptance: [] },
  };

  it("sobe um degrau de cada vez", () => {
    expect(proximoNivel("iniciante")).toBe("intermediário");
    expect(proximoNivel("Intermediário")).toBe("avançado");
    expect(proximoNivel("avançado")).toBe("especialista");
  });

  it("aceita as variações de escrita que a LIA usa", () => {
    expect(proximoNivel("básico")).toBe("intermediário");
    expect(proximoNivel("para iniciantes")).toBe("intermediário");
    expect(proximoNivel("avancado")).toBe("especialista");
  });

  it("quem está no topo continua no topo, e a tela não oferece evoluir", () => {
    expect(proximoNivel("especialista")).toBe("especialista");
    expect(noTopo("Especialista")).toBe(true);
    expect(noTopo("iniciante")).toBe(false);
  });

  it("lista o que o aluno já viu para a continuação não repetir", () => {
    expect(assuntosDoCurso(curso)).toEqual(["Variáveis e tipos", "Structs"]);
  });

  it("manda as aulas já concluídas no pedido e força o nível pedido", async () => {
    completeWithLia.mockResolvedValue({
      text: JSON.stringify({ title: "Go intermediário", summary: "s", level: "iniciante", units: [{ title: "Concorrência", goal: "g", lessons: [{ title: "Goroutines", objective: "o", minutes: 20 }] }] }),
    });
    const proximo = await evolveCourse(curso, { language: "Go" });
    const pedido = completeWithLia.mock.calls[0][0].messages[1].content as string;
    expect(pedido).toContain("Variáveis e tipos");
    expect(pedido).toContain("Não repita nenhuma delas");
    // A LIA devolveu "iniciante"; o rótulo mentiria para quem acabou de concluir.
    expect(proximo.level).toBe("intermediário");
    expect(proximo.topic).toBe("Go");
  });
});

/**
 * O modelo não respeita o json_schema de forma confiável. Estes são formatos
 * que ele devolveu DE VERDADE — o primeiro deles quebrou o app do usuário com
 * "A LIA respondeu fora do formato esperado", mesmo o JSON sendo válido.
 */
describe("normalizeOutline aceita o que a LIA realmente devolve", () => {
  it("lê a resposta em português embrulhada em 'modulo' (caso real)", () => {
    const respostaReal = {
      modulo: {
        titulo: "Java para Iniciantes - Aprendizado Completo",
        unidades: [
          {
            numero: 1,
            titulo: "Introdução ao Java",
            aulas: [
              { numero: 1, titulo: "O que é Java e sua História", descricao: "Visão geral da linguagem." },
              { numero: 2, titulo: "Instalando o JDK", descricao: "Preparar o ambiente." },
            ],
          },
        ],
        projeto_final: {
          titulo: "Sistema de biblioteca",
          descricao: "Juntar tudo num programa só.",
          entregas: ["código-fonte", "README"],
          requisitos: ["compila sem erro"],
        },
      },
    };
    const curso = normalizeOutline(respostaReal, "java", "Java")!;
    expect(curso).not.toBeNull();
    expect(curso.title).toBe("Java para Iniciantes - Aprendizado Completo");
    expect(curso.units).toHaveLength(1);
    expect(curso.units[0]!.lessons.map((a) => a.title)).toEqual(["O que é Java e sua História", "Instalando o JDK"]);
    expect(curso.units[0]!.lessons[0]!.objective).toBe("Visão geral da linguagem.");
    expect(curso.project.title).toBe("Sistema de biblioteca");
    expect(curso.project.deliverables).toEqual(["código-fonte", "README"]);
    expect(curso.project.acceptance).toEqual(["compila sem erro"]);
  });

  it("continua lendo o formato em inglês do schema", () => {
    const curso = normalizeOutline(
      { title: "Go", summary: "r", level: "iniciante", units: [{ title: "Base", goal: "g", lessons: [{ title: "Tipos", objective: "o", minutes: 25 }] }] },
      "go",
      "Go",
    )!;
    expect(curso.units[0]!.lessons[0]!.minutes).toBe(25);
    expect(curso.units[0]!.goal).toBe("g");
  });

  it("nao se importa com acento, maiuscula ou separador no nome do campo", () => {
    const curso = normalizeOutline(
      { "Título": "Curso", "Unidades": [{ "TÍTULO": "U1", "Aulas": [{ "Titulo": "A1", "Objetivo": "obj" }] }], "projeto-final": { "titulo": "P" } },
      "x",
      "Python",
    )!;
    expect(curso.title).toBe("Curso");
    expect(curso.units[0]!.lessons[0]!.title).toBe("A1");
    expect(curso.project.title).toBe("P");
  });

  it("desce por envelopes aninhados ate achar o curso", () => {
    const curso = normalizeOutline(
      { resposta: { curso: { titulo: "Rust", unidades: [{ titulo: "U", aulas: [{ titulo: "A" }] }] } } },
      "rust",
      "Rust",
    )!;
    expect(curso.title).toBe("Rust");
  });

  it("ainda recusa o que nao e curso nenhum", () => {
    // Tolerar formato nao pode virar aceitar qualquer coisa.
    expect(normalizeOutline({ mensagem: "nao consegui" }, "x", "Python")).toBeNull();
    expect(normalizeOutline({ units: [] }, "x", "Python")).toBeNull();
    expect(normalizeOutline("texto", "x", "Python")).toBeNull();
    expect(normalizeOutline({ unidades: [{ titulo: "U", aulas: [] }] }, "x", "Python")).toBeNull();
  });
});

describe("languageForTopic", () => {
  it("o assunto manda quando ele nomeia a linguagem", () => {
    // Pedir "JAVA" e receber "exemplos em Python" era o que acontecia antes.
    expect(languageForTopic("JAVA", "Python")).toBe("Java");
    expect(languageForTopic("quero aprender Rust do zero", "Python")).toBe("Rust");
    expect(languageForTopic("banco de dados com SQL", "JavaScript")).toBe("SQL");
  });

  it("não confunde linguagens de nome parecido", () => {
    expect(languageForTopic("curso de C#", "Python")).toBe("C#");
    expect(languageForTopic("curso de C++", "Python")).toBe("C++");
    expect(languageForTopic("TypeScript avançado", "Python")).toBe("TypeScript");
  });

  it("mantém a linguagem do perfil quando o assunto não cita nenhuma", () => {
    expect(languageForTopic("estruturas de dados", "Python")).toBe("Python");
    expect(languageForTopic("como funciona a internet", "Go")).toBe("Go");
  });
});

describe("extractJson", () => {
  it("lê JSON embrulhado em crases e texto", () => {
    expect(extractJson('Claro!\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  it("explica em português quando a resposta não é aproveitável", () => {
    // O aluno chegou a ver "Unexpected token '.'" na tela. Acontece com modelo
    // que ignora o json_schema e escreve reticências no meio do JSON.
    const comReticencias = '{"title":"Java","units":[ ... ]}';
    expect(() => extractJson(comReticencias)).toThrow(/fora do formato esperado/i);
    expect(() => extractJson(comReticencias)).not.toThrow(/Unexpected token/i);
  });

  it("também não vaza erro técnico quando a resposta veio em prosa", () => {
    expect(() => extractJson("## Curso de Java\n\nSegue o plano em texto corrido, sem JSON.")).toThrow(/fora do formato esperado/i);
  });

  it("salva um curso cortado no meio pelo limite de tokens", () => {
    // resposta interrompida enquanto escrevia a segunda unidade
    const truncated = `{"title":"APIs","summary":"resumo","level":"basico","units":[
      {"title":"HTTP","goal":"entender","lessons":[{"title":"Requisicao","objective":"ok","minutes":20}]},
      {"title":"Rotas incompl`;
    const parsed = extractJson(truncated) as { units: unknown[] };
    expect(Array.isArray(parsed.units)).toBe(true);
    // a unidade completa sobrevive em vez de perder o curso inteiro
    expect(parsed.units.length).toBeGreaterThanOrEqual(1);
  });

  it("fecha estruturas abertas ao reparar", () => {
    expect(JSON.parse(repairTruncatedJson('{"a":[1,2'))).toEqual({ a: [1, 2] });
  });
});

describe("normalizeOutline", () => {
  it("monta o curso com ids estáveis e conta as aulas", () => {
    const course = normalizeOutline(outline, "APIs", "Python");
    expect(course).not.toBeNull();
    expect(course!.units).toHaveLength(2);
    expect(courseProgress(course!).total).toBe(3);
    expect(course!.units[0]!.lessons[0]!.status).toBe("pendente");
    expect(course!.language).toBe("Python");
  });

  it("recusa uma estrutura sem unidades utilizáveis", () => {
    expect(normalizeOutline({ units: [] }, "x", "Go")).toBeNull();
    expect(normalizeOutline("não é objeto", "x", "Go")).toBeNull();
  });
});

describe("normalizeLesson", () => {
  it("recusa aula sem conceitos", () => {
    expect(normalizeLesson({ ...lesson, concepts: [] })).toBeNull();
  });

  it("preenche campos ausentes sem quebrar", () => {
    const parsed = normalizeLesson({ concepts: [{ name: "a", explanation: "b" }] });
    expect(parsed?.exercises).toEqual([]);
    expect(parsed?.guidedExample.code).toBe("");
  });
});

describe("buildEntireCourse", () => {
  beforeEach(() => {
    window.localStorage.clear();
    completeWithLia.mockReset();
  });

  it("escreve TODAS as aulas do curso e salva o resultado", async () => {
    completeWithLia
      .mockResolvedValueOnce(reply(outline))
      .mockResolvedValue(reply(lesson));

    const events: string[] = [];
    const course = await buildEntireCourse("APIs", { goal: "primeiro emprego" }, "Python", (e) => events.push(e.phase));

    const progress = courseProgress(course);
    expect(progress.total).toBe(3);
    expect(progress.ready).toBe(3);
    expect(progress.complete).toBe(true);
    expect(course.units[0]!.lessons[0]!.content?.concepts[0]!.name).toBe("Idempotência");
    // 1 chamada para o desenho + 1 por aula
    expect(completeWithLia).toHaveBeenCalledTimes(4);
    expect(events[0]).toBe("desenhando");
    expect(events.at(-1)).toBe("pronto");
    expect(loadCourses()).toHaveLength(1);
  });

  it("uma aula que falha não derruba o curso — fica marcada para refazer", async () => {
    completeWithLia
      .mockResolvedValueOnce(reply(outline))
      .mockResolvedValueOnce(reply(lesson))
      .mockRejectedValueOnce(new Error("limite atingido"))
      .mockResolvedValueOnce(reply(lesson));

    const course = await buildEntireCourse("APIs", {}, "Go", () => {});
    const progress = courseProgress(course);

    expect(progress.ready).toBe(2);
    expect(progress.failed).toBe(1);
    expect(progress.complete).toBe(false);
    expect(course.units[0]!.lessons[1]!.error).toContain("limite");
  });

  it("salva o progresso a cada aula concluída, não só no fim", async () => {
    completeWithLia.mockResolvedValueOnce(reply(outline)).mockResolvedValue(reply(lesson));
    const snapshots: number[] = [];
    await buildEntireCourse("APIs", {}, "Python", (event) => {
      if (event.phase === "escrevendo") {
        snapshots.push(courseProgress(loadCourses()[0]!).ready);
      }
    });
    // o armazenamento acompanha a construção em vez de aparecer só no final
    expect(snapshots.some((ready) => ready > 0 && ready < 3)).toBe(true);
  });

  it("interrompe quando o sinal é abortado", async () => {
    completeWithLia.mockResolvedValueOnce(reply(outline)).mockResolvedValue(reply(lesson));
    const controller = new AbortController();
    controller.abort();
    const course = await buildEntireCourse("APIs", {}, "Python", () => {}, { signal: controller.signal });
    expect(courseProgress(course).ready).toBe(0);
    expect(completeWithLia).toHaveBeenCalledTimes(1);
  });
});

describe("retryFailedLessons", () => {
  beforeEach(() => {
    window.localStorage.clear();
    completeWithLia.mockReset();
  });

  it("refaz somente as aulas que falharam", async () => {
    completeWithLia
      .mockResolvedValueOnce(reply(outline))
      .mockResolvedValueOnce(reply(lesson))
      .mockRejectedValueOnce(new Error("caiu"))
      .mockResolvedValueOnce(reply(lesson));
    const course = await buildEntireCourse("APIs", {}, "Python", () => {});
    expect(courseProgress(course).failed).toBe(1);

    completeWithLia.mockReset();
    completeWithLia.mockResolvedValue(reply(lesson));
    const fixed = await retryFailedLessons(course, {}, () => {});

    expect(completeWithLia).toHaveBeenCalledTimes(1);
    expect(courseProgress(fixed).complete).toBe(true);
  });
});

describe("geração sob demanda", () => {
  beforeEach(() => {
    window.localStorage.clear();
    completeWithLia.mockReset();
  });

  it("o esqueleto do módulo fica pronto com UMA chamada", async () => {
    completeWithLia.mockResolvedValueOnce(reply(outline));
    const course = await generateOutline("APIs", {}, "Python");
    expect(completeWithLia).toHaveBeenCalledTimes(1);
    expect(courseProgress(course).total).toBe(3);
    expect(courseProgress(course).ready).toBe(0);
  });

  it("escreve só a aula pedida, deixando as outras para depois", async () => {
    completeWithLia.mockResolvedValueOnce(reply(outline));
    const course = await generateOutline("APIs", {}, "Python");
    saveCourse(course);
    const target = course.units[0]!.lessons[0]!;

    completeWithLia.mockReset();
    completeWithLia.mockResolvedValue(reply(lesson));
    const updated = await ensureLesson(course.id, target.id, {});

    expect(completeWithLia).toHaveBeenCalledTimes(1);
    expect(courseProgress(updated!).ready).toBe(1);
    expect(loadCourses()[0]!.units[0]!.lessons[0]!.status).toBe("pronta");
  });

  it("não reescreve uma aula que já está pronta", async () => {
    completeWithLia.mockResolvedValueOnce(reply(outline));
    const course = await generateOutline("APIs", {}, "Python");
    saveCourse(course);
    const target = course.units[0]!.lessons[0]!;
    completeWithLia.mockReset();
    completeWithLia.mockResolvedValue(reply(lesson));
    await ensureLesson(course.id, target.id, {});
    await ensureLesson(course.id, target.id, {});
    expect(completeWithLia).toHaveBeenCalledTimes(1);
  });

  it("aponta a próxima aula a adiantar em segundo plano", async () => {
    completeWithLia.mockResolvedValueOnce(reply(outline));
    const course = await generateOutline("APIs", {}, "Python");
    saveCourse(course);
    completeWithLia.mockReset();
    completeWithLia.mockResolvedValue(reply(lesson));
    const updated = await ensureLesson(course.id, course.units[0]!.lessons[0]!.id, {});
    expect(nextPendingLesson(updated!)?.lesson.title).toBe("Status codes");
  });

  it("uma aula que falha fica marcada e não impede as outras", async () => {
    completeWithLia.mockResolvedValueOnce(reply(outline));
    const course = await generateOutline("APIs", {}, "Python");
    saveCourse(course);
    completeWithLia.mockReset();
    completeWithLia.mockRejectedValueOnce(new Error("limite atingido"));
    const updated = await ensureLesson(course.id, course.units[0]!.lessons[0]!.id, {});
    expect(updated!.units[0]!.lessons[0]!.status).toBe("falhou");
    expect(courseProgress(updated!).failed).toBe(1);
  });
});

describe("aulas que ficam presas ou se apagam", () => {
  beforeEach(() => {
    window.localStorage.clear();
    completeWithLia.mockReset();
  });

  it("aula que ficou 'escrevendo' quando a página fechou volta a poder ser escrita", async () => {
    completeWithLia.mockResolvedValueOnce(reply(outline));
    const course = await generateOutline("APIs", {}, "Python");
    course.units[0]!.lessons[0]!.status = "escrevendo";
    window.localStorage.setItem(COURSES_KEY, JSON.stringify([course]));

    // Antes: aparecia escrevendo para sempre e ensureLesson se recusava a tocar nela.
    expect(loadCourses()[0]!.units[0]!.lessons[0]!.status).toBe("pendente");
    completeWithLia.mockResolvedValue(reply(lesson));
    const updated = await ensureLesson(course.id, course.units[0]!.lessons[0]!.id, {});
    expect(updated!.units[0]!.lessons[0]!.status).toBe("pronta");
  });

  it("enquanto a aula está sendo escrita nesta página, ela continua 'escrevendo'", async () => {
    completeWithLia.mockResolvedValueOnce(reply(outline));
    const course = await generateOutline("APIs", {}, "Python");
    saveCourse(course);
    let liberar: (v: unknown) => void = () => undefined;
    completeWithLia.mockReset();
    completeWithLia.mockReturnValueOnce(new Promise((r) => { liberar = r; }));
    const escrevendo = ensureLesson(course.id, course.units[0]!.lessons[0]!.id, {});
    await Promise.resolve();
    expect(loadCourses()[0]!.units[0]!.lessons[0]!.status).toBe("escrevendo");
    liberar(reply(lesson));
    await escrevendo;
  });

  it("duas aulas escritas ao mesmo tempo não apagam uma à outra", async () => {
    completeWithLia.mockResolvedValueOnce(reply(outline));
    const course = await generateOutline("APIs", {}, "Python");
    saveCourse(course);
    const [a, b] = course.units.flatMap((u) => u.lessons);
    const liberar: Array<(v: unknown) => void> = [];
    completeWithLia.mockReset();
    completeWithLia.mockImplementation(() => new Promise((r) => liberar.push(r)));

    const primeira = ensureLesson(course.id, a!.id, {});
    const segunda = ensureLesson(course.id, b!.id, {});
    await Promise.resolve();
    // A primeira termina antes; a segunda, que leu o curso com a primeira ainda
    // "escrevendo", termina por último. Antes ela gravava por cima e a primeira
    // voltava a "escrevendo", sem conteúdo.
    liberar[0]!(reply(lesson));
    await primeira;
    liberar[1]!(reply(lesson));
    await segunda;

    const final = loadCourses()[0]!.units.flatMap((u) => u.lessons);
    expect(final.find((l) => l.id === a!.id)!.status).toBe("pronta");
    expect(final.find((l) => l.id === a!.id)!.content).toBeTruthy();
    expect(final.find((l) => l.id === b!.id)!.status).toBe("pronta");
  });
});

describe("escreverAulaInsistindo", () => {
  beforeEach(() => {
    window.localStorage.clear();
    completeWithLia.mockReset();
  });
  const semEspera = async () => undefined;

  async function cursoSalvo() {
    completeWithLia.mockResolvedValueOnce(reply(outline));
    const course = await generateOutline("APIs", {}, "Python");
    saveCourse(course);
    completeWithLia.mockReset();
    return course;
  }

  it("insiste de verdade quando a aula falha — antes a primeira falha era a última", async () => {
    const course = await cursoSalvo();
    completeWithLia.mockRejectedValueOnce(new Error("congestionado")).mockResolvedValue(reply(lesson));
    const updated = await escreverAulaInsistindo(course.id, course.units[0]!.lessons[0]!.id, {}, { esperar: semEspera });
    expect(completeWithLia).toHaveBeenCalledTimes(2);
    expect(updated!.units[0]!.lessons[0]!.status).toBe("pronta");
  });

  it("desiste depois das tentativas e conta o motivo", async () => {
    const course = await cursoSalvo();
    completeWithLia.mockRejectedValue(new Error("congestionado"));
    await expect(escreverAulaInsistindo(course.id, course.units[0]!.lessons[0]!.id, {}, { esperar: semEspera })).rejects.toThrow(/congestionado/);
    expect(completeWithLia).toHaveBeenCalledTimes(3);
  });

  it("não insiste quando a cota do dia acabou", async () => {
    const course = await cursoSalvo();
    completeWithLia.mockRejectedValue(new Error("Acabou a cota gratuita de hoje da LIA"));
    await expect(escreverAulaInsistindo(course.id, course.units[0]!.lessons[0]!.id, {}, { esperar: semEspera })).rejects.toThrow(/cota/);
    expect(completeWithLia).toHaveBeenCalledTimes(1);
  });
});

describe("persistência", () => {
  it("ignora conteúdo corrompido no armazenamento", () => {
    window.localStorage.setItem(COURSES_KEY, "{isso não é json");
    expect(loadCourses()).toEqual([]);
  });

  const guardar = (aula: Record<string, unknown>, curso: Record<string, unknown> = {}) =>
    window.localStorage.setItem(COURSES_KEY, JSON.stringify([{ id: "c", topic: "t", title: "T", units: [{ id: "u", title: "U", lessons: [aula] }], ...curso }]));
  const aulaLida = () => loadCourses()[0]!.units[0]!.lessons[0]!;

  it("aula guardada sem as listas (versão antiga, backup editado) abre com listas vazias em vez de derrubar a tela", () => {
    guardar({ id: "l1", title: "Antiga", status: "pronta", content: { summary: "s", concepts: [{ name: "A", explanation: "x" }] } });
    const { content } = aulaLida();
    // É o que a tela de hoje percorre na abertura, em TODAS as aulas.
    expect(content).toMatchObject({ exercises: [], reviewCards: [], resources: [], guidedExample: { scenario: "", code: "", walkthrough: "" } });
    expect(content!.quiz).toBeUndefined();
    expect(loadCourses()[0]!.project).toEqual({ title: "", brief: "", deliverables: [], acceptance: [] });
  });

  it("item torto dentro da aula sai sozinho, sem levar a aula junto", () => {
    guardar({ id: "l1", title: "Mista", status: "pronta", content: {
      summary: "s",
      concepts: [{ name: "A", explanation: "x", check: { question: "só a pergunta" } }, null, "texto solto"],
      reviewCards: [{ front: "f", back: "b" }, { front: 3 }, null],
      exercises: [{ prompt: "faça", kind: "inventado" }, { hint: "sem enunciado" }],
      quiz: [
        { question: "boa?", options: ["a", "b"], answer: 1, explanation: "" },
        // Índice fora da lista: ninguém acerta, e a aula ficava impossível de dominar.
        { question: "impossível?", options: ["a", "b"], answer: 4, explanation: "" },
        { question: "sem alternativas?", answer: 0 },
      ],
    } });
    const content = aulaLida().content!;
    expect(content.concepts).toEqual([{ name: "A", explanation: "x" }]);
    expect(content.reviewCards).toEqual([{ front: "f", back: "b" }]);
    expect(content.exercises).toEqual([{ prompt: "faça", hint: "", expected: "" }]);
    expect(content.quiz!.map((q) => q.question)).toEqual(["boa?"]);
  });

  it("'pronta' sem conteúdo legível volta para a fila; status desconhecido também", () => {
    guardar({ id: "l1", title: "Vazia", status: "pronta", content: "texto" });
    expect(aulaLida()).toMatchObject({ status: "pendente", minutes: 20, objective: "" });
    expect(aulaLida().content).toBeUndefined();
    guardar({ id: "l1", title: "Estranha", status: "publicada" });
    expect(aulaLida().status).toBe("pendente");
  });

  it("aula inteira e campo que este arquivo não conhece passam intactos", () => {
    const completa = { ...lesson, quiz: [{ question: "q", options: ["a", "b"], answer: 0, explanation: "e" }], checklist: ["saber x"] };
    guardar({ id: "l1", title: "Boa", objective: "o", minutes: 30, status: "pronta", content: completa }, { area: "uefn", briefing: "b", arquivado: true, campoDoFuturo: 7 });
    expect(aulaLida()).toEqual({ id: "l1", title: "Boa", objective: "o", minutes: 30, status: "pronta", content: completa });
    expect(loadCourses()[0]).toMatchObject({ area: "uefn", briefing: "b", arquivado: true, campoDoFuturo: 7 });
  });
});

/**
 * A queixa foi direta: o Atlas estava sendo desperdiçado. O esqueleto saía com
 * a cara do módulo, mas cada AULA é escrita numa chamada separada, e ali o
 * briefing não chegava — o conteúdo voltava a ser genérico do assunto.
 */
describe("o Atlas chega até dentro da aula", () => {
  const briefing = "Sistema: Painel de Preços\nCamadas do sistema:\n- Coleta: falar com a API";

  beforeEach(() => {
    window.localStorage.clear();
    completeWithLia.mockReset();
  });

  it("o briefing entra no pedido do esqueleto", async () => {
    completeWithLia.mockResolvedValueOnce(reply(outline));
    await generateOutline("Painel de Preços", {}, "Python", undefined, [], briefing);
    const pedido = completeWithLia.mock.calls[0]![0].messages[1].content as string;
    expect(pedido).toContain("Camadas do sistema");
    expect(pedido).toContain("Coleta: falar com a API");
  });

  it("o curso guarda o briefing para as aulas seguintes", async () => {
    completeWithLia.mockResolvedValueOnce(reply(outline));
    const course = await generateOutline("Painel", {}, "Python", undefined, [], briefing);
    // Sem isto, a aula escrita meia hora depois não teria como saber do Atlas.
    expect(course.briefing).toBe(briefing);
  });

  it("curso sem Atlas continua sem briefing — nada de campo vazio guardado", async () => {
    completeWithLia.mockResolvedValueOnce(reply(outline));
    const course = await generateOutline("APIs", {}, "Python");
    expect(course.briefing).toBeUndefined();
  });

  it("a aula recebe o sistema e é mandada usar os nomes reais dele", async () => {
    completeWithLia.mockResolvedValueOnce(reply(outline));
    const course = await generateOutline("Painel", {}, "Python", undefined, [], briefing);
    saveCourse(course);
    completeWithLia.mockReset();
    completeWithLia.mockResolvedValueOnce(reply(lesson));
    await ensureLesson(course.id, course.units[0]!.lessons[0]!.id, {});
    const pedido = completeWithLia.mock.calls[0]![0].messages[1].content as string;
    expect(pedido).toContain("Coleta: falar com a API");
    expect(pedido).toContain("nomes reais");
    expect(pedido).toContain("não uma aula solta");
  });

  it("aula de curso comum não inventa seção de sistema", async () => {
    completeWithLia.mockResolvedValueOnce(reply(outline));
    const course = await generateOutline("APIs", {}, "Python");
    saveCourse(course);
    completeWithLia.mockReset();
    completeWithLia.mockResolvedValueOnce(reply(lesson));
    await ensureLesson(course.id, course.units[0]!.lessons[0]!.id, {});
    const pedido = completeWithLia.mock.calls[0]![0].messages[1].content as string;
    expect(pedido).not.toContain("O SISTEMA QUE ESTE CURSO CONSTRÓI");
  });

  it("o pedido da aula cobra profundidade, não resumo", async () => {
    completeWithLia.mockResolvedValueOnce(reply(outline));
    const course = await generateOutline("APIs", {}, "Python");
    saveCourse(course);
    completeWithLia.mockReset();
    completeWithLia.mockResolvedValueOnce(reply(lesson));
    await ensureLesson(course.id, course.units[0]!.lessons[0]!.id, {});
    const chamada = completeWithLia.mock.calls[0]![0];
    const pedido = chamada.messages[1].content as string;
    expect(pedido).toContain("5 a 7 conceitos");
    expect(pedido).toContain("2 ou 3 parágrafos");
    // Aula funda não cabe no limite antigo: a resposta vinha cortada.
    expect(chamada.maxTokens).toBeGreaterThanOrEqual(12000);
  });
});

describe("prática dentro da aula", () => {
  const base = { concepts: [{ name: "a", explanation: "b" }] };

  it("lê o quiz e descarta pergunta com a resposta certa fora da lista", () => {
    // Pergunta assim marcaria errado quem acertou.
    const aula = normalizeLesson({
      ...base,
      quiz: [
        { question: "Qual é O(1)?", options: ["busca em lista", "acesso por índice", "ordenar", "busca binária"], answer: 1, explanation: "índice vai direto" },
        { question: "Quebrada", options: ["a", "b"], answer: 5, explanation: "" },
        { question: "Sem alternativas", options: [], answer: 0, explanation: "" },
      ],
    });
    expect(aula?.quiz).toHaveLength(1);
    expect(aula?.quiz?.[0]).toMatchObject({ answer: 1, options: expect.arrayContaining(["acesso por índice"]) });
  });

  it("sem quiz nenhum, o campo fica ausente — a tela não mostra seção vazia", () => {
    expect(normalizeLesson(base)?.quiz).toBeUndefined();
  });

  it("aceita o quiz com nomes em português", () => {
    const aula = normalizeLesson({ ...base, questionario: [{ pergunta: "?", alternativas: ["x", "y"], correta: "0", explicacao: "porque" }] });
    expect(aula?.quiz?.[0]).toEqual({ question: "?", options: ["x", "y"], answer: 0, explanation: "porque" });
  });

  it("guarda o tipo e o código inicial do exercício", () => {
    const aula = normalizeLesson({
      ...base,
      exercises: [
        { kind: "codigo", prompt: "Complete a função", starterCode: "def f(n):\n    # TODO", hint: "h", expected: "e" },
        { kind: "aberto", prompt: "Explique", starterCode: "nao devia vir", hint: "", expected: "" },
        { prompt: "Antigo, sem tipo", hint: "", expected: "" },
        { kind: "codigo", prompt: "", starterCode: "x" },
      ],
    });
    expect(aula?.exercises).toEqual([
      { kind: "codigo", prompt: "Complete a função", starterCode: "def f(n):\n    # TODO", hint: "h", expected: "e" },
      { kind: "aberto", prompt: "Explique", hint: "", expected: "" },
      { prompt: "Antigo, sem tipo", hint: "", expected: "" },
    ]);
  });
});

describe("áreas", () => {
  beforeEach(() => {
    window.localStorage.clear();
    completeWithLia.mockReset();
  });

  it("o curso guarda a área e a LIA ensina como especialista dela", async () => {
    completeWithLia.mockResolvedValueOnce(reply(outline));
    const course = await generateOutline("Placar com Verse", {}, "Python", undefined, [], "", "uefn");
    expect(course.area).toBe("uefn");
    // A linguagem da área vale quando o assunto não nomeia outra.
    expect(course.language).toBe("Verse");
    const sistema = completeWithLia.mock.calls[0]![0].messages[0].content as string;
    expect(sistema).toMatch(/UEFN/);
  });

  it("a aula herda a área do curso", async () => {
    completeWithLia.mockResolvedValueOnce(reply(outline));
    const course = await generateOutline("Tesouro Selic", {}, "Python", undefined, [], "", "investimentos");
    saveCourse(course);
    completeWithLia.mockReset();
    completeWithLia.mockResolvedValueOnce(reply(lesson));
    await ensureLesson(course.id, course.units[0]!.lessons[0]!.id, {});
    const chamada = completeWithLia.mock.calls[0]![0];
    expect(chamada.messages[0].content).toMatch(/educadora financeira/);
    expect(chamada.messages[1].content).toMatch(/Nunca recomende comprar ou vender/);
  });

  it("curso de antes das áreas é de engenharia", async () => {
    completeWithLia.mockResolvedValueOnce(reply(outline));
    const course = await generateOutline("APIs", {}, "Python");
    expect(course.area).toBe("engenharia");
  });

  it("o assunto que nomeia uma linguagem vence a linguagem da área", async () => {
    completeWithLia.mockResolvedValueOnce(reply(outline));
    const course = await generateOutline("Análise de ações com JavaScript", {}, "Python", undefined, [], "", "investimentos");
    expect(course.language).toBe("JavaScript");
  });
});

describe("aula ativa: pare e responda, previsão e vizinhança", () => {
  it("a pergunta do conceito e a previsão do exemplo chegam à tela, com sinônimos em português", () => {
    const aula = normalizeLesson({
      ...lesson,
      concepts: [
        { name: "Idempotência", explanation: "x", check: { question: "PUT duas vezes muda o quê?", answer: "Nada além da primeira." } },
        { name: "Verbo", explanation: "y", checagem: { pergunta: "GET altera estado?", resposta: "Não deveria." } },
      ],
      guidedExample: { ...lesson.guidedExample, predict: { question: "O que imprime?", answer: "1" } },
    })!;
    expect(aula.concepts[0]!.check).toEqual({ question: "PUT duas vezes muda o quê?", answer: "Nada além da primeira." });
    expect(aula.concepts[1]!.check).toEqual({ question: "GET altera estado?", answer: "Não deveria." });
    expect(aula.guidedExample.predict).toEqual({ question: "O que imprime?", answer: "1" });
  });

  it("pergunta sem resposta (ou o contrário) some inteira: o aluno não teria como se conferir", () => {
    const aula = normalizeLesson({
      ...lesson,
      concepts: [
        { name: "A", explanation: "x", check: { question: "e aí?", answer: "" } },
        { name: "B", explanation: "y", check: { question: "  ", answer: "resposta solta" } },
        { name: "C", explanation: "z", check: "texto que não é pergunta" },
      ],
      guidedExample: { ...lesson.guidedExample, predict: { question: "O que imprime?" } },
    })!;
    expect(aula.concepts.map((k) => "check" in k)).toEqual([false, false, false]);
    expect("predict" in aula.guidedExample).toBe(false);
  });

  it("aula escrita antes desta ampliação continua abrindo, sem os campos novos", () => {
    const aula = normalizeLesson(lesson)!;
    expect(aula.concepts[0]).toEqual({ name: "Idempotência", explanation: "explicação profunda" });
    expect(aula.guidedExample).toEqual({ scenario: "cenário", code: "print(1)", walkthrough: "passo a passo" });
  });

  it("a vizinhança dá as aulas anteriores (no máximo seis) e a próxima, atravessando unidades", async () => {
    completeWithLia.mockResolvedValueOnce(reply(outline));
    const course = await generateOutline("APIs", {}, "Python");
    const [a, b, c] = course.units.flatMap((u) => u.lessons);
    expect(vizinhancaDaAula(course, a!.id)).toEqual({ anteriores: [], proxima: "Status codes" });
    expect(vizinhancaDaAula(course, c!.id)).toEqual({ anteriores: ["Requisição e resposta", "Status codes"], proxima: null });
    expect(vizinhancaDaAula(course, "não-existe")).toEqual({ anteriores: [], proxima: null });
    const longo = { ...course, units: [{ ...course.units[0]!, lessons: Array.from({ length: 10 }, (_, i) => ({ ...b!, id: `l${i}`, title: `Aula ${i}` })) }] };
    expect(vizinhancaDaAula(longo, "l9").anteriores).toEqual(["Aula 3", "Aula 4", "Aula 5", "Aula 6", "Aula 7", "Aula 8"]);
  });

  it("o pedido da aula diz o que veio antes, o que vem depois, e cobra as partes ativas", async () => {
    completeWithLia.mockResolvedValueOnce(reply(outline));
    const course = await generateOutline("APIs", {}, "Python");
    saveCourse(course);
    completeWithLia.mockReset();
    completeWithLia.mockResolvedValue(reply(lesson));
    await ensureLesson(course.id, course.units[0]!.lessons[1]!.id, {});
    const chamada = completeWithLia.mock.calls[0]![0];
    const pedido = chamada.messages[1].content as string;
    expect(pedido).toContain("Aulas que o aluno já fez neste curso, em ordem: Requisição e resposta.");
    expect(pedido).toContain("A próxima aula é \"REST na medida\": não adiante o conteúdo dela.");
    expect(pedido).toContain("A última pergunta mistura esta aula com \"Requisição e resposta\".");
    for (const parte of ["\"check\"", "\"predict\"", "ACHAR O ERRO"]) expect(pedido).toContain(parte);
    // O formato exigido tem os campos novos — sem isso o modelo estrito os descartaria.
    const formato = chamada.responseFormat.json_schema.schema.properties;
    expect(formato.concepts.items.required).toContain("check");
    expect(formato.guidedExample.required).toContain("predict");

    // A primeira aula não pode presumir aula anterior nem inventar pergunta sobre ela.
    completeWithLia.mockClear();
    await ensureLesson(course.id, course.units[0]!.lessons[0]!.id, {});
    const primeira = completeWithLia.mock.calls[0]![0].messages[1].content as string;
    expect(primeira).toContain("Esta é a primeira aula do curso");
    expect(primeira).not.toContain("A última pergunta mistura");
  });
});
