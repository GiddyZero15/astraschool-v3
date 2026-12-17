import { completeWithLia } from "./liaRuntime";
import { motorMaisForte } from "./modoCriador";
import { catalogoDeMotoresAtual } from "./motoresCatalogo";
import {
  avisosDeSeguranca,
  extrairCriacaoDoTexto,
  type CriacaoGdz,
  type TipoCriacaoGdz,
} from "./gdz";

/**
 * GDZ — o gerador vivo da área do criador.
 *
 * Motor novo, escrito do zero para criar software a partir do pedido da
 * pessoa: ferramenta e bloco rodam na hora numa sandbox isolada; plugin sai
 * como projeto completo e exportável, para a pessoa baixar e instalar por
 * conta própria. Não recicla prompt nem schema do Atlas/LIA — reaproveita só
 * a infraestrutura provada: a chave da própria pessoa e a fila de motores
 * com catálogo vivo e troca automática (`completeWithLia`), pedindo o motor
 * gratuito mais forte disponível agora (`motorMaisForte`).
 *
 * Honestidade, sem letra miúda:
 * - o GDZ não cria o VS Code da Microsoft nem qualquer programa de terceiros;
 * - não instala nada e não publica em loja nenhuma — plugin é projeto para
 *   exportar, e a instalação é manual, feita pela pessoa;
 * - ferramenta/bloco rodam em sandbox isolada, sem rede (salvo pedido
 *   explícito), sem armazenamento e sem chave;
 * - cada geração gasta pedido da cota da chave da pessoa — inclusive as
 *   tentativas de conserto e cada troca de motor que a fila fizer no meio
 *   (motor fora do ar ou resposta vazia também conta na cota);
 * - a qualidade do que sai depende do modelo que a chave alcança: motor
 *   gratuito menor erra mais, e é por isso que existe o ciclo
 *   criar → validar → corrigir antes de guardar qualquer coisa.
 */

export type EtapaGdz = "gerando" | "validando" | "corrigindo" | "pronto";

export type MensagemGdz = { role: "system" | "user"; content: string };

export type ResultadoGeracaoGdz = {
  criacao: CriacaoGdz;
  /** Rodadas de geração (1 + consertos). Trocas de motor dentro da fila
   * também gastam cota e não são contadas aqui — a tela diz isso. */
  pedidosUsados: number;
  modelo: string;
  avisos: string[];
};

/** Tentativas no total: a primeira criação + até duas de conserto. */
const TENTATIVAS_MAXIMAS = 3;
/** Quanto da resposta inválida volta para o motor na hora do conserto. */
const LIMITE_RESPOSTA_NO_CONSERTO = 6_000;

const SCHEMA =
  '{"nome": string, "descricao": string, "tipo": "ferramenta" | "plugin" | "bloco", ' +
  '"entrada": string, "arquivos": [{"caminho": string, "conteudo": string}]}';

function regrasDeFormato(tipo: TipoCriacaoGdz): string {
  return [
    "FORMATO DA RESPOSTA — regra absoluta:",
    "- Responda SOMENTE com um objeto JSON válido, sem markdown, sem cercas de código e sem texto antes ou depois.",
    `- Schema exato: ${SCHEMA}`,
    `- "tipo" deve ser exatamente "${tipo}".`,
    '- "entrada" é o caminho do arquivo principal e precisa ser um dos caminhos de "arquivos".',
    '- Caminhos relativos, com barras normais (ex.: "index.html", "src/extension.js"), sem ".." e sem caminho absoluto.',
    '- Todo o código vai dentro de "conteudo", completo e funcional: nada de "...", "resto do código", TODO ou função vazia fingindo que funciona.',
    "- Nome curto e claro em português; descrição de uma ou duas frases dizendo o que a criação faz.",
    "- Enxuto para caber numa resposta só: ferramenta/bloco com no máximo ~500 linhas no total (um index.html bem feito vale mais que cinco arquivos cortados no meio); plugin com no máximo ~8 arquivos. Resposta cortada no meio é criação perdida.",
    "- Nenhum segredo embutido: nada de chave de API, senha ou dado pessoal inventado no código.",
  ].join("\n");
}

