import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  avisosDeSeguranca,
  entradasParaZip,
  estimarCustoGdz,
  guardarCriacoes,
  importarArquivosGdz,
  lerCriacoes,
  modelosIniciaisGdz,
  montarDocumentoSandbox,
  nomeDoZip,
  novaCriacao,
  SANDBOX_GDZ,
  type CriacaoGdz,
  type TipoCriacaoGdz,
} from "../lib/gdz";
import { gerarComGdz, type EtapaGdz } from "../lib/gdzMotor";
import { startJob } from "../lib/backgroundJobs";
import { useJob } from "../lib/useJob";
import { baixarZip } from "../lib/projectZip";
import { lerZip } from "../lib/lerZip";
import { cotaRestanteConhecida } from "../lib/cotaLia";
import "./gdz.css";

/**
 * GDZ — o gerador vivo da área do criador.
 *
 * Cria, recria e apaga abas, blocos e mini-ferramentas que rodam só dentro
 * de uma caixa isolada (iframe sandbox, sem acesso ao AstraSchool). Não é o
 * VS Code da Microsoft, não instala programa nenhum e nada roda fora da
 * caixa: para usar fora daqui, a pessoa exporta o .zip e abre onde quiser.
 * Cada geração gasta pedidos da cota da chave dela, e a qualidade depende
 * do modelo dessa chave — por isso o custo aparece antes, com confirmação
 * em dois passos, e os modelos iniciais e a criação em branco são grátis.
 */

const LIMITE_EDICAO_MANUAL = 200_000;

/**
 * A geração roda como trabalho em segundo plano (backgroundJobs), fora desta
 * tela: sair da página não interrompe, e voltar reencontra a etapa, a
 * criação pronta ou o erro. O controle de cancelamento e o último resultado
 * vivem aqui fora pelo mesmo motivo — o botão de cancelar precisa funcionar
 * também para quem voltou no meio da geração, e uma criação que não coube
 * no armazenamento precisa continuar na tela (com o aviso) em vez de sumir.
 */
const TRABALHO_GDZ = "gdz:gerar";
let controleDaGeracao: AbortController | null = null;
let ultimoResultadoGdz: { criacao: CriacaoGdz; guardou: boolean } | null = null;

