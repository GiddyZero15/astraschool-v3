import { mkdtemp, readFile, readdir, rm, writeFile, mkdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { chaveValida, gravarNoCofre, indiceDoCofre, lerDoCofre, listarBackups, pastaDeBackups, pastaDoCofre, restaurarBackup } from "./cofreStore";

let dados: string;
beforeEach(async () => { dados = await mkdtemp(path.join(os.tmpdir(), "cofre-")); });
afterEach(async () => { await rm(dados, { recursive: true, force: true }); });

const dia = (iso: string) => new Date(`${iso}T10:00:00`);

describe("cofre do aluno", () => {
  it("chave com caminho não entra: o cofre só escreve dentro da pasta dele", () => {
    expect(chaveValida("astraschool.courses")).toBe(true);
    expect(chaveValida("atlas-v2-profile")).toBe(true);
    for (const ruim of ["../segredo", "a/b", "a\\b", "..", "", ".env", "x".repeat(81), 3, null]) expect(chaveValida(ruim)).toBe(false);
  });

  it("guarda e devolve o valor com a hora", async () => {
    await gravarNoCofre("astraschool.courses", { em: 100, valor: "[1]" }, dados);
    expect(await lerDoCofre("astraschool.courses", dados)).toEqual({ em: 100, valor: "[1]" });
    expect(await indiceDoCofre(dados)).toEqual({ "astraschool.courses": { em: 100, tamanho: 3 } });
  });

  it("versão mais velha não passa por cima da mais nova", async () => {
    await gravarNoCofre("astraschool.courses", { em: 200, valor: "novo" }, dados);
    const resultado = await gravarNoCofre("astraschool.courses", { em: 150, valor: "velho" }, dados);
    expect(resultado).toEqual({ ok: false, motivo: "antigo", em: 200 });
    expect((await lerDoCofre("astraschool.courses", dados))?.valor).toBe("novo");
  });

  it("chave apagada fica registrada como apagada, para a outra porta saber", async () => {
    await gravarNoCofre("astraschool.agenda", { em: 1, valor: "x" }, dados);
    await gravarNoCofre("astraschool.agenda", { em: 2, valor: null }, dados);
    expect(await lerDoCofre("astraschool.agenda", dados)).toEqual({ em: 2, valor: null });
  });

  it("o backup do dia é como a chave estava ANTES da primeira mudança do dia", async () => {
    await gravarNoCofre("astraschool.courses", { em: 1, valor: "ontem" }, dados, dia("2026-11-14"));
    await gravarNoCofre("astraschool.courses", { em: 2, valor: "hoje cedo" }, dados, dia("2026-11-15"));
    await gravarNoCofre("astraschool.courses", { em: 3, valor: "hoje estragado" }, dados, dia("2026-11-15"));
    expect(await listarBackups(dados)).toEqual(["2026-11-15"]);
    const guardado = JSON.parse(await readFile(path.join(pastaDeBackups(dados), "2026-11-15", "astraschool.courses.json"), "utf8"));
    expect(guardado.valor).toBe("ontem");
  });

  it("só os 10 backups mais novos ficam", async () => {
    for (let d = 1; d <= 14; d++) {
      await gravarNoCofre("astraschool.courses", { em: d, valor: `v${d}` }, dados, dia(`2026-11-${`${d}`.padStart(2, "0")}`));
    }
    const backups = await listarBackups(dados);
    expect(backups).toHaveLength(10);
    expect(backups[0]).toBe("2026-11-14");
    expect(backups).not.toContain("2026-11-02");
  });

  it("restaurar devolve o backup, guarda o estado de agora e vence o navegador pela hora", async () => {
    await gravarNoCofre("astraschool.courses", { em: 1, valor: "bom" }, dados, dia("2026-11-14"));
    await gravarNoCofre("astraschool.courses", { em: 2, valor: "estragado" }, dados, dia("2026-11-15"));
    const agora = new Date("2026-11-15T18:30:05");
    expect(await restaurarBackup("2026-11-15", dados, agora)).toEqual(["astraschool.courses"]);
    expect(await lerDoCofre("astraschool.courses", dados)).toEqual({ em: agora.getTime(), valor: "bom" });
    const antes = (await listarBackups(dados)).find((n) => n.endsWith("antes-de-restaurar"))!;
    expect(antes).toBe("2026-11-15T18-30-05-antes-de-restaurar");
    const guardado = JSON.parse(await readFile(path.join(pastaDeBackups(dados), antes, "astraschool.courses.json"), "utf8"));
    expect(guardado.valor).toBe("estragado");
  });

  it("valor que encolhe muito de uma vez deixa cópia do anterior, mesmo no mesmo dia", async () => {
    const cheio = JSON.stringify(Array.from({ length: 40 }, (_, i) => ({ id: i, texto: "aula escrita pela LIA ".repeat(8) })));
    const agora = new Date("2026-11-15T09:15:30");
    await gravarNoCofre("astraschool.courses", { em: 1, valor: cheio }, dados, agora);
    // Navegador vazio em outra porta cria um módulo e grava por cima de tudo.
    await gravarNoCofre("astraschool.courses", { em: 2, valor: "[{\"id\":99}]" }, dados, agora);
    const copia = (await listarBackups(dados)).find((n) => n.endsWith("antes-de-encolher"))!;
    expect(copia).toBe("2026-11-15T09-15-30-antes-de-encolher");
    const guardado = JSON.parse(await readFile(path.join(pastaDeBackups(dados), copia, "astraschool.courses.json"), "utf8"));
    expect(guardado.valor).toBe(cheio);
    // E dá para voltar por ela.
    await restaurarBackup(copia, dados, new Date("2026-11-15T09:20:00"));
    expect((await lerDoCofre("astraschool.courses", dados))?.valor).toBe(cheio);
  });

  it("mudança pequena não gera cópia de emergência", async () => {
    const valor = "x".repeat(5000);
    await gravarNoCofre("astraschool.pratica", { em: 1, valor }, dados);
    await gravarNoCofre("astraschool.pratica", { em: 2, valor: valor.slice(0, 4000) }, dados);
    expect((await listarBackups(dados)).some((n) => n.includes("encolher"))).toBe(false);
  });

  it("nome de backup inventado é recusado — nada de sair da pasta", async () => {
    await expect(restaurarBackup("../../etc", dados)).rejects.toThrow(/desconhecido/);
    await expect(restaurarBackup("2020-01-01", dados)).rejects.toThrow(/desconhecido/);
  });

  it("arquivo estragado no cofre não derruba o índice", async () => {
    await mkdir(pastaDoCofre(dados), { recursive: true });
    await writeFile(path.join(pastaDoCofre(dados), "astraschool.pratica.json"), "{metade", "utf8");
    await gravarNoCofre("astraschool.agenda", { em: 5, valor: "ok" }, dados);
    expect(Object.keys(await indiceDoCofre(dados))).toEqual(["astraschool.agenda"]);
    expect((await readdir(pastaDoCofre(dados))).length).toBe(2);
  });
});
