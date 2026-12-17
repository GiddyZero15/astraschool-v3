/**
 * GDZ — o gerador vivo do AstraSchool (área do criador).
 *
 * Motor NOVO, do zero: não recicla Atlas nem LIA. Reaproveita só a
 * infraestrutura que já existe — a chave da pessoa, a fila de motores, o
 * cofre (a chave `astraschool.gdz.criacoes` entra em cofre/backup por
 * começar com `astraschool.`) e a cota. Este arquivo é a parte pura:
 * tipos, validação do que o modelo devolve, documento da sandbox, avisos
 * de segurança, zip e modelos iniciais sem IA. Quem chama motor e quem
 * desenha a tela é a integração; aqui nada gasta cota nem toca rede.
 *
 * Regras que não se negociam:
 * - Criação roda em sandbox isolada (`allow-scripts`, NUNCA
 *   `allow-same-origin`): sem a chave da pessoa, sem os dados do app e
 *   sem rede, salvo permissão explícita de quem criou.
 * - O que o modelo devolve é dado não confiável: caminho inseguro,
 *   arquivo com nome de segredo (.env, .pem, .key, id_rsa, credentials),
 *   duplicado ou acima dos limites é recusado com erro legível, não
 *   "consertado" em silêncio.
 * - Plugin não roda dentro do AstraSchool. A sandbox diz isso com todas
 *   as letras e manda exportar o zip para instalar fora.
 *
 * AstraSchool, criado por GiddyZero15 — Igor Lima Oliveira.
 */
import { repairTruncatedJson } from "@shared/jsonRepair";

export type TipoCriacaoGdz = "ferramenta" | "plugin" | "bloco";
export type ArquivoGdz = { caminho: string; conteudo: string };
export type CriacaoGdz = {
  id: string;
  nome: string;
  descricao: string;
  tipo: TipoCriacaoGdz;
  pedidoOriginal: string;
  arquivos: ArquivoGdz[];
  entrada: string;
  criadaEm: number;
  atualizadaEm: number;
  versao: number;
  historico: { em: number; pedido: string }[];
};

export const CHAVE_GDZ = "astraschool.gdz.criacoes";
/** Sandbox da criação: só scripts. Nunca juntar `allow-same-origin`. */
export const SANDBOX_GDZ = "allow-scripts";

const MAX_ARQUIVOS = 40;
const MAX_CARACTERES = 400_000;
const MAX_NOME = 80;
const MAX_DESCRICAO = 500;
const MAX_CAMINHO = 200;

export type ResultadoValidacaoGdz =
  | { ok: true; criacao: CriacaoGdz }
  | { ok: false; erros: string[] };

/* ------------------------------------------------------------------ */
/* Utilidades pequenas                                                 */
/* ------------------------------------------------------------------ */

