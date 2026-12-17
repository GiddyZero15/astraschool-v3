/**
 * O cofre, do lado da tela: espelha os dados do aluno no arquivo do servidor.
 *
 * As telas continuam lendo e gravando no localStorage, como sempre. O cofre
 * fica por baixo e faz três coisas:
 *
 * 1. Toda mudança numa chave do app vai para `dados/aluno/` logo depois.
 * 2. Na abertura, fica com o mais novo entre o navegador e o arquivo — por
 *    chave. Navegador limpo ou outra porta: os cursos voltam do arquivo.
 * 3. Quando o localStorage enche (~5 MB), o valor que não coube fica na
 *    memória e vai para o arquivo do mesmo jeito. Antes, a gravação estourava
 *    e a aula recém-escrita se perdia.
 *
 * Para não depender de cada tela lembrar de avisar, o cofre se instala em
 * `Storage.prototype`: qualquer `setItem` de chave do app passa por aqui,
 * inclusive os que ainda vão ser escritos. É um gancho só, neste arquivo.
 *
 * No modo independente não há arquivo do PC: o cofre vira a camada de backup
 * deste aparelho, protege a chave da IA contra exportação e guarda no
 * IndexedDB o que não couber no localStorage.
 */
import { chaveOpenRouter } from "./openRouterKey";
import { MODO_INDEPENDENTE } from "./runtimeMode";

const PREFIXOS = ["astraschool.", "atlas-v2-"];
/** A hora da última mudança local de cada chave. */
export const CHAVE_DO_RELOGIO = "astraschool.cofre.relogio";
/**
 * O que não vai para o cofre: o Cérebro tem arquivo próprio (e regra própria
 * de quem vence); a telemetria é de hoje e desta máquina.
 */
const FORA_DO_COFRE = new Set(["astraschool.cerebro", "astraschool.lia.telemetria", CHAVE_DO_RELOGIO]);
const ESPERA_MS = 900;
const NOVA_TENTATIVA_MS = 15_000;

export const guardadaNoCofre = (chave: string): boolean =>
  PREFIXOS.some((p) => chave.startsWith(p)) && !FORA_DO_COFRE.has(chave);

export type EstadoDoCofre = {
  /** O servidor respondeu na abertura: há arquivo por trás. */
  ligado: boolean;
  /** GitHub Pages/celular: dados só neste aparelho, sem servidor. */
  independente: boolean;
  /** Chaves mudadas que ainda não chegaram ao arquivo. */
  pendentes: number;
  ultimaGravacao: number | null;
  /** O navegador encheu: há dado vivendo só na memória e no arquivo. */
  navegadorCheio: boolean;
  /** Chaves que vieram do arquivo na abertura. */
  restauradas: number;
  pasta: string | null;
  backups: string[];
};

type Originais = { getItem: Storage["getItem"]; setItem: Storage["setItem"]; removeItem: Storage["removeItem"] };

let originais: Originais | null = null;
let armazem: Storage | null = null;
/** O que não coube no navegador. */
const sobra = new Map<string, string>();
const sujas = new Set<string>();
let relogio: Record<string, number> = {};
let temporizador: ReturnType<typeof setTimeout> | null = null;
let gravando: Promise<void> | null = null;
let estado: EstadoDoCofre = { ligado: false, independente: MODO_INDEPENDENTE, pendentes: 0, ultimaGravacao: null, navegadorCheio: false, restauradas: 0, pasta: null, backups: [] };
const ouvintes = new Set<(e: EstadoDoCofre) => void>();

function avisar(mudanca: Partial<EstadoDoCofre> = {}) {
  estado = { ...estado, ...mudanca, pendentes: sujas.size, navegadorCheio: sobra.size > 0 };
  ouvintes.forEach((ouvinte) => ouvinte(estado));
}

export const estadoDoCofre = (): EstadoDoCofre => estado;
export function assinarCofre(ouvinte: (e: EstadoDoCofre) => void): () => void {
  ouvintes.add(ouvinte);
  return () => { ouvintes.delete(ouvinte); };
}

function lerCru(chave: string): string | null {
  if (!armazem) return null;
  return originais ? originais.getItem.call(armazem, chave) : armazem.getItem(chave);
}

function gravarCru(chave: string, valor: string): boolean {
  if (!armazem) return false;
  try {
    if (originais) originais.setItem.call(armazem, chave, valor);
    else armazem.setItem(chave, valor);
    return true;
  } catch {
    return false;
  }
}

