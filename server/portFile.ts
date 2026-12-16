/**
 * A marca de porta.
 *
 * O servidor sobe na 3020 e, se ela estiver ocupada, vai para a próxima livre.
 * O atalho precisa saber em qual ele PAROU. A versão anterior varria a faixa
 * 3020–3029 e abria a primeira porta que respondesse — o que abria uma
 * instância antiga esquecida no ar em vez desta, e o aluno via a versão errada
 * do aplicativo sem nenhum aviso.
 *
 * Agora quem sabe a porta é quem escolheu a porta: o servidor grava aqui, o
 * atalho lê daqui.
 */

import fs from "node:fs";
import path from "node:path";

export const PORT_FILE_NAME = ".astraschool-port";

export function portFilePath(directory: string = process.cwd()): string {
  return path.join(directory, PORT_FILE_NAME);
}

export function writePortFile(port: number, directory?: string): void {
  fs.writeFileSync(portFilePath(directory), `${port}\n`, "utf8");
}

export function readPortFile(directory?: string): number | null {
  let raw: string;
  try {
    raw = fs.readFileSync(portFilePath(directory), "utf8");
  } catch {
    return null;
  }
  const port = Number.parseInt(raw.trim(), 10);
  return Number.isInteger(port) && port > 0 && port < 65536 ? port : null;
}

export function clearPortFile(directory?: string): void {
  try {
    fs.rmSync(portFilePath(directory));
  } catch {
    /* já não existe — nada a fazer */
  }
}

/**
 * Apaga a marca ao encerrar. Uma marca órfã de uma execução anterior faria o
 * próximo atalho abrir uma porta onde não há mais ninguém.
 */
export function clearPortFileOnExit(directory?: string): void {
  const remove = () => clearPortFile(directory);
  process.once("exit", remove);
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
    process.once(signal, () => { remove(); process.exit(0); });
  }
}
