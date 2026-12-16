import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { lerGithub, lerPasta } from "./codigoFontes";

describe("lerPasta", () => {
  let pasta = "";
  afterEach(async () => { if (pasta) await rm(pasta, { recursive: true, force: true }); });

  async function projeto(arquivos: Record<string, string>) {
    pasta = await mkdtemp(path.join(os.tmpdir(), "meu-codigo-"));
    for (const [caminho, conteudo] of Object.entries(arquivos)) {
      const destino = path.join(pasta, ...caminho.split("/"));
      await mkdir(path.dirname(destino), { recursive: true });
      await writeFile(destino, conteudo);
    }
    return pasta;
  }

  it("lê o código, pula segredo e pasta gerada, e avisa", async () => {
    const raiz = await projeto({
      "README.md": "# Jogo",
      "src/main.ts": "console.log('oi')",
      ".env": "OPENROUTER_API_KEY=segredo",
      "node_modules/lib/index.js": "lixo",
      "logo.png": "binário",
    });
    const p = await lerPasta(raiz);
    expect(p.arquivos.map((a) => a.caminho)).toEqual(["README.md", "src/main.ts"]);
    expect(p.segredosPulados).toEqual([".env"]);
    expect(JSON.stringify(p)).not.toContain("segredo\"");
    expect(p.origem).toMatchObject({ tipo: "pasta", raiz: path.resolve(raiz) });
    expect(p.avisos.join(" ")).toMatch(/\.env/);
  });

  it("aceita o caminho com aspas, como o Windows copia", async () => {
    const raiz = await projeto({ "a.py": "print(1)" });
    expect((await lerPasta(`"${raiz}"`)).arquivos).toHaveLength(1);
  });

  it("um arquivo só também vale", async () => {
    const raiz = await projeto({ "Placar.verse": "placar := class(creative_device):" });
    const p = await lerPasta(path.join(raiz, "Placar.verse"));
    expect(p.arquivos[0]).toMatchObject({ caminho: "Placar.verse", linguagem: "Verse" });
  });

  it("recusa abrir um arquivo de segredo apontado direto", async () => {
    const raiz = await projeto({ ".env": "X=1" });
    await expect(lerPasta(path.join(raiz, ".env"))).rejects.toThrow(/senha ou chave/);
  });

  it("caminho que não existe vira mensagem que dá para agir", async () => {
    await expect(lerPasta(path.join(os.tmpdir(), "nao-existe-mesmo-123"))).rejects.toThrow(/Copiar caminho/);
  });
});

describe("lerGithub", () => {
  const resposta = (corpo: unknown, status = 200) => new Response(typeof corpo === "string" ? corpo : JSON.stringify(corpo), { status });

  function githubFalso(arquivos: Record<string, string>, opcoes: { status?: number } = {}) {
    return vi.fn(async (url: string) => {
      if (opcoes.status) return resposta({}, opcoes.status);
      if (url.endsWith("/repos/ana/jogo")) return resposta({ default_branch: "main" });
      if (url.includes("/git/trees/")) return resposta({ tree: Object.keys(arquivos).map((p) => ({ path: p, type: "blob", size: arquivos[p]!.length })) });
      const caminho = decodeURIComponent(url.split("/main/")[1] ?? "");
      return caminho in arquivos ? resposta(arquivos[caminho]!) : resposta("", 404);
    }) as unknown as typeof fetch;
  }

  it("lê o repositório pelo ramo padrão, sem tocar no segredo", async () => {
    const buscar = githubFalso({ "README.md": "# Jogo", "src/app.js": "x()", ".env": "SEGREDO=1" });
    const p = await lerGithub("https://github.com/ana/jogo", buscar, {});
    expect(p.arquivos.map((a) => a.caminho)).toEqual(["README.md", "src/app.js"]);
    expect(p.origem).toMatchObject({ tipo: "github", dono: "ana", repo: "jogo", ramo: "main" });
    // O conteúdo do .env nunca foi pedido ao GitHub.
    expect((buscar as unknown as ReturnType<typeof vi.fn>).mock.calls.some(([u]) => String(u).includes(".env"))).toBe(false);
  });

  it("link de pasta lê só o que está dentro dela", async () => {
    const buscar = githubFalso({ "src/ui/menu.ts": "m()", "src/core/x.ts": "x()" });
    const p = await lerGithub("https://github.com/ana/jogo/tree/main/src/ui", buscar, {});
    expect(p.arquivos.map((a) => a.caminho)).toEqual(["src/ui/menu.ts"]);
  });

  it("repositório privado ou inexistente, e limite do GitHub, viram mensagens claras", async () => {
    await expect(lerGithub("https://github.com/ana/jogo", githubFalso({}, { status: 404 }), {})).rejects.toThrow(/é público/);
    await expect(lerGithub("https://github.com/ana/jogo", githubFalso({}, { status: 403 }), {})).rejects.toThrow(/60 consultas/);
  });

  it("com GITHUB_TOKEN, manda o token", async () => {
    const buscar = githubFalso({ "a.js": "1" });
    await lerGithub("https://github.com/ana/jogo", buscar, { GITHUB_TOKEN: "tk" });
    const [, init] = (buscar as unknown as ReturnType<typeof vi.fn>).mock.calls[0]!;
    expect((init as RequestInit).headers).toMatchObject({ Authorization: "Bearer tk" });
  });
});
