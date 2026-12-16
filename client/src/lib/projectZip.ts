/**
 * Um .zip escrito do zero, sem dependência — no mesmo espírito do motor de
 * planilha em `planilha.ts`. Empacotar um projeto inteiro não precisa de
 * compressão (o conteúdo já é texto pequeno): "store" é um método de
 * compressão válido do formato ZIP, só que sem compressão nenhuma, e isso
 * reduz o escritor a cabeçalhos + bytes crus + diretório central. Trocar isso
 * por uma biblioteca de verdade só faria sentido se um dia o projeto
 * precisasse comprimir (deflate), que é bem mais que isto.
 */

export type EntradaDoZip = { caminho: string; conteudo: string };

const ASSINATURA_ARQUIVO_LOCAL = 0x04034b50;
const ASSINATURA_DIRETORIO_CENTRAL = 0x02014b50;
const ASSINATURA_FIM_DO_DIRETORIO = 0x06054b50;
/** Bit 11 do "general purpose flag": nome e conteúdo são UTF-8, não CP437. */
const FLAG_UTF8 = 0x0800;

const tabelaCrc32 = (() => {
  const tabela = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tabela[n] = c;
  }
  return tabela;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = tabelaCrc32[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Data e hora no formato DOS que o ZIP usa — hoje é informação boa o bastante, nenhuma ferramenta confere isto. */
function dataHoraDos(quando: Date): { data: number; hora: number } {
  const ano = Math.max(1980, quando.getFullYear());
  return {
    data: (((ano - 1980) << 9) | ((quando.getMonth() + 1) << 5) | quando.getDate()) & 0xffff,
    hora: ((quando.getHours() << 11) | (quando.getMinutes() << 5) | (quando.getSeconds() >> 1)) & 0xffff,
  };
}

class EscritorDeBytes {
  private partes: number[] = [];
  get tamanho() { return this.partes.length; }
  u8(valor: number) { this.partes.push(valor & 0xff); }
  u16(valor: number) { this.u8(valor); this.u8(valor >>> 8); }
  u32(valor: number) { this.u16(valor); this.u16(valor >>> 16); }
  bytes(valor: Uint8Array) { for (let i = 0; i < valor.length; i++) this.partes.push(valor[i]!); }
  // `new Uint8Array(length)` aloca um ArrayBuffer de verdade — diferente de
  // `Uint8Array.from`, que tipa como ArrayBufferLike e o Blob do navegador recusa.
  paraUint8Array() { const bruto = new Uint8Array(this.partes.length); bruto.set(this.partes); return bruto; }
}

/** Monta os bytes do .zip. Pura função de dados — fácil de testar sem navegador nenhum. */
export function construirZip(entradas: EntradaDoZip[], agora = new Date()): Uint8Array {
  const codificador = new TextEncoder();
  const { data, hora } = dataHoraDos(agora);
  const escritor = new EscritorDeBytes();
  const registros: Array<{ nome: Uint8Array; crc: number; tamanho: number; offset: number }> = [];

  for (const entrada of entradas) {
    // Barra normal sempre, mesmo em quem roda Windows: o ZIP guarda caminho com "/".
    const nome = codificador.encode(entrada.caminho.replace(/\\/g, "/"));
    const conteudo = codificador.encode(entrada.conteudo);
    const crc = crc32(conteudo);
    const offset = escritor.tamanho;

    escritor.u32(ASSINATURA_ARQUIVO_LOCAL);
    escritor.u16(20); // versão mínima para extrair
    escritor.u16(FLAG_UTF8);
    escritor.u16(0); // método: store
    escritor.u16(hora);
    escritor.u16(data);
    escritor.u32(crc);
    escritor.u32(conteudo.length); // comprimido = cru, sem compressão
    escritor.u32(conteudo.length);
    escritor.u16(nome.length);
    escritor.u16(0); // sem campo extra
    escritor.bytes(nome);
    escritor.bytes(conteudo);

    registros.push({ nome, crc, tamanho: conteudo.length, offset });
  }

  const inicioDoDiretorio = escritor.tamanho;
  for (const registro of registros) {
    escritor.u32(ASSINATURA_DIRETORIO_CENTRAL);
    escritor.u16(20); // versão de quem gerou
    escritor.u16(20); // versão mínima para extrair
    escritor.u16(FLAG_UTF8);
    escritor.u16(0);
    escritor.u16(hora);
    escritor.u16(data);
    escritor.u32(registro.crc);
    escritor.u32(registro.tamanho);
    escritor.u32(registro.tamanho);
    escritor.u16(registro.nome.length);
    escritor.u16(0);
    escritor.u16(0);
    escritor.u16(0);
    escritor.u16(0);
    escritor.u32(0);
    escritor.u32(registro.offset);
    escritor.bytes(registro.nome);
  }
  const tamanhoDoDiretorio = escritor.tamanho - inicioDoDiretorio;

  escritor.u32(ASSINATURA_FIM_DO_DIRETORIO);
  escritor.u16(0);
  escritor.u16(0);
  escritor.u16(registros.length);
  escritor.u16(registros.length);
  escritor.u32(tamanhoDoDiretorio);
  escritor.u32(inicioDoDiretorio);
  escritor.u16(0);

  return escritor.paraUint8Array();
}

export function zipParaBlob(bytes: Uint8Array): Blob {
  // @types/node tipa Uint8Array global como Uint8Array<ArrayBufferLike> (por
  // causa do Buffer), e o Blob do DOM só aceita Uint8Array<ArrayBuffer>. O
  // buffer É um ArrayBuffer de verdade (veio de `new Uint8Array(length)`).
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/zip" });
}

/** Dispara o download no navegador. Separado de `construirZip` para esta função sozinha não precisar de teste. */
export function baixarZip(nomeDoArquivo: string, entradas: EntradaDoZip[]): void {
  const url = URL.createObjectURL(zipParaBlob(construirZip(entradas)));
  const link = document.createElement("a");
  link.href = url;
  link.download = nomeDoArquivo;
  link.click();
  URL.revokeObjectURL(url);
}
