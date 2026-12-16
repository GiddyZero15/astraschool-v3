import { describe, expect, it } from "vitest";
import { briefingParaLia, gerarCodigoDaPonte, lerCodigoDaPonte, PREFIXO_PONTE } from "./atlasBridge";

const modulo = {
  identity: { name: "Painel de Preços em Tempo Real", purpose: "Acompanhar ações e conversão de moeda", category: "Dados" },
  intent: { objective: "Quero criar um painel tipo Binance", expectedResult: "Painel funcionando com atualização automática" },
  processing: ["Buscar cotações", "Converter moeda", "Desenhar a tabela"],
  layers: [
    { name: "Coleta", purpose: "Falar com a API", responsibilities: ["consultar", "tratar erro"], risks: ["limite de requisições"] },
    { name: "Interface", purpose: "Mostrar ao usuário", responsibilities: ["ordenar"], risks: ["travar em lista grande"] },
  ],
  decisions: [{ decision: "Guardar cotação em cache de 1 hora", tradeoff: "preço pode ficar defasado" }],
  metrics: [{ name: "Tempo de carga", target: "abaixo de 2s" }],
};

describe("código da ponte Atlas → LIA", () => {
  it("faz a volta completa sem perder nada do módulo", () => {
    const ponte = lerCodigoDaPonte(gerarCodigoDaPonte(modulo))!;
    expect(ponte.nome).toBe("Painel de Preços em Tempo Real");
    expect(ponte.etapas).toHaveLength(3);
    expect(ponte.camadas.map((c) => c.nome)).toEqual(["Coleta", "Interface"]);
    expect(ponte.decisoes[0]!.tradeoff).toBe("preço pode ficar defasado");
    expect(ponte.metricas[0]!.alvo).toBe("abaixo de 2s");
  });

  it("sobrevive a acento e cedilha — btoa sozinho quebraria aqui", () => {
    const ponte = lerCodigoDaPonte(gerarCodigoDaPonte({
      ...modulo,
      identity: { name: "Gestão de Manutenção Preditiva", purpose: "Previsão de falhas", category: "Operações" },
    }))!;
    expect(ponte.nome).toBe("Gestão de Manutenção Preditiva");
    expect(ponte.categoria).toBe("Operações");
  });

  it("o código é uma linha só, para caber num campo de texto", () => {
    const codigo = gerarCodigoDaPonte(modulo);
    expect(codigo.startsWith(PREFIXO_PONTE)).toBe(true);
    expect(codigo).not.toMatch(/\s/);
  });

  it("aceita o código colado com espaço, quebra de linha e aspas em volta", () => {
    const codigo = gerarCodigoDaPonte(modulo);
    expect(lerCodigoDaPonte(`  "${codigo}"  `)?.nome).toBe(modulo.identity.name);
    expect(lerCodigoDaPonte(`${codigo.slice(0, 20)}\n${codigo.slice(20)}`)?.nome).toBe(modulo.identity.name);
  });

  it("pedido normal do aluno não é confundido com código", () => {
    // É isto que deixa o mesmo campo servir para as duas coisas.
    expect(lerCodigoDaPonte("Quero aprender JavaScript do zero")).toBeNull();
    expect(lerCodigoDaPonte("")).toBeNull();
    expect(lerCodigoDaPonte("ATLAS1")).toBeNull();
  });

  it("código truncado na cópia é recusado em vez de virar curso vazio", () => {
    const codigo = gerarCodigoDaPonte(modulo);
    expect(lerCodigoDaPonte(codigo.slice(0, codigo.length - 30))).toBeNull();
    expect(lerCodigoDaPonte(`${PREFIXO_PONTE}naoehbase64valido!!!`)).toBeNull();
  });

  it("módulo antigo, sem as camadas técnicas, ainda gera código utilizável", () => {
    // Os módulos salvos antes da ampliação continuam no navegador do aluno.
    const ponte = lerCodigoDaPonte(gerarCodigoDaPonte({ identity: modulo.identity }))!;
    expect(ponte.nome).toBe(modulo.identity.name);
    expect(ponte.camadas).toEqual([]);
  });
});

describe("briefingParaLia", () => {
  const briefing = briefingParaLia(lerCodigoDaPonte(gerarCodigoDaPonte(modulo))!);

  it("manda ensinar ESTE sistema, não um curso genérico do assunto", () => {
    expect(briefing).toContain("não escreva um curso genérico");
    expect(briefing).toContain("Painel de Preços em Tempo Real");
  });

  it("leva as camadas, as decisões e os trade-offs para dentro do pedido", () => {
    expect(briefing).toContain("Coleta: Falar com a API");
    expect(briefing).toContain("limite de requisições");
    expect(briefing).toContain("o que se perde: preço pode ficar defasado");
  });

  it("cobra cobertura completa e amarra o projeto final ao sistema", () => {
    expect(briefing).toContain("TODAS as camadas");
    expect(briefing).toContain("projeto final");
  });

  it("não deixa rótulo órfão quando o módulo não tem aquela parte", () => {
    const magro = briefingParaLia(lerCodigoDaPonte(gerarCodigoDaPonte({ identity: modulo.identity }))!);
    expect(magro).not.toContain("Camadas do sistema");
    expect(magro).not.toContain("Decisões técnicas");
    expect(magro).toContain(modulo.identity.name);
  });
});
