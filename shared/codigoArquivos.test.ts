import { describe, expect, it } from "vitest";
import { ehSegredo, emPastaIgnorada, lerLinkDoGithub, linguagemDoArquivo, montarProjeto, numerarLinhas, ordenarPorImportancia, vaiLer } from "./codigoArquivos";

describe("segredos nunca são lidos", () => {
  it("reconhece pelo nome, antes de abrir", () => {
    for (const caminho of [".env", ".env.local", "config/.env.production", "chave.pem", "deploy/id_rsa", "credentials.json", "firebase-service-account.json", ".npmrc"]) {
      expect(ehSegredo(caminho)).toBe(true);
      expect(vaiLer(caminho, 10)).toBe("segredo");
    }
  });

  it("não confunde arquivo comum com segredo", () => {
    for (const caminho of ["src/env.ts", "environment.md", "keyboard.js", "src/secretaria.py"]) expect(ehSegredo(caminho)).toBe(false);
  });
});

describe("o que vale ler", () => {
  it("código e texto de projeto sim; gerado, binário, trava de dependência e minificado não", () => {
    expect(vaiLer("src/main.ts", 100)).toBe("ler");
    expect(vaiLer("Content/Placar.verse", 100)).toBe("ler");
    expect(vaiLer("Dockerfile", 100)).toBe("ler");
    expect(vaiLer("node_modules/react/index.js", 100)).toBe("ignorar");
    expect(vaiLer("Intermediate/Build/x.cpp", 100)).toBe("ignorar");
    expect(vaiLer("logo.png", 100)).toBe("ignorar");
    expect(vaiLer("package-lock.json", 100)).toBe("ignorar");
    expect(vaiLer("dist/app.min.js", 100)).toBe("ignorar");
    expect(vaiLer("src/gigante.ts", 300_000)).toBe("ignorar");
  });

  it("caminho do Windows também", () => {
    expect(emPastaIgnorada("projeto\\node_modules\\x.js")).toBe(true);
    expect(linguagemDoArquivo("src\\Jogo.cs")).toBe("C#");
  });
});

describe("montarProjeto", () => {
  it("põe o que explica o projeto primeiro", () => {
    const ordem = ordenarPorImportancia([{ caminho: "src/utils/data.ts" }, { caminho: "src/index.ts" }, { caminho: "README.md" }, { caminho: "package.json" }]);
    expect(ordem.map((a) => a.caminho)).toEqual(["README.md", "package.json", "src/index.ts", "src/utils/data.ts"]);
  });

  it("descarta binário disfarçado e avisa o que ficou de fora e os segredos pulados", () => {
    const p = montarProjeto({ tipo: "arquivos", nome: "x" }, [
      { caminho: "a.js", conteudo: "console.log(1)" },
      { caminho: "b.js", conteudo: "\u0000\u0001binário" },
    ], { segredosPulados: [".env"] });
    expect(p.arquivos.map((a) => a.caminho)).toEqual(["a.js"]);
    expect(p.arquivos[0]).toMatchObject({ linguagem: "JavaScript", linhas: 1 });
    expect(p.avisos.join(" ")).toMatch(/1 arquivo\(s\) ficaram de fora/);
    expect(p.avisos.join(" ")).toMatch(/\.env/);
  });

  it("respeita o teto total", () => {
    const grande = "x".repeat(150_000);
    const candidatos = Array.from({ length: 20 }, (_, i) => ({ caminho: `f${i}.js`, conteudo: grande }));
    const p = montarProjeto({ tipo: "arquivos", nome: "x" }, candidatos);
    expect(p.arquivos.reduce((s, a) => s + a.conteudo.length, 0)).toBeLessThanOrEqual(2_000_000);
    expect(p.omitidos).toBeGreaterThan(0);
  });
});

describe("numerarLinhas", () => {
  it("cada linha com o seu número, alinhado", () => {
    expect(numerarLinhas("a\nb", 9)).toBe(" 9| a\n10| b");
  });
});

describe("lerLinkDoGithub", () => {
  it("entende repositório, pasta e arquivo", () => {
    expect(lerLinkDoGithub("https://github.com/epic/jogo")).toEqual({ dono: "epic", repo: "jogo", ramo: null, subpasta: "" });
    expect(lerLinkDoGithub("github.com/epic/jogo.git")).toMatchObject({ repo: "jogo" });
    expect(lerLinkDoGithub("https://github.com/epic/jogo/tree/main/src/ui")).toEqual({ dono: "epic", repo: "jogo", ramo: "main", subpasta: "src/ui" });
    expect(lerLinkDoGithub("https://github.com/epic/jogo/blob/dev/Placar.verse")).toEqual({ dono: "epic", repo: "jogo", ramo: "dev", subpasta: "Placar.verse" });
  });

  it("recusa o que não é do GitHub", () => {
    expect(lerLinkDoGithub("https://gitlab.com/a/b")).toBeNull();
    expect(lerLinkDoGithub("https://github.com/so-o-dono")).toBeNull();
    expect(lerLinkDoGithub("não é link")).toBeNull();
  });
});
