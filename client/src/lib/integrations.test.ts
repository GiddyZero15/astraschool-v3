import { describe, expect, it } from "vitest";
import { CANAIS_EM_INGLES, EXCLUI_PORTUGUES, SERVICES, consultaEmIngles, groupByKind, resourcesFor } from "./integrations";

const linkDoYoutube = (topic: string, language = "Python") =>
  decodeURIComponent(resourcesFor(topic, language).find((l) => l.id === "youtube")!.url);

/**
 * O YouTube responde ao IDIOMA DA CONSULTA. Como o título da aula é gerado em
 * português, buscar com ele devolve canal brasileiro — e apagar a palavra
 * "português" da busca não muda nada.
 */
describe("busca de vídeo em inglês", () => {
  it("traduz os termos técnicos do título da aula", () => {
    expect(consultaEmIngles("Estruturas de Controle e Métodos")).toBe("control flow methods");
    expect(consultaEmIngles("Funções e Variáveis")).toBe("functions variables");
    expect(consultaEmIngles("Tratamento de Erros")).toBe("error handling");
    expect(consultaEmIngles("Programação Orientada a Objetos")).toBe("object oriented programming");
  });

  it("deixa passar o que já está em inglês ou é nome próprio", () => {
    expect(consultaEmIngles("hash table")).toBe("hash table");
    expect(consultaEmIngles("React Hooks")).toBe("React Hooks");
  });

  it("some com as palavras de ligação que só atrapalham a busca", () => {
    expect(consultaEmIngles("Introdução ao Java para Iniciantes")).toBe("introduction Java beginners");
  });

  it("preserva os sinais que fazem parte do nome da linguagem", () => {
    expect(consultaEmIngles("Ponteiros em C++")).toBe("pointers C++");
    expect(consultaEmIngles("Classes e Objetos em C#")).toBe("classes and objects C#");
  });

  it("o link do YouTube sai em inglês e pedindo resultado de fora", () => {
    const url = linkDoYoutube("Estruturas de Controle e Métodos", "Java");
    expect(url).toContain("control flow methods");
    expect(url).toContain("Java tutorial");
    expect(url).toContain("hl=en");
    expect(url).toContain("gl=US");
    // "português" agora aparece, mas como termo NEGATIVO. O que não pode
    // voltar é ela como termo PEDIDO — era isso que puxava a busca para o
    // Brasil. Daí o "-" obrigatório na frente.
    expect(url).not.toMatch(/(^|[^-])português/);
  });

  it("não deixa a consulta vazia quando o assunto está em branco", () => {
    expect(linkDoYoutube("   ")).toContain("programming");
  });
});

