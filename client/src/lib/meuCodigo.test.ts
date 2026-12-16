// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const completeWithLia = vi.fn();
vi.mock("./liaRuntime", () => ({
  completeWithLia: (...args: unknown[]) => completeWithLia(...args),
  streamWithLia: (...args: unknown[]) => completeWithLia(...args),
}));

import { areaDoProjeto, carregarArquivosDoNavegador, lerAnalises, linguagemPrincipal, linkParaLinha } from "./meuCodigo";
import { analisarArquivo, analisarProjeto, briefingDoProjeto, cursoDoProjeto, pedidoDoProjeto } from "./meuCodigoLia";
import { cerebroAtual, cerebroVazio, trocarCerebroParaTeste } from "./cerebro";
import { montarProjeto } from "@shared/codigoArquivos";

const arquivo = (caminho: string, conteudo: string, pasta?: string) => {
  const f = new File([conteudo], caminho.split("/").pop()!);
  if (pasta) Object.defineProperty(f, "webkitRelativePath", { value: `${pasta}/${caminho}` });
  return f;
};

const projeto = montarProjeto({ tipo: "pasta", nome: "jogo", raiz: "C:\\Projetos\\jogo" }, [
  { caminho: "README.md", conteudo: "# Jogo" },
  { caminho: "src/main.ts", conteudo: "const x = 1\nconsole.log(x)" },
  { caminho: "src/placar.ts", conteudo: "export let pontos = 0" },
]);

beforeEach(() => {
  localStorage.clear();
  completeWithLia.mockReset();
  trocarCerebroParaTeste(cerebroVazio(Date.now()));
});

describe("carregar do navegador", () => {
  it("tira o nome da pasta escolhida dos caminhos e pula segredo", async () => {
    const p = await carregarArquivosDoNavegador([
      arquivo("src/app.py", "print(1)", "meu-jogo"),
      arquivo(".env", "SENHA=1", "meu-jogo"),
      arquivo("node_modules/x/i.js", "lixo", "meu-jogo"),
    ]);
    expect(p.origem).toEqual({ tipo: "arquivos", nome: "meu-jogo" });
    expect(p.arquivos.map((a) => a.caminho)).toEqual(["src/app.py"]);
    expect(p.segredosPulados).toEqual([".env"]);
  });

  it("só segredo: recusa com o motivo", async () => {
    await expect(carregarArquivosDoNavegador([arquivo(".env", "X=1")])).rejects.toThrow(/senha ou chave/);
  });
});

describe("detalhes do projeto", () => {
  it("o link leva ao arquivo na linha: VS Code na pasta local, GitHub no repositório, nada no arquivo enviado", () => {
    expect(linkParaLinha(projeto.origem, "src/main.ts", 2)).toEqual({ rotulo: "Abrir no VS Code", url: "vscode://file/C:/Projetos/jogo/src/main.ts:2" });
    expect(linkParaLinha({ tipo: "github", nome: "j", dono: "ana", repo: "j", ramo: "main", url: "https://github.com/ana/j" }, "src/a b.ts", 7)!.url)
      .toBe("https://github.com/ana/j/blob/main/src/a%20b.ts#L7");
    expect(linkParaLinha({ tipo: "arquivos", nome: "x" }, "a.ts", 1)).toBeNull();
  });

  it("projeto com Verse é de UEFN; a linguagem principal não conta documentação", () => {
    const verse = montarProjeto({ tipo: "arquivos", nome: "ilha" }, [{ caminho: "Placar.verse", conteudo: "a" }, { caminho: "README.md", conteudo: "x\n".repeat(50) }]);
    expect(areaDoProjeto(verse)).toBe("uefn");
    expect(linguagemPrincipal(verse)).toBe("Verse");
    expect(areaDoProjeto(projeto)).toBe("engenharia");
  });

  it("o pedido leva a árvore inteira e o conteúdo numerado", () => {
    const pedido = pedidoDoProjeto(projeto);
    expect(pedido).toContain("src/placar.ts (TypeScript, 1 linhas)");
    expect(pedido).toContain("2| console.log(x)");
  });
});