function regrasDePagina(tipo: "ferramenta" | "bloco", permitirRede: boolean): string {
  const linhas = [
    tipo === "ferramenta"
      ? "TIPO FERRAMENTA — roda na hora, autocontida:"
      : "TIPO BLOCO — peça pequena e focada, roda na hora, autocontida:",
    '- "entrada" é "index.html" e esse arquivo é uma página completa e funcional sozinha: <!DOCTYPE html>, <html lang="pt-BR">, CSS dentro de <style> e JavaScript dentro de <script> no próprio arquivo. Arquivos locais extras (ex.: "estilo.css", "app.js") só se ajudarem de verdade, referenciados por caminho relativo.',
  ];
  if (tipo === "bloco") {
    linhas.push(
      "- Um bloco faz UMA coisa bem feita: sem navegação própria, sem telas escondidas, ocupando bem qualquer largura em que for encaixado, do celular ao monitor.",
    );
  }
  if (permitirRede) {
    linhas.push(
      "- Rede permitida neste pedido: pode usar CDN pública conhecida e chamadas de rede quando forem essenciais ao que foi pedido, mas a página precisa continuar abrindo e explicando o erro em português se a rede falhar. Nunca embuta chave ou segredo; se um serviço exige chave, esta criação não serve para ele.",
    );
  } else {
    linhas.push(
      "- Sem rede: nada de CDN, fonte externa, imagem externa, fetch, XMLHttpRequest, WebSocket ou link para fora. Tudo o que a página precisa está nos arquivos entregues.",
    );
  }
  linhas.push(
    "- Sem localStorage, sessionStorage, cookies ou IndexedDB: a sandbox é isolada e o estado vive na memória da página; se algo precisa ser guardado, ofereça exportar e importar texto ou arquivo pela própria interface.",
    "- Sem chave de API e sem pedir chave à pessoa.",
    "- Funciona de verdade: todo botão faz o que promete, as entradas são validadas, os erros aparecem em português claro na tela e os estados vazios têm explicação.",
    "- Acessível e legível: contraste AA (texto normal com pelo menos 4.5:1), foco visível ao navegar por teclado, alvos de toque com pelo menos 44px, rótulos ligados aos campos e texto legível no celular sem precisar de zoom.",
    "- Interface em português brasileiro.",
  );
  return linhas.join("\n");
}

function regrasDePlugin(permitirRede: boolean): string {
  const linhas = [
    "TIPO PLUGIN — projeto completo e exportável:",
    "- Entregue o projeto inteiro, pronto para a pessoa baixar, ler e instalar por conta própria: código-fonte completo, manifesto e configuração, e um README.md com o que é, os requisitos, a instalação passo a passo, como usar e como desinstalar.",
    '- Se o pedido é uma extensão do VS Code: "package.json" válido de extensão (name, publisher, version, engines.vscode, activationEvents e contributes coerentes com o código), o código da extensão completo (ex.: "extension.js" em JavaScript puro, sem etapa de build obrigatória — ou com o build explicado no README) e "entrada" apontando para o arquivo principal do projeto.',
    "- Honestidade: você NÃO instala nada, NÃO publica em loja nem marketplace e NÃO cria o VS Code da Microsoft nem qualquer programa de terceiros. O README deixa claro que a instalação é manual, feita pela pessoa, e o que ela precisa ter antes de começar.",
    "- Sem segredo embutido, sem telemetria escondida e sem baixar ou executar código remoto sem dizer isso no README.",
  ];
  linhas.push(
    permitirRede
      ? "- Rede permitida neste pedido: chamadas de rede só onde o pedido exige, declaradas no README, com erro tratado e explicado — e nunca com chave ou segredo embutido."
      : "- Sem chamadas de rede escondidas: se o plugin não precisa de rede para o que foi pedido, ele não chama rede nenhuma.",
  );
  linhas.push(
    "- Código comentado nos trechos importantes, em português; mensagens para a pessoa em português quando o destino permite.",
    "- Se o destino do plugin não estiver claro no pedido, escolha o mais provável pelo que foi pedido e declare a escolha no README — não devolva um projeto genérico que não instala em lugar nenhum.",
  );
  return linhas.join("\n");
}

function regrasDeEdicao(): string {
  return [
    "EDIÇÃO — você está atualizando uma criação que já existe:",
    "- Os arquivos atuais vão na mensagem da pessoa. Devolva a criação INTEIRA atualizada no mesmo schema, com todos os arquivos, inclusive os que não mudaram.",
    "- Preserve o que já funciona: mude só o que o novo pedido pede e o que for necessário para isso continuar coerente. Não reescreva do zero, não renomeie arquivos sem necessidade e não remova recurso que a pessoa não pediu para remover.",
    '- Mantenha o mesmo "tipo". Nome e descrição podem melhorar se o pedido mudou o sentido da criação.',
  ].join("\n");
}

