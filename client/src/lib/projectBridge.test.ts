import { describe, expect, it } from "vitest";
import { briefingParaLiaDoProjeto, gerarCodigoDaPonteProjeto, lerCodigoDaPonteProjeto, PREFIXO_PONTE_PROJETO } from "./projectBridge";

const projeto = {
  identity: { name: "API de Tarefas", purpose: "Ensinar REST com persistência", area: "engenharia", stack: "Node + Express" },
  structure: [
    { path: "src", kind: "pasta", description: "código-fonte" },
    { path: "src/index.js", kind: "arquivo", description: "sobe o servidor" },
  ],
  setup: ["npm install", "npm start"],
  risks: ["sem autenticação"],
};

describe("código da ponte Construtor de projeto → LIA", () => {
  it("faz a volta completa sem perder nada do projeto", () => {
    const ponte = lerCodigoDaPonteProjeto(gerarCodigoDaPonteProjeto(projeto))!;
    expect(ponte.nome).toBe("API de Tarefas");
    expect(ponte.area).toBe("engenharia");
    expect(ponte.estrutura).toHaveLength(2);
    expect(ponte.estrutura[1]).toEqual({ caminho: "src/index.js", tipo: "arquivo", descricao: "sobe o servidor" });
    expect(ponte.passos).toEqual(["npm install", "npm start"]);
    expect(ponte.riscos).toEqual(["sem autenticação"]);
  });

  it("sobrevive a acento e cedilha", () => {
    const ponte = lerCodigoDaPonteProjeto(gerarCodigoDaPonteProjeto({
      ...projeto,
      identity: { name: "Gestão de Permissões", purpose: "Autorização", area: "engenharia", stack: "Node" },
    }))!;
    expect(ponte.nome).toBe("Gestão de Permissões");
  });

  it("o código é uma linha só, para caber num campo de texto", () => {
    const codigo = gerarCodigoDaPonteProjeto(projeto);
    expect(codigo.startsWith(PREFIXO_PONTE_PROJETO)).toBe(true);
    expect(codigo).not.toMatch(/\s/);
  });

  it("não deixa a área virar qualquer coisa — só engenharia ou uefn", () => {
    const ponte = lerCodigoDaPonteProjeto(gerarCodigoDaPonteProjeto({ ...projeto, identity: { ...projeto.identity, area: "investimentos" } }))!;
    expect(ponte.area).toBe("engenharia");
  });

  it("pedido normal do aluno não é confundido com código", () => {
    expect(lerCodigoDaPonteProjeto("Quero aprender Verse do zero")).toBeNull();
    expect(lerCodigoDaPonteProjeto("")).toBeNull();
    expect(lerCodigoDaPonteProjeto(PREFIXO_PONTE_PROJETO.slice(0, 4))).toBeNull();
  });

  it("código truncado na cópia é recusado", () => {
    const codigo = gerarCodigoDaPonteProjeto(projeto);
    expect(lerCodigoDaPonteProjeto(codigo.slice(0, codigo.length - 20))).toBeNull();
  });

  it("não confunde com o código do Atlas (prefixos diferentes)", () => {
    expect(lerCodigoDaPonteProjeto("ATLAS1-abc")).toBeNull();
  });
});

describe("briefingParaLiaDoProjeto", () => {
  const briefing = briefingParaLiaDoProjeto(lerCodigoDaPonteProjeto(gerarCodigoDaPonteProjeto(projeto))!);

  it("manda construir ESTE projeto e nunca entregar o código pronto", () => {
    expect(briefing).toContain("não escreva um curso genérico");
    expect(briefing).toContain("não entregue o código pronto");
    expect(briefing).toContain("API de Tarefas");
  });

  it("leva a árvore e o passo a passo para dentro do pedido", () => {
    expect(briefing).toContain("[arquivo] src/index.js: sobe o servidor");
    expect(briefing).toContain("1. npm install");
  });

  it("avisa que Verse não roda aqui quando o projeto é de UEFN", () => {
    const uefn = briefingParaLiaDoProjeto(lerCodigoDaPonteProjeto(gerarCodigoDaPonteProjeto({
      ...projeto,
      identity: { name: "Placar UEFN", purpose: "Ensinar Verse", area: "uefn", stack: "Verse" },
    }))!);
    expect(uefn).toContain("Verse não roda no navegador");
  });

  it("projeto sem riscos não deixa rótulo órfão", () => {
    const semRiscos = briefingParaLiaDoProjeto(lerCodigoDaPonteProjeto(gerarCodigoDaPonteProjeto({ ...projeto, risks: [] }))!);
    expect(semRiscos).not.toContain("Riscos que o aluno precisa saber");
  });
});
