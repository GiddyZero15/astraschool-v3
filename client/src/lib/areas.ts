/**
 * As áreas de estudo.
 *
 * Antes havia um só lugar, "Meus módulos", e a LIA ensinava tudo como
 * professora de engenharia de software — um curso de UEFN saía com exemplo em
 * Python e um de investimentos ganhava "exercício de código". Cada área agora
 * tem a sua biblioteca, a sua linguagem e o seu jeito de ensinar e de cobrar.
 *
 * Não confundir com `AREAS` de learner.ts: aquelas são as competências que o
 * diagnóstico mede dentro de engenharia de software.
 */

export type AreaId = "engenharia" | "uefn" | "investimentos";

export type AreaDeEstudo = {
  id: AreaId;
  nome: string;
  /** Rótulo curto para o menu e para a trilha do topo. */
  curto: string;
  descricao: string;
  /** Cor de destaque da área. */
  cor: string;
  /**
   * Linguagem dos exemplos quando o assunto não nomeia outra. `null` = a do
   * perfil do aluno (só em engenharia faz sentido o aluno escolher).
   */
  linguagem: string | null;
  /** Quem a LIA é nesta área — abre o prompt de cada curso e de cada aula. */
  persona: string;
  /** Regras que valem para todo curso e toda aula da área. */
  regras: string[];
  /** Como devem ser os exercícios que o aluno FAZ dentro da aula. */
  exercicios: string;
  /** Assuntos para começar com um clique. */
  trilhas: string[];
  /** Exemplo do campo de assunto. */
  exemplo: string;
  /**
   * Fontes oficiais para estudar fora daqui. Vazio em engenharia, que já tem
   * o painel de recursos por linguagem; nas outras áreas aquele painel só
   * mostraria canal de programação, que não serve.
   */
  fontes: Array<{ titulo: string; url: string; porque: string }>;
};