function guardarRelogio() {
  // Se nem o relógio couber, a memória segura: na próxima abertura o arquivo
  // (mais novo que um relógio ausente) vence, que é o certo.
  gravarCru(CHAVE_DO_RELOGIO, JSON.stringify(relogio));
}

function marcar(chave: string, agora = Date.now()) {
  // Sempre à frente da marca anterior: duas mudanças no mesmo milissegundo
  // não podem parecer a mesma para o servidor.
  relogio[chave] = Math.max(agora, (relogio[chave] ?? 0) + 1);
  guardarRelogio();
  sujas.add(chave);
  agendar();
  avisar();
}

function agendar(espera = ESPERA_MS) {
  if (MODO_INDEPENDENTE || !estado.ligado) return;
  if (temporizador) clearTimeout(temporizador);
  temporizador = setTimeout(() => { temporizador = null; void gravarPendentes(); }, espera);
}

/** O valor atual de uma chave, venha do navegador ou do que não coube nele. */
function valorAtual(chave: string): string | null {
  return sobra.has(chave) ? sobra.get(chave)! : lerCru(chave);
}

/* ---------------- IndexedDB: só o que não coube no localStorage ---------- */

const BANCO_DA_SOBRA = "astraschool-independente";
const LOJA_DA_SOBRA = "sobra-localstorage";

function abrirBancoDaSobra(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const pedido = indexedDB.open(BANCO_DA_SOBRA, 1);
      pedido.onupgradeneeded = () => {
        if (!pedido.result.objectStoreNames.contains(LOJA_DA_SOBRA)) pedido.result.createObjectStore(LOJA_DA_SOBRA);
      };
      pedido.onsuccess = () => resolve(pedido.result);
      pedido.onerror = () => resolve(null);
      pedido.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function guardarSobra(chave: string, valor: string | null): Promise<void> {
  const banco = await abrirBancoDaSobra();
  if (!banco) return;
  await new Promise<void>((resolve) => {
    try {
      const transacao = banco.transaction(LOJA_DA_SOBRA, "readwrite");
      const loja = transacao.objectStore(LOJA_DA_SOBRA);
      if (valor === null) loja.delete(chave);
      else loja.put({ valor, em: relogio[chave] ?? Date.now() }, chave);
      transacao.oncomplete = () => resolve();
      transacao.onerror = () => resolve();
      transacao.onabort = () => resolve();
    } catch {
      resolve();
    } finally {
      banco.close();
    }
  });
}

async function carregarSobras(): Promise<number> {
  const banco = await abrirBancoDaSobra();
  if (!banco) return 0;
  const itens = await new Promise<Array<{ chave: string; valor: string; em: number }>>((resolve) => {
    const saida: Array<{ chave: string; valor: string; em: number }> = [];
    try {
      const transacao = banco.transaction(LOJA_DA_SOBRA, "readonly");
      const cursor = transacao.objectStore(LOJA_DA_SOBRA).openCursor();
      cursor.onsuccess = () => {
        const atual = cursor.result;
        if (!atual) return resolve(saida);
        const dado = atual.value as { valor?: unknown; em?: unknown };
        if (typeof atual.key === "string" && typeof dado?.valor === "string") {
          saida.push({ chave: atual.key, valor: dado.valor, em: typeof dado.em === "number" ? dado.em : 0 });
        }
        atual.continue();
      };
      cursor.onerror = () => resolve(saida);
    } catch {
      resolve(saida);
    } finally {
      banco.close();
    }
  });
  let restauradas = 0;
  for (const item of itens) {
    if (!guardadaNoCofre(item.chave)) continue;
    if (item.em >= (relogio[item.chave] ?? 0)) {
      sobra.set(item.chave, item.valor);
      relogio[item.chave] = item.em;
      restauradas += 1;
    }
  }
  return restauradas;
}

async function enviar(chave: string): Promise<"ok" | "antigo" | "falhou"> {
  try {
    const corpo = JSON.stringify({ chave, em: relogio[chave] ?? Date.now(), valor: valorAtual(chave) });
    const resposta = await fetch("/api/cofre/item", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: corpo,
      // Pedido pequeno sobrevive ao fechamento da aba; o navegador recusa `keepalive` em corpo grande.
      keepalive: corpo.length < 60_000,
    });
    if (resposta.status === 409) return "antigo";
    return resposta.ok ? "ok" : "falhou";
  } catch {
    return "falhou";
  }
}

let ultimaFalhou = false;

