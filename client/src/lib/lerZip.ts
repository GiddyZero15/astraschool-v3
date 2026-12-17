/**
 * Leitor de .zip no próprio aparelho, sem dependência nova.
 *
 * Lê o diretório central do zip, e só descomprime o que passar nas mesmas
 * travas do resto do "Meu código" (shared/codigoArquivos): segredo pelo nome
 * nem é descomprimido, node_modules/binário/gerado fica de fora, caminho com
 * ".." é recusado (zip-slip) e há teto de arquivos e de bytes — zip-bomb não
 * derruba a aba. Nada sai do aparelho: quem decide mandar para a LIA é o
 * aluno, depois, com a chave dele.
 */

import { LIMITES, normalizarCaminho, vaiLer } from "@shared/codigoArquivos";

export type ResultadoDoZip = {
  candidatos: Array<{ caminho: string; conteudo: string }>;
  segredos: string[];
  ignorados: number;
};

/** Teto do .zip em si, antes de qualquer descompressão. */
export const LIMITE_BYTES_DO_ZIP = 64 * 1024 * 1024;

type Entrada = {
  caminho: string;
  metodo: number;
  comprimido: number;
  tamanho: number;
  deslocamento: number;
};

function lerEntradas(dados: DataView, bytes: Uint8Array): Entrada[] {
  // Fim do diretório central (EOCD): procura a assinatura de trás para frente.
  let eocd = -1;
  for (let i = dados.byteLength - 22; i >= Math.max(0, dados.byteLength - 22 - 65536); i -= 1) {
    if (dados.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("Esse arquivo não parece um .zip válido.");
  const total = dados.getUint16(eocd + 10, true);
  let pos = dados.getUint32(eocd + 16, true);
  const entradas: Entrada[] = [];
  const decodificador = new TextDecoder();
  for (let n = 0; n < total; n += 1) {
    if (pos + 46 > dados.byteLength || dados.getUint32(pos, true) !== 0x02014b50) break;
    const metodo = dados.getUint16(pos + 10, true);
    const comprimido = dados.getUint32(pos + 20, true);
    const tamanho = dados.getUint32(pos + 24, true);
    const nomeLen = dados.getUint16(pos + 28, true);
    const extraLen = dados.getUint16(pos + 30, true);
    const comentarioLen = dados.getUint16(pos + 32, true);
    const deslocamento = dados.getUint32(pos + 42, true);
    const caminho = normalizarCaminho(decodificador.decode(bytes.subarray(pos + 46, pos + 46 + nomeLen)));
    entradas.push({ caminho, metodo, comprimido, tamanho, deslocamento });
    pos += 46 + nomeLen + extraLen + comentarioLen;
  }
  if (!entradas.length) throw new Error("Esse .zip está vazio ou danificado.");
  return entradas;
}

async function descomprimir(bytes: Uint8Array, entrada: Entrada): Promise<string> {
  const dados = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const pos = entrada.deslocamento;
  if (pos + 30 > dados.byteLength || dados.getUint32(pos, true) !== 0x04034b50) {
    throw new Error(`Não consegui abrir ${entrada.caminho} dentro do .zip.`);
  }
  const nomeLen = dados.getUint16(pos + 26, true);
  const extraLen = dados.getUint16(pos + 28, true);
  const inicio = pos + 30 + nomeLen + extraLen;
  const fatia = bytes.subarray(inicio, inicio + entrada.comprimido);
  if (entrada.metodo === 0) return new TextDecoder().decode(fatia);
  if (entrada.metodo !== 8) throw new Error(`O .zip usa um método de compressão que não sei abrir (${entrada.caminho}).`);
  if (typeof DecompressionStream === "undefined") {
    throw new Error("Este navegador não sabe descomprimir .zip. Extraia a pasta e escolha a pasta.");
  }
  const fluxo = new Blob([fatia as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Response(fluxo).text();
}

/** Caminho seguro dentro do projeto: sem "..", sem absoluto, sem drive. */
export function caminhoSeguroDoZip(caminho: string): boolean {
  if (!caminho || caminho.startsWith("/") || /^[a-zA-Z]:/.test(caminho)) return false;
  return !caminho.split("/").includes("..");
}

export async function lerZip(arquivo: Blob): Promise<ResultadoDoZip> {
  if (arquivo.size > LIMITE_BYTES_DO_ZIP) {
    throw new Error("Esse .zip é grande demais para ler aqui. Extraia e escolha só a pasta do código.");
  }
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const dados = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entradas = lerEntradas(dados, bytes);

  // Pasta única na raiz do zip vira o nome do projeto, como na pasta escolhida.
  const arquivos = entradas.filter((e) => e.caminho && !e.caminho.endsWith("/"));
  const primeira = arquivos[0]?.caminho.includes("/") ? arquivos[0].caminho.split("/")[0]! : null;
  const mesmaRaiz = primeira !== null && arquivos.every((e) => e.caminho.startsWith(`${primeira}/`));

  const candidatos: ResultadoDoZip["candidatos"] = [];
  const segredos: string[] = [];
  let ignorados = 0;
  let totalBytes = 0;
  for (const entrada of arquivos) {
    const caminho = mesmaRaiz ? entrada.caminho.slice(primeira!.length + 1) : entrada.caminho;
    if (!caminhoSeguroDoZip(caminho)) { ignorados += 1; continue; }
    // A trava vem ANTES de descomprimir: segredo nem é aberto.
    const decisao = vaiLer(caminho, entrada.tamanho);
    if (decisao === "segredo") { segredos.push(caminho); continue; }
    if (decisao === "ignorar") { ignorados += 1; continue; }
    if (candidatos.length >= LIMITES.arquivos || totalBytes + entrada.tamanho > LIMITES.bytesNoTotal) {
      ignorados += 1;
      continue;
    }
    const conteudo = await descomprimir(bytes, entrada);
    totalBytes += entrada.tamanho;
    candidatos.push({ caminho, conteudo });
  }
  return { candidatos, segredos, ignorados };
}