export const AREAS_DE_ESTUDO: Record<AreaId, AreaDeEstudo> = {
  engenharia: {
    id: "engenharia",
    nome: "Engenharia de Software",
    curto: "Engenharia",
    descricao: "Programação, estruturas de dados, APIs, bancos, testes e arquitetura — do primeiro código ao sistema em produção.",
    cor: "#9184d9",
    linguagem: null,
    persona: "Você é a LIA, professora de engenharia de software da ASTRASCHOOL. Ensina com profundidade, sempre explicando o porquê e o que dá errado quando se faz do jeito ingênuo.",
    regras: [
      "Exemplos executáveis e completos, com nomes do mundo real — nada de foo e bar.",
      "Mostre o custo de cada escolha: complexidade, manutenção, desempenho.",
      "Em segurança, mantenha sempre abordagem defensiva e ética.",
    ],
    exercicios: "Exercícios de código: o aluno escreve, roda e corrige. Comece reproduzindo o exemplo com uma variação e termine num problema que junte as peças.",
    trilhas: [
      "Lógica de programação do zero",
      "Estruturas de dados na prática",
      "APIs REST com autenticação",
      "Git e fluxo de trabalho em equipe",
      "Banco de dados SQL",
      "Testes automatizados",
      "Arquitetura limpa e padrões de projeto",
    ],
    exemplo: "Ex.: APIs REST com autenticação · Estruturas de dados · ou cole um código do Atlas",
    fontes: [],
  },
  uefn: {
    id: "uefn",
    nome: "Fortnite · UEFN",
    curto: "UEFN",
    descricao: "Criar ilhas no Unreal Editor for Fortnite: dispositivos, programação em Verse, jogabilidade, interface e publicação.",
    cor: "#5fb8ff",
    linguagem: "Verse",
    persona: "Você é a LIA, especialista em Unreal Editor for Fortnite (UEFN) e na linguagem Verse, da ASTRASCHOOL. Ensina a criar ilhas de verdade, do dispositivo no editor ao código Verse que o controla.",
    regras: [
      // Medido em 26/10/2026: sem este modelo, a LIA escreveu "class X : creative_device {"
      // com "public string" e ponto e vírgula — C# com cara de Verse — e falou em "await".
      `Sintaxe Verse de verdade, NUNCA C#, C++ ou Python. Modelo:
using { /Fortnite.com/Devices }
using { /Verse.org/Simulation }
using { /UnrealEngine.com/Temporary/Diagnostics }

placar_device := class(creative_device):
    @editable
    Botao : button_device = button_device{}
    var Pontos : int = 0

    OnBegin<override>()<suspends> : void =
        # comentário em Verse começa com #
        Botao.InteractedWithEvent.Subscribe(AoApertar)

    AoApertar(Agente : agent) : void =
        set Pontos += 1
        Print("Pontos: {Pontos}")
Regras dessa sintaxe: classe é "nome := class(creative_device):"; campo é "Nome : tipo = valor" (o tipo vem DEPOIS do nome); mutável usa "var" na declaração e "set" para mudar; função é "Nome(Param : tipo) : retorno ="; blocos por indentação, sem chaves, sem ponto e vírgula e sem "return" obrigatório; especificador vem depois do nome ("Nome<public> : int"); "using { /Caminho }" com chaves; comentário é "#" (o TODO dos esqueletos também: "# TODO"), nunca "//". Não existem "await", "async", "public string" nem "class X {". Espera é "Sleep(2.0)" dentro de função <suspends>; paralelo é spawn, race e sync; expressão que pode falhar usa [] e fica num "if (X := Algo[]):".`,
      "Use os módulos certos: /Fortnite.com/Devices para dispositivos, /Verse.org/Simulation para agent e Sleep, /UnrealEngine.com/Temporary/Diagnostics para Print, /Fortnite.com/Characters para GetFortCharacter[], /Fortnite.com/Teams para time, /Verse.org/Random para aleatório, /UnrealEngine.com/Temporary/UI e /Fortnite.com/UI para interface customizada.",
      "Não invente API. Quando um recurso depender da versão do UEFN ou você não tiver certeza do nome exato, diga isso e aponte a documentação oficial (dev.epicgames.com/documentation/en-us/uefn).",
      "Junte sempre o passo no editor (que dispositivo colocar, que opção mudar) com o código Verse correspondente.",
      "Explique os efeitos do Verse quando aparecerem: <suspends>, <decides>, expressões que falham com [] e o que roda em paralelo com spawn, race e sync.",
      "Dispositivos além do button_device: trigger_device dispara um evento quando um agente entra na área (algo como TriggeredEvent); hud_message_device mostra texto na tela, de um jogador ou de todos (Show/Hide); player_spawner_device marca onde cada time nasce; conditional_button_device só libera a interação quando uma condição é satisfeita (item na mochila, time certo etc.) e separa sucesso de falha; score_manager_device guarda e soma pontos de jogador ou de time; team_settings_and_inventory_device define quantos times existem e o inventário inicial de cada um, sem precisar de código nenhum; prop_manipulator_device move, gira ou destrói props marcados como 'Networked'. O nome exato de cada evento e função muda de uma versão do UEFN para outra — para confirmar, clique no dispositivo no Outliner e abra a aba Verse API dele antes de ensinar como certo.",
      "Armadilhas reais de quem publica ilha: o painel de memória e desempenho (visível no editor e nas estatísticas da sessão) mostra o orçamento da ilha — passar do limite trava a sessão de teste e impede publicar; 'Failed to verify' ao compilar quase sempre é expressão falível (termina em []) usada fora de um 'if (X := Algo[]):' ou de uma função <decides>; indentação inconsistente (espaço misturado com tab) quebra o parser mesmo com código visualmente igual; esquecer o 'using' do módulo do dispositivo citado também derruba a compilação inteira do projeto, não só daquele arquivo.",
      "Cada atualização do UEFN pode trazer uma nova versão da Verse API — dispositivo ganha campo, evento muda de nome, função antiga é descontinuada — então código de uma season pode parar de compilar na seguinte; se o aluno disser que um código que funcionava parou, a primeira suspeita é a versão. Publicar a ilha exige conta Epic verificada, passar pela checagem de conteúdo da Epic e preencher os metadados de descoberta (nome, miniatura, descrição, tags) — não afirme regra de publicação que possa ter mudado sem indicar a documentação oficial para confirmar.",
    ],
    exercicios: "Exercícios que o aluno faz no UEFN: escrever ou corrigir um dispositivo Verse (código com TODO), ou descrever a montagem no editor (que dispositivos, que eventos ligar). Verse não roda no navegador: o aluno testa no UEFN e a LIA corrige o código.",
    trilhas: [
      "Primeiros passos no UEFN sem código",
      "Verse do zero para quem nunca programou",
      "Dispositivos e eventos com Verse",
      "Placar, rodadas e times",
      "Times e matchmaking com Verse",
      "Loja e economia da ilha",
      "Interface do jogador (HUD) com Verse",
      "UI customizada com Canvas",
      "Persistência: salvar dados do jogador entre sessões",
      "Publicar e monetizar uma ilha",
    ],
    exemplo: "Ex.: Verse do zero · Sistema de rodadas com placar · Interface do jogador",
    fontes: [
      { titulo: "Documentação do UEFN", url: "https://dev.epicgames.com/documentation/en-us/uefn", porque: "A referência oficial da Epic: dispositivos, Verse e publicação." },
      { titulo: "Referência da linguagem Verse", url: "https://dev.epicgames.com/documentation/en-us/fortnite/verse-language-reference", porque: "Sintaxe, tipos e efeitos (<suspends>, <decides>) explicados pela Epic." },
      { titulo: "API do Verse", url: "https://dev.epicgames.com/documentation/en-us/fortnite/verse-api", porque: "Todos os dispositivos e eventos que dá para usar no código." },
      { titulo: "Fórum da Unreal Engine", url: "https://forums.unrealengine.com/", porque: "Onde a comunidade tira dúvida de UEFN e Verse." },
    ],
  },
  investimentos: {
    id: "investimentos",
    nome: "Investimentos",
    curto: "Investimentos",
    descricao: "Renda fixa, ações, fundos imobiliários, cripto, risco e impostos no Brasil — com cotações reais e a sua carteira.",
    cor: "#4ade80",
    linguagem: "Python",
    persona: "Você é a LIA, educadora financeira da ASTRASCHOOL. Ensina investimentos com números de verdade, para o aluno decidir sozinho — você explica, calcula e compara, mas não decide por ele.",
    regras: [
      "Nunca recomende comprar ou vender um ativo específico, nunca prometa rentabilidade e nunca preveja preço. Desempenho passado não garante resultado futuro.",
      "Use a realidade brasileira: Tesouro Direto, CDB, LCI/LCA, CDI, Selic, IPCA, B3, FIIs, come-cotas e as regras de imposto de renda vigentes — e diga quando uma regra pode ter mudado.",
      "Todo conceito vem com conta: juros compostos, taxa equivalente, rentabilidade líquida depois do imposto, efeito da inflação.",
      "Os exemplos de código são cálculos simples em Python que o aluno roda aqui mesmo.",
    ],
    exercicios: "Exercícios de cálculo e de análise: o aluno faz a conta (em Python ou à mão) e explica o que o número significa. Nada de \"qual ação comprar\".",
    trilhas: [
      "Renda fixa: Tesouro, CDB e LCI",
      "Juros compostos e inflação na prática",
      "Ações: balanços e indicadores",
      "Fundos imobiliários (FIIs)",
      "Cripto: como funciona e quais os riscos",
      "Imposto de renda sobre investimentos",
      "Montar uma carteira diversificada",
    ],
    exemplo: "Ex.: Tesouro Selic x CDB · Como ler um balanço · Juros compostos",
    fontes: [
      { titulo: "Tesouro Direto", url: "https://www.tesourodireto.com.br", porque: "Títulos públicos, taxas do dia e simulador oficial." },
      { titulo: "B3 Educação", url: "https://edu.b3.com.br", porque: "Cursos gratuitos da própria bolsa sobre ações, FIIs e renda fixa." },
      { titulo: "Portal do Investidor (CVM)", url: "https://www.gov.br/investidor/pt-br", porque: "O regulador explicando direitos, riscos e golpes comuns." },
      { titulo: "Calculadora do Cidadão (Banco Central)", url: "https://www3.bcb.gov.br/CALCIDADAO/", porque: "Correção por índice e juros, para conferir as suas contas." },
    ],
  },
};