const visao = {
  resumo: "Um placar de jogo.", tecnologias: ["TypeScript"], estrutura: [{ caminho: "src/main.ts", papel: "entrada" }], comoRodar: ["npx tsx src/main.ts"],
  problemas: [
    { arquivo: "src/placar.ts", linha: 1, gravidade: "risco", titulo: "Estado global mutável", explicacao: "qualquer módulo muda os pontos", comoCorrigir: "encapsule" },
    { arquivo: "src/main.ts", linha: 1, gravidade: "melhoria", titulo: "Nome x", explicacao: "nome vago", comoCorrigir: "renomeie" },
  ],
  proximosPassos: ["Estudar módulos"], conceitos: ["Módulos ES", "Estado global"],
};

describe("analisarProjeto", () => {
  it("guarda a visão para não pagar de novo e ensina o Cérebro — erro e risco, não estilo", async () => {
    completeWithLia.mockResolvedValueOnce({ text: JSON.stringify(visao), model: "m" });
    await analisarProjeto(projeto);
    expect(lerAnalises(projeto.id).visaoGeral?.resumo).toBe("Um placar de jogo.");
    const c = cerebroAtual();
    expect(c.conceitos.map((k) => k.nome)).toEqual(expect.arrayContaining(["Módulos ES", "Estado global"]));
    const doCodigo = c.eventos.filter((e) => e.tipo === "codigo");
    expect(doCodigo).toHaveLength(1);
    expect(doCodigo[0]!.detalhe).toContain("src/placar.ts:1");
    expect(completeWithLia.mock.calls[0]![0].responseFormat.type).toBe("json_schema");
  });

  it("resposta ilegível vira mensagem", async () => {
    completeWithLia.mockResolvedValueOnce({ text: "hmm", model: "m" });
    await expect(analisarProjeto(projeto)).rejects.toThrow(/não conseguiu analisar/);
  });
});

describe("analisarArquivo", () => {
  it("o problema é sempre do arquivo explicado, e arquivo grande avisa que leu só o começo", async () => {
    const grande = montarProjeto({ tipo: "arquivos", nome: "g" }, [{ caminho: "big.js", conteudo: "x();\n".repeat(12_000) }]);
    completeWithLia.mockResolvedValueOnce({ text: JSON.stringify({ resumo: "Chama x.", partes: [{ linhas: "1-3", explicacao: "repete" }], problemas: [{ arquivo: "outro.js", linha: 2, gravidade: "erro", titulo: "x não existe", explicacao: "", comoCorrigir: "" }], conceitos: [] }), model: "m" });
    const a = await analisarArquivo(grande, grande.arquivos[0]!);
    expect(a.problemas[0]!.arquivo).toBe("big.js");
    expect(a.cortado).toBe(true);
    expect(lerAnalises(grande.id).arquivos["big.js"]?.resumo).toBe("Chama x.");
  });
});

describe("curso do projeto", () => {
  it("o briefing leva o projeto e os problemas, para cada aula ser sobre ele", () => {
    const texto = briefingDoProjeto(projeto, { ...visao, em: 0 });
    expect(texto).toContain("Projeto: jogo");
    expect(texto).toContain("[risco] src/placar.ts:1 — Estado global mutável");
  });

  it("vira um curso na área do projeto", async () => {
    const outline = { title: "Trabalhar no jogo", summary: "", level: "iniciante", units: [{ title: "U", goal: "", lessons: [{ title: "A", objective: "", minutes: 20 }] }], project: { title: "", brief: "", deliverables: [], acceptance: [] } };
    completeWithLia.mockResolvedValueOnce({ text: JSON.stringify(outline), model: "m" });
    const verse = montarProjeto({ tipo: "arquivos", nome: "ilha" }, [{ caminho: "Placar.verse", conteudo: "placar := class(creative_device):" }]);
    const curso = await cursoDoProjeto(verse, { ...visao, em: 0 });
    expect(curso.area).toBe("uefn");
    expect(curso.language).toBe("Verse");
    expect(completeWithLia.mock.calls[0]![0].messages[1].content).toContain("O PROJETO DO ALUNO");
  });
});

describe("conversa sobre o código", () => {
  it("leva o código do projeto, não só o arquivo aberto — a pergunta pode ser de outro arquivo", async () => {
    const { codigoParaConversa } = await import("./meuCodigoLia");
    const leia = projeto.arquivos.find((a) => a.caminho === "README.md")!;
    const contexto = codigoParaConversa(projeto, leia, "o que faz a linha 2 do main.ts?");
    expect(contexto).toContain("===== README.md =====");
    expect(contexto).toContain("2| console.log(x)");
    // O citado na pergunta vem logo depois do aberto.
    expect(contexto.indexOf("src/main.ts")).toBeLessThan(contexto.indexOf("src/placar.ts"));
  });
});
