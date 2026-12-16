import { describe, expect, it } from "vitest";
import path from "node:path";
import { isWorkspaceFile, workspaceExtension, workspaceFileName, workspaceLaunchDetails } from "./workspace";

describe("workspace local", () => {
  it("usa extensões coerentes com a linguagem do exercício", () => {
    expect(workspaceExtension("javascript")).toBe("js");
    expect(workspaceExtension("python")).toBe("py");
  });
  it("gera um nome local seguro e legível para abrir na IDE", () => {
    expect(workspaceFileName("Funções e média", "javascript", 42)).toBe("funcoes-e-media-42.js");
  });
  it("prepara o comando e os atalhos para o arquivo salvo no espaço de trabalho", () => {
    const details = workspaceLaunchDetails(path.join(process.cwd(), "astraschool-workspace", "pratica.py"), "python");
    expect(details.command).toContain("python");
    expect(details.vscodeUrl).toContain("vscode://file/");
    expect(details.vscodeFolderUrl).toContain("astraschool-workspace");
  });
  it("só abre no terminal arquivo que o próprio servidor criou", () => {
    const pasta = path.join(process.cwd(), "astraschool-workspace");
    expect(isWorkspaceFile(pasta, path.join(pasta, workspaceFileName("Média", "python", 7)))).toBe(true);
    // O caminho vira linha de comando do cmd.exe: aspas e & executariam outra coisa.
    expect(isWorkspaceFile(pasta, path.join(pasta, 'x" & calc & ".js'))).toBe(false);
    expect(isWorkspaceFile(pasta, path.join(pasta, "..", "segredo.js"))).toBe(false);
    expect(isWorkspaceFile(pasta, path.join(pasta, "script.bat"))).toBe(false);
  });
});
