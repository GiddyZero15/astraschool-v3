import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { gravarCerebroNoDisco, lerCerebroDoDisco, pareceCerebro, pastaDeDados } from "./cerebroStore";

const cerebro = { versao: 1, lembrancas: [{ texto: "Prefere jogos", peso: 1 }], conceitos: [], eventos: [], consolidadoEm: null, consolidacoes: [], atualizadoEm: 1 };

describe("cérebro em arquivo", () => {
  let pasta = "";
  afterEach(async () => { if (pasta) await rm(pasta, { recursive: true, force: true }); });

  it("grava e lê de volta, criando a pasta", async () => {
    pasta = path.join(await mkdtemp(path.join(os.tmpdir(), "cerebro-")), "dados");
    await gravarCerebroNoDisco(cerebro, pasta);
    expect(await lerCerebroDoDisco(pasta)).toEqual(cerebro);
  });

  it("não deixa arquivo temporário para trás", async () => {
    pasta = await mkdtemp(path.join(os.tmpdir(), "cerebro-"));
    await gravarCerebroNoDisco(cerebro, pasta);
    expect(await readdir(pasta)).toEqual(["cerebro.json"]);
  });

  it("sem arquivo, não há cérebro — e não quebra", async () => {
    pasta = await mkdtemp(path.join(os.tmpdir(), "cerebro-"));
    expect(await lerCerebroDoDisco(pasta)).toBeNull();
  });

  it("só aceita o que tem forma de cérebro", () => {
    expect(pareceCerebro(cerebro)).toBe(true);
    expect(pareceCerebro({ versao: 1, lembrancas: [] })).toBe(false);
    expect(pareceCerebro("texto")).toBe(false);
  });

  it("a pasta pode ser apontada por variável de ambiente", () => {
    expect(pastaDeDados({ ASTRASCHOOL_DADOS: "/tmp/x" })).toBe(path.resolve("/tmp/x"));
    expect(pastaDeDados({})).toBe(path.join(process.cwd(), "dados"));
  });
});