const TEXTOS = {
  pt: {
    titulo: "GDZ — gerador vivo",
    selo: "ÁREA DO CRIADOR",
    intro:
      "Peça uma mini-ferramenta, um bloco ou um plugin exportável e o GDZ monta os arquivos aqui dentro. Exemplos: “quase um VS Code” (um editorzinho de código na caixa) ou um plugin para exportar em .zip e usar em outro lugar.",
    honestidadeTitulo: "O que o GDZ é — e o que não é",
    honestidade: [
      "Não é o VS Code da Microsoft nem nenhum programa de verdade: é uma caixa isolada dentro do AstraSchool.",
      "Não instala nada no seu aparelho e nada roda fora da caixa. Para levar para fora, exporte o .zip.",
      "Cada geração (criar, editar por conversa ou recriar) gasta pedidos da cota da sua chave. Modelos iniciais, criar em branco, duplicar, importar e exportar não gastam cota.",
      "A qualidade do resultado depende do modelo da sua chave: modelo fraco gera ferramenta fraca.",
      "A rede vem desligada: a criação só acessa a internet se você ligar a opção de rede.",
    ],
    criarTitulo: "Criar com a LIA",
    pedidoRotulo: "O que você quer criar?",
    pedidoPlaceholder: "Ex.: um editor de código simples, quase um VS Code, com abas e salvar no navegador",
    tipoRotulo: "Tipo de criação",
    tipos: { ferramenta: "Ferramenta", plugin: "Plugin exportável", bloco: "Bloco" } as Record<TipoCriacaoGdz, string>,
    tiposAjuda: {
      ferramenta: "Mini-ferramenta completa, roda na prévia da caixa.",
      plugin: "Pacote de arquivos para exportar em .zip e usar fora daqui.",
      bloco: "Pedaço pequeno e reaproveitável, roda na prévia da caixa.",
    } as Record<TipoCriacaoGdz, string>,
    redeRotulo: "Permitir rede nesta criação",
    redeAjuda:
      "Desligado é o padrão seguro. Ligado, o código gerado pode buscar dados na internet (e a prévia também, se você ligar lá). Só ligue se a ferramenta realmente precisar.",
    custo: (min: number, max: number) =>
      `Custo estimado: de ${min} a ${max} rodadas de geração na sua cota (criar + até 2 consertos se a resposta vier fora do formato). Se a fila trocar de motor no meio, cada troca também gasta um pedido.`,
    cotaRestante: (n: number) => `Cota conhecida restante hoje: ${n} pedido(s).`,
    gerar: "Gerar",
    confirmarGasto: (max: number) => `Confirmar gasto estimado (1 a ${max} rodadas) e gerar`,
    cancelarConfirmacao: "Voltar, sem gastar",
    cancelarGeracao: "Cancelar geração",
    etapas: {
      gerando: "Gerando os arquivos…",
      validando: "Validando o que foi gerado…",
      corrigindo: "Corrigindo problemas encontrados…",
      pronto: "Pronto.",
    } as Record<EtapaGdz, string>,
    geradoOk: (pedidos: number, modelo: string) =>
      `Criação pronta. Foram ${pedidos} rodada(s) de geração${modelo ? ` (modelo: ${modelo})` : ""}; trocas de motor da fila podem ter gasto pedidos extras da cota.`,
    geracaoCancelada:
      "Geração cancelada. Seu pedido continua aí e nada foi apagado — mas o pedido que já estava a caminho pode ter gasto cota.",
    erroGerar: "Não consegui gerar. Seu pedido continua aí para tentar de novo.",
    pedidoVazio: "Escreva o que você quer criar antes de gerar.",
    gratisTitulo: "Sem gastar cota",
    modelosBotao: "Adicionar modelos iniciais (grátis)",
    modelosAjuda: "Exemplos prontos para abrir, testar na caixa e exportar. Não gasta cota e só entra se você clicar.",
    brancoNomeRotulo: "Nome da criação em branco",
    brancoNomePlaceholder: "Ex.: minha ferramenta",
    brancoBotao: "Criar em branco (grátis)",
    brancoAjuda: "Começa com um index.html mínimo que você edita na mão, sem gastar cota.",
    brancoNomeVazio: "Dê um nome para a criação em branco.",
    brancoHtmlTitulo: "Minha ferramenta",
    brancoHtmlTexto: "Edite este arquivo na aba Arquivos e recarregue a prévia.",
    importarBotao: "Importar .zip",
    importarAjuda: "Traz de volta um .zip exportado do GDZ (ou arquivos parecidos). Não gasta cota.",
    importadoOk: (nome: string) => `“${nome}” importada e aberta.`,
    importarIgnorados: (ignorados: number, segredos: number) =>
      `Ficaram de fora ${ignorados} arquivo(s) ignorado(s) e ${segredos} com cara de segredo (segredo nunca é lido).`,
    erroImportar: "Não consegui importar esse .zip.",
    bibliotecaTitulo: "Suas criações",
    bibliotecaVazia: "Nenhuma criação ainda. Gere uma com a LIA, adicione os modelos iniciais, crie em branco ou importe um .zip.",
    abrir: (nome: string) => `Abrir ${nome}`,
    fecharAba: (nome: string) => `Fechar a aba ${nome}`,
    abasAbertas: "Criações abertas",
    versao: (v: number) => `versão ${v}`,
    atualizadaEm: (data: string) => `atualizada em ${data}`,
    previa: "Prévia",
    arquivos: "Arquivos",
    recarregarPrevia: "Recarregar prévia",
    previaTitulo: (nome: string) => `Prévia isolada de ${nome}`,
    redePreviaRotulo: "Permitir rede nesta prévia",
    redePreviaAjuda: "Desligado, a caixa não acessa a internet. Ligue só se a ferramenta precisar buscar dados fora.",
    pluginAviso:
      "Isto é um plugin exportável: ele não roda dentro do AstraSchool, nem na prévia. Exporte o .zip, leia o código e instale fora, na plataforma dele.",
    pluginSemPrevia:
      "Isto é um plugin exportável e não roda aqui dentro. Veja os arquivos e exporte o .zip para instalar fora.",
    verArquivos: "Ver os arquivos",
    avisosTitulo: "Avisos de segurança desta criação",
    acoesTitulo: "Ações",
    editarRotulo: "Editar por conversa",
    editarPlaceholder: "Ex.: deixa o fundo azul e adiciona um botão de limpar",
    editarBotao: "Pedir edição",
    editarConfirmar: (max: number) => `Confirmar gasto estimado (1 a ${max} rodadas) e editar`,
    recriarBotao: "Recriar do pedido original",
    recriarConfirmar: (max: number) => `Confirmar gasto estimado (1 a ${max} rodadas) e recriar`,
    redeEdicaoRotulo: "Permitir rede nesta edição/recriação",
    redeEdicaoAjuda:
      "Vale só para esta edição ou recriação. A prévia tem o interruptor dela, separado e desligado por padrão em cada criação.",
    recriarAjuda: "Gera de novo a partir do pedido original, substituindo os arquivos atuais.",
    semPedidoOriginal: "Esta criação não tem pedido original para recriar.",
    duplicarBotao: "Duplicar (grátis)",
    copiaSufixo: " (cópia)",
    exportarBotao: "Exportar .zip",
    apagarBotao: "Apagar",
    apagarPergunta: (nome: string) => `Apagar “${nome}” de vez? Não tem desfazer.`,
    apagarConfirmar: "Confirmar apagar",
    apagarCancelar: "Não apagar",
    apagadaOk: (nome: string) => `“${nome}” apagada.`,
    duplicadaOk: (nome: string) => `Cópia criada: “${nome}”.`,
    historicoTitulo: "Histórico de pedidos",
    arquivoEntrada: "entrada",
    editarManualBotao: "Editar na mão",
    salvarManualBotao: "Salvar edição",
    cancelarManualBotao: "Cancelar edição",
    manualRotulo: (caminho: string) => `Código de ${caminho}`,
    manualSalvo: "Edição salva e versão subida. A prévia já recarregou com a nova versão.",
    manualVazio: "O arquivo de entrada não pode ficar vazio.",
    naoGuardou:
      "Atenção: não coube no armazenamento deste aparelho. A criação está na tela e o cofre pode ter espelhado, mas exporte o .zip para não perder.",
    manualGrande: (limite: number) => `Arquivo grande demais para editar aqui (limite de ${limite.toLocaleString("pt-BR")} caracteres).`,
    manualSoEntrada: "Editando na mão não gasta cota. Salvar sobe a versão da criação.",
    nenhumaAberta: "Abra uma criação da lista para ver a prévia e os arquivos dela aqui.",
    pedidoOriginalRotulo: "Pedido original",
  },
  en: {
    titulo: "GDZ — living generator",
    selo: "CREATOR AREA",
    intro:
      "Ask for a mini-tool, a block, or an exportable plugin and GDZ builds the files right here. Examples: “almost a VS Code” (a tiny code editor inside the box) or a plugin to export as .zip and use elsewhere.",
    honestidadeTitulo: "What GDZ is — and what it is not",
    honestidade: [
      "It is not Microsoft's VS Code or any real program: it is an isolated box inside AstraSchool.",
      "It installs nothing on your device and nothing runs outside the box. To take it elsewhere, export the .zip.",
      "Each generation (create, edit by chat, or recreate) spends requests from your key's quota. Starter models, blank creations, duplicating, importing, and exporting spend no quota.",
      "Result quality depends on your key's model: a weak model makes a weak tool.",
      "Network is off by default: a creation only reaches the internet if you turn the network option on.",
    ],
    criarTitulo: "Create with LIA",
    pedidoRotulo: "What do you want to create?",
    pedidoPlaceholder: "E.g.: a simple code editor, almost a VS Code, with tabs and save in the browser",
    tipoRotulo: "Creation type",
    tipos: { ferramenta: "Tool", plugin: "Exportable plugin", bloco: "Block" } as Record<TipoCriacaoGdz, string>,
    tiposAjuda: {
      ferramenta: "A complete mini-tool, runs in the box preview.",
      plugin: "A file package to export as .zip and use outside here.",
      bloco: "A small reusable piece, runs in the box preview.",
    } as Record<TipoCriacaoGdz, string>,
    redeRotulo: "Allow network for this creation",
    redeAjuda:
      "Off is the safe default. On, the generated code may fetch data from the internet (and so may the preview, if you turn it on there). Only turn it on if the tool really needs it.",
    custo: (min: number, max: number) =>
      `Estimated cost: ${min} to ${max} generation rounds on your quota (create + up to 2 fixes if the reply comes back off-format). If the queue switches models midway, each switch also spends a request.`,
    cotaRestante: (n: number) => `Known quota left today: ${n} request(s).`,
    gerar: "Generate",
    confirmarGasto: (max: number) => `Confirm estimated spend (1 to ${max} rounds) and generate`,
    cancelarConfirmacao: "Go back, spend nothing",
    cancelarGeracao: "Cancel generation",
    etapas: {
      gerando: "Generating the files…",
      validando: "Validating what was generated…",
      corrigindo: "Fixing problems found…",
      pronto: "Done.",
    } as Record<EtapaGdz, string>,
    geradoOk: (pedidos: number, modelo: string) =>
      `Creation ready. ${pedidos} generation round(s) were used${modelo ? ` (model: ${modelo})` : ""}; queue model switches may have spent extra quota requests.`,
    geracaoCancelada:
      "Generation cancelled. Your request is still there and nothing was deleted — but the request already on its way may have spent quota.",
    erroGerar: "I could not generate it. Your request is still there so you can try again.",
    pedidoVazio: "Write what you want to create before generating.",
    gratisTitulo: "Without spending quota",
    modelosBotao: "Add starter models (free)",
    modelosAjuda: "Ready-made examples to open, try in the box, and export. Spends no quota and only appears if you click.",
    brancoNomeRotulo: "Blank creation name",
    brancoNomePlaceholder: "E.g.: my tool",
    brancoBotao: "Create blank (free)",
    brancoAjuda: "Starts with a minimal index.html you edit by hand, spending no quota.",
    brancoNomeVazio: "Give the blank creation a name.",
    brancoHtmlTitulo: "My tool",
    brancoHtmlTexto: "Edit this file in the Files tab and reload the preview.",
    importarBotao: "Import .zip",
    importarAjuda: "Bring back a .zip exported from GDZ (or similar files). Spends no quota.",
    importadoOk: (nome: string) => `“${nome}” imported and opened.`,
    importarIgnorados: (ignorados: number, segredos: number) =>
      `${ignorados} ignored file(s) and ${segredos} secret-looking file(s) were left out (secrets are never read).`,
    erroImportar: "I could not import that .zip.",
    bibliotecaTitulo: "Your creations",
    bibliotecaVazia: "No creations yet. Generate one with LIA, add the starter models, create a blank one, or import a .zip.",
    abrir: (nome: string) => `Open ${nome}`,
    fecharAba: (nome: string) => `Close the ${nome} tab`,
    abasAbertas: "Open creations",
    versao: (v: number) => `version ${v}`,
    atualizadaEm: (data: string) => `updated on ${data}`,
    previa: "Preview",
    arquivos: "Files",
    recarregarPrevia: "Reload preview",
    previaTitulo: (nome: string) => `Isolated preview of ${nome}`,
    redePreviaRotulo: "Allow network in this preview",
    redePreviaAjuda: "Off, the box cannot reach the internet. Turn it on only if the tool needs outside data.",
    pluginAviso:
      "This is an exportable plugin: it does not run inside AstraSchool, not even in the preview. Export the .zip, read the code, and install it outside, on its own platform.",
    pluginSemPrevia:
      "This is an exportable plugin and does not run in here. Look at the files and export the .zip to install it outside.",
    verArquivos: "See the files",
    avisosTitulo: "Security warnings for this creation",
    acoesTitulo: "Actions",
    editarRotulo: "Edit by chat",
    editarPlaceholder: "E.g.: make the background blue and add a clear button",
    editarBotao: "Ask for the edit",
    editarConfirmar: (max: number) => `Confirm estimated spend (1 to ${max} rounds) and edit`,
    recriarBotao: "Recreate from the original request",
    recriarConfirmar: (max: number) => `Confirm estimated spend (1 to ${max} rounds) and recreate`,
    redeEdicaoRotulo: "Allow network for this edit/recreate",
    redeEdicaoAjuda:
      "Applies only to this edit or recreate. The preview has its own switch, separate and off by default for each creation.",
    recriarAjuda: "Generates again from the original request, replacing the current files.",
    semPedidoOriginal: "This creation has no original request to recreate from.",
    duplicarBotao: "Duplicate (free)",
    copiaSufixo: " (copy)",
    exportarBotao: "Export .zip",
    apagarBotao: "Delete",
    apagarPergunta: (nome: string) => `Delete “${nome}” for good? There is no undo.`,
    apagarConfirmar: "Confirm delete",
    apagarCancelar: "Keep it",
    apagadaOk: (nome: string) => `“${nome}” deleted.`,
    duplicadaOk: (nome: string) => `Copy created: “${nome}”.`,
    historicoTitulo: "Request history",
    arquivoEntrada: "entry",
    editarManualBotao: "Edit by hand",
    salvarManualBotao: "Save edit",
    cancelarManualBotao: "Cancel edit",
    manualRotulo: (caminho: string) => `Code of ${caminho}`,
    manualSalvo: "Edit saved and version bumped. The preview already reloaded with the new version.",
    manualVazio: "The entry file cannot be empty.",
    naoGuardou:
      "Warning: it did not fit in this device's storage. The creation is on screen and the vault may have mirrored it, but export the .zip so you do not lose it.",
    manualGrande: (limite: number) => `File too large to edit here (limit of ${limite.toLocaleString("en-US")} characters).`,
    manualSoEntrada: "Hand editing spends no quota. Saving bumps the creation version.",
    nenhumaAberta: "Open a creation from the list to see its preview and files here.",
    pedidoOriginalRotulo: "Original request",
  },
};