/**
 * As mensagens do GDZ para um pedido: system próprio do gerador (formato,
 * regras do tipo e, na edição, preservação do que funciona) e a mensagem da
 * pessoa — na edição, com os arquivos atuais inteiros para o motor enxergar
 * o que já existe antes de mexer.
 */
export function construirMensagensGdz(entrada: {
  pedido: string;
  tipo: TipoCriacaoGdz;
  atual?: CriacaoGdz;
  permitirRede?: boolean;
}): MensagemGdz[] {
  const permitirRede = entrada.permitirRede === true;
  const partesDoSystem = [
    "Você é o GDZ, o gerador vivo da área do criador do AstraSchool. Você cria software de verdade a partir do pedido da pessoa: ferramentas e blocos que rodam na hora numa sandbox isolada, e plugins como projeto completo para exportar e instalar por conta própria.",
    regrasDeFormato(entrada.tipo),
    entrada.tipo === "plugin"
      ? regrasDePlugin(permitirRede)
      : regrasDePagina(entrada.tipo, permitirRede),
  ];
  if (entrada.atual) partesDoSystem.push(regrasDeEdicao());

  const pedido = entrada.pedido.trim();
  const conteudoDoUsuario = entrada.atual
    ? [
        "A pessoa já tem esta criação e pediu uma mudança.",
        "",
        `Criação atual: "${entrada.atual.nome}" (tipo: ${entrada.atual.tipo}, versão ${entrada.atual.versao})`,
        `Pedido original: ${entrada.atual.pedidoOriginal}`,
        "Arquivos atuais (JSON):",
        JSON.stringify(entrada.atual.arquivos),
        "",
        "Novo pedido:",
        pedido,
        "",
        "Devolva a criação inteira atualizada, somente o JSON no schema combinado, preservando o que já funciona.",
      ].join("\n")
    : [
        `Pedido da pessoa (tipo: ${entrada.tipo}):`,
        pedido,
        "",
        "Crie agora e responda somente com o JSON no schema combinado.",
      ].join("\n");

  return [
    { role: "system", content: partesDoSystem.join("\n\n") },
    { role: "user", content: conteudoDoUsuario },
  ];
}

/** A mensagem de conserto: os erros da validação e a resposta que falhou. */
function mensagemDeConserto(erros: string[], respostaAnterior: string): MensagemGdz {
  const truncada =
    respostaAnterior.length > LIMITE_RESPOSTA_NO_CONSERTO
      ? `${respostaAnterior.slice(0, LIMITE_RESPOSTA_NO_CONSERTO)}\n[... resposta truncada aqui ...]`
      : respostaAnterior;
  return {
    role: "user",
    content: [
      "Sua resposta anterior não passou na validação da criação. Erros encontrados:",
      ...erros.map((erro) => `- ${erro}`),
      "",
      "Resposta anterior (pode estar truncada):",
      truncada,
      "",
      "Corrija TODOS os erros e devolva a criação completa de novo: SOMENTE o JSON válido no schema combinado, sem markdown e sem explicação. Não resuma o código — entregue os arquivos inteiros e funcionais. Se a resposta anterior foi cortada no meio, entregue uma versão mais enxuta que caiba inteira.",
    ].join("\n"),
  };
}

/**
 * Gera (ou edita) uma criação com o ciclo criar → validar → corrigir.
 *
 * A primeira chamada já pede o motor mais forte e usa `aceitar` para a fila
 * trocar de motor se a resposta vier fora do formato. Se mesmo assim a
 * validação reprovar, até duas chamadas de conserto levam os erros e a
 * resposta anterior de volta ao motor. Nada inválido é guardado: se as três
 * tentativas falharem, o erro diz quantos pedidos foram gastos.
 *
 * `chamar` é injetável para testar sem rede nem chave; sem ele, quem chama é
 * a infraestrutura provada da LIA, com a chave da própria pessoa.
 */