async function umaPassada(): Promise<void> {
  let falhou = false;
  for (const chave of Array.from(sujas)) {
    const marca = relogio[chave];
    const resultado = await enviar(chave);
    if (resultado === "falhou") { falhou = true; continue; }
    // Mudou de novo enquanto ia: continua suja, vai na próxima volta.
    if (relogio[chave] === marca) sujas.delete(chave);
  }
  ultimaFalhou = falhou;
  avisar(falhou ? {} : { ultimaGravacao: Date.now() });
  // Servidor fora do ar: tenta de novo sozinho, sem esperar outra mudança.
  if (sujas.size > 0) agendar(falhou ? NOVA_TENTATIVA_MS : ESPERA_MS);
}

/**
 * Manda para o arquivo o que mudou. Uma chave de cada vez: a ordem importa.
 *
 * Quem espera por esta função espera por TUDO o que estava pendente na hora
 * da chamada: se já havia uma gravação em curso, a mudança feita depois dela
 * começar só vai na passada seguinte — e é essa que se espera aqui. (Importar
 * um backup e recarregar a página logo depois dependem disso.)
 */
export function gravarPendentes(): Promise<void> {
  if (gravando) return gravando.then(() => (sujas.size > 0 && !ultimaFalhou ? gravarPendentes() : undefined));
  gravando = umaPassada().finally(() => { gravando = null; });
  return gravando;
}

/**
 * Passa a acompanhar o localStorage. Sem isto o resto do arquivo não faz nada
 * — é assim nos testes das outras telas, que não querem o cofre no meio.
 */
export function instalarCofre(alvo: Storage = window.localStorage): void {
  if (originais) return;
  // Só o localStorage de verdade: o gancho vai no protótipo dele.
  if (typeof Storage === "undefined" || !(alvo instanceof Storage)) return;
  armazem = alvo;
  // Saiu da aba: manda já o que estiver pendente, sem esperar o temporizador.
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", aoEsconder);
  const proto = Object.getPrototypeOf(alvo) as Storage;
  originais = { getItem: proto.getItem, setItem: proto.setItem, removeItem: proto.removeItem };
  const { getItem, setItem, removeItem } = originais;
  try {
    relogio = JSON.parse(getItem.call(alvo, CHAVE_DO_RELOGIO) ?? "{}") as Record<string, number>;
    if (!relogio || typeof relogio !== "object") relogio = {};
  } catch {
    relogio = {};
  }

  proto.getItem = function (this: Storage, chave: string) {
    if (this === alvo && sobra.has(chave)) return sobra.get(chave)!;
    return getItem.call(this, chave);
  };

  proto.setItem = function (this: Storage, chave: string, valor: string) {
    if (this !== alvo || !guardadaNoCofre(chave)) return setItem.call(this, chave, valor);
    const texto = String(valor);
    if (valorAtual(chave) === texto) return;
    try {
      setItem.call(this, chave, texto);
      if (sobra.delete(chave) && MODO_INDEPENDENTE) void guardarSobra(chave, null);
    } catch (erro) {
      // Sem arquivo/IndexedDB por trás, a memória sozinha seria fingir que gravou.
      if (!estado.ligado && !MODO_INDEPENDENTE) throw erro;
      // Cheio. A cópia antiga fica no navegador de propósito: se o servidor
      // cair antes de gravar, perde-se a última mudança, não a chave inteira.
      sobra.set(chave, texto);
      if (MODO_INDEPENDENTE) {
        relogio[chave] = Math.max(Date.now(), (relogio[chave] ?? 0) + 1);
        void guardarSobra(chave, texto);
      }
    }
    marcar(chave);
  };

  proto.removeItem = function (this: Storage, chave: string) {
    if (this !== alvo || !guardadaNoCofre(chave)) return removeItem.call(this, chave);
    const tinha = valorAtual(chave) !== null;
    sobra.delete(chave);
    if (MODO_INDEPENDENTE) void guardarSobra(chave, null);
    removeItem.call(this, chave);
    if (tinha) marcar(chave);
  };
}

function aoEsconder() {
  if (document.visibilityState === "hidden" && estado.ligado && sujas.size > 0) void gravarPendentes();
}

/** Desfaz a instalação. Só os testes precisam. */
export function desinstalarCofre(): void {
  if (typeof document !== "undefined") document.removeEventListener("visibilitychange", aoEsconder);
  if (originais && armazem) {
    const proto = Object.getPrototypeOf(armazem) as Storage;
    proto.getItem = originais.getItem;
    proto.setItem = originais.setItem;
    proto.removeItem = originais.removeItem;
  }
  if (temporizador) clearTimeout(temporizador);
  temporizador = null;
  originais = null;
  armazem = null;
  gravando = null;
  sobra.clear();
  sujas.clear();
  relogio = {};
  estado = { ligado: false, independente: MODO_INDEPENDENTE, pendentes: 0, ultimaGravacao: null, navegadorCheio: false, restauradas: 0, pasta: null, backups: [] };
}

