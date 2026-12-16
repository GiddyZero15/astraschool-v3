import { describe, expect, it } from "vitest";
import { construirZip } from "./projectZip";

/**
 * Referência de CRC32 independente da implementação em `projectZip.ts` — se o
 * teste usasse a mesma tabela do módulo, um bug na tabela passaria sem ser
 * notado. Este é o algoritmo bit a bit do próprio padrão ZIP (RFC 1952).
 */
function crc32Referencia(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function leUint16(bytes: Uint8Array, offset: number) {
  return bytes[offset]! | (bytes[offset + 1]! << 8);
}
function leUint32(bytes: Uint8Array, offset: number) {
  return (bytes[offset]! | (bytes[offset + 1]! << 8) | (bytes[offset + 2]! << 16) | (bytes[offset + 3]! << 24)) >>> 0;
}

/** Lê o .zip de volta — não usa nenhuma lib, só o que `construirZip` escreveu. */
function lerZip(bytes: Uint8Array) {
  // O "fim do diretório central" é o último registro de tamanho fixo (22 bytes, sem comentário).
  const fimDoDiretorio = bytes.length - 22;
  expect(leUint32(bytes, fimDoDiretorio)).toBe(0x06054b50);
  const totalDeEntradas = leUint16(bytes, fimDoDiretorio + 10);
  const offsetDoDiretorio = leUint32(bytes, fimDoDiretorio + 16);

  const decodificador = new TextDecoder();
  const entradas: Array<{ caminho: string; conteudo: string; crcGravado: number }> = [];
  let cursor = offsetDoDiretorio;
  for (let i = 0; i < totalDeEntradas; i++) {
    expect(leUint32(bytes, cursor)).toBe(0x02014b50);
    const crcGravado = leUint32(bytes, cursor + 16);
    const tamanhoComprimido = leUint32(bytes, cursor + 20);
    const tamanhoDoNome = leUint16(bytes, cursor + 28);
    const offsetDoArquivoLocal = leUint32(bytes, cursor + 42);
    const nome = decodificador.decode(bytes.slice(cursor + 46, cursor + 46 + tamanhoDoNome));
    cursor += 46 + tamanhoDoNome;

    expect(leUint32(bytes, offsetDoArquivoLocal)).toBe(0x04034b50);
    const tamanhoDoNomeLocal = leUint16(bytes, offsetDoArquivoLocal + 26);
    const inicioDoConteudo = offsetDoArquivoLocal + 30 + tamanhoDoNomeLocal;
    const conteudo = decodificador.decode(bytes.slice(inicioDoConteudo, inicioDoConteudo + tamanhoComprimido));

    entradas.push({ caminho: nome, conteudo, crcGravado });
  }
  return entradas;
}

describe("construirZip", () => {
  it("guarda caminho e conteúdo de cada arquivo, intactos na volta", () => {
    const zip = construirZip([
      { caminho: "src/index.js", conteudo: "console.log(1)" },
      { caminho: "leia-me.md", conteudo: "# Projeto\n\nAcentuação: áéíóú ção" },
    ]);
    const lidas = lerZip(zip);
    expect(lidas.map((e) => e.caminho)).toEqual(["src/index.js", "leia-me.md"]);
    expect(lidas[0]!.conteudo).toBe("console.log(1)");
    expect(lidas[1]!.conteudo).toBe("# Projeto\n\nAcentuação: áéíóú ção");
  });

  it("grava o CRC-32 certo do conteúdo em UTF-8 — senão todo descompactador recusa o arquivo", () => {
    const zip = construirZip([{ caminho: "a.txt", conteudo: "áéíóú" }]);
    const [lida] = lerZip(zip);
    const crcEsperado = crc32Referencia(new TextEncoder().encode("áéíóú"));
    expect(lida!.crcGravado).toBe(crcEsperado);
  });

  it("troca barra invertida por barra normal no caminho", () => {
    const zip = construirZip([{ caminho: "pasta\\arquivo.txt", conteudo: "x" }]);
    const [lida] = lerZip(zip);
    expect(lida!.caminho).toBe("pasta/arquivo.txt");
  });

  it("zip sem arquivo nenhum ainda é um zip válido (fim de diretório com zero entradas)", () => {
    const zip = construirZip([]);
    expect(lerZip(zip)).toEqual([]);
  });
});