export async function gerarComGdz(entrada: {
  pedido: string;
  tipo: TipoCriacaoGdz;
  atual?: CriacaoGdz;
  permitirRede?: boolean;
  onEtapa?: (etapa: EtapaGdz, detalhe?: string) => void;
  signal?: AbortSignal;
  chamar?: (
    mensagens: MensagemGdz[],
  ) => Promise<{ text: string; model: string }>;
}): Promise<ResultadoGeracaoGdz> {
  const pedido = entrada.pedido.trim();
  if (!pedido) {
    throw new Error(
      "Descreva o que você quer criar: o pedido veio vazio, então nenhum pedido foi gasto.",
    );
  }

  const mensagens = construirMensagensGdz({
    pedido,
    tipo: entrada.tipo,
    atual: entrada.atual,
    permitirRede: entrada.permitirRede,
  });

  // A base que a validação usa para montar a criação final: numa criação
  // nova, o tipo e o pedido de agora; numa edição, a identidade da criação
  // que já existe, com a versão subindo e o novo pedido entrando no
  // histórico — o pedido original continua sendo o primeiro.
  const agora = Date.now();
  const base = entrada.atual
    ? {
        tipo: entrada.tipo,
        pedidoOriginal: entrada.atual.pedidoOriginal,
        id: entrada.atual.id,
        criadaEm: entrada.atual.criadaEm,
        atualizadaEm: agora,
        versao: entrada.atual.versao + 1,
        historico: [...entrada.atual.historico, { em: agora, pedido }],
      }
    : { tipo: entrada.tipo, pedidoOriginal: pedido };

  const chamar =
    entrada.chamar ??
    (async (mensagensDaVez: MensagemGdz[]) => {
      const resposta = await completeWithLia({
        task: "code",
        messages: mensagensDaVez,
        temperature: 0.35,
        maxTokens: 7000,
        model: motorMaisForte(catalogoDeMotoresAtual()),
        signal: entrada.signal,
        // Sem `aceitar` de propósito: com ele, cada motor da fila que
        // respondesse fora do formato queimaria um pedido da cota e a
        // resposta nunca chegaria ao ciclo de conserto daqui — que é quem
        // sabe devolver os erros ao motor. A fila continua trocando de
        // motor em falha de motor (fora do ar, vazia, lenta).
      });
      return { text: resposta.text, model: resposta.model };
    });

  let pedidosUsados = 0;
  let mensagensDaVez = mensagens;
  let ultimosErros: string[] = [];

  for (let tentativa = 1; tentativa <= TENTATIVAS_MAXIMAS; tentativa += 1) {
    entrada.signal?.throwIfAborted();
    if (tentativa === 1) {
      entrada.onEtapa?.(
        "gerando",
        entrada.atual ? "Editando a criação com o motor mais forte…" : "Criando com o motor mais forte…",
      );
    } else {
      entrada.onEtapa?.(
        "corrigindo",
        `A resposta veio fora do formato; pedindo o conserto (tentativa ${tentativa} de ${TENTATIVAS_MAXIMAS})…`,
      );
    }

    pedidosUsados += 1;
    const resposta = await chamar(mensagensDaVez);

    entrada.onEtapa?.("validando", "Conferindo o formato e a segurança da criação…");
    const resultado = extrairCriacaoDoTexto(resposta.text, base);
    if (resultado.ok) {
      entrada.onEtapa?.("pronto", "Criação validada e pronta para guardar.");
      return {
        criacao: resultado.criacao,
        pedidosUsados,
        modelo: resposta.model,
        avisos: avisosDeSeguranca(resultado.criacao),
      };
    }

    ultimosErros = resultado.erros;
    // O conserto parte das mensagens originais, não acumula consertos
    // anteriores: o motor vê o pedido, os erros de agora e a última
    // resposta — contexto limpo para corrigir de verdade.
    mensagensDaVez = [...mensagens, mensagemDeConserto(ultimosErros, resposta.text)];
  }

  throw new Error(
    `O GDZ tentou ${TENTATIVAS_MAXIMAS} vezes e a criação não passou na validação` +
      (ultimosErros.length ? ` (${ultimosErros.join("; ")})` : "") +
      `. Foram ${pedidosUsados} rodadas de geração na sua chave (trocas de motor da fila podem ter gasto pedidos extras) e nada foi guardado. ` +
      "Tente de novo daqui a pouco ou simplifique o pedido — motor gratuito menor erra mais no formato.",
  );
}
