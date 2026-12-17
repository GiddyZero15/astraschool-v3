import { describe, expect, it } from "vitest";
import { caminhoSeguroDoZip, lerZip } from "./lerZip";

/** Monta um .zip "stored" (sem compressão) na mão, para testar sem biblioteca. */
function zipDeTeste(arquivos: Array<{ caminho: string; conteudo: string }>): Blob {
  const codificador = new TextEncoder();
  const partes: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let deslocamento = 0;
  for (const arquivo of arquivos) {
    const nome = codificador.encode(arquivo.caminho);
    const dados = codificador.encode(arquivo.conteudo);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint32(18, dados.length, true);
    local.setUint32(22, dados.length, true);
    local.setUint16(26, nome.length, true);
    partes.push(new Uint8Array(local.buffer), nome, dados);

    const cabecalho = new DataView(new ArrayBuffer(46));
    cabecalho.setUint32(0, 0x02014b50, true);
    cabecalho.setUint16(4, 20, true);
    cabecalho.setUint16(6, 20, true);
    cabecalho.setUint32(20, dados.length, true);
    cabecalho.setUint32(24, dados.length, true);
    cabecalho.setUint16(28, nome.length, true);
    cabecalho.setUint32(42, deslocamento, true);
    central.push(new Uint8Array(cabecalho.buffer), nome);
    deslocamento += 30 + nome.length + dados.length;
  }
  const tamanhoCentral = central.reduce((soma, p) => soma + p.length, 0);
  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true);
  fim.setUint16(8, arquivos.length, true);
  fim.setUint16(10, arquivos.length, true);
  fim.setUint32(12, tamanhoCentral, true);
  fim.setUint32(16, deslocamento, true);
  return new Blob([...partes, ...central, new Uint8Array(fim.buffer)] as BlobPart[]);
}

describe("leitor de .zip no aparelho", () => {
  it("abre a pasta do zip e ignora segredo, node_modules e caminho perigoso", async () => {
    const zip = zipDeTeste([
      { caminho: "meu-projeto/src/index.ts", conteudo: "export const x = 1;\n" },
      { caminho: "meu-projeto/.env", conteudo: "CHAVE=segredo-que-nao-pode-sair" },
      { caminho: "meu-projeto/node_modules/lib/index.js", conteudo: "module.exports = 1;" },
      { caminho: "meu-projeto/../fora.ts", conteudo: "export const y = 2;" },
      { caminho: "meu-projeto/README.md", conteudo: "# Meu projeto\n" },
    ]);
    const resultado = await lerZip(zip);
    expect(resultado.candidatos.map((c) => c.caminho)).toEqual(["src/index.ts", "README.md"]);
    expect(resultado.candidatos[0]!.conteudo).toContain("export const x");
    expect(resultado.segredos).toEqual([".env"]);
    expect(JSON.stringify(resultado)).not.toContain("segredo-que-nao-pode-sair");
    expect(resultado.ignorados).toBe(2);
  });

  it("recusa caminho absoluto ou com ..", () => {
    expect(caminhoSeguroDoZip("src/index.ts")).toBe(true);
    expect(caminhoSeguroDoZip("../fora.ts")).toBe(false);
    expect(caminhoSeguroDoZip("/etc/passwd")).toBe(false);
    expect(caminhoSeguroDoZip("C:/windows/x.ts")).toBe(false);
  });

  it("arquivo que não é zip dá erro claro", async () => {
    await expect(lerZip(new Blob(["isto não é um zip"]))).rejects.toThrow(/não parece um \.zip/);
  });
});