function chavesLocais(): string[] {
  if (!armazem) return [];
  const chaves: string[] = [];
  for (let i = 0; i < armazem.length; i++) {
    const chave = armazem.key(i);
    if (chave && guardadaNoCofre(chave)) chaves.push(chave);
  }
  return chaves;
}

async function comPrazo<T>(promessa: Promise<T>, ms: number): Promise<T> {
  return Promise.race([promessa, new Promise<T>((_, recusar) => setTimeout(() => recusar(new Error("prazo")), ms))]);
}

/**
 * Abre o cofre: roda ANTES de a tela aparecer.
 *
 * Por chave, fica o mais novo. Chave que existe no navegador sem marca de hora
 * é de antes do cofre existir — é o trabalho do aluno que nunca foi copiado, e
 * por isso vence: o que ela substituir no arquivo o servidor guarda em backup,
 * e o que está só no navegador não teria segunda cópia.
 * Sem servidor (ou servidor lento), a tela abre com o que o navegador tem.
 */
export async function abrirCofre(prazoMs = 5000): Promise<EstadoDoCofre> {
  instalarCofre();
  if (MODO_INDEPENDENTE) {
    const restauradas = await carregarSobras().catch(() => 0);
    guardarRelogio();
    avisar({ independente: true, ligado: false, restauradas, pasta: null, backups: [] });
    // Pede armazenamento persistente quando o navegador oferece; se recusar,
    // o backup exportável continua sendo a cópia que a pessoa controla.
    try { void navigator.storage?.persist?.().catch(() => false); } catch { /* sem persistência */ }
    return estado;
  }
  try {
    const resposta = await comPrazo(fetch("/api/cofre"), prazoMs);
    if (!resposta.ok) return estado;
    const indice = (await resposta.json()) as { chaves?: Record<string, { em: number }>; backups?: string[]; pasta?: string };
    const noArquivo = indice.chaves ?? {};
    estado = { ...estado, ligado: true, pasta: indice.pasta ?? null, backups: indice.backups ?? [] };

    let restauradas = 0;
    const locais = new Set(chavesLocais());
    for (const chave of Array.from(new Set([...Object.keys(noArquivo), ...Array.from(locais)]))) {
      if (!guardadaNoCofre(chave)) continue;
      const emArquivo = noArquivo[chave]?.em ?? 0;
      const emLocal = relogio[chave] ?? (locais.has(chave) ? Date.now() : 0);
      if (emArquivo > emLocal) {
        // Chave apagada no arquivo também "vem", mas não é dado que voltou.
        if ((await puxar(chave)) && valorAtual(chave) !== null) restauradas += 1;
      } else if (emLocal > emArquivo) {
        // Sem a chave no navegador, a marca é de quando ela foi apagada aqui: sobe como apagada.
        relogio[chave] = emLocal;
        sujas.add(chave);
      }
    }
    guardarRelogio();
    avisar({ restauradas });
    if (sujas.size > 0) void gravarPendentes();
  } catch { /* sem servidor: segue só com o navegador */ }
  return estado;
}

/** Traz uma chave do arquivo para o navegador (ou para a memória, se não couber). */
async function puxar(chave: string): Promise<boolean> {
  try {
    const resposta = await fetch(`/api/cofre/item?chave=${encodeURIComponent(chave)}`);
    if (!resposta.ok) return false;
    const item = (await resposta.json()) as { em: number; valor: string | null };
    if (item.valor === null) {
      sobra.delete(chave);
      if (armazem && originais) originais.removeItem.call(armazem, chave);
    } else if (gravarCru(chave, item.valor)) {
      sobra.delete(chave);
    } else {
      sobra.set(chave, item.valor);
    }
    relogio[chave] = item.em;
    sujas.delete(chave);
    return true;
  } catch {
    return false;
  }
}

/* ------------------------- exportar, importar, restaurar ------------------ */

/** Remove credenciais de um valor antes de ele virar arquivo de backup. */
export function limparSegredosDoBackup(chave: string, valor: string): string {
  let limpo = valor;
  const chaveAtual = chaveOpenRouter();
  if (chaveAtual) limpo = limpo.split(chaveAtual).join("[chave removida do backup]");
  if (chave === "astraschool.ai.settings") {
    try {
      const dados = JSON.parse(limpo) as Record<string, unknown>;
      delete dados.apiKey;
      delete dados.fallbackApiKey;
      delete dados.apiKeys;
      limpo = JSON.stringify(dados);
    } catch {
      // Configuração ilegível não carrega credencial legível; mantém o resto.
    }
  }
  return limpo;
}