function armazenamento(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function gerarId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {
    /* cai para o id manual abaixo */
  }
  return `gdz-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function textoDe(valor: unknown): string | null {
  if (typeof valor === "string") return valor;
  if (typeof valor === "number" || typeof valor === "boolean") return String(valor);
  return null;
}

/** Primeiro campo presente entre sinônimos (nome/name/title/titulo...). */
function campo(objeto: Record<string, unknown>, nomes: string[]): unknown {
  for (const nome of nomes) {
    if (objeto[nome] !== undefined && objeto[nome] !== null) return objeto[nome];
  }
  return undefined;
}

/* ------------------------------------------------------------------ */
/* Caminho seguro                                                      */
/* ------------------------------------------------------------------ */

/**
 * Normaliza um caminho de arquivo da criação ou devolve o motivo da
 * recusa. Aceita `pasta/arquivo.js` e `./arquivo.js`; recusa absoluto,
 * drive (`C:\...`), `..`, barra dupla, caractere de controle e nome de
 * segredo. Barra invertida vira barra normal antes de conferir.
 */
function normalizarCaminho(bruto: unknown): { caminho: string } | { erro: string } {
  const texto = textoDe(bruto);
  if (texto === null || texto.trim() === "") return { erro: "arquivo sem caminho" };
  const limpo = texto.trim().replace(/\\/g, "/");
  if (/[\u0000-\u001f\u007f]/.test(limpo)) return { erro: `caminho com caractere inválido: "${texto}"` };
  if (/^[a-zA-Z]:/.test(limpo)) return { erro: `caminho com drive não é aceito: "${texto}"` };
  if (limpo.startsWith("/") || limpo.startsWith("~")) {
    return { erro: `caminho absoluto não é aceito: "${texto}"` };
  }
  if (limpo.endsWith("/")) return { erro: `caminho é uma pasta, não um arquivo: "${texto}"` };
  const partes: string[] = [];
  for (const parte of limpo.split("/")) {
    if (parte === "" ) return { erro: `caminho com barra dupla ou vazia: "${texto}"` };
    if (parte === ".") continue;
    if (parte === "..") return { erro: `caminho tentando sair da criação (..): "${texto}"` };
    partes.push(parte);
  }
  if (partes.length === 0) return { erro: `caminho vazio: "${texto}"` };
  const caminho = partes.join("/");
  if (caminho.length > MAX_CAMINHO) return { erro: `caminho longo demais (máx. ${MAX_CAMINHO}): "${texto}"` };
  const base = partes[partes.length - 1]!.toLowerCase();
  if (
    base === ".env" ||
    base.startsWith(".env.") ||
    base.endsWith(".pem") ||
    base.endsWith(".key") ||
    base === "id_rsa" ||
    base.startsWith("id_rsa.") ||
    base === "id_ed25519" ||
    base.startsWith("id_ed25519.") ||
    base.includes("credentials")
  ) {
    return { erro: `arquivo com nome de segredo não entra na criação: "${caminho}"` };
  }
  return { caminho };
}

function extensao(caminho: string): string {
  const ponto = caminho.lastIndexOf(".");
  return ponto >= 0 ? caminho.slice(ponto + 1).toLowerCase() : "";
}

function ehHtml(caminho: string): boolean {
  const ext = extensao(caminho);
  return ext === "html" || ext === "htm";
}

/* ------------------------------------------------------------------ */
/* Leitura tolerante do que o modelo devolveu                          */
/* ------------------------------------------------------------------ */

function conteudoDe(valor: unknown): string | null {
  if (typeof valor === "string") return valor;
  if (typeof valor === "number" || typeof valor === "boolean") return String(valor);
  // package.json e afins às vezes vêm como objeto, não como texto.
  if (ehObjeto(valor) || Array.isArray(valor)) {
    try {
      return JSON.stringify(valor, null, 2);
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Arquivos em qualquer formato que modelo costuma devolver: array de
 * {path/caminho/name, content/conteudo/code}, objeto caminho->conteúdo,
 * ou atalho {html: "..."} / {code: "..."} de arquivo único.
 */
function arquivosBrutos(raiz: Record<string, unknown>): unknown {
  const direto = campo(raiz, ["arquivos", "files", "fileList", "listaDeArquivos"]);
  if (direto !== undefined) return direto;
  const html = campo(raiz, ["html", "pagina", "página"]);
  if (typeof html === "string") return [{ caminho: "index.html", conteudo: html }];
  const codigo = campo(raiz, ["codigo", "código", "code"]);
  if (typeof codigo === "string") {
    const ehPagina = /<(!doctype|html)[\s>]/i.test(codigo);
    return [{ caminho: ehPagina ? "index.html" : "main.js", conteudo: codigo }];
  }
  return undefined;
}

function listaDeArquivos(bruto: unknown, erros: string[]): ArquivoGdz[] {
  const arquivos: ArquivoGdz[] = [];
  const vistos = new Set<string>();
  const adicionar = (caminhoBruto: unknown, conteudoBruto: unknown) => {
    const normalizado = normalizarCaminho(caminhoBruto);
    if ("erro" in normalizado) {
      erros.push(normalizado.erro);
      return;
    }
    const conteudo = conteudoDe(conteudoBruto);
    if (conteudo === null) {
      erros.push(`arquivo "${normalizado.caminho}" sem conteúdo em texto`);
      return;
    }
    const chave = normalizado.caminho.toLowerCase();
    if (vistos.has(chave)) {
      erros.push(`arquivo duplicado: "${normalizado.caminho}"`);
      return;
    }
    vistos.add(chave);
    arquivos.push({ caminho: normalizado.caminho, conteudo });
  };

  if (Array.isArray(bruto)) {
    for (const item of bruto) {
      if (!ehObjeto(item)) {
        erros.push("item da lista de arquivos não é um objeto {caminho, conteudo}");
        continue;
      }
      adicionar(
        campo(item, ["caminho", "path", "name", "nome", "file", "arquivo", "filename"]),
        campo(item, ["conteudo", "conteúdo", "content", "code", "codigo", "código", "texto", "source"]),
      );
    }
  } else if (ehObjeto(bruto)) {
    for (const [caminho, valor] of Object.entries(bruto)) {
      const conteudo = ehObjeto(valor)
        ? campo(valor, ["conteudo", "conteúdo", "content", "code", "codigo", "código", "texto", "source"])
        : valor;
      adicionar(caminho, conteudo);
    }
  } else if (bruto !== undefined) {
    erros.push("arquivos precisam ser uma lista ou um objeto caminho -> conteúdo");
  }
  return arquivos;
}

function tipoDe(valor: unknown): TipoCriacaoGdz | null {
  const texto = textoDe(valor)?.trim().toLowerCase();
  if (!texto) return null;
  if (["ferramenta", "tool", "app", "aplicativo", "pagina", "página"].includes(texto)) return "ferramenta";
  if (["plugin", "extensao", "extensão", "extension"].includes(texto)) return "plugin";
  if (["bloco", "block", "widget", "componente"].includes(texto)) return "bloco";
  return null;
}

/** Tipo pelo conteúdo, quando ninguém declarou: index.html manda, depois package.json. */
function inferirTipo(arquivos: ArquivoGdz[]): TipoCriacaoGdz {
  const caminhos = arquivos.map((a) => a.caminho.toLowerCase());
  if (caminhos.includes("index.html") || caminhos.includes("index.htm")) return "ferramenta";
  if (caminhos.includes("package.json")) return "plugin";
  if (arquivos.some((a) => ehHtml(a.caminho))) return "bloco";
  return "plugin";
}

const PRINCIPAIS_PLUGIN = [
  "package.json",
  "main.js", "index.js", "main.ts", "index.ts", "main.mjs", "index.mjs",
  "src/main.js", "src/index.js", "src/main.ts", "src/index.ts",
  "main.py", "plugin.json", "manifest.json",
];

/**
 * Entrada da criação. Indicada e inexistente é erro (não troca em
 * silêncio). Ferramenta/bloco: `index.html`, ou o único HTML que houver.
 * Plugin: `package.json` ou o arquivo principal que existir.
 */
function resolverEntrada(
  arquivos: ArquivoGdz[],
  tipo: TipoCriacaoGdz,
  indicada: string | null,
  erros: string[],
): string {
  const porCaminho = new Map(arquivos.map((a) => [a.caminho.toLowerCase(), a.caminho]));
  if (indicada) {
    const normalizada = normalizarCaminho(indicada);
    if ("erro" in normalizada) {
      erros.push(`entrada inválida: ${normalizada.erro}`);
      return "";
    }
    const encontrada = porCaminho.get(normalizada.caminho.toLowerCase());
    if (!encontrada) {
      erros.push(`a entrada indicada "${normalizada.caminho}" não existe entre os arquivos`);
      return "";
    }
    return encontrada;
  }
  if (tipo === "plugin") {
    for (const candidato of PRINCIPAIS_PLUGIN) {
      const encontrada = porCaminho.get(candidato);
      if (encontrada) return encontrada;
    }
    return arquivos[0]?.caminho ?? "";
  }
  const index = porCaminho.get("index.html") ?? porCaminho.get("index.htm");
  if (index) return index;
  const htmls = arquivos.filter((a) => ehHtml(a.caminho));
  if (htmls.length === 1) return htmls[0]!.caminho;
  if (htmls.length === 0) {
    erros.push(`${tipo} precisa de uma página HTML (index.html) para rodar na sandbox`);
  } else {
    erros.push(
      `há ${htmls.length} páginas HTML e nenhuma é index.html; indique a entrada (${htmls.map((a) => a.caminho).join(", ")})`,
    );
  }
  return "";
}

function historicoDe(valor: unknown): { em: number; pedido: string }[] | null {
  if (!Array.isArray(valor)) return null;
  const itens: { em: number; pedido: string }[] = [];
  for (const item of valor) {
    if (!ehObjeto(item)) continue;
    const em = Number(item.em);
    const pedido = textoDe(item.pedido);
    if (Number.isFinite(em) && pedido !== null) itens.push({ em, pedido });
  }
  return itens;
}

function numeroPositivo(valor: unknown): number | null {
  const numero = Number(valor);
  return Number.isFinite(numero) && numero > 0 ? numero : null;
}

/* ------------------------------------------------------------------ */
/* Validação                                                           */
/* ------------------------------------------------------------------ */

/**
 * Valida o bruto (resposta de modelo, importação, item guardado) e monta
 * a criação. `base` carrega o que a pessoa já decidiu — tipo escolhido,
 * pedido original, id/versão/histórico de uma edição — e vence o modelo
 * nesses campos; nome/descrição/entrada vêm do bruto, com a base de
 * reserva. Não incrementa `versao`: quem edita decide o número novo.
 * `atualizadaEm` é agora, salvo leitura do guardado (uso interno).
 */
function validarInterno(
  bruto: unknown,
  base: Partial<CriacaoGdz> | undefined,
  preservarTempos: boolean,
): ResultadoValidacaoGdz {
  const erros: string[] = [];
  let raiz: Record<string, unknown> | null = null;
  if (Array.isArray(bruto)) {
    raiz = { arquivos: bruto };
  } else if (ehObjeto(bruto)) {
    raiz = bruto;
    // Modelo que embrulha a resposta: {criacao: {...}}, {result: {...}}.
    if (arquivosBrutos(raiz) === undefined) {
      for (const chave of ["criacao", "criação", "creation", "result", "resultado", "data"]) {
        const dentro = raiz[chave];
        if (ehObjeto(dentro) && arquivosBrutos(dentro) !== undefined) {
          raiz = dentro;
          break;
        }
      }
    }
  }
  if (!raiz) return { ok: false, erros: ["a criação precisa ser um objeto com nome e arquivos"] };

  const arquivos = listaDeArquivos(arquivosBrutos(raiz), erros);
  if (arquivos.length === 0 && erros.length === 0) {
    erros.push("a criação veio sem arquivos");
  }
  if (arquivos.length > MAX_ARQUIVOS) {
    erros.push(`arquivos demais: ${arquivos.length} (máximo ${MAX_ARQUIVOS})`);
  }
  const totalCaracteres = arquivos.reduce((soma, a) => soma + a.conteudo.length, 0);
  if (totalCaracteres > MAX_CARACTERES) {
    erros.push(
      `conteúdo grande demais: ${totalCaracteres} caracteres (máximo ${MAX_CARACTERES})`,
    );
  }

  const nomeBruto =
    textoDe(campo(raiz, ["nome", "name", "title", "titulo", "título"])) ?? base?.nome ?? null;
  const nome = (nomeBruto ?? "").trim().slice(0, MAX_NOME).trim();
  if (nome === "") erros.push("a criação precisa de um nome");

  const descricaoBruta =
    textoDe(campo(raiz, ["descricao", "descrição", "description", "resumo", "summary"])) ??
    base?.descricao ??
    "";
  const descricao = descricaoBruta.trim().slice(0, MAX_DESCRICAO);

  const tipo =
    base?.tipo ??
    tipoDe(campo(raiz, ["tipo", "type", "kind", "categoria"])) ??
    inferirTipo(arquivos);

  const entradaDoModelo = textoDe(
    campo(raiz, ["entrada", "entry", "main", "arquivoPrincipal", "entryPoint"]),
  );
  // Entrada indicada pelo modelo e inexistente é erro. Já a entrada da base
  // (edição) só é reaproveitada se continuar existindo: se o modelo
  // reorganizou os arquivos e não indicou entrada, infere em vez de reprovar
  // uma criação boa por um caminho que a pessoa nunca pediu para manter.
  const entradaDaBase =
    base?.entrada &&
    arquivos.some((a) => a.caminho.toLowerCase() === base.entrada!.toLowerCase())
      ? base.entrada
      : null;
  const entradaIndicada = entradaDoModelo ?? entradaDaBase;
  const entrada = arquivos.length > 0 ? resolverEntrada(arquivos, tipo, entradaIndicada, erros) : "";

  if (erros.length > 0) return { ok: false, erros };

  const agora = Date.now();
  const pedidoOriginal = (
    base?.pedidoOriginal ??
    textoDe(campo(raiz, ["pedidoOriginal", "pedido", "prompt", "originalPrompt"])) ??
    ""
  ).slice(0, 4_000);
  const criadaEm = base?.criadaEm ?? numeroPositivo(raiz.criadaEm) ?? agora;
  const historico = (
    base?.historico ??
    historicoDe(raiz.historico) ??
    (pedidoOriginal.trim() !== "" ? [{ em: criadaEm, pedido: pedidoOriginal }] : [])
  )
    .slice(-50)
    .map((item) => ({ em: item.em, pedido: item.pedido.slice(0, 2_000) }));

  return {
    ok: true,
    criacao: {
      id: (base?.id ?? textoDe(raiz.id)?.trim() ?? "").slice(0, 120) || gerarId(),
      nome,
      descricao,
      tipo,
      pedidoOriginal,
      arquivos,
      entrada,
      criadaEm,
      atualizadaEm: preservarTempos
        ? (base?.atualizadaEm ?? numeroPositivo(raiz.atualizadaEm) ?? criadaEm)
        : agora,
      versao: Math.min(999_999, Math.floor(base?.versao ?? numeroPositivo(raiz.versao) ?? 1)) || 1,
      historico,
    },
  };
}

export function validarCriacaoBruta(
  bruto: unknown,
  base?: Partial<CriacaoGdz>,
): ResultadoValidacaoGdz {
  try {
    return validarInterno(bruto, base, false);
  } catch {
    return { ok: false, erros: ["não foi possível ler a criação devolvida"] };
  }
}

/**
 * Tira a criação de um texto de modelo: cerca ```json, objeto solto no
 * meio da prosa ou JSON cortado no fim (conserto do jsonRepair). Nunca
 * lança; sem JSON aproveitável, devolve o erro para a tela mostrar.
 */
export function extrairCriacaoDoTexto(
  texto: string,
  base?: Partial<CriacaoGdz>,
): ResultadoValidacaoGdz {
  try {
    const candidatos: string[] = [];
    const cercaRe = /```(?:json|javascript|js)?\s*\n?([\s\S]*?)```/gi;
    let cerca: RegExpExecArray | null;
    while ((cerca = cercaRe.exec(texto)) !== null) {
      if (cerca[1]?.trim()) candidatos.push(cerca[1].trim());
    }
    const limpo = texto.trim();
    if (limpo) candidatos.push(limpo);
    const inicio = limpo.search(/[{[]/);
    if (inicio >= 0) {
      const fim = Math.max(limpo.lastIndexOf("}"), limpo.lastIndexOf("]"));
      if (fim > inicio) candidatos.push(limpo.slice(inicio, fim + 1));
      candidatos.push(limpo.slice(inicio));
    }

    let primeiroErroDeValidacao: string[] | null = null;
    const tentados = new Set<string>();
    for (const candidato of candidatos) {
      for (const tentativa of [candidato, repairTruncatedJson(candidato)]) {
        if (tentados.has(tentativa)) continue;
        tentados.add(tentativa);
        let valor: unknown;
        try {
          valor = JSON.parse(tentativa);
        } catch {
          continue;
        }
        if (!ehObjeto(valor) && !Array.isArray(valor)) continue;
        const resultado = validarCriacaoBruta(valor, base);
        if (resultado.ok) return resultado;
        primeiroErroDeValidacao ??= resultado.erros;
      }
    }
    // Reserva para modelo fraco que ignora o JSON e devolve a página pronta:
    // HTML cru (ou cerca ```html) vira index.html de ferramenta/bloco. Plugin
    // não entra aqui — página solta não é projeto exportável.
    if (base?.tipo !== "plugin") {
      const cercaHtml = /```html\s*\n?([\s\S]*?)```/i.exec(texto)?.[1]?.trim();
      const pagina = cercaHtml ?? (/<(!doctype|html)[\s>]/i.test(limpo) ? limpo : null);
      if (pagina && /<(!doctype|html|body|div|main|section)[\s>]/i.test(pagina)) {
        const titulo = /<title[^>]*>([^<]{1,80})<\/title>/i.exec(pagina)?.[1]?.trim();
        const resultado = validarCriacaoBruta(
          {
            nome: base?.nome ?? titulo ?? "Ferramenta criada no GDZ",
            tipo: base?.tipo ?? "ferramenta",
            entrada: "index.html",
            arquivos: [{ caminho: "index.html", conteudo: pagina }],
          },
          base,
        );
        if (resultado.ok) return resultado;
      }
    }
    if (primeiroErroDeValidacao) return { ok: false, erros: primeiroErroDeValidacao };
    return {
      ok: false,
      erros: ["não encontrei um JSON de criação na resposta do modelo"],
    };
  } catch {
    return { ok: false, erros: ["não foi possível ler a resposta do modelo"] };
  }
}

/** Criação nova a partir do mínimo (nome + arquivos), com o resto inferido. */
export function novaCriacao(
  parcial: Partial<CriacaoGdz> & { nome: string; arquivos: ArquivoGdz[] },
): CriacaoGdz {
  const agora = Date.now();
  const criadaEm = parcial.criadaEm ?? agora;
  const tipo = parcial.tipo ?? inferirTipo(parcial.arquivos);
  const erros: string[] = [];
  const entrada =
    parcial.entrada ??
    resolverEntrada(parcial.arquivos, tipo, null, erros) ??
    parcial.arquivos[0]?.caminho ??
    "";
  const pedidoOriginal = parcial.pedidoOriginal ?? "";
  return {
    id: parcial.id ?? gerarId(),
    nome: parcial.nome.trim().slice(0, MAX_NOME),
    descricao: (parcial.descricao ?? "").trim().slice(0, MAX_DESCRICAO),
    tipo,
    pedidoOriginal,
    arquivos: parcial.arquivos,
    entrada: entrada || (parcial.arquivos[0]?.caminho ?? ""),
    criadaEm,
    atualizadaEm: parcial.atualizadaEm ?? agora,
    versao: parcial.versao ?? 1,
    historico:
      parcial.historico ??
      (pedidoOriginal.trim() !== "" ? [{ em: criadaEm, pedido: pedidoOriginal }] : []),
  };
}

/* ------------------------------------------------------------------ */
/* Guardado (localStorage; a chave entra no cofre/backup)              */
/* ------------------------------------------------------------------ */

/** Lê as criações guardadas, descartando item que não valida. Nunca lança. */
export function lerCriacoes(): CriacaoGdz[] {
  const armazem = armazenamento();
  if (!armazem) return [];
  let bruto: string | null;
  try {
    bruto = armazem.getItem(CHAVE_GDZ);
  } catch {
    return [];
  }
  if (!bruto) return [];
  let valor: unknown;
  try {
    valor = JSON.parse(bruto);
  } catch {
    // Não apaga o que não deu para ler: guarda o bruto à parte para a
    // próxima gravação não destruir criações que talvez dê para recuperar.
    try {
      if (armazem.getItem("astraschool.gdz.corrompido") !== bruto) {
        armazem.setItem("astraschool.gdz.corrompido", bruto);
      }
    } catch {
      /* sem espaço para a cópia: segue sem derrubar a tela */
    }
    return [];
  }
  if (!Array.isArray(valor)) return [];
  const criacoes: CriacaoGdz[] = [];
  const ids = new Set<string>();
  for (const item of valor) {
    const resultado = (() => {
      try {
        return validarInterno(item, undefined, true);
      } catch {
        return null;
      }
    })();
    if (!resultado?.ok) continue;
    if (ids.has(resultado.criacao.id)) continue;
    ids.add(resultado.criacao.id);
    criacoes.push(resultado.criacao);
  }
  return criacoes;
}

/**
 * Grava as criações. Devolve se coube no armazenamento local — `false` não
 * derruba a tela (a lista em memória segue valendo e o cofre pode ter
 * espelhado), mas quem chama deve avisar em vez de fingir que guardou.
 */
export function guardarCriacoes(lista: CriacaoGdz[]): boolean {
  const armazem = armazenamento();
  if (!armazem) return false;
  try {
    armazem.setItem(CHAVE_GDZ, JSON.stringify(lista));
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Documento da sandbox                                                */
/* ------------------------------------------------------------------ */

/**
 * CSP da criação. Sem rede: `connect-src 'none'` e nada externo carrega.
 * Com permissão explícita de rede, https: entra em connect/script/style/
 * img/font — a sandbox continua sem `allow-same-origin`, então mesmo com
 * rede a criação não alcança a chave nem os dados do AstraSchool.
 */
function cspGdz(permitirRede: boolean): string {
  const rede = permitirRede ? " https:" : "";
  return [
    "default-src 'none'",
    `script-src 'unsafe-inline'${rede}`,
    `style-src 'unsafe-inline'${rede}`,
    `img-src data: blob:${rede}`,
    `font-src data:${rede}`,
    permitirRede ? "connect-src https:" : "connect-src 'none'",
    "frame-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}

function atributo(tag: string, nome: string): string | null {
  const achado = new RegExp(`\\b${nome}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag);
  if (!achado) return null;
  return achado[1] ?? achado[2] ?? achado[3] ?? "";
}

function ehExterno(referencia: string): boolean {
  return /^(https?:)?\/\//i.test(referencia.trim());
}

/** Resolve `ref` a partir da pasta da entrada, sem sair da criação. */
function resolverReferencia(entrada: string, referencia: string): string | null {
  let ref = referencia.trim().split(/[?#]/)[0] ?? "";
  try {
    ref = decodeURIComponent(ref);
  } catch {
    /* referência com % solto: usa como veio */
  }
  if (ref === "" || ehExterno(ref) || /^(data|blob|mailto|tel|javascript):/i.test(ref)) return null;
  const pasta = entrada.includes("/") ? entrada.slice(0, entrada.lastIndexOf("/")) : "";
  const partes = (pasta ? pasta.split("/") : []).concat(ref.replace(/\\/g, "/").split("/"));
  const resolvido: string[] = [];
  for (const parte of partes) {
    if (parte === "" || parte === ".") continue;
    if (parte === "..") {
      if (resolvido.length === 0) return null;
      resolvido.pop();
      continue;
    }
    resolvido.push(parte);
  }
  return resolvido.join("/");
}

/**
 * Inline do CSS/JS locais que a página referencia e remoção do que a
 * sandbox não pode carregar: referência externa sem permissão de rede,
 * arquivo local que não existe na criação, iframe (frame-src 'none').
 */
function prepararHtml(
  html: string,
  criacao: CriacaoGdz,
  permitirRede: boolean,
): string {
  const porCaminho = new Map(criacao.arquivos.map((a) => [a.caminho.toLowerCase(), a]));
  const arquivoLocal = (referencia: string): ArquivoGdz | null => {
    const resolvido = resolverReferencia(criacao.entrada, referencia);
    if (!resolvido) return null;
    return porCaminho.get(resolvido.toLowerCase()) ?? null;
  };

  let saida = html;

  // CSP/base/refresh da própria criação saem: quem manda é a CSP do GDZ.
  saida = saida.replace(/<meta\b[^>]*>/gi, (tag) => {
    const equiv = (atributo(tag, "http-equiv") ?? "").toLowerCase();
    return equiv === "content-security-policy" || equiv === "refresh" ? "" : tag;
  });
  saida = saida.replace(/<base\b[^>]*>/gi, "");
  saida = saida.replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe\s*>/gi, "");
  saida = saida.replace(/<iframe\b[^>]*\/?>/gi, "");
  // Mídia/objeto embutido não carrega na caixa (CSP já barra; tirar a tag
  // evita ícone quebrado e pedido de rede disfarçado).
  saida = saida.replace(/<(object|embed|video|audio)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "");
  saida = saida.replace(/<(object|embed|source|track)\b[^>]*\/?>/gi, "");
  // Âncora só navega dentro da página (#trecho). Link para fora — inclusive
  // caminho do próprio AstraSchool — tiraria a prévia da caixa e acessaria a
  // rede sem permissão; o texto do link fica, o destino sai.
  saida = saida.replace(/<a\b[^>]*>/gi, (tag) => {
    const href = atributo(tag, "href");
    let limpa = tag.replace(/\s+\bping\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, "");
    if (href && !href.trim().startsWith("#")) {
      limpa = limpa
        .replace(/\s+\bhref\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, "")
        .replace(/\s+\btarget\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, "");
    }
    return limpa;
  });
  // Formulário não envia para lugar nenhum (a CSP também barra).
  saida = saida.replace(/<form\b[^>]*>/gi, (tag) =>
    tag.replace(/\s+\baction\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, ""),
  );

  saida = saida.replace(/<link\b[^>]*>/gi, (tag) => {
    const href = atributo(tag, "href");
    if (!href) return tag;
    if (/^data:/i.test(href)) return tag;
    if (ehExterno(href)) return permitirRede ? tag : "";
    const arquivo = arquivoLocal(href);
    if (!arquivo) return "";
    if (extensao(arquivo.caminho) === "css") {
      const media = atributo(tag, "media");
      const mediaAttr = media ? ` media="${escaparHtml(media)}"` : "";
      return `<style${mediaAttr}>\n${arquivo.conteudo.replace(/<\/style/gi, "<\\/style")}\n</style>`;
    }
    if (/^data:/i.test(arquivo.conteudo.trim())) {
      return tag.replace(
        /\bhref\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i,
        () => `href="${arquivo.conteudo.trim()}"`,
      );
    }
    return "";
  });

  saida = saida.replace(
    /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi,
    (inteiro, atributos: string, corpo: string) => {
      const src = atributo(`<script${atributos}>`, "src");
      if (!src) return inteiro;
      if (ehExterno(src)) return permitirRede ? inteiro : "";
      if (/^(data|blob):/i.test(src)) return "";
      const arquivo = arquivoLocal(src);
      if (!arquivo) return "";
      const js = arquivo.conteudo.replace(/<\/script/gi, "<\\/script");
      // Preserva type="module" e afins; src/integrity/crossorigin saem.
      const attrs = atributos
        .replace(/\s+\b(src|integrity|crossorigin|referrerpolicy)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
        .trim();
      return `<script${attrs ? ` ${attrs}` : ""}>\n${js}\n</script>`;
    },
  );

  // Imagem local guardada como data URI entra; externa sem rede sai.
  saida = saida.replace(/<img\b[^>]*>/gi, (tag) => {
    const semSrcset = permitirRede
      ? tag
      : tag.replace(/\s+\bsrcset\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, "");
    const src = atributo(semSrcset, "src");
    if (!src || /^(data|blob):/i.test(src)) return semSrcset;
    if (ehExterno(src)) {
      return permitirRede
        ? semSrcset
        : semSrcset.replace(/\s*\bsrc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, "");
    }
    const arquivo = arquivoLocal(src);
    if (arquivo && /^data:/i.test(arquivo.conteudo.trim())) {
      return semSrcset.replace(
        /\bsrc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i,
        () => `src="${arquivo.conteudo.trim()}"`,
      );
    }
    return semSrcset.replace(/\s*\bsrc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, "");
  });

  return saida;
}

function injetarCsp(html: string, criacao: CriacaoGdz, permitirRede: boolean): string {
  const meta =
    `<meta charset="utf-8">` +
    `<meta http-equiv="Content-Security-Policy" content="${cspGdz(permitirRede)}">`;
  if (/<head\b[^>]*>/i.test(html)) {
    return html.replace(/<head\b[^>]*>/i, (tag) => `${tag}${meta}`);
  }
  if (/<html\b[^>]*>/i.test(html)) {
    return html.replace(
      /<html\b[^>]*>/i,
      (tag) => `${tag}<head>${meta}<title>${escaparHtml(criacao.nome)}</title></head>`,
    );
  }
  // Fragmento (bloco sem documento inteiro): embrulha num documento válido.
  return (
    `<!DOCTYPE html><html lang="pt-BR"><head>${meta}` +
    `<title>${escaparHtml(criacao.nome)}</title></head><body>${html}</body></html>`
  );
}

/** Página honesta para o que não executa aqui (plugin ou entrada não-HTML). */
function paginaNaoExecuta(criacao: CriacaoGdz, permitirRede: boolean): string {
  const lista = criacao.arquivos
    .map(
      (a) =>
        `<li><code>${escaparHtml(a.caminho)}</code> <span>(${a.conteudo.length} caracteres)</span></li>`,
    )
    .join("");
  const explicacao =
    criacao.tipo === "plugin"
      ? "Plugin não roda dentro do AstraSchool: ele foi feito para instalar fora, " +
        "na plataforma dele. Exporte o zip desta criação e siga a documentação " +
        "da plataforma de destino para instalar. Antes de instalar, leia o código."
      : "Esta criação não tem uma página HTML como entrada, então não há o que " +
        "executar aqui na sandbox. Exporte o zip para usar os arquivos fora.";
  return (
    `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">` +
    `<meta http-equiv="Content-Security-Policy" content="${cspGdz(permitirRede)}">` +
    `<title>${escaparHtml(criacao.nome)}</title>` +
    `<style>body{font-family:system-ui,sans-serif;background:#10131c;color:#e8eaf2;` +
    `margin:0;padding:28px;line-height:1.55}h1{font-size:20px;margin:0 0 8px}` +
    `p{color:#b9bfd4;max-width:60ch}code{background:#1c2130;padding:1px 6px;` +
    `border-radius:6px}span{color:#8b93ad;font-size:13px}li{margin:4px 0}</style>` +
    `</head><body><h1>${escaparHtml(criacao.nome)}</h1>` +
    (criacao.descricao ? `<p>${escaparHtml(criacao.descricao)}</p>` : "") +
    `<p>${explicacao}</p><p>Entrada: <code>${escaparHtml(criacao.entrada)}</code></p>` +
    `<p>Arquivos da criação:</p><ul>${lista}</ul></body></html>`
  );
}

/**
 * Documento completo para o `srcDoc` do iframe com `sandbox={SANDBOX_GDZ}`.
 * Ferramenta/bloco: a página de entrada com CSS/JS locais inline e a CSP
 * do GDZ. Plugin (ou entrada não-HTML): página honesta, sem executar nada.
 */
export function montarDocumentoSandbox(
  criacao: CriacaoGdz,
  opcoes?: { permitirRede?: boolean },
): string {
  const permitirRede = opcoes?.permitirRede === true;
  const entrada = criacao.arquivos.find(
    (a) => a.caminho.toLowerCase() === criacao.entrada.toLowerCase(),
  );
  // Plugin nunca executa aqui, mesmo que tenha um index.html no pacote:
  // o lugar dele é fora, instalado pela pessoa. A prévia é a página honesta.
  if (criacao.tipo === "plugin" || !entrada || !ehHtml(entrada.caminho)) {
    return paginaNaoExecuta(criacao, permitirRede);
  }
  return injetarCsp(prepararHtml(entrada.conteudo, criacao, permitirRede), criacao, permitirRede);
}

/* ------------------------------------------------------------------ */
/* Avisos de segurança (avisa, não bloqueia)                           */
/* ------------------------------------------------------------------ */

const PADROES_DE_AVISO: { padrao: RegExp; aviso: string }[] = [
  {
    padrao: /\b(fetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon)/,
    aviso: "tenta acessar a rede (fetch/XMLHttpRequest/WebSocket) — na sandbox sem permissão, a rede fica bloqueada",
  },
  {
    padrao: /\b(localStorage|sessionStorage|indexedDB|document\.cookie)/,
    aviso: "tenta guardar dados no navegador (localStorage/cookies) — na sandbox isolada isso não alcança os dados do AstraSchool",
  },
  {
    padrao: /\b(eval\s*\(|new\s+Function\s*\()/,
    aviso: "executa código montado na hora (eval/Function) — leia com atenção antes de usar fora da sandbox",
  },
  {
    padrao: /<(script|link|img)\b[^>]*(src|href)\s*=\s*["'](https?:)?\/\//i,
    aviso: "carrega arquivo de fora (script/estilo/imagem externo) — sem permissão de rede, isso é removido na sandbox",
  },
  {
    padrao: /<iframe\b/i,
    aviso: "tenta embutir outra página (iframe) — a sandbox bloqueia",
  },
  {
    padrao: /<form\b/i,
    aviso: "tem formulário — a sandbox bloqueia o envio; fora dela, confira para onde ele manda",
  },
  {
    padrao: /\b(window\.open\s*\(|location\.(href\s*=|assign\s*\(|replace\s*\())/,
    aviso: "tenta abrir outra página ou navegar para fora",
  },
  {
    padrao: /(sk-[A-Za-z0-9_-]{16,}|api[_-]?key\s*[:=]\s*["'][^"']{8,})/i,
    aviso: "parece conter uma chave de API escrita no código — não compartilhe o zip sem tirar isso",
  },
];

/** Avisos legíveis sobre o que o código tenta fazer. Não bloqueia nada. */
export function avisosDeSeguranca(criacao: CriacaoGdz): string[] {
  const avisos: string[] = [];
  for (const { padrao, aviso } of PADROES_DE_AVISO) {
    const arquivos = criacao.arquivos
      .filter((a) => padrao.test(a.conteudo))
      .map((a) => a.caminho);
    if (arquivos.length === 0) continue;
    const citados = arquivos.slice(0, 3).join(", ");
    const resto = arquivos.length > 3 ? ` e mais ${arquivos.length - 3}` : "";
    avisos.push(`"${citados}"${resto}: ${aviso}.`);
  }
  return avisos;
}

/* ------------------------------------------------------------------ */
/* Zip, custo e importação                                             */
/* ------------------------------------------------------------------ */

function readmeDoZip(criacao: CriacaoGdz): string {
  const comoUsar =
    criacao.tipo === "plugin"
      ? [
          "Este é um plugin: ele NÃO roda dentro do AstraSchool. Foi feito para",
          "instalar fora, na plataforma dele. Siga a documentação da plataforma",
          "de destino para instalar, começando pelo arquivo de entrada abaixo.",
          "Antes de instalar, leia o código — ele vai rodar com as suas permissões lá.",
        ]
      : criacao.tipo === "bloco"
        ? [
            `Abra \`${criacao.entrada}\` no navegador para ver o bloco funcionando,`,
            "ou copie o HTML dele para onde você quer embutir. Se ele referencia",
            "CSS/JS locais, mantenha os arquivos juntos, nas mesmas pastas.",
          ]
        : [
            `Abra \`${criacao.entrada}\` no navegador. Se a ferramenta referencia`,
            "CSS/JS locais, mantenha os arquivos juntos, nas mesmas pastas.",
            "Não precisa de servidor nem de internet, salvo se o próprio código",
            "buscar algo fora — confira os arquivos antes de confiar.",
          ];
  return [
    `# ${criacao.nome}`,
    "",
    ...(criacao.descricao ? [criacao.descricao, ""] : []),
    `Tipo: ${criacao.tipo} · Entrada: \`${criacao.entrada}\` · Versão da criação: ${criacao.versao}`,
    "",
    "## Como usar",
    "",
    ...comoUsar,
    "",
    "## Arquivos",
    "",
    ...criacao.arquivos.map((a) => `- \`${a.caminho}\` (${a.conteudo.length} caracteres)`),
    "",
    "## De onde veio",
    "",
    "Gerado no GDZ, o gerador vivo do AstraSchool (área do criador). Dentro do",
    "AstraSchool, esta criação roda numa sandbox isolada: sem acesso à chave de",
    "IA, sem acesso aos dados do app e sem rede, salvo permissão explícita de",
    "quem criou. Fora da sandbox, o código roda com as permissões de quem abre",
    "— leia antes de usar ou compartilhar.",
    "",
    "AstraSchool, criado por GiddyZero15 — Igor Lima Oliveira.",
    "",
  ].join("\n");
}

/**
 * Entradas do zip: os arquivos da criação + um README-GDZ.md honesto.
 * Se a criação já tiver um README-GDZ.md, o texto do GDZ entra no fim
 * dele em vez de apagar o que a pessoa escreveu.
 */
export function entradasParaZip(
  criacao: CriacaoGdz,
): { caminho: string; conteudo: string }[] {
  const readme = readmeDoZip(criacao);
  const existente = criacao.arquivos.find(
    (a) => a.caminho.toLowerCase() === "readme-gdz.md",
  );
  if (!existente) {
    return [...criacao.arquivos, { caminho: "README-GDZ.md", conteudo: readme }];
  }
  return criacao.arquivos.map((a) =>
    a === existente
      ? { caminho: a.caminho, conteudo: `${a.conteudo.replace(/\s+$/, "")}\n\n---\n\n${readme}` }
      : a,
  );
}

/** Nome seguro do zip a partir do nome da criação. */
export function nomeDoZip(criacao: CriacaoGdz): string {
  const slug = criacao.nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return `${slug || "criacao-gdz"}.zip`;
}

/**
 * Estimativa honesta de pedidos ao motor: gerar, e no pior caso consertar
 * a resposta uma ou duas vezes. É estimativa para a pessoa decidir antes
 * de gastar cota — o gasto real é o que a fila de motores registrar.
 */
export function estimarCustoGdz(_tipo: TipoCriacaoGdz): {
  pedidosMin: number;
  pedidosMax: number;
} {
  // O ciclo do motor é criar + até 2 consertos, para qualquer tipo. Se a
  // fila trocar de motor no meio (motor fora do ar, resposta vazia), cada
  // troca também gasta pedido da cota — a tela avisa isso junto do custo,
  // porque prometer um teto fechado seria mentira.
  return { pedidosMin: 1, pedidosMax: 3 };
}

/**
 * Importa arquivos que a pessoa já tem (sem IA). Tipo inferido: tem
 * index.html => ferramenta; tem package.json => plugin; um HTML solto
 * vira bloco; sem HTML, plugin com o arquivo principal que houver.
 */
export function importarArquivosGdz(
  nome: string,
  arquivos: ArquivoGdz[],
): ResultadoValidacaoGdz {
  let lista = arquivos;
  // Zip que embrulha tudo numa pasta só ("projeto/index.html"): desembrulha
  // para a entrada ser achada e o tipo sair certo.
  const raizes = new Set(lista.map((a) => a.caminho.split("/")[0]));
  if (lista.length > 0 && raizes.size === 1 && lista.every((a) => a.caminho.includes("/"))) {
    const raiz = lista[0]!.caminho.split("/")[0]!;
    const dentro = lista.map((a) => ({
      caminho: a.caminho.slice(raiz.length + 1),
      conteudo: a.conteudo,
    }));
    if (dentro.some((a) => ["index.html", "package.json"].includes(a.caminho.toLowerCase()))) {
      lista = dentro;
    }
  }
  // Zip exportado pelo próprio GDZ traz README-GDZ.md com nome/tipo/entrada:
  // recupera a identidade original (plugin continua plugin) e tira o README
  // gerado da lista, para reexportar não empilhar o texto de novo.
  const readme = lista.find((a) => a.caminho.toLowerCase() === "readme-gdz.md");
  if (readme) {
    const titulo = /^#\s+(.+)$/m.exec(readme.conteudo)?.[1]?.trim();
    const meta = /Tipo:\s*(ferramenta|plugin|bloco)\s*·\s*Entrada:\s*`([^`]+)`/.exec(
      readme.conteudo,
    );
    if (meta) {
      const semReadme = lista.filter((a) => a !== readme);
      if (semReadme.length > 0) {
        return validarCriacaoBruta({
          nome: titulo || nome,
          tipo: meta[1],
          entrada: meta[2],
          arquivos: semReadme,
        });
      }
    }
  }
  const tipo = inferirTipo(lista);
  return validarCriacaoBruta({ nome, arquivos: lista, tipo });
}

/* ------------------------------------------------------------------ */
/* Modelos iniciais (sem IA, sem gastar cota)                          */
/* ------------------------------------------------------------------ */

/**
 * Editor quase VS Code: abas, lista de arquivos, editor com números de
 * linha e executar JS com saída — tudo num index.html só. Roda dentro da
 * sandbox do GDZ, então nada de prompt/alert/localStorage (bloqueados lá)
 * e nada de eval/Function (a CSP não deixa): o JS da pessoa executa num
 * script inline injetado, com o console capturado para o painel de saída.
 */
const HTML_EDITOR_GDZ = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Editor quase VS Code</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
    background: #0d1017; color: #e8eaf2; height: 100vh; display: flex; flex-direction: column; }
  header { display: flex; flex-wrap: wrap; gap: 8px; align-items: center;
    padding: 10px 14px; background: #141927; border-bottom: 1px solid #232a3f; }
  header h1 { font-size: 16px; margin: 0 6px 0 0; }
  header .nota { color: #8b93ad; font-size: 12px; margin-right: auto; }
  button { background: #1c2336; color: #e8eaf2; border: 1px solid #2c3550;
    border-radius: 8px; padding: 6px 12px; font-size: 13px; cursor: pointer; }
  button:hover { background: #252e47; }
  button.executar { background: #5b4bc4; border-color: #5b4bc4; font-weight: 600; }
  button.executar:hover { background: #6a5ad4; }
  input { background: #0d1017; color: #e8eaf2; border: 1px solid #2c3550;
    border-radius: 8px; padding: 6px 10px; font-size: 13px; }
  .meio { flex: 1; display: flex; min-height: 0; }
  aside { width: 180px; flex: none; background: #11151f; border-right: 1px solid #232a3f;
    padding: 10px 6px; overflow: auto; }
  aside h2 { font-size: 11px; letter-spacing: .12em; color: #8b93ad; margin: 0 8px 8px; }
  aside button { display: block; width: 100%; text-align: left; background: none;
    border: none; border-radius: 6px; padding: 6px 8px; font-family: ui-monospace, monospace;
    font-size: 13px; color: #c6cbdd; }
  aside button.ativo { background: #232c47; color: #fff; }
  main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
  .abas { display: flex; gap: 2px; background: #11151f; padding: 6px 8px 0; overflow-x: auto; }
  .abas button { border-radius: 8px 8px 0 0; border-bottom: none; background: #171c2a;
    color: #9aa3bd; font-family: ui-monospace, monospace; white-space: nowrap; }
  .abas button.ativa { background: #0d1017; color: #fff; }
  .editor { flex: 1; display: flex; min-height: 0; }
  .linhas { flex: none; width: 48px; padding: 12px 8px; text-align: right; overflow: hidden;
    color: #59637e; background: #0a0d13; font: 13px/1.55 ui-monospace, SFMono-Regular, monospace;
    user-select: none; }
  textarea { flex: 1; resize: none; border: none; outline: none; padding: 12px;
    background: #0d1017; color: #e8eaf2; tab-size: 2;
    font: 13px/1.55 ui-monospace, SFMono-Regular, Consolas, monospace; }
  .saida { flex: none; height: 180px; display: flex; flex-direction: column;
    border-top: 1px solid #232a3f; background: #0a0d13; }
  .saida header { padding: 6px 12px; background: none; border: none; }
  .saida h2 { font-size: 11px; letter-spacing: .12em; color: #8b93ad; margin: 0; margin-right: auto; }
  #console { flex: 1; overflow: auto; margin: 0; padding: 4px 14px 12px; white-space: pre-wrap;
    font: 13px/1.55 ui-monospace, SFMono-Regular, Consolas, monospace; color: #b9e3c6; }
  #console .erro { color: #ff9d9d; }
  #console .aviso { color: #ffd479; }
  #console .info { color: #8b93ad; }
</style>
</head>
<body>
<header>
  <h1>Editor quase VS Code</h1>
  <span class="nota">modelo do GDZ · roda só nesta caixa · recarregar a prévia apaga as edições</span>
  <input id="renomear" aria-label="Nome do arquivo atual" size="16">
  <button id="btn-renomear" type="button">Renomear</button>
  <button id="btn-novo" type="button">Novo arquivo</button>
  <button id="btn-executar" class="executar" type="button">▶ Executar JS</button>
</header>
<div class="meio">
  <aside><h2>ARQUIVOS</h2><div id="lista"></div></aside>
  <main>
    <nav class="abas" id="abas" aria-label="Abas de arquivos"></nav>
    <div class="editor">
      <div class="linhas" id="linhas">1</div>
      <textarea id="codigo" spellcheck="false" aria-label="Editor de código"></textarea>
    </div>
    <section class="saida">
      <header><h2>SAÍDA</h2><button id="btn-limpar" type="button">Limpar</button></header>
      <pre id="console"></pre>
    </section>
  </main>
</div>
<script>
"use strict";
var arquivos = {
  "index.html": "<!DOCTYPE html>\\n<html lang=\\"pt-BR\\">\\n<head><meta charset=\\"utf-8\\">\\n<title>Minha página</title></head>\\n<body>\\n  <h1>Olá!</h1>\\n  <p>Edite os arquivos ao lado e clique em Executar JS.</p>\\n</body>\\n</html>\\n",
  "script.js": "// Clique em \\"Executar JS\\" e veja a saída aqui embaixo.\\nvar nome = \\"GDZ\\";\\nfor (var i = 1; i <= 3; i++) {\\n  console.log(\\"linha \\" + i + \\" do \\" + nome);\\n}\\nconsole.warn(\\"aviso de exemplo\\");\\n",
  "estilo.css": "body {\\n  font-family: system-ui, sans-serif;\\n  background: #10131c;\\n  color: #e8eaf2;\\n}\\n",
  "notas.md": "# Notas\\n\\n- Este editor é um modelo do GDZ, sem IA e sem gastar cota.\\n- O que você escrever aqui vive só nesta página.\\n- Nada aqui é guardado: recarregar a prévia apaga o que você escreveu.\\n- Para guardar de verdade, peça uma criação ao GDZ ou copie o código para fora.\\n"
};
var ordem = ["index.html", "script.js", "estilo.css", "notas.md"];
var atual = "script.js";
var contadorNovo = 0;

var listaEl = document.getElementById("lista");
var abasEl = document.getElementById("abas");
var codigoEl = document.getElementById("codigo");
var linhasEl = document.getElementById("linhas");
var consoleEl = document.getElementById("console");
var renomearEl = document.getElementById("renomear");

function desenhar() {
  listaEl.innerHTML = "";
  abasEl.innerHTML = "";
  ordem.forEach(function (nome) {
    var item = document.createElement("button");
    item.type = "button";
    item.textContent = nome;
    if (nome === atual) item.className = "ativo";
    item.onclick = function () { trocar(nome); };
    listaEl.appendChild(item);
    var aba = document.createElement("button");
    aba.type = "button";
    aba.textContent = nome;
    if (nome === atual) aba.className = "ativa";
    aba.onclick = function () { trocar(nome); };
    abasEl.appendChild(aba);
  });
  renomearEl.value = atual;
}
function numerosDeLinha() {
  var total = codigoEl.value.split("\\n").length;
  var texto = "";
  for (var i = 1; i <= total; i++) texto += i + "\\n";
  linhasEl.textContent = texto;
  linhasEl.scrollTop = codigoEl.scrollTop;
}
function trocar(nome) {
  arquivos[atual] = codigoEl.value;
  atual = nome;
  codigoEl.value = arquivos[atual];
  desenhar();
  numerosDeLinha();
}
function imprimir(texto, classe) {
  var linha = document.createElement("span");
  if (classe) linha.className = classe;
  linha.textContent = texto + "\\n";
  consoleEl.appendChild(linha);
  consoleEl.scrollTop = consoleEl.scrollHeight;
}
function formatar(valor) {
  if (typeof valor === "string") return valor;
  try { return JSON.stringify(valor); } catch (e) { return String(valor); }
}
// Ponte para o código executado: o console dele escreve no painel.
window.__gdzSaida = function (tipo, valores) {
  var texto = Array.prototype.map.call(valores, formatar).join(" ");
  imprimir(texto, tipo === "error" ? "erro" : tipo === "warn" ? "aviso" : "");
};
function executar() {
  arquivos[atual] = codigoEl.value;
  var nome = /\\.m?js$/i.test(atual) ? atual : (arquivos["script.js"] !== undefined ? "script.js" : null);
  if (!nome) {
    imprimir("Nenhum arquivo .js para executar. Crie um com \\"Novo arquivo\\".", "aviso");
    return;
  }
  imprimir("— executando " + nome + " —", "info");
  var codigo = arquivos[nome];
  var script = document.createElement("script");
  script.textContent =
    "(function () {\\n" +
    "var console = {\\n" +
    "  log: function () { window.__gdzSaida('log', arguments); },\\n" +
    "  info: function () { window.__gdzSaida('log', arguments); },\\n" +
    "  warn: function () { window.__gdzSaida('warn', arguments); },\\n" +
    "  error: function () { window.__gdzSaida('error', arguments); }\\n" +
    "};\\n" +
    "try {\\n" + codigo + "\\n} catch (erro) {\\n" +
    "  window.__gdzSaida('error', [String(erro && erro.message ? erro.message : erro)]);\\n" +
    "}\\n})();";
  document.body.appendChild(script);
  script.remove();
}
document.getElementById("btn-executar").onclick = executar;
document.getElementById("btn-limpar").onclick = function () { consoleEl.innerHTML = ""; };
document.getElementById("btn-novo").onclick = function () {
  arquivos[atual] = codigoEl.value;
  contadorNovo += 1;
  var nome = "novo-" + contadorNovo + ".js";
  while (arquivos[nome] !== undefined) { contadorNovo += 1; nome = "novo-" + contadorNovo + ".js"; }
  arquivos[nome] = "// arquivo novo\\nconsole.log(\\"olá\\");\\n";
  ordem.push(nome);
  trocar(nome);
  codigoEl.focus();
};
document.getElementById("btn-renomear").onclick = function () {
  var novo = renomearEl.value.trim();
  if (!novo || novo === atual) return;
  if (arquivos[novo] !== undefined) { imprimir("Já existe um arquivo chamado " + novo + ".", "aviso"); return; }
  arquivos[atual] = codigoEl.value;
  arquivos[novo] = arquivos[atual];
  delete arquivos[atual];
  ordem[ordem.indexOf(atual)] = novo;
  atual = novo;
  desenhar();
  imprimir("Arquivo renomeado para " + novo + ".", "info");
};
// Erro de sintaxe do código executado não passa pelo try/catch dele:
// sem isto, o painel ficava mudo e a pessoa não sabia o que quebrou.
window.addEventListener("error", function (evento) {
  imprimir("Erro: " + (evento.message || "erro no código executado"), "erro");
});
codigoEl.addEventListener("input", numerosDeLinha);
codigoEl.addEventListener("scroll", function () { linhasEl.scrollTop = codigoEl.scrollTop; });
codigoEl.addEventListener("keydown", function (evento) {
  if (evento.key !== "Tab") return;
  evento.preventDefault();
  var inicio = codigoEl.selectionStart;
  codigoEl.setRangeText("  ", inicio, codigoEl.selectionEnd, "end");
  numerosDeLinha();
});
codigoEl.value = arquivos[atual];
desenhar();
numerosDeLinha();
imprimir("Pronto. Edite o script.js e clique em Executar JS.", "info");
</script>
</body>
</html>
`;

/**
 * Temporizador de estudo (bloco): foco/pausa com presets, barra de
 * progresso e bip ao terminar. Sem rede, sem guardar nada.
 */
const HTML_TEMPORIZADOR_GDZ = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Temporizador de estudo</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 20px;
    font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
    background: #10131c; color: #e8eaf2; }
  .cartao { width: min(420px, 100%); background: #171c2a; border: 1px solid #232a3f;
    border-radius: 18px; padding: 26px; text-align: center; }
  h1 { font-size: 17px; margin: 0 0 4px; }
  .nota { color: #8b93ad; font-size: 12px; margin: 0 0 18px; }
  .fase { font-size: 13px; letter-spacing: .14em; color: #a79bff; font-weight: 700; }
  .tempo { font-size: 64px; font-weight: 700; font-variant-numeric: tabular-nums; margin: 6px 0 14px; }
  .barra { height: 10px; border-radius: 999px; background: #232a3f; overflow: hidden; margin-bottom: 20px; }
  .barra div { height: 100%; width: 0%; background: #5b4bc4; transition: width .3s linear; }
  .botoes { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
  button { background: #1c2336; color: #e8eaf2; border: 1px solid #2c3550;
    border-radius: 10px; padding: 9px 16px; font-size: 14px; cursor: pointer; }
  button:hover { background: #252e47; }
  button.principal { background: #5b4bc4; border-color: #5b4bc4; font-weight: 700; }
  button.escolhido { border-color: #a79bff; color: #fff; }
  .ciclos { color: #8b93ad; font-size: 13px; margin: 16px 0 0; }
</style>
</head>
<body>
<div class="cartao">
  <h1>Temporizador de estudo</h1>
  <p class="nota">bloco modelo do GDZ · sem IA · não guarda nada</p>
  <div class="fase" id="fase">FOCO</div>
  <div class="tempo" id="tempo">25:00</div>
  <div class="barra"><div id="progresso"></div></div>
  <div class="botoes">
    <button type="button" data-min="25" class="preset escolhido">25 min</button>
    <button type="button" data-min="50" class="preset">50 min</button>
    <button type="button" data-min="5" class="preset">Pausa 5</button>
  </div>
  <div class="botoes" style="margin-top:12px">
    <button type="button" id="btn-iniciar" class="principal">Iniciar</button>
    <button type="button" id="btn-zerar">Zerar</button>
  </div>
  <p class="ciclos" id="ciclos">Ciclos de foco concluídos: 0</p>
</div>
<script>
"use strict";
var totalSegundos = 25 * 60;
var restantes = totalSegundos;
var rodando = false;
var timer = null;
var ciclos = 0;
var faseEl = document.getElementById("fase");
var tempoEl = document.getElementById("tempo");
var progressoEl = document.getElementById("progresso");
var iniciarEl = document.getElementById("btn-iniciar");
var ciclosEl = document.getElementById("ciclos");

function mostrar() {
  var min = Math.floor(restantes / 60);
  var seg = restantes % 60;
  tempoEl.textContent = (min < 10 ? "0" : "") + min + ":" + (seg < 10 ? "0" : "") + seg;
  progressoEl.style.width = (totalSegundos ? (100 * (1 - restantes / totalSegundos)) : 0) + "%";
  document.title = tempoEl.textContent + " · Temporizador de estudo";
}
function bipar() {
  try {
    var contexto = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.25, 0.5].forEach(function (atraso) {
      var oscilador = contexto.createOscillator();
      var ganho = contexto.createGain();
      oscilador.frequency.value = 880;
      ganho.gain.value = 0.12;
      oscilador.connect(ganho);
      ganho.connect(contexto.destination);
      oscilador.start(contexto.currentTime + atraso);
      oscilador.stop(contexto.currentTime + atraso + 0.18);
    });
  } catch (e) { /* sem som disponível: o tempo zerado já avisa na tela */ }
}
function parar() {
  rodando = false;
  iniciarEl.textContent = restantes < totalSegundos && restantes > 0 ? "Continuar" : "Iniciar";
  if (timer) { clearInterval(timer); timer = null; }
}
function terminar() {
  parar();
  bipar();
  if (faseEl.textContent === "FOCO") {
    ciclos += 1;
    ciclosEl.textContent = "Ciclos de foco concluídos: " + ciclos;
    faseEl.textContent = "PAUSA";
    totalSegundos = 5 * 60;
  } else {
    faseEl.textContent = "FOCO";
    totalSegundos = 25 * 60;
  }
  restantes = totalSegundos;
  iniciarEl.textContent = "Iniciar";
  mostrar();
}
iniciarEl.onclick = function () {
  if (rodando) { parar(); return; }
  rodando = true;
  iniciarEl.textContent = "Pausar";
  timer = setInterval(function () {
    restantes -= 1;
    if (restantes <= 0) { restantes = 0; mostrar(); terminar(); return; }
    mostrar();
  }, 1000);
};
document.getElementById("btn-zerar").onclick = function () {
  parar();
  restantes = totalSegundos;
  iniciarEl.textContent = "Iniciar";
  mostrar();
};
Array.prototype.forEach.call(document.querySelectorAll(".preset"), function (botao) {
  botao.onclick = function () {
    Array.prototype.forEach.call(document.querySelectorAll(".preset"), function (b) {
      b.classList.remove("escolhido");
    });
    botao.classList.add("escolhido");
    parar();
    totalSegundos = Number(botao.getAttribute("data-min")) * 60;
    restantes = totalSegundos;
    faseEl.textContent = totalSegundos === 5 * 60 ? "PAUSA" : "FOCO";
    iniciarEl.textContent = "Iniciar";
    mostrar();
  };
});
mostrar();
</script>
</body>
</html>
`;

/**
 * Dois modelos funcionais para começar sem IA e sem gastar cota. Só
 * devolve — quem grava (se a pessoa quiser) é a integração, via
 * `guardarCriacoes`. IDs estáveis para a tela reconhecer o modelo.
 */
export function modelosIniciaisGdz(agora: number = Date.now()): CriacaoGdz[] {
  return [
    novaCriacao({
      id: "modelo-editor-gdz",
      nome: "Editor quase VS Code",
      descricao:
        "Modelo do GDZ, sem IA: abas de arquivos, editor com números de linha, executar JS e painel de saída, tudo num index.html só.",
      tipo: "ferramenta",
      pedidoOriginal: "",
      arquivos: [{ caminho: "index.html", conteudo: HTML_EDITOR_GDZ }],
      entrada: "index.html",
      criadaEm: agora,
      atualizadaEm: agora,
      versao: 1,
      historico: [],
    }),
    novaCriacao({
      id: "modelo-temporizador-gdz",
      nome: "Temporizador de estudo",
      descricao:
        "Bloco modelo do GDZ, sem IA: foco de 25 ou 50 minutos, pausa de 5, barra de progresso e bip ao terminar.",
      tipo: "bloco",
      pedidoOriginal: "",
      arquivos: [{ caminho: "index.html", conteudo: HTML_TEMPORIZADOR_GDZ }],
      entrada: "index.html",
      criadaEm: agora,
      atualizadaEm: agora,
      versao: 1,
      historico: [],
    }),
  ];
}