type Textos = (typeof TEXTOS)["pt"];

function formatarData(valor: unknown, idioma: "pt" | "en"): string {
  const data = typeof valor === "number" ? new Date(valor) : new Date(String(valor ?? ""));
  if (Number.isNaN(data.getTime())) return String(valor ?? "");
  return data.toLocaleDateString(idioma === "pt" ? "pt-BR" : "en-US");
}

function htmlEmBranco(t: Textos, nome: string, idioma: "pt" | "en"): string {
  const titulo = nome
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
  return [
    "<!DOCTYPE html>",
    `<html lang="${idioma === "pt" ? "pt-BR" : "en"}">`,
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${titulo || t.brancoHtmlTitulo}</title>`,
    "<style>body{font-family:system-ui,sans-serif;margin:24px;line-height:1.5}</style>",
    "</head>",
    "<body>",
    `<h1>${titulo || t.brancoHtmlTitulo}</h1>`,
    `<p>${t.brancoHtmlTexto}</p>`,
    "</body>",
    "</html>",
    "",
  ].join("\n");
}

export function EspacoGdz({ idioma }: { idioma: "pt" | "en" }) {
  const t: Textos = TEXTOS[idioma];
  const [criacoes, setCriacoes] = useState<CriacaoGdz[]>(() => {
    try {
      return lerCriacoes();
    } catch {
      return [];
    }
  });
  const [abertas, setAbertas] = useState<string[]>([]);
  const [ativaId, setAtivaId] = useState<string | null>(null);
  const [abaInterna, setAbaInterna] = useState<"previa" | "arquivos">("previa");
  const [arquivoAtivo, setArquivoAtivo] = useState<string | null>(null);
  const [recargas, setRecargas] = useState<Record<string, number>>({});
  // Rede da prévia é por criação e nasce desligada em cada uma: ligar numa
  // não pode liberar a próxima que a pessoa abrir.
  const [redeNaPrevia, setRedeNaPrevia] = useState<Record<string, boolean>>({});
  const [redeNaEdicao, setRedeNaEdicao] = useState(false);

  const [pedido, setPedido] = useState("");
  const [tipo, setTipo] = useState<TipoCriacaoGdz>("ferramenta");
  const [permitirRede, setPermitirRede] = useState(false);
  const [armado, setArmado] = useState<null | "criar" | "editar" | "recriar">(null);
  const [editPedido, setEditPedido] = useState("");
  const [nomeEmBranco, setNomeEmBranco] = useState("");
  const [apagarConfirmando, setApagarConfirmando] = useState<string | null>(null);
  const [rascunhoManual, setRascunhoManual] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const importarRef = useRef<HTMLInputElement | null>(null);

  const ativa = useMemo(
    () => criacoes.find((c) => c.id === ativaId) ?? null,
    [criacoes, ativaId],
  );
  const custoCriar = estimarCustoGdz(tipo);
  const custoAtiva = ativa ? estimarCustoGdz(ativa.tipo) : null;
  const cota = cotaRestanteConhecida();
  const trabalho = useJob(TRABALHO_GDZ);
  const gerando = trabalho?.status === "rodando";
  // Erro e recado da geração vêm do trabalho (sobrevivem à troca de página);
  // os locais são das outras ações desta tela e têm preferência quando
  // acontecem depois — o efeito abaixo limpa os locais quando a geração
  // termina, para o resultado dela não ficar escondido atrás de um recado
  // antigo.
  const erroMostrado =
    erro ?? (trabalho?.status === "erro" ? (trabalho.error ?? t.erroGerar) : null);
  const statusMostrado =
    status ?? (trabalho?.status === "pronto" && trabalho.text ? trabalho.text : null);

  useEffect(() => {
    if (trabalho?.status !== "pronto" && trabalho?.status !== "erro") return;
    setErro(null);
    setStatus(null);
    if (trabalho.status !== "pronto") return;
    // A criação já foi guardada dentro do trabalho; aqui a tela relê a
    // biblioteca e abre o resultado — tenha ele terminado nesta tela ou
    // com a pessoa em outra página.
    const guardadas = (() => {
      try {
        return lerCriacoes();
      } catch {
        return [];
      }
    })();
    const resultado = ultimoResultadoGdz;
    const lista =
      resultado && !resultado.guardou && !guardadas.some((c) => c.id === resultado.criacao.id)
        ? [resultado.criacao, ...guardadas]
        : guardadas;
    setCriacoes(lista);
    const pronta =
      (resultado && lista.find((c) => c.id === resultado.criacao.id)) ??
      [...lista].sort((a, b) => b.atualizadaEm - a.atualizadaEm)[0];
    if (pronta) abrir(pronta.id);
    // abrir é estável o bastante para este efeito: ele só usa setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trabalho?.status, trabalho?.finishedAt]);

  // Atualização funcional: geração que termina depois de a pessoa mexer na
  // biblioteca não pode ressuscitar lista velha e apagar o que ela fez.
  function aplicar(transformar: (antes: CriacaoGdz[]) => CriacaoGdz[]) {
    setCriacoes((antes) => {
      const novaLista = transformar(antes);
      if (!guardarCriacoes(novaLista)) {
        // Fora do updater seria melhor, mas o aviso precisa do resultado da
        // gravação; setStatus com o mesmo texto é idempotente.
        queueMicrotask(() => setErro((atual) => atual ?? t.naoGuardou));
      }
      return novaLista;
    });
  }

  function abrir(id: string) {
    setAbertas((antes) => (antes.includes(id) ? antes : [...antes, id]));
    setAtivaId(id);
    setAbaInterna("previa");
    setArquivoAtivo(null);
    setRascunhoManual(null);
    setEditPedido("");
    setArmado(null);
    setApagarConfirmando(null);
    setRedeNaEdicao(false);
  }

  function fecharAba(id: string) {
    const restantes = abertas.filter((x) => x !== id);
    setAbertas(restantes);
    if (ativaId === id) setAtivaId(restantes[restantes.length - 1] ?? null);
  }

  function inserirOuSubstituir(criacao: CriacaoGdz) {
    aplicar((antes) =>
      antes.some((c) => c.id === criacao.id)
        ? antes.map((c) => (c.id === criacao.id ? criacao : c))
        : [criacao, ...antes],
    );
    abrir(criacao.id);
  }

  function gerar(modo: "criar" | "editar" | "recriar") {
    const texto =
      modo === "criar" ? pedido.trim() : modo === "editar" ? editPedido.trim() : (ativa?.pedidoOriginal ?? "").trim();
    if (!texto) {
      setErro(modo === "recriar" ? t.semPedidoOriginal : t.pedidoVazio);
      setArmado(null);
      return;
    }
    if (gerando) return;
    const controle = new AbortController();
    controleDaGeracao = controle;
    const tipoDaGeracao = modo === "criar" ? tipo : (ativa?.tipo ?? tipo);
    const atual = modo === "criar" || !ativa ? undefined : ativa;
    // O interruptor de rede da criação nova não vaza para edição: editar
    // e recriar têm o interruptor próprio, nas ações da criação aberta.
    const rede = modo === "criar" ? permitirRede : redeNaEdicao;
    setErro(null);
    setStatus(null);
    setArmado(null);
    // O trabalho vive fora do React e a criação é guardada dentro dele,
    // relendo a biblioteca na hora de guardar: sair da página no meio não
    // perde a geração nem apaga o que a pessoa fez na biblioteca enquanto
    // esperava. Clicar de novo com a mesma chave não duplica a chamada.
    void startJob(TRABALHO_GDZ, t.etapas.gerando, async (_onDelta, reporter) => {
      try {
        const resultado = await gerarComGdz({
          pedido: texto,
          tipo: tipoDaGeracao,
          ...(atual ? { atual } : {}),
          permitirRede: rede,
          onEtapa: (novaEtapa: EtapaGdz, detalhe?: string) => {
            reporter.setLabel(detalhe ?? t.etapas[novaEtapa]);
          },
          signal: controle.signal,
        });
        const antes = (() => {
          try {
            return lerCriacoes();
          } catch {
            return [];
          }
        })();
        const novaLista = antes.some((c) => c.id === resultado.criacao.id)
          ? antes.map((c) => (c.id === resultado.criacao.id ? resultado.criacao : c))
          : [resultado.criacao, ...antes];
        const guardou = guardarCriacoes(novaLista);
        ultimoResultadoGdz = { criacao: resultado.criacao, guardou };
        const avisos = resultado.avisos?.length ? ` ${resultado.avisos.join(" ")}` : "";
        const recado = `${t.geradoOk(resultado.pedidosUsados, resultado.modelo)}${avisos}`;
        return guardou ? recado : `${recado} ${t.naoGuardou}`;
      } catch (e) {
        const cancelado =
          controle.signal.aborted ||
          (e instanceof Error && (e.name === "AbortError" || /abort|cancel/i.test(e.message)));
        // A mensagem já vai pronta no erro do trabalho: quem voltar para a
        // página depois lê exatamente o que teria lido se tivesse ficado.
        throw new Error(
          cancelado
            ? t.geracaoCancelada
            : `${t.erroGerar}${e instanceof Error && e.message ? ` (${e.message})` : ""}`,
        );
      } finally {
        if (controleDaGeracao === controle) controleDaGeracao = null;
      }
    })
      .then(() => {
        // Só limpa o pedido se esta tela ainda for a que pediu; se a pessoa
        // saiu e voltou, o campo já nasceu vazio e nada se perde.
        if (modo === "criar") setPedido("");
        if (modo === "editar") setEditPedido("");
      })
      .catch(() => undefined);
    /* o pedido digitado fica onde está em caso de erro, para tentar de novo
       sem redigitar */
  }

  function adicionarModelos() {
    const modelos = modelosIniciaisGdz().filter(
      (m) => !criacoes.some((c) => c.id === m.id),
    );
    if (!modelos.length) return;
    aplicar((antes) => [...modelos.filter((m) => !antes.some((c) => c.id === m.id)), ...antes]);
    const primeira = modelos.find((m) => m.tipo !== "plugin") ?? modelos[0]!;
    abrir(primeira.id);
    setErro(null);
  }

  function criarEmBranco() {
    const nome = nomeEmBranco.trim();
    if (!nome) {
      setErro(t.brancoNomeVazio);
      return;
    }
    const criacao = novaCriacao({
      nome,
      descricao: "",
      tipo: "ferramenta",
      pedidoOriginal: "",
      entrada: "index.html",
      arquivos: [{ caminho: "index.html", conteudo: htmlEmBranco(t, nome, idioma) }],
    });
    inserirOuSubstituir(criacao);
    setNomeEmBranco("");
    setErro(null);
  }

  async function importar(arquivo: File) {
    setErro(null);
    setStatus(null);
    try {
      const resultado = await lerZip(arquivo);
      const nome = arquivo.name.replace(/\.zip$/i, "") || arquivo.name;
      const importacao = importarArquivosGdz(nome, resultado.candidatos);
      if (!importacao.ok) {
        setErro(`${t.erroImportar} ${importacao.erros.join(" ")}`);
        return;
      }
      inserirOuSubstituir(importacao.criacao);
      const fora =
        resultado.ignorados || resultado.segredos.length
          ? ` ${t.importarIgnorados(resultado.ignorados, resultado.segredos.length)}`
          : "";
      setStatus(`${t.importadoOk(importacao.criacao.nome)}${fora}`);
    } catch (e) {
      setErro(`${t.erroImportar}${e instanceof Error && e.message ? ` ${e.message}` : ""}`);
    }
  }

  function duplicar(criacao: CriacaoGdz) {
    const copia = novaCriacao({
      nome: `${criacao.nome}${t.copiaSufixo}`,
      descricao: criacao.descricao,
      tipo: criacao.tipo,
      pedidoOriginal: criacao.pedidoOriginal,
      entrada: criacao.entrada,
      arquivos: criacao.arquivos.map((a) => ({ caminho: a.caminho, conteudo: a.conteudo })),
    });
    inserirOuSubstituir(copia);
    setStatus(t.duplicadaOk(copia.nome));
  }

  function apagar(criacao: CriacaoGdz) {
    aplicar((antes) => antes.filter((c) => c.id !== criacao.id));
    setAbertas((antes) => antes.filter((id) => id !== criacao.id));
    if (ativaId === criacao.id) setAtivaId(null);
    setApagarConfirmando(null);
    setStatus(t.apagadaOk(criacao.nome));
  }

  function salvarManual(criacao: CriacaoGdz, caminho: string) {
    if (rascunhoManual === null) return;
    if (caminho === criacao.entrada && !rascunhoManual.trim()) {
      setErro(t.manualVazio);
      return;
    }
    if (rascunhoManual.length > LIMITE_EDICAO_MANUAL) {
      setErro(t.manualGrande(LIMITE_EDICAO_MANUAL));
      return;
    }
    const atualizada: CriacaoGdz = {
      ...criacao,
      arquivos: criacao.arquivos.map((a) =>
        a.caminho === caminho ? { ...a, conteudo: rascunhoManual } : a,
      ),
      versao: criacao.versao + 1,
      atualizadaEm: Date.now(),
    };
    aplicar((antes) => antes.map((c) => (c.id === criacao.id ? atualizada : c)));
    setRascunhoManual(null);
    setErro(null);
    setStatus(t.manualSalvo);
  }

  const arquivoMostrado = ativa
    ? (ativa.arquivos.find((a) => a.caminho === arquivoAtivo) ??
      ativa.arquivos.find((a) => a.caminho === ativa.entrada) ??
      ativa.arquivos[0] ??
      null)
    : null;
  const temEntrada = ativa ? ativa.arquivos.some((a) => a.caminho === ativa.entrada) : false;
  const avisosAtiva = ativa ? avisosDeSeguranca(ativa) : [];
  const modelosFaltando = modelosIniciaisGdz().some(
    (m) => !criacoes.some((c) => c.id === m.id),
  );
  const redeDestaPrevia = ativa ? (redeNaPrevia[ativa.id] ?? false) : false;

  return (
    <section className="gdz" aria-label={t.titulo}>
      <header className="gdz-topo">
        <span className="gdz-selo">{t.selo}</span>
        <h2 className="gdz-titulo">{t.titulo}</h2>
        <p className="gdz-intro">{t.intro}</p>
      </header>

      <div className="gdz-honestidade" role="note" aria-label={t.honestidadeTitulo}>
        <h3>{t.honestidadeTitulo}</h3>
        <ul>
          {t.honestidade.map((linha) => (
            <li key={linha}>{linha}</li>
          ))}
        </ul>
      </div>

      {erroMostrado ? (
        <p className="gdz-erro" role="alert">
          {erroMostrado}
        </p>
      ) : null}
      {statusMostrado ? (
        <p className="gdz-status" role="status">
          {statusMostrado}
        </p>
      ) : null}
      {gerando ? (
        <div className="gdz-etapa" role="status" aria-live="polite">
          <span>{trabalho?.label ?? t.etapas.gerando}</span>
          <button
            type="button"
            className="gdz-botao gdz-botao-perigo"
            onClick={() => controleDaGeracao?.abort()}
          >
            {t.cancelarGeracao}
          </button>
        </div>
      ) : null}

      <div className="gdz-grade">
        <div className="gdz-coluna">
          <section className="gdz-cartao" aria-label={t.criarTitulo}>
            <h3>{t.criarTitulo}</h3>
            <label className="gdz-rotulo" htmlFor="gdz-pedido">
              {t.pedidoRotulo}
            </label>
            <textarea
              id="gdz-pedido"
              className="gdz-campo gdz-textarea"
              value={pedido}
              placeholder={t.pedidoPlaceholder}
              rows={4}
              spellCheck={false}
              disabled={gerando}
              onChange={(e) => {
                setPedido(e.target.value);
                setArmado(null);
              }}
            />
            <fieldset className="gdz-tipos">
              <legend>{t.tipoRotulo}</legend>
              {(Object.keys(t.tipos) as TipoCriacaoGdz[]).map((opcao) => (
                <label key={opcao} className="gdz-tipo">
                  <input
                    type="radio"
                    name="gdz-tipo"
                    value={opcao}
                    checked={tipo === opcao}
                    disabled={gerando}
                    onChange={() => {
                      setTipo(opcao);
                      setArmado(null);
                    }}
                  />
                  <span>
                    <strong>{t.tipos[opcao]}</strong>
                    <small>{t.tiposAjuda[opcao]}</small>
                  </span>
                </label>
              ))}
            </fieldset>
            <label className="gdz-rede">
              <input
                type="checkbox"
                checked={permitirRede}
                disabled={gerando}
                onChange={(e) => {
                  setPermitirRede(e.target.checked);
                  setArmado(null);
                }}
              />
              <span>
                <strong>{t.redeRotulo}</strong>
                <small>{t.redeAjuda}</small>
              </span>
            </label>
            <p className="gdz-custo">
              {t.custo(custoCriar.pedidosMin, custoCriar.pedidosMax)}
              {cota !== null ? ` ${t.cotaRestante(cota)}` : ""}
            </p>
            {armado === "criar" ? (
              <div className="gdz-confirmacao">
                <button
                  type="button"
                  className="gdz-botao gdz-botao-primario"
                  disabled={gerando}
                  onClick={() => gerar("criar")}
                >
                  {t.confirmarGasto(custoCriar.pedidosMax)}
                </button>
                <button
                  type="button"
                  className="gdz-botao"
                  disabled={gerando}
                  onClick={() => setArmado(null)}
                >
                  {t.cancelarConfirmacao}
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="gdz-botao gdz-botao-primario"
                disabled={gerando}
                onClick={() => {
                  if (!pedido.trim()) {
                    setErro(t.pedidoVazio);
                    return;
                  }
                  setErro(null);
                  setArmado("criar");
                }}
              >
                {t.gerar}
              </button>
            )}
          </section>

          <section className="gdz-cartao" aria-label={t.gratisTitulo}>
            <h3>{t.gratisTitulo}</h3>
            {modelosFaltando ? (
              <div className="gdz-gratis-bloco">
                <button type="button" className="gdz-botao" onClick={adicionarModelos}>
                  {t.modelosBotao}
                </button>
                <p className="gdz-ajuda">{t.modelosAjuda}</p>
              </div>
            ) : null}
            <div className="gdz-gratis-bloco">
              <label className="gdz-rotulo" htmlFor="gdz-nome-branco">
                {t.brancoNomeRotulo}
              </label>
              <input
                id="gdz-nome-branco"
                className="gdz-campo"
                type="text"
                value={nomeEmBranco}
                placeholder={t.brancoNomePlaceholder}
                onChange={(e) => setNomeEmBranco(e.target.value)}
              />
              <button type="button" className="gdz-botao" onClick={criarEmBranco}>
                {t.brancoBotao}
              </button>
              <p className="gdz-ajuda">{t.brancoAjuda}</p>
            </div>
            <div className="gdz-gratis-bloco">
              <input
                ref={importarRef}
                className="gdz-arquivo-oculto"
                type="file"
                accept=".zip,application/zip"
                aria-label={t.importarBotao}
                onChange={(e) => {
                  const arquivo = e.target.files?.[0];
                  e.target.value = "";
                  if (arquivo) void importar(arquivo);
                }}
              />
              <button
                type="button"
                className="gdz-botao"
                onClick={() => importarRef.current?.click()}
              >
                {t.importarBotao}
              </button>
              <p className="gdz-ajuda">{t.importarAjuda}</p>
            </div>
          </section>

          <section className="gdz-cartao" aria-label={t.bibliotecaTitulo}>
            <h3>{t.bibliotecaTitulo}</h3>
            {criacoes.length === 0 ? (
              <p className="gdz-ajuda">{t.bibliotecaVazia}</p>
            ) : (
              <ul className="gdz-biblioteca">
                {[...criacoes]
                  .sort((a, b) => b.atualizadaEm - a.atualizadaEm)
                  .map((criacao) => (
                  <li key={criacao.id}>
                    <button
                      type="button"
                      className={`gdz-item${criacao.id === ativaId ? " gdz-item-ativo" : ""}`}
                      aria-label={t.abrir(criacao.nome)}
                      onClick={() => abrir(criacao.id)}
                    >
                      <span className="gdz-item-nome">{criacao.nome}</span>
                      <span className="gdz-item-meta">
                        {t.tipos[criacao.tipo]} · {t.versao(criacao.versao)} ·{" "}
                        {t.atualizadaEm(formatarData(criacao.atualizadaEm, idioma))}
                      </span>
                      {criacao.descricao ? (
                        <span className="gdz-item-descricao">{criacao.descricao}</span>
                      ) : null}
                    </button>
                    </li>
                  ))}
              </ul>
            )}
          </section>
        </div>

        <div className="gdz-coluna gdz-coluna-principal">
          {abertas.length ? (
            <div className="gdz-abas" role="group" aria-label={t.abasAbertas}>
              {abertas
                .map((id) => criacoes.find((c) => c.id === id))
                .filter((c): c is CriacaoGdz => Boolean(c))
                .map((criacao) => (
                  <span
                    key={criacao.id}
                    className={`gdz-aba${criacao.id === ativaId ? " gdz-aba-ativa" : ""}`}
                  >
                    <button
                      type="button"
                      aria-pressed={criacao.id === ativaId}
                      className="gdz-aba-nome"
                      onClick={() => abrir(criacao.id)}
                    >
                      {criacao.nome}
                    </button>
                    <button
                      type="button"
                      className="gdz-aba-fechar"
                      aria-label={t.fecharAba(criacao.nome)}
                      onClick={() => fecharAba(criacao.id)}
                    >
                      ×
                    </button>
                  </span>
                ))}
            </div>
          ) : null}

          {!ativa ? (
            <p className="gdz-vazio">{t.nenhumaAberta}</p>
          ) : (
            <section className="gdz-cartao gdz-criacao" aria-label={ativa.nome}>
              <header className="gdz-criacao-topo">
                <h3>{ativa.nome}</h3>
                <p className="gdz-item-meta">
                  {t.tipos[ativa.tipo]} · {t.versao(ativa.versao)} ·{" "}
                  {t.atualizadaEm(formatarData(ativa.atualizadaEm, idioma))}
                </p>
                {ativa.descricao ? <p className="gdz-descricao">{ativa.descricao}</p> : null}
                {ativa.pedidoOriginal ? (
                  <p className="gdz-pedido-original">
                    <strong>{t.pedidoOriginalRotulo}:</strong> {ativa.pedidoOriginal}
                  </p>
                ) : null}
              </header>

              {avisosAtiva.length ? (
                <div className="gdz-avisos" role="note" aria-label={t.avisosTitulo}>
                  <h4>{t.avisosTitulo}</h4>
                  <ul>
                    {avisosAtiva.map((aviso) => (
                      <li key={aviso}>{aviso}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="gdz-abas gdz-abas-internas" role="group" aria-label={ativa.nome}>
                <button
                  type="button"
                  aria-pressed={abaInterna === "previa"}
                  className={`gdz-aba-nome${abaInterna === "previa" ? " gdz-aba-ativa" : ""}`}
                  onClick={() => setAbaInterna("previa")}
                >
                  {t.previa}
                </button>
                <button
                  type="button"
                  aria-pressed={abaInterna === "arquivos"}
                  className={`gdz-aba-nome${abaInterna === "arquivos" ? " gdz-aba-ativa" : ""}`}
                  onClick={() => setAbaInterna("arquivos")}
                >
                  {t.arquivos}
                </button>
              </div>

              {abaInterna === "previa" ? (
                <div className="gdz-previa">
                  {ativa.tipo === "plugin" ? (
                    <p className="gdz-plugin-aviso" role="note">
                      {temEntrada ? t.pluginAviso : t.pluginSemPrevia}
                    </p>
                  ) : null}
                  {temEntrada ? (
                    <>
                      <div className="gdz-previa-barra">
                        <button
                          type="button"
                          className="gdz-botao"
                          onClick={() =>
                            setRecargas((antes) => ({
                              ...antes,
                              [ativa.id]: (antes[ativa.id] ?? 0) + 1,
                            }))
                          }
                        >
                          {t.recarregarPrevia}
                        </button>
                        <label className="gdz-rede gdz-rede-previa">
                          <input
                            type="checkbox"
                            checked={redeDestaPrevia}
                            onChange={(e) =>
                              setRedeNaPrevia((antes) => ({
                                ...antes,
                                [ativa.id]: e.target.checked,
                              }))
                            }
                          />
                          <span>
                            <strong>{t.redePreviaRotulo}</strong>
                            <small>{t.redePreviaAjuda}</small>
                          </span>
                        </label>
                      </div>
                      <iframe
                        key={`${ativa.id}-${ativa.versao}-${recargas[ativa.id] ?? 0}-${redeDestaPrevia ? "rede" : "sem-rede"}`}
                        className="gdz-iframe"
                        title={t.previaTitulo(ativa.nome)}
                        sandbox={SANDBOX_GDZ}
                        srcDoc={montarDocumentoSandbox(ativa, { permitirRede: redeDestaPrevia })}
                      />
                    </>
                  ) : (
                    <button
                      type="button"
                      className="gdz-botao"
                      onClick={() => setAbaInterna("arquivos")}
                    >
                      {t.verArquivos}
                    </button>
                  )}
                </div>
              ) : (
                <div className="gdz-arquivos">
                  <div className="gdz-abas gdz-abas-arquivos" role="group" aria-label={t.arquivos}>
                    {ativa.arquivos.map((arquivo) => (
                      <button
                        key={arquivo.caminho}
                        type="button"
                        aria-pressed={arquivoMostrado?.caminho === arquivo.caminho}
                        className={`gdz-aba-nome${
                          arquivoMostrado?.caminho === arquivo.caminho ? " gdz-aba-ativa" : ""
                        }`}
                        onClick={() => {
                          setArquivoAtivo(arquivo.caminho);
                          setRascunhoManual(null);
                        }}
                      >
                        {arquivo.caminho}
                        {arquivo.caminho === ativa.entrada ? ` (${t.arquivoEntrada})` : ""}
                      </button>
                    ))}
                  </div>
                  {arquivoMostrado ? (
                    rascunhoManual !== null ? (
                      <div className="gdz-manual">
                        <label className="gdz-rotulo" htmlFor="gdz-manual-campo">
                          {t.manualRotulo(arquivoMostrado.caminho)}
                        </label>
                        <textarea
                          id="gdz-manual-campo"
                          className="gdz-campo gdz-textarea gdz-codigo-campo"
                          value={rascunhoManual}
                          rows={16}
                          spellCheck={false}
                          onChange={(e) => setRascunhoManual(e.target.value)}
                        />
                        <div className="gdz-confirmacao">
                          <button
                            type="button"
                            className="gdz-botao gdz-botao-primario"
                            onClick={() => salvarManual(ativa, arquivoMostrado.caminho)}
                          >
                            {t.salvarManualBotao}
                          </button>
                          <button
                            type="button"
                            className="gdz-botao"
                            onClick={() => setRascunhoManual(null)}
                          >
                            {t.cancelarManualBotao}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <pre className="gdz-codigo" aria-label={t.manualRotulo(arquivoMostrado.caminho)}>
                          <code>{arquivoMostrado.conteudo}</code>
                        </pre>
                        <button
                          type="button"
                          className="gdz-botao"
                          disabled={gerando}
                          onClick={() => setRascunhoManual(arquivoMostrado.conteudo)}
                        >
                          {t.editarManualBotao}
                        </button>
                        <p className="gdz-ajuda">{t.manualSoEntrada}</p>
                      </>
                    )
                  ) : null}
                </div>
              )}

              <section className="gdz-acoes" aria-label={t.acoesTitulo}>
                <h4>{t.acoesTitulo}</h4>
                <label className="gdz-rotulo" htmlFor="gdz-editar">
                  {t.editarRotulo}
                </label>
                <textarea
                  id="gdz-editar"
                  className="gdz-campo gdz-textarea"
                  value={editPedido}
                  placeholder={t.editarPlaceholder}
                  rows={3}
                  spellCheck={false}
                  disabled={gerando}
                  onChange={(e) => {
                    setEditPedido(e.target.value);
                    if (armado === "editar") setArmado(null);
                  }}
                />
                <label className="gdz-rede">
                  <input
                    type="checkbox"
                    checked={redeNaEdicao}
                    disabled={gerando}
                    onChange={(e) => {
                      setRedeNaEdicao(e.target.checked);
                      setArmado(null);
                    }}
                  />
                  <span>
                    <strong>{t.redeEdicaoRotulo}</strong>
                    <small>{t.redeEdicaoAjuda}</small>
                  </span>
                </label>
                {custoAtiva ? (
                  <p className="gdz-custo">
                    {t.custo(custoAtiva.pedidosMin, custoAtiva.pedidosMax)}
                    {cota !== null ? ` ${t.cotaRestante(cota)}` : ""}
                  </p>
                ) : null}
                <div className="gdz-acoes-grade">
                  {armado === "editar" && custoAtiva ? (
                    <>
                      <button
                        type="button"
                        className="gdz-botao gdz-botao-primario"
                        disabled={gerando}
                        onClick={() => gerar("editar")}
                      >
                        {t.editarConfirmar(custoAtiva.pedidosMax)}
                      </button>
                      <button
                        type="button"
                        className="gdz-botao"
                        disabled={gerando}
                        onClick={() => setArmado(null)}
                      >
                        {t.cancelarConfirmacao}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="gdz-botao"
                      disabled={gerando}
                      onClick={() => {
                        if (!editPedido.trim()) {
                          setErro(t.pedidoVazio);
                          return;
                        }
                        setErro(null);
                        setArmado("editar");
                      }}
                    >
                      {t.editarBotao}
                    </button>
                  )}

                  {armado === "recriar" && custoAtiva ? (
                    <>
                      <button
                        type="button"
                        className="gdz-botao gdz-botao-primario"
                        disabled={gerando}
                        onClick={() => gerar("recriar")}
                      >
                        {t.recriarConfirmar(custoAtiva.pedidosMax)}
                      </button>
                      <button
                        type="button"
                        className="gdz-botao"
                        disabled={gerando}
                        onClick={() => setArmado(null)}
                      >
                        {t.cancelarConfirmacao}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="gdz-botao"
                      disabled={gerando}
                      title={t.recriarAjuda}
                      onClick={() => {
                        if (!ativa.pedidoOriginal.trim()) {
                          setErro(t.semPedidoOriginal);
                          return;
                        }
                        setErro(null);
                        setArmado("recriar");
                      }}
                    >
                      {t.recriarBotao}
                    </button>
                  )}

                  <button type="button" className="gdz-botao" disabled={gerando} onClick={() => duplicar(ativa)}>
                    {t.duplicarBotao}
                  </button>
                  <button
                    type="button"
                    className="gdz-botao"
                    onClick={() => baixarZip(nomeDoZip(ativa), entradasParaZip(ativa))}
                  >
                    {t.exportarBotao}
                  </button>
                  {apagarConfirmando === ativa.id ? (
                    <>
                      <span className="gdz-apagar-pergunta" role="alert">
                        {t.apagarPergunta(ativa.nome)}
                      </span>
                      <button
                        type="button"
                        className="gdz-botao gdz-botao-perigo"
                        onClick={() => apagar(ativa)}
                      >
                        {t.apagarConfirmar}
                      </button>
                      <button
                        type="button"
                        className="gdz-botao"
                        onClick={() => setApagarConfirmando(null)}
                      >
                        {t.apagarCancelar}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="gdz-botao gdz-botao-perigo"
                      disabled={gerando}
                      onClick={() => setApagarConfirmando(ativa.id)}
                    >
                      {t.apagarBotao}
                    </button>
                  )}
                </div>
                <p className="gdz-ajuda">{t.recriarAjuda}</p>
              </section>

              {ativa.historico.length ? (
                <section className="gdz-historico" aria-label={t.historicoTitulo}>
                  <h4>{t.historicoTitulo}</h4>
                  <ul>
                    {ativa.historico.map((item, indice) => (
                      <li key={`${String(item.em)}-${indice}`}>
                        <span className="gdz-item-meta">{formatarData(item.em, idioma)}</span>{" "}
                        {item.pedido}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </section>
          )}
        </div>
      </div>
    </section>
  );
}