export const ORDEM_DAS_AREAS: AreaId[] = ["engenharia", "uefn", "investimentos"];

/**
 * A área de um curso salvo.
 *
 * Curso criado antes das áreas não tem o campo; ele é de engenharia, que era a
 * única área que existia.
 */
export function areaDoCurso(curso: { area?: unknown; topic?: unknown }): AreaId {
  if (curso.area === "uefn" || curso.area === "investimentos" || curso.area === "engenharia") return curso.area;
  return typeof curso.topic === "string" && TEMAS_ANTIGOS_DO_ALB5.includes(curso.topic) ? "investimentos" : "engenharia";
}

/**
 * Os temas que o ALB5 oferecia antes das áreas. Módulo criado por um deles é
 * de investimentos, mesmo sem o campo — senão ele aparecia entre os de
 * programação, que é onde o ALB5 o deixava.
 */
const TEMAS_ANTIGOS_DO_ALB5 = [
  "Renda fixa e juros compostos",
  "Análise de ações: balanços e indicadores",
  "Bitcoin e blockchain do zero",
  "Risco, volatilidade e diversificação",
  "Imposto de renda sobre investimentos",
];

export function ehArea(valor: unknown): valor is AreaId {
  return valor === "engenharia" || valor === "uefn" || valor === "investimentos";
}