describe("canais em inglês", () => {
  const canais = (topic: string, language: string) =>
    resourcesFor(topic, language).filter((l) => l.kind === "canal");

  it("busca já entra dentro do canal, com o assunto traduzido", () => {
    const link = canais("Tratamento de Erros", "Python").find((l) => l.id === "canal-coreyms")!;
    expect(decodeURIComponent(link.url)).toBe("https://www.youtube.com/@coreyms/search?query=error handling Python");
  });

  it("os canais gerais valem para qualquer linguagem", () => {
    for (const lingua of ["Python", "Rust", "Java", "Elixir"]) {
      const ids = canais("loops", lingua).map((l) => l.id);
      expect(ids).toContain("canal-freecodecamp");
      expect(ids).toContain("canal-cs50");
    }
  });

  it("canal de linguagem só aparece para a linguagem dele", () => {
    // Oferecer canal de Python para quem estuda Rust é ruído.
    expect(canais("loops", "Python").map((l) => l.id)).toContain("canal-coreyms");
    expect(canais("loops", "Rust").map((l) => l.id)).not.toContain("canal-coreyms");
    expect(canais("loops", "JavaScript").map((l) => l.id)).toContain("canal-webdevsimplified");
    expect(canais("loops", "Python").map((l) => l.id)).not.toContain("canal-webdevsimplified");
  });

  it("todo canal tem endereço https do YouTube e explica para que serve", () => {
    for (const canal of CANAIS_EM_INGLES) {
      expect(canal.handle).toMatch(/^[A-Za-z0-9_.-]+$/);
      expect(canal.sobre.length).toBeGreaterThan(25);
    }
    for (const link of canais("recursão", "Python")) {
      expect(link.url.startsWith("https://www.youtube.com/@")).toBe(true);
    }
  });

  it("não repete id com os serviços que já existiam", () => {
    // Já existe um serviço "freecodecamp" (o site) além do canal.
    const ids = SERVICES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("aparece numa seção própria, depois do vídeo", () => {
    const grupos = groupByKind(resourcesFor("loops", "Python")).map((g) => g.kind);
    expect(grupos).toContain("canal");
    expect(grupos.indexOf("canal")).toBeGreaterThan(grupos.indexOf("video"));
  });
});

describe("resourcesFor", () => {
  it("aponta cada serviço para o assunto que o aluno estuda", () => {
    const links = resourcesFor("hash table", "Python");
    const youtube = links.find((l) => l.id === "youtube")!;
    expect(youtube.url).toContain("hash%20table");
    expect(youtube.url).toContain("Python");
  });

  it("usa a documentação oficial certa para cada linguagem", () => {
    expect(resourcesFor("map", "Python").find((l) => l.id === "docs-oficial")!.url).toContain("docs.python.org");
    expect(resourcesFor("map", "Go").find((l) => l.id === "docs-oficial")!.url).toContain("pkg.go.dev");
    expect(resourcesFor("map", "Rust").find((l) => l.id === "docs-oficial")!.url).toContain("doc.rust-lang.org");
  });

  it("cai numa referência geral quando a linguagem não tem busca própria", () => {
    expect(resourcesFor("map", "Elixir").find((l) => l.id === "docs-oficial")!.url).toContain("devdocs.io");
  });

  it("leva o Exercism para a trilha da linguagem", () => {
    expect(resourcesFor("recursão", "Rust").find((l) => l.id === "exercism")!.url).toContain("/tracks/rust");
    expect(resourcesFor("recursão", "C#").find((l) => l.id === "exercism")!.url).toContain("/tracks/csharp");
  });

  it("escapa assuntos com espaços e acentos", () => {
    const url = resourcesFor("injeção de dependência", "Java").find((l) => l.id === "stackoverflow")!.url;
    expect(url).not.toContain(" ");
    expect(url).toContain("inje%C3%A7%C3%A3o");
  });

  it("não gera link vazio quando o assunto está em branco", () => {
    const links = resourcesFor("   ", "Python");
    expect(links.every((l) => l.url.length > 0)).toBe(true);
    // Os demais serviços seguem em português; só o vídeo busca fora.
    expect(links.find((l) => l.id === "stackoverflow")!.url).toContain("programa");
  });

  it("permite filtrar só o tipo desejado", () => {
    const onlyPractice = resourcesFor("grafos", "Python", ["pratica"]);
    expect(onlyPractice.length).toBeGreaterThan(0);
    expect(onlyPractice.every((l) => l.kind === "pratica")).toBe(true);
  });

  it("todo serviço aponta para um endereço seguro", () => {
    for (const link of resourcesFor("teste", "Python")) {
      expect(link.url.startsWith("https://")).toBe(true);
    }
    expect(SERVICES.length).toBeGreaterThanOrEqual(8);
  });
});

describe("groupByKind", () => {
  it("organiza em seções e coloca documentação primeiro", () => {
    const groups = groupByKind(resourcesFor("APIs", "Go"));
    expect(groups[0]!.kind).toBe("documentacao");
    expect(groups.map((g) => g.kind)).toContain("pratica");
  });

  it("não devolve seção vazia", () => {
    const groups = groupByKind(resourcesFor("APIs", "Go", ["video"]));
    expect(groups).toHaveLength(1);
    expect(groups[0]!.label).toBe("Vídeo");
  });
});

/**
 * O pedido foi explícito: os melhores canais do mundo, e nenhum brasileiro.
 * Só traduzir a consulta não bastava — o YouTube sabe de onde vem a busca e
 * continuava misturando canal em português no resultado.
 */
describe("só canal de fora", () => {
  it("a busca geral exclui os marcadores de português", () => {
    const link = linkDoYoutube("Tratamento de Erros", "Java");
    for (const termo of ["-curso", "-aula", "-português", "-brasil"]) {
      expect(link).toContain(termo);
    }
  });

  it("os termos negativos não derrubam o equivalente em inglês", () => {
    // "course" e "class" precisam continuar passando: são o que se procura.
    expect(EXCLUI_PORTUGUES).not.toMatch(/-course|-class|-lesson|-beginner\b/);
  });

  it("nenhum canal da lista é brasileiro", () => {
    const brasileiros = /curso em v[íi]deo|rocketseat|dev ?media|filipe deschamps|programa[çc][ãa]o dinamica|attekita|c[óo]digo fonte/i;
    for (const canal of CANAIS_EM_INGLES) {
      expect(canal.nome).not.toMatch(brasileiros);
    }
  });

  it("todo id de canal é único — handle repetido viraria link duplicado", () => {
    const ids = CANAIS_EM_INGLES.map((c) => c.id);
    const handles = CANAIS_EM_INGLES.map((c) => c.handle.toLowerCase());
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(handles).size).toBe(handles.length);
  });
});

describe("canais de engenharia", () => {
  const engenharia = (language: string) =>
    resourcesFor("arquitetura", language).filter((l) => l.kind === "engenharia");

  it("ficam numa seção separada de quem ensina a linguagem", () => {
    // Misturar "como fazer um for" com "como projetar um sistema" numa lista
    // só obriga o aluno a garimpar.
    const ids = engenharia("Python").map((l) => l.id);
    expect(ids).toContain("canal-bytebytego");
    expect(ids).toContain("canal-hnasr");
    expect(ids).not.toContain("canal-freecodecamp");
  });

  it("valem para qualquer linguagem, porque o ofício é o mesmo", () => {
    for (const lingua of ["Python", "Rust", "Java", "Elixir"]) {
      expect(engenharia(lingua).map((l) => l.id)).toContain("canal-computerphile");
    }
  });

  it("a seção aparece na tela, depois dos canais de linguagem", () => {
    const grupos = groupByKind(resourcesFor("loops", "Go")).map((g) => g.kind);
    expect(grupos).toContain("engenharia");
    expect(grupos.indexOf("engenharia")).toBeGreaterThan(grupos.indexOf("canal"));
  });

  it("cada linguagem forte tem canal dedicado de verdade", () => {
    const dedicados = (lingua: string) =>
      resourcesFor("loops", lingua).filter((l) => l.kind === "canal" && l.id !== "canal-freecodecamp").map((l) => l.id);
    expect(dedicados("Java")).toContain("canal-amigoscode");
    expect(dedicados("C#")).toContain("canal-chapsas");
    expect(dedicados("C++")).toContain("canal-cherno");
    expect(dedicados("Rust")).toContain("canal-letsgetrusty");
    expect(dedicados("Go")).toContain("canal-anthonygg");
  });
});

/**
 * Saiu de uma busca real na tela: a aula "Consultar a API de cotações" virou
 * a consulta "queriesr API cotações". O padrão `consulta` casava DENTRO de
 * "Consultar" e o "r" ficava colado na tradução.
 */
describe("tradução não invade o meio da palavra", () => {
  it("não deixa mais sobrar letra colada na tradução", () => {
    const consulta = consultaEmIngles("Consultar a API de cotações");
    expect(consulta).not.toContain("queriesr");
    expect(consulta).toContain("query");
  });

  it("palavra maior que contém um termo da lista fica intacta", () => {
    // "listagem" contém "lista"; "metodologia" contém "método".
    expect(consultaEmIngles("listagem")).toBe("listagem");
    expect(consultaEmIngles("metodologia")).toBe("metodologia");
    expect(consultaEmIngles("funcionalidade")).toBe("funcionalidade");
  });

  it("a palavra inteira continua sendo traduzida", () => {
    expect(consultaEmIngles("listas")).toBe("lists");
    expect(consultaEmIngles("métodos")).toBe("methods");
    expect(consultaEmIngles("Tratamento de Erros")).toBe("error handling");
  });

  it("traduz os verbos que vêm em título gerado pelo Atlas", () => {
    expect(consultaEmIngles("Construir a camada de coleta")).toContain("build");
    expect(consultaEmIngles("Validar a resposta")).toContain("validate");
    expect(consultaEmIngles("Exibir a tabela")).toContain("display");
  });
});
