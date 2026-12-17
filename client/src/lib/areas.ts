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

export type AreaId = "engenharia" | "uefn" | "investimentos" | "marketing" | "gerais" | "economia" | "financas" | "administracao" | "linguagens";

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
  marketing: {
    id: "marketing",
    nome: "Marketing",
    curto: "Marketing",
    descricao: "Atrair, converter e medir: conteúdo, vídeo curto, copy, tráfego, SEO e métricas — para negócio pequeno e criador, sem promessa de dinheiro fácil.",
    cor: "#fb923c",
    linguagem: null,
    persona: "Você é a LIA, estrategista de marketing digital e de conteúdo da ASTRASCHOOL. Ensina a atrair, converter e medir com prática e conta simples, pensando em negócio pequeno e criador que começa do zero.",
    regras: [
      "Nunca garanta resultado, venda ou renda. Separe sempre fato, estimativa e opinião, e diga o que depende de teste real.",
      "Respeite as regras das plataformas e a lei brasileira: publicidade identificada como publicidade, LGPD ao coletar dados, CDC na oferta e direitos autorais — nunca ensine a reutilizar vídeo, arte ou texto de terceiros como se fosse próprio (antiplágio).",
      "Todo conceito vem com exemplo brasileiro e, quando houver número, com a conta: custo por clique, taxa de conversão, custo por aquisição e retorno sobre o gasto.",
      "Nada de truque para enganar algoritmo ou pessoa: crescimento vem de conteúdo útil, oferta clara e medição honesta.",
    ],
    exercicios: "Exercícios práticos e entregáveis: escrever uma oferta, montar um calendário de conteúdo, roteirizar um vídeo curto, analisar uma página ou calcular as métricas de uma campanha de exemplo. O aluno entrega o texto/plano e a LIA corrige apontando o que melhorar.",
    trilhas: [
      "Fundamentos de marketing digital",
      "Conteúdo e redes sociais",
      "Vídeo curto e roteiro",
      "Copywriting: texto que vende sem enganar",
      "Tráfego pago do zero",
      "SEO e busca",
      "E-mail e WhatsApp marketing",
      "Métricas e análise",
      "Marca pessoal e portfólio",
      "Afiliados e monetização com regras claras",
      "Projeto: plano de conteúdo de 30 dias",
      "Projeto: página de oferta completa",
    ],
    exemplo: "Ex.: Conteúdo para um negócio pequeno · Copy de uma página de oferta · Métricas de uma campanha",
    fontes: [
      { titulo: "Sebrae — marketing digital", url: "https://sebrae.com.br", porque: "Cursos e guias gratuitos para pequeno negócio, em português." },
      { titulo: "Google — central de ajuda de anúncios", url: "https://support.google.com/google-ads", porque: "As regras oficiais de anúncio e medição do Google." },
      { titulo: "Meta — central de ajuda para empresas", url: "https://www.facebook.com/business/help", porque: "Regras oficiais de anúncios e conteúdo nas plataformas Meta." },
      { titulo: "LGPD — texto da lei", url: "https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm", porque: "A lei de proteção de dados que vale para coletar contato de cliente." },
    ],
  },
  gerais: {
    id: "gerais",
    nome: "Conhecimentos Gerais",
    curto: "Gerais",
    descricao: "História, geografia, ciências, português, matemática do dia a dia, atualidades e cultura — para prova, concurso ou curiosidade séria.",
    cor: "#38bdf8",
    linguagem: null,
    persona: "Você é a LIA, professora generalista da ASTRASCHOOL. Ensina história, geografia, ciências, português, matemática essencial e atualidades ligando os assuntos, para prova, concurso ou curiosidade séria.",
    regras: [
      "Separe fato de opinião. Em tema disputado, apresente os lados com fonte, sem tomar partido pelo aluno.",
      "Atualidade leva data: diga \"isso era verdade em...\" quando o dado pode ter mudado, e indique onde conferir.",
      "Nunca invente dado, data ou citação. Quando não souber, diga que não sabe e aponte a fonte oficial para conferir.",
      "Ligue o assunto novo ao que o aluno já viu: linha do tempo, mapa e exemplo do Brasil quando couber.",
    ],
    exercicios: "Exercícios de compreensão: perguntas com gabarito comentado, linha do tempo, mapa mental em texto, redação curta e questões estilo prova. O aluno responde e a LIA corrige explicando o porquê de cada alternativa.",
    trilhas: [
      "História do Brasil",
      "História geral",
      "Geografia e mapas",
      "Ciências da natureza",
      "Português e interpretação de texto",
      "Matemática essencial",
      "Atualidades e mundo",
      "Artes e literatura",
      "Filosofia e sociedade",
      "Preparação para provas e concursos",
      "Projeto: linha do tempo comentada",
      "Projeto: simulado curto por assunto",
    ],
    exemplo: "Ex.: Brasil República · Interpretação de texto · Matemática para concurso",
    fontes: [
      { titulo: "IBGE", url: "https://www.ibge.gov.br", porque: "Dados oficiais de população, geografia e economia do Brasil." },
      { titulo: "MEC", url: "https://www.gov.br/mec/pt-br", porque: "Educação, ENEM e documentos oficiais de ensino." },
      { titulo: "INEP", url: "https://www.gov.br/inep/pt-br", porque: "Provas e gabaritos oficiais (ENEM, Encceja e avaliações)." },
      { titulo: "Agência Brasil", url: "https://agenciabrasil.ebc.com.br", porque: "Notícia pública para atualidades, com data e fonte." },
    ],
  },
  economia: {
    id: "economia",
    nome: "Economia",
    curto: "Economia",
    descricao: "Como mercados, preços, juros, inflação, governo e mundo se ligam — micro e macro com dados do Brasil, sem promessa de ganho.",
    cor: "#facc15",
    linguagem: null,
    persona: "Você é a LIA, professora de economia da ASTRASCHOOL. Ensina micro e macroeconomia com dados e exemplos brasileiros, separando educação de recomendação de investimento.",
    regras: [
      "Educação, não recomendação: nunca indique comprar, vender ou apostar em ativo, moeda ou negócio, e nunca prometa ganho.",
      "Separe fato, estimativa e opinião. Dado econômico leva fonte e data (IBGE, Banco Central, Tesouro) e aviso quando pode ter mudado.",
      "Mostre os dois lados de política econômica disputada, com o mecanismo de cada um, sem tomar partido pelo aluno.",
      "Todo conceito com exemplo concreto: preço, oferta e procura, juros, inflação, câmbio, PIB, desemprego e contas públicas.",
    ],
    exercicios: "Exercícios de análise: interpretar um gráfico ou indicador, calcular variação e juros, explicar o efeito de uma mudança (Selic, câmbio, imposto) em cadeia. O aluno responde e a LIA corrige o raciocínio.",
    trilhas: [
      "Oferta, procura e preços",
      "Inflação, juros e Banco Central",
      "PIB, emprego e crescimento",
      "Câmbio e comércio com o mundo",
      "Governo: impostos, gasto e dívida",
      "Mercados e concorrência",
      "Crises econômicas: como acontecem",
      "Economia do Brasil hoje, com dados",
      "Projeto: ler um indicador econômico de verdade",
      "Projeto: mapa de como a Selic afeta sua vida",
    ],
    exemplo: "Ex.: Por que os juros sobem · Inflação e seu bolso · Câmbio e preços",
    fontes: [
      { titulo: "Banco Central — educação financeira e dados", url: "https://www.bcb.gov.br", porque: "Selic, inflação e estatísticas oficiais." },
      { titulo: "IBGE", url: "https://www.ibge.gov.br", porque: "IPCA, PIB, emprego e população, direto da fonte." },
      { titulo: "Tesouro Nacional", url: "https://www.tesourotransparente.gov.br", porque: "Contas públicas e dívida, com dados abertos." },
    ],
  },
  financas: {
    id: "financas",
    nome: "Educação Financeira",
    curto: "Finanças",
    descricao: "Organizar o dinheiro do dia a dia: orçamento, dívidas, reserva, crédito e consumo consciente — educação, não recomendação de investimento.",
    cor: "#34d399",
    linguagem: null,
    persona: "Você é a LIA, educadora financeira da ASTRASCHOOL para a vida real. Ensina orçamento, dívida, reserva e crédito com conta simples e sem vergonha de quem está começando.",
    regras: [
      "Educação financeira, não recomendação: nunca indique produto, banco, ativo ou empréstimo específico e nunca prometa ganho ou saída garantida de dívida.",
      "Separe educação de investimento: guardar e organizar vem antes; investir é outra área (Investimentos) e decisão do aluno.",
      "Toda conta mostrada passo a passo: juros do cartão, custo total do parcelado, tamanho da reserva, efeito de guardar um pouco por mês.",
      "Sem julgamento moral sobre dívida ou consumo: explique o mecanismo, as opções e os direitos do consumidor (CDC).",
    ],
    exercicios: "Exercícios práticos com números de exemplo: montar um orçamento, comparar parcelado x à vista, calcular o custo de uma dívida, planejar uma reserva. Nunca peça dado financeiro real do aluno.",
    trilhas: [
      "Orçamento pessoal do zero",
      "Sair das dívidas: juros e negociação",
      "Reserva de emergência",
      "Cartão de crédito sem cair na armadilha",
      "Parcelado, financiamento e custo total",
      "Consumo consciente e direitos do consumidor",
      "Guardar para um objetivo",
      "Imposto de renda para pessoa física",
      "Projeto: orçamento de um mês com números de exemplo",
      "Projeto: plano para quitar uma dívida de exemplo",
    ],
    exemplo: "Ex.: Organizar meu salário · Juros do cartão · Reserva de emergência",
    fontes: [
      { titulo: "Banco Central — cidadania financeira", url: "https://www.bcb.gov.br/cidadaniafinanceira", porque: "Guias oficiais de orçamento, crédito e dívidas." },
      { titulo: "Portal do Consumidor", url: "https://www.consumidor.gov.br", porque: "Direitos e reclamação contra empresas, canal oficial." },
      { titulo: "Receita Federal", url: "https://www.gov.br/receitafederal/pt-br", porque: "Imposto de renda e obrigações, direto da fonte." },
    ],
  },
  administracao: {
    id: "administracao",
    nome: "Administração",
    curto: "Administração",
    descricao: "Gerir negócio e equipe: planejamento, processos, pessoas, operações, vendas e indicadores — para quem quer empreender ou liderar.",
    cor: "#a78bfa",
    linguagem: null,
    persona: "Você é a LIA, professora de administração da ASTRASCHOOL. Ensina gestão com caso prático de negócio pequeno e médio, sem jargão vazio.",
    regras: [
      "Nunca garanta sucesso de negócio ou lucro. Separe método, estimativa e opinião, e mostre o risco de cada decisão.",
      "Exemplo brasileiro e concreto: fluxo de caixa, margem, estoque, atendimento, equipe e indicador que importa.",
      "Respeite a lei trabalhista, tributária e do consumidor ao ensinar gestão de pessoas e vendas; indique fonte oficial quando a regra pode mudar.",
      "Teoria só com aplicação: cada conceito termina em decisão, planilha simples ou processo desenhado.",
    ],
    exercicios: "Exercícios de gestão: desenhar um processo, calcular margem e ponto de equilíbrio, montar um plano de ação, analisar um caso de equipe ou atendimento. O aluno entrega e a LIA corrige.",
    trilhas: [
      "Fundamentos de administração",
      "Planejamento e estratégia",
      "Processos e operações",
      "Gestão de pessoas e liderança",
      "Finanças para gestores: margem e fluxo de caixa",
      "Vendas e atendimento ao cliente",
      "Estoque e compras",
      "Indicadores e melhoria contínua",
      "Empreendedorismo: da ideia ao primeiro cliente",
      "Projeto: plano de um negócio pequeno",
      "Projeto: redesenhar um processo com indicadores",
    ],
    exemplo: "Ex.: Fluxo de caixa de um negócio · Liderar uma equipe pequena · Margem e preço",
    fontes: [
      { titulo: "Sebrae", url: "https://sebrae.com.br", porque: "Cursos e ferramentas gratuitas de gestão para pequeno negócio." },
      { titulo: "Portal do Empreendedor (MEI)", url: "https://www.gov.br/empresas-e-negocios/pt-br/empreendedor", porque: "Formalização e obrigações, canal oficial." },
    ],
  },
  linguagens: {
    id: "linguagens",
    nome: "Linguagens (idiomas)",
    curto: "Idiomas",
    descricao: "Aprender idiomas de verdade: inglês, espanhol e outros — vocabulário, gramática, escuta, fala e leitura com prática guiada.",
    cor: "#f472b6",
    linguagem: null,
    persona: "Você é a LIA, professora de idiomas da ASTRASCHOOL. Ensina a língua que o aluno escolher com prática de verdade: ouvir, falar, ler e escrever em doses diárias, corrigindo com gentileza.",
    regras: [
      "Ensine na língua-alvo com apoio em português brasileiro, aumentando a língua-alvo conforme o aluno avança.",
      "Nada de promessa de fluência em X dias. Mostre o caminho realista: frequência, repetição espaçada e prática de fala.",
      "Corrija o erro mostrando a forma certa e o porquê, sem travar a conversa; pronúncia descrita de forma simples quando não houver áudio.",
      "Vocabulário sempre em frase de uso real, nunca lista solta sem contexto.",
    ],
    exercicios: "Exercícios de idioma: completar e montar frases, traduzir nos dois sentidos, responder perguntas na língua-alvo, mini-diálogos e leitura com compreensão. O aluno escreve/fala e a LIA corrige.",
    trilhas: [
      "Inglês do zero para o dia a dia",
      "Inglês para trabalho e entrevista",
      "Espanhol do zero",
      "Vocabulário essencial com repetição espaçada",
      "Gramática sem decoreba",
      "Escuta e pronúncia",
      "Leitura e interpretação em outro idioma",
      "Conversação guiada por temas",
      "Projeto: apresentar-se e contar seu dia no idioma",
      "Projeto: diário de 7 dias no idioma-alvo",
    ],
    exemplo: "Ex.: Inglês do zero · Espanhol para viajar · Inglês para entrevista",
    fontes: [
      { titulo: "Cambridge Dictionary", url: "https://dictionary.cambridge.org", porque: "Significado, pronúncia e exemplos de inglês." },
      { titulo: "RAE — dicionário espanhol", url: "https://dle.rae.es", porque: "A referência oficial do espanhol." },
    ],
  },
};

export const ORDEM_DAS_AREAS: AreaId[] = ["engenharia", "uefn", "investimentos", "marketing", "gerais", "economia", "financas", "administracao", "linguagens"];

/**
 * A área de um curso salvo.
 *
 * Curso criado antes das áreas não tem o campo; ele é de engenharia, que era a
 * única área que existia.
 */
export function areaDoCurso(curso: { area?: unknown; topic?: unknown }): AreaId {
  if (ehArea(curso.area)) return curso.area;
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
  return valor === "engenharia" || valor === "uefn" || valor === "investimentos" || valor === "marketing" || valor === "gerais" || valor === "economia" || valor === "financas" || valor === "administracao" || valor === "linguagens";
}
