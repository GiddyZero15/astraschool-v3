/**
 * Integrações com serviços externos de aprendizado.
 *
 * Em vez de links genéricos, cada serviço recebe o assunto que o aluno está
 * estudando e a linguagem dele, e vira um atalho direto para o lugar certo.
 * Tudo é link público — nenhum serviço exige conta ou chave.
 */

export type ServiceKind = "documentacao" | "video" | "canal" | "engenharia" | "pratica" | "referencia" | "comunidade";

export type Service = {
  id: string;
  name: string;
  kind: ServiceKind;
  description: string;
  /** Monta o endereço já apontando para o assunto estudado. */
  url: (topic: string, language: string) => string;
  /** Alguns serviços só fazem sentido para certas linguagens. */
  appliesTo?: (language: string) => boolean;
};

export const KIND_LABEL: Record<ServiceKind, string> = {
  documentacao: "Documentação",
  video: "Vídeo",
  canal: "Canais em inglês",
  engenharia: "Engenharia e fundamentos",
  pratica: "Praticar",
  referencia: "Referência",
  comunidade: "Comunidade",
};

const q = (text: string) => encodeURIComponent(text.trim());

/**
 * Termos técnicos em português → inglês, para a busca de vídeo.
 *
 * O YouTube responde ao IDIOMA DA CONSULTA: procurar "Estruturas de Controle e
 * Métodos" devolve canal brasileiro, e só apagar a palavra "português" da
 * busca não muda isso. Como o título da aula é gerado em português, ele
 * precisa ser traduzido antes de virar consulta.
 *
 * A lista cobre o vocabulário que aparece em título de aula de programação —
 * não é tradutor de propósito geral, e não precisa ser: o que não estiver aqui
 * passa direto, e nomes de linguagem e de biblioteca já são iguais nos dois
 * idiomas.
 */
const TERMOS_EM_INGLES: Array<[RegExp, string]> = [
  [/orienta[çc][ãa]o a objetos|programa[çc][ãa]o orientada a objetos|\bpoo\b/gi, "object oriented programming"],
  [/estruturas? de controle/gi, "control flow"],
  [/estruturas? de dados/gi, "data structures"],
  [/tratamento de (erros?|exce[çc][õo]es)/gi, "error handling"],
  [/entrada e sa[íi]da/gi, "input output"],
  [/banco de dados/gi, "database"],
  [/la[çc]os de repeti[çc][ãa]o|la[çc]os|repeti[çc][ãa]o/gi, "loops"],
  [/primeiro programa/gi, "first program"],
  [/boas pr[áa]ticas/gi, "best practices"],
  [/classes? e objetos/gi, "classes and objects"],
  [/fun[çc][õo]es|fun[çc][ãa]o/gi, "functions"],
  [/m[ée]todos?/gi, "methods"],
  [/vari[áa]veis|vari[áa]vel/gi, "variables"],
  [/condicionais|condicional/gi, "conditionals"],
  [/heran[çc]a/gi, "inheritance"],
  [/polimorfismo/gi, "polymorphism"],
  [/encapsulamento/gi, "encapsulation"],
  [/interfaces?/gi, "interfaces"],
  [/cole[çc][õo]es/gi, "collections"],
  [/vetores|arranjos/gi, "arrays"],
  [/listas?/gi, "lists"],
  [/dicion[áa]rios?/gi, "dictionaries"],
  [/ponteiros?/gi, "pointers"],
  [/recurs[ãa]o/gi, "recursion"],
  [/concorr[êe]ncia/gi, "concurrency"],
  [/ass[íi]ncrono|assincronismo/gi, "async"],
  [/requisi[çc][õo]es/gi, "http requests"],
  [/depura[çc][ãa]o/gi, "debugging"],
  [/testes? automatizados?|testes?/gi, "testing"],
  [/m[óo]dulos?|modulariza[çc][ãa]o/gi, "modules"],
  [/bibliotecas?/gi, "libraries"],
  [/fundamentos/gi, "fundamentals"],
  [/introdu[çc][ãa]o/gi, "introduction"],
  [/sintaxe/gi, "syntax"],
  [/operadores/gi, "operators"],
  [/par[âa]metros?/gi, "parameters"],
  [/projeto final/gi, "final project"],
  [/arquivos?/gi, "files"],
  [/consultas?/gi, "queries"],
  // Verbos que aparecem em título vindo do Atlas ("Consultar a API de
  // cotações"). Sem eles a busca ia para o YouTube meio em português.
  [/consultar/gi, "query"],
  [/buscar|obter/gi, "fetch"],
  [/construir/gi, "build"],
  [/implementar/gi, "implement"],
  [/tratar/gi, "handle"],
  [/exibir|mostrar/gi, "display"],
  [/salvar|armazenar/gi, "store"],
  [/validar/gi, "validate"],
  [/algoritmos?/gi, "algorithms"],
  [/programa[çc][ãa]o/gi, "programming"],
  [/desenvolvimento web/gi, "web development"],
  [/iniciantes?/gi, "beginners"],
  [/avan[çc]ado/gi, "advanced"],
];