export type ArquivoDeBackup = { app: "astraschool"; versao: 1; em: number; chaves: Record<string, string> };

/** Tudo do aluno num objeto só — inclusive o Cérebro — para ele levar embora. */
export function exportarTudo(agora = Date.now()): ArquivoDeBackup {
  const chaves: Record<string, string> = {};
  if (typeof window !== "undefined") {
    const alvo = armazem ?? window.localStorage;
    for (let i = 0; i < alvo.length; i++) {
      const chave = alvo.key(i);
      if (!chave || chave === CHAVE_DO_RELOGIO || !PREFIXOS.some((p) => chave.startsWith(p))) continue;
      const valor = sobra.get(chave) ?? alvo.getItem(chave);
      if (valor !== null) chaves[chave] = limparSegredosDoBackup(chave, valor);
    }
    sobra.forEach((valor, chave) => { chaves[chave] = limparSegredosDoBackup(chave, valor); });
  }
  return { app: "astraschool", versao: 1, em: agora, chaves };
}

export function lerArquivoDeBackup(texto: string): ArquivoDeBackup {
  let dados: unknown;
  try {
    dados = JSON.parse(texto);
  } catch {
    throw new Error("Este arquivo não é um backup do ASTRASCHOOL (não é JSON).");
  }
  const d = dados as Partial<ArquivoDeBackup> | null;
  if (!d || d.app !== "astraschool" || !d.chaves || typeof d.chaves !== "object") {
    throw new Error("Este arquivo não é um backup do ASTRASCHOOL.");
  }
  const chaves: Record<string, string> = {};
  for (const [chave, valor] of Object.entries(d.chaves)) {
    // Só chave do app e só texto: um arquivo de fora não escreve o que quiser aqui.
    if (typeof valor === "string" && chave !== CHAVE_DO_RELOGIO && PREFIXOS.some((p) => chave.startsWith(p))) {
      chaves[chave] = limparSegredosDoBackup(chave, valor);
    }
  }
  if (Object.keys(chaves).length === 0) throw new Error("O backup está vazio.");
  return { app: "astraschool", versao: 1, em: typeof d.em === "number" ? d.em : 0, chaves };
}

/**
 * Traz um backup de arquivo para dentro. Devolve quantas chaves entraram.
 * Depois disto a página precisa ser recarregada: as telas leram o estado antigo.
 */
export async function importarTudo(texto: string, agora = Date.now()): Promise<number> {
  const backup = lerArquivoDeBackup(texto);
  const alvo = armazem ?? window.localStorage;
  for (const [chave, valor] of Object.entries(backup.chaves)) {
    if (chave === "astraschool.cerebro") {
      // O Cérebro decide quem vence pela própria data: o importado tem que ser o mais novo.
      try {
        const cerebro = { ...(JSON.parse(valor) as Record<string, unknown>), atualizadoEm: agora };
        gravarCru(chave, JSON.stringify(cerebro));
        if (!MODO_INDEPENDENTE) {
          await fetch("/api/cerebro", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cerebro }) });
        }
      } catch { /* cérebro ilegível no backup: o resto entra mesmo assim */ }
      continue;
    }
    alvo.setItem(chave, valor);
  }
  await gravarPendentes();
  return Object.keys(backup.chaves).length;
}

/** Volta para um backup do servidor. A página precisa ser recarregada depois. */
export async function restaurarDoServidor(backup: string): Promise<number> {
  if (MODO_INDEPENDENTE) throw new Error("No modo independente não há backup no servidor. Importe o arquivo de backup deste aparelho.");
  await gravarPendentes();
  const resposta = await fetch("/api/cofre/restaurar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ backup }) });
  const dados = (await resposta.json().catch(() => ({}))) as { restauradas?: string[]; error?: string };
  if (!resposta.ok) throw new Error(dados.error ?? "Não consegui restaurar este backup.");
  return dados.restauradas?.length ?? 0;
}

/** Quanto do navegador está ocupado, em caracteres (o teto fica perto de 5 milhões). */
export function usoDoNavegador(): { usado: number; teto: number } {
  let usado = 0;
  if (typeof window !== "undefined") {
    const alvo = window.localStorage;
    for (let i = 0; i < alvo.length; i++) {
      const chave = alvo.key(i);
      if (chave) usado += chave.length + (lerCru(chave) ?? alvo.getItem(chave) ?? "").length;
    }
  }
  return { usado, teto: 5_000_000 };
}
