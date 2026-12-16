import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PORT_FILE_NAME, clearPortFile, portFilePath, readPortFile, writePortFile } from "./portFile";

let directory: string;

beforeEach(() => { directory = fs.mkdtempSync(path.join(os.tmpdir(), "astraschool-port-")); });
afterEach(() => { fs.rmSync(directory, { recursive: true, force: true }); });

describe("marca de porta", () => {
  it("o atalho lê exatamente a porta que o servidor gravou", () => {
    writePortFile(3021, directory);
    expect(readPortFile(directory)).toBe(3021);
  });

  it("grava um número por linha, que é o que o for /f do .bat consegue ler", () => {
    writePortFile(3025, directory);
    const conteudo = fs.readFileSync(path.join(directory, PORT_FILE_NAME), "utf8");
    expect(conteudo.trim()).toBe("3025");
    expect(conteudo.trim().split("\n")).toHaveLength(1);
  });

  it("não devolve porta nenhuma quando a marca não existe", () => {
    // É este caso que impede o atalho de abrir um servidor que já morreu.
    expect(readPortFile(directory)).toBeNull();
  });

  it("ignora marca corrompida em vez de abrir um endereço inválido", () => {
    fs.writeFileSync(portFilePath(directory), "lixo\n", "utf8");
    expect(readPortFile(directory)).toBeNull();
    fs.writeFileSync(portFilePath(directory), "99999\n", "utf8");
    expect(readPortFile(directory)).toBeNull();
    fs.writeFileSync(portFilePath(directory), "0\n", "utf8");
    expect(readPortFile(directory)).toBeNull();
  });

  it("a marca some ao ser limpa, e limpar duas vezes não quebra", () => {
    writePortFile(3020, directory);
    clearPortFile(directory);
    expect(readPortFile(directory)).toBeNull();
    expect(() => clearPortFile(directory)).not.toThrow();
  });

  it("uma execução nova sobrescreve a porta da execução anterior", () => {
    writePortFile(3020, directory);
    writePortFile(3021, directory);
    expect(readPortFile(directory)).toBe(3021);
  });
});