/** Palavras de ligação que só atrapalham numa busca. */
const LIGACOES = /\b(de|da|do|das|dos|e|com|para|por|em|no|na|nos|nas|um|uma|uns|umas|o|a|os|as|ao|à|às|que|seu|sua)\b/gi;

/**
 * Transforma o título da aula numa consulta em inglês.
 *
 * Exemplo real: "Estruturas de Controle e Métodos" vira "control flow methods".
 */
/*
 * Cada padrão ganha uma trava: só vale se NÃO houver letra logo depois.
 *
 * Medido numa busca real: "Consultar a API de cotações" saía como
 * "queriesr API cotações" — `consulta` casava dentro de "Consultar" e o "r"
 * sobrava colado na tradução. A trava é lookahead simples, e não lookbehind,
 * porque o erro é sempre de sufixo e lookbehind exige alvo mais novo do que o
 * deste tsconfig.
 */
const TERMOS_TRAVADOS: Array<[RegExp, string]> = TERMOS_EM_INGLES.map(([padrao, ingles]) => [
  new RegExp(`(?:${padrao.source})(?![A-Za-zÀ-ÿ])`, "gi"),
  ingles,
]);

export function consultaEmIngles(topic: string): string {
  let texto = ` ${topic} `;
  for (const [padrao, ingles] of TERMOS_TRAVADOS) texto = texto.replace(padrao, ingles);
  return texto
    .replace(LIGACOES, " ")
    // Sem `\p{L}`/flag `u`: o tsconfig não define `target`, e a flag exige ES6.
    // `\w` + a faixa acentuada cobre o que aparece em título de aula, e +#.-
    // ficam porque fazem parte de nome de linguagem (C++, C#, Node.js).
    .replace(/[^\wÀ-ÿ+#.\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Documentação oficial de cada linguagem, quando existe uma busca direta. */
const OFFICIAL_DOCS: Record<string, (topic: string) => string> = {
  Python: (t) => `https://docs.python.org/pt-br/3/search.html?q=${q(t)}`,
  JavaScript: (t) => `https://developer.mozilla.org/pt-BR/search?q=${q(t)}`,
  TypeScript: (t) => `https://www.typescriptlang.org/search?q=${q(t)}`,
  Java: (t) => `https://docs.oracle.com/en/java/javase/21/docs/api/search.html?q=${q(t)}`,
  Go: (t) => `https://pkg.go.dev/search?q=${q(t)}`,
  Rust: (t) => `https://doc.rust-lang.org/std/index.html?search=${q(t)}`,
  "C#": (t) => `https://learn.microsoft.com/pt-br/search/?terms=${q(t)}&scope=csharp`,
  PHP: (t) => `https://www.php.net/manual-lookup.php?pattern=${q(t)}`,
  Ruby: (t) => `https://rubyapi.org/3.3/search?q=${q(t)}`,
};

/** Linguagens de programação web, para os canais que só falam disso. */
const WEB = ["JavaScript", "TypeScript"];

/**
 * Termos negativos que tiram vídeo em português do resultado.
 *
 * Só palavras que NÃO aparecem em título em inglês: "curso" e "aula" são
 * português, e "course"/"class" seguem passando normalmente. Sem isto o YouTube
 * continuava misturando canal brasileiro, porque ele sabe de onde vem a busca.
 */
export const EXCLUI_PORTUGUES = "-curso -aula -português -portugues -brasil -iniciantes";

/**
 * Canais em inglês, com busca já dentro do canal.
 *
 * Cada handle foi conferido em 18/08/2026 (todos responderam 200 com o nome
 * certo) — link de canal errado dá 404 e vira aquele recurso que parece real e
 * não serve para nada.
 *
 * A descrição diz para que o canal é BOM, não elogio genérico: quem está preso
 * numa aula precisa escolher onde clicar, e "ótimo canal" não ajuda a escolher.
 * `serve` limita o canal às linguagens em que ele realmente entrega — oferecer
 * um canal de Python para quem estuda Rust é ruído.
 */
type Canal = {
  id: string;
  nome: string;
  handle: string;
  sobre: string;
  serve?: string[];
  /** "engenharia" separa quem ensina o ofício de quem ensina a linguagem. */
  tipo?: "canal" | "engenharia";
};

export const CANAIS_EM_INGLES: Canal[] = [
  // ---- ensinam a linguagem e o assunto, valem para qualquer trilha ----
  { id: "freecodecamp", nome: "freeCodeCamp", handle: "freecodecamp", sobre: "Cursos completos de várias horas, do zero ao fim. Bom quando você quer aprender o assunto inteiro de uma vez." },
  { id: "fireship", nome: "Fireship", handle: "Fireship", sobre: "Explica um assunto em poucos minutos. Bom para entender o que é antes de se aprofundar." },
  { id: "cs50", nome: "CS50 (Harvard)", handle: "cs50", sobre: "As aulas de computação de Harvard. Vá aqui para o fundamento por trás, não para a receita." },
  { id: "mosh", nome: "Programming with Mosh", handle: "programmingwithmosh", sobre: "Didática calma e organizada, pensada para quem está começando." },
  { id: "brocode", nome: "Bro Code", handle: "BroCodez", sobre: "Cursos longos de linguagem, do básico ao fim, com muito exemplo escrito na tela." },
  { id: "neetcode", nome: "NeetCode", handle: "NeetCode", sobre: "Algoritmos e estrutura de dados explicados com calma. É o canal para preparar entrevista." },
  { id: "primeagen", nome: "ThePrimeagen", handle: "ThePrimeagen", sobre: "Nível avançado e opinião forte. Melhor depois que você já programa." },
  { id: "codeaesthetic", nome: "Code Aesthetic", handle: "CodeAesthetic", sobre: "Por que um código é bom ou ruim. Vale para qualquer linguagem." },

  // ---- o ofício: como sistemas de verdade são pensados por dentro ----
  { id: "computerphile", nome: "Computerphile", handle: "Computerphile", sobre: "O conceito por trás da coisa, com pesquisadores. Não é tutorial: é para entender o porquê.", tipo: "engenharia" },
  { id: "hnasr", nome: "Hussein Nasser", handle: "hnasr", sobre: "Backend a fundo: banco de dados, rede e protocolo. Mostra o que roda embaixo da sua aplicação.", tipo: "engenharia" },
  { id: "bytebytego", nome: "ByteByteGo", handle: "ByteByteGo", sobre: "Projeto de sistemas em escala, com desenho. É onde se aprende a pensar arquitetura.", tipo: "engenharia" },
  { id: "farley", nome: "Modern Software Engineering", handle: "ModernSoftwareEngineeringYT", sobre: "Dave Farley sobre como se faz software profissionalmente: testes, entrega contínua e design.", tipo: "engenharia" },
  { id: "beneater", nome: "Ben Eater", handle: "BenEater", sobre: "Constrói um computador do zero, fio por fio. Depois disso, memória e ponteiro fazem sentido.", tipo: "engenharia" },
  { id: "3b1b", nome: "3Blue1Brown", handle: "3blue1brown", sobre: "A matemática por trás da computação, com animação. Álgebra linear, cálculo e redes neurais.", tipo: "engenharia" },
  { id: "mitocw", nome: "MIT OpenCourseWare", handle: "mitocw", sobre: "As aulas do MIT, na íntegra e de graça. Denso, sério, e vale o esforço.", tipo: "engenharia" },

  // ---- Python ----
  { id: "coreyms", nome: "Corey Schafer", handle: "coreyms", sobre: "A melhor explicação de Python em vídeo. Cada assunto tratado a fundo.", serve: ["Python"] },
  { id: "arjancodes", nome: "ArjanCodes", handle: "ArjanCodes", sobre: "Como escrever Python BEM: design, arquitetura e o que evitar.", serve: ["Python"] },
  { id: "mcoding", nome: "mCoding", handle: "mCoding", sobre: "Python avançado e o que o interpretador faz por dentro. Curto e denso.", serve: ["Python"] },
  { id: "techwithtim", nome: "Tech With Tim", handle: "TechWithTim", sobre: "Python aplicado em projetos que dá para acompanhar fazendo junto.", serve: ["Python"] },
  { id: "sentdex", nome: "sentdex", handle: "sentdex", sobre: "Python aplicado a dados, automação e aprendizado de máquina.", serve: ["Python"] },

  // ---- web (JavaScript e TypeScript) ----
  { id: "webdevsimplified", nome: "Web Dev Simplified", handle: "WebDevSimplified", sobre: "JavaScript e React destrinchados em vídeos curtos e diretos.", serve: WEB },
  { id: "netninja", nome: "Net Ninja", handle: "NetNinja", sobre: "Séries em ordem, uma aula puxando a outra. Bom para seguir do começo.", serve: WEB },
  { id: "traversy", nome: "Traversy Media", handle: "TraversyMedia", sobre: "Projetos práticos de web do início ao fim.", serve: WEB },
  { id: "t3dotgg", nome: "Theo (t3.gg)", handle: "t3dotgg", sobre: "O que está acontecendo no ecossistema JavaScript agora, com opinião fundamentada.", serve: WEB },
  { id: "kevinpowell", nome: "Kevin Powell", handle: "KevinPowell", sobre: "CSS de verdade — layout, responsividade e o porquê de cada regra.", serve: WEB },
  { id: "davegray", nome: "Dave Gray", handle: "DaveGrayTeachesCode", sobre: "Cursos longos de web, passo a passo, sem pular etapa.", serve: WEB },
  { id: "codingtrain", nome: "The Coding Train", handle: "TheCodingTrain", sobre: "Programação criativa em JavaScript. Aprende-se rindo, e o código funciona.", serve: WEB },

  // ---- Java ----
  { id: "amigoscode", nome: "Amigoscode", handle: "amigoscode", sobre: "Java e Spring do jeito que o mercado usa, em projetos completos.", serve: ["Java"] },
  { id: "javabrains", nome: "Java Brains", handle: "Java.Brains", sobre: "Java e Spring explicados com muita calma e em ordem.", serve: ["Java"] },
  { id: "codingwithjohn", nome: "Coding with John", handle: "CodingWithJohn", sobre: "Um conceito de Java por vídeo, direto e sem enrolação.", serve: ["Java"] },

  // ---- C# ----
  { id: "chapsas", nome: "Nick Chapsas", handle: "nickchapsas", sobre: ".NET moderno e desempenho, por quem mede antes de afirmar.", serve: ["C#"] },
  { id: "timcorey", nome: "IAmTimCorey", handle: "IAmTimCorey", sobre: "C# do zero ao profissional, com aplicação inteira construída em vídeo.", serve: ["C#"] },

  // ---- C++ e baixo nível ----
  { id: "cherno", nome: "The Cherno", handle: "TheCherno", sobre: "C++ por quem escreveu motor de jogo. Explica o custo de cada escolha.", serve: ["C++"] },
  { id: "lowlevel", nome: "Low Level", handle: "LowLevelTV", sobre: "Memória, binário e segurança em baixo nível. Mostra o que realmente acontece.", serve: ["C++"] },

  // ---- Rust ----
  { id: "letsgetrusty", nome: "Let's Get Rusty", handle: "letsgetrusty", sobre: "Rust seguindo o livro oficial, capítulo por capítulo.", serve: ["Rust"] },
  { id: "jonhoo", nome: "Jon Gjengset", handle: "jonhoo", sobre: "Rust em profundidade, ao vivo e sem cortes. Avançado de verdade.", serve: ["Rust"] },

  // ---- Go ----
  { id: "anthonygg", nome: "Anthony GG", handle: "anthonygg_", sobre: "Go aplicado a backend, com projetos que rodam.", serve: ["Go"] },
  { id: "melkey", nome: "Melkey", handle: "MelkeyDev", sobre: "Go e engenharia de backend, direto ao ponto.", serve: ["Go"] },
];

/** Vira serviço: a busca já entra no canal com o assunto traduzido. */
const SERVICOS_DE_CANAL: Service[] = CANAIS_EM_INGLES.map((canal) => ({
  id: `canal-${canal.id}`,
  name: canal.nome,
  kind: (canal.tipo === "engenharia" ? "engenharia" : "canal") as ServiceKind,
  description: canal.sobre,
  url: (topic, language) =>
    `https://www.youtube.com/@${canal.handle}/search?query=${q(`${consultaEmIngles(topic)} ${language}`)}`,
  appliesTo: canal.serve ? (language: string) => canal.serve!.includes(language) : undefined,
}));

export const SERVICES: Service[] = [
  {
    id: "docs-oficial",
    name: "Documentação oficial",
    kind: "documentacao",
    description: "A fonte da verdade da sua linguagem — sempre confira aqui antes de confiar num tutorial.",
    url: (topic, language) => OFFICIAL_DOCS[language]?.(topic) ?? `https://devdocs.io/#q=${q(topic)}`,
  },
  {
    id: "mdn",
    name: "MDN Web Docs",
    kind: "documentacao",
    description: "Referência de web, HTTP e navegador, em português.",
    url: (topic) => `https://developer.mozilla.org/pt-BR/search?q=${q(topic)}`,
  },
  {
    id: "devdocs",
    name: "DevDocs",
    kind: "documentacao",
    description: "Várias documentações num lugar só, com busca rápida e uso offline.",
    url: (topic) => `https://devdocs.io/#q=${q(topic)}`,
  },
  {
    id: "youtube",
    name: "YouTube",
    kind: "video",
    description: "Ver alguém explicando ajuda quando o texto não encaixa. Busca só em inglês — é onde está o melhor material de programação.",
    // A consulta vai em inglês e com hl/gl americanos: os dois juntos é que
    // trazem canal de fora. Só um dos dois o YouTube ignora e devolve
    // conteúdo local do mesmo jeito.
    //
    // Mesmo assim sobrava canal brasileiro na lista, porque o YouTube conhece
    // o país de quem busca. Os termos negativos abaixo são marcadores de
    // português que não existem em título em inglês — é o que faltava para a
    // busca vir mesmo de fora.
    url: (topic, language) =>
      `https://www.youtube.com/results?search_query=${q(`${consultaEmIngles(topic)} ${language} tutorial ${EXCLUI_PORTUGUES}`)}&hl=en&gl=US`,
  },
  {
    id: "exercism",
    name: "Exercism",
    kind: "pratica",
    description: "Exercícios com mentoria humana, trilha por linguagem.",
    url: (_topic, language) => `https://exercism.org/tracks/${exercismTrack(language)}`,
  },
  {
    id: "freecodecamp",
    name: "freeCodeCamp",
    kind: "pratica",
    description: "Currículo prático e gratuito, com projetos que valem no portfólio.",
    url: (topic) => `https://www.freecodecamp.org/portuguese/news/search/?query=${q(topic)}`,
  },
  {
    id: "leetcode",
    name: "LeetCode",
    kind: "pratica",
    description: "Problemas de algoritmos — útil para entrevista, não para aprender do zero.",
    url: (topic) => `https://leetcode.com/problemset/?search=${q(topic)}`,
  },
  {
    id: "roadmap",
    name: "roadmap.sh",
    kind: "referencia",
    description: "Mapas de carreira: o que vem antes e depois do que você estuda agora.",
    url: (topic) => `https://roadmap.sh/roadmaps?q=${q(topic)}`,
  },
  {
    id: "stackoverflow",
    name: "Stack Overflow",
    kind: "comunidade",
    description: "Quando o erro é específico, alguém provavelmente já passou por ele.",
    url: (topic, language) => `https://stackoverflow.com/search?q=${q(`${topic} ${language}`)}`,
  },
  {
    id: "github",
    name: "GitHub",
    kind: "comunidade",
    description: "Ler código real de projetos abertos é o melhor treino de leitura.",
    url: (topic, language) => `https://github.com/search?q=${q(`${topic} language:${language}`)}&type=repositories`,
  },
  ...SERVICOS_DE_CANAL,
];

function exercismTrack(language: string): string {
  const tracks: Record<string, string> = {
    Python: "python",
    JavaScript: "javascript",
    TypeScript: "typescript",
    Java: "java",
    Go: "go",
    Rust: "rust",
    "C#": "csharp",
    "C++": "cpp",
    PHP: "php",
    Ruby: "ruby",
  };
  return tracks[language] ?? "python";
}

export type ResourceLink = {
  id: string;
  name: string;
  kind: ServiceKind;
  description: string;
  url: string;
};

/** Monta os atalhos externos para o assunto e a linguagem do aluno. */
export function resourcesFor(topic: string, language: string, kinds?: ServiceKind[]): ResourceLink[] {
  const subject = topic.trim() || "programação";
  return SERVICES.filter((service) => (kinds ? kinds.includes(service.kind) : true))
    .filter((service) => (service.appliesTo ? service.appliesTo(language) : true))
    .map((service) => ({
      id: service.id,
      name: service.name,
      kind: service.kind,
      description: service.description,
      url: service.url(subject, language),
    }));
}

/** Agrupa por tipo, para a interface mostrar em seções. */
export function groupByKind(links: ResourceLink[]): Array<{ kind: ServiceKind; label: string; links: ResourceLink[] }> {
  const order: ServiceKind[] = ["documentacao", "video", "canal", "engenharia", "pratica", "referencia", "comunidade"];
  return order
    .map((kind) => ({ kind, label: KIND_LABEL[kind], links: links.filter((l) => l.kind === kind) }))
    .filter((group) => group.links.length > 0);
}
