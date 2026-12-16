import type { Express, Request, Response } from "express";
import { mkdir, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";

type Language = "javascript" | "python";
export function workspaceExtension(language: Language) { return language === "python" ? "py" : "js"; }
export function workspaceFileName(title: string, language: Language, stamp = Date.now()) { const slug = title.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 42) || "pratica"; return `${slug}-${stamp}.${workspaceExtension(language)}`; }
export function workspaceLaunchDetails(file: string, language: Language) { const directory = path.dirname(file); const displayFile = file.replace(/\\/g, "/"); const displayDirectory = directory.replace(/\\/g, "/"); return { file, directory, command: language === "python" ? `python "${file}"` : `node "${file}"`, vscodeUrl: `vscode://file/${encodeURI(displayFile)}`, vscodeFolderUrl: `vscode://file/${encodeURI(displayDirectory)}` }; }
/**
 * Só arquivo que o próprio servidor criou: dentro da pasta de trabalho E com o
 * nome no formato de `workspaceFileName`. O caminho vira linha de comando do
 * cmd.exe ("node "<arquivo>""), e um nome com aspas ou `&` dentro da pasta
 * passava pela primeira checagem e executava o que viesse depois.
 */
export function isWorkspaceFile(directory: string, file: string) { const relative = path.relative(directory, file); return Boolean(relative) && !relative.startsWith("..") && !path.isAbsolute(relative) && /^[a-z0-9-]+\.(js|py)$/.test(relative); }
function validBody(body: unknown): body is { language: Language; code: string; title?: string } { if (!body || typeof body !== "object") return false; const data = body as Record<string, unknown>; return (data.language === "javascript" || data.language === "python") && typeof data.code === "string" && data.code.length <= 80_000 && (data.title === undefined || typeof data.title === "string"); }

export function registerWorkspaceRoutes(app: Express) {
  app.post("/api/workspace/file", async (req: Request, res: Response) => {
    if (!validBody(req.body)) return res.status(400).json({ error: "Não foi possível preparar o arquivo de prática." });
    const directory = path.resolve(process.env.ASTRASCHOOL_WORKSPACE ?? path.join(process.cwd(), "astraschool-workspace"));
    const name = workspaceFileName(req.body.title ?? "pratica", req.body.language);
    const file = path.join(directory, name);
    try { await mkdir(directory, { recursive: true }); await writeFile(file, req.body.code, "utf8"); return res.status(201).json(workspaceLaunchDetails(file, req.body.language)); } catch { return res.status(500).json({ error: "Não foi possível salvar o arquivo local agora." }); }
  });
  app.post("/api/workspace/open", (req: Request, res: Response) => {
    const data = req.body as { file?: unknown; target?: unknown; language?: unknown };
    const directory = path.resolve(process.env.ASTRASCHOOL_WORKSPACE ?? path.join(process.cwd(), "astraschool-workspace"));
    if (typeof data.file !== "string" || !isWorkspaceFile(directory, path.resolve(data.file)) || !["terminal", "folder"].includes(String(data.target)) || !["javascript", "python"].includes(String(data.language))) return res.status(400).json({ error: "Não foi possível abrir este item no espaço de trabalho." });
    const file = path.resolve(data.file); const target = data.target as "terminal" | "folder"; const language = data.language as Language;
    try {
      const child = target === "terminal" ? (process.platform === "win32" ? spawn("cmd.exe", ["/d", "/k", workspaceLaunchDetails(file, language).command], { cwd: directory, detached: true, stdio: "ignore" }) : spawn("x-terminal-emulator", ["-e", "sh", "-lc", `${workspaceLaunchDetails(file, language).command}; exec sh`], { cwd: directory, detached: true, stdio: "ignore" })) : (process.platform === "win32" ? spawn("explorer.exe", [directory], { detached: true, stdio: "ignore" }) : spawn("xdg-open", [directory], { detached: true, stdio: "ignore" }));
      child.unref(); return res.status(202).json({ ok: true });
    } catch { return res.status(500).json({ error: "Não foi possível abrir este aplicativo local." }); }
  });
}
