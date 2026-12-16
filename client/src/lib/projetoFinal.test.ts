// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const completeWithLia = vi.fn();
vi.mock("./liaRuntime", () => ({
  completeWithLia: (...args: unknown[]) => completeWithLia(...args),
  streamWithLia: (...args: unknown[]) => completeWithLia(...args),
}));

import {
  LIMITE_DA_ENTREGA,
  PROJETOS_KEY,
  assinarProjetos,
  avaliarProjeto,
  entregaVazia,
  guardarEntrega,
  lerProjeto,
  marcarEntregavel,
  normalizarAvaliacao,
  notaDosCriterios,
  projetoAprovado,
  temProjeto,
} from "./projetoFinal";
import type { Course } from "./courseBuilder";
import { cerebroAtual, cerebroVazio, trocarCerebroParaTeste } from "./cerebro";
import { getProgress } from "./learner";

const criterios = ["Soma por categoria correta", "Não quebra com entrada vazia", "Tem menu de opções"];
const curso = {
  id: "py", topic: "Python", title: "Python do zero", summary: "", language: "Python", level: "iniciante", createdAt: 1, units: [],
  project: { title: "Controle de gastos", brief: "Registrar gastos e somar por categoria.", deliverables: ["gastos.py", "Menu"], acceptance: criterios },
} as unknown as Course;
const entrega = "def somar(gastos):\n    total = {}\n    for g in gastos:\n        total[g.categoria] = total.get(g.categoria, 0) + g.valor\n    return total";
const resposta = (payload: unknown) => ({ text: JSON.stringify(payload), model: "m" });
const veredito = (...situacoes: string[]) => ({
  criterios: situacoes.map((situacao, i) => ({ numero: i + 1, situacao, porque: `motivo ${i + 1}` })),
  acertos: ["soma certa"], proximoPasso: "trate a lista vazia", nota: 99,
});

beforeEach(() => {
  window.localStorage.clear();
  completeWithLia.mockReset();
  trocarCerebroParaTeste(cerebroVazio(Date.now()));
});

describe("a nota sai dos critérios", () => {
  it("atende vale inteiro, parcial vale metade — e o número do modelo é ignorado", () => {
    const avaliacao = normalizarAvaliacao(veredito("atende", "parcial", "falta"), criterios, 7)!;
    expect(avaliacao.nota).toBe(50);
    expect(avaliacao.criterios).toEqual([
      { criterio: criterios[0], situacao: "atende", porque: "motivo 1" },
      { criterio: criterios[1], situacao: "parcial", porque: "motivo 2" },
      { criterio: criterios[2], situacao: "falta", porque: "motivo 3" },
    ]);
    expect(avaliacao).toMatchObject({ acertos: ["soma certa"], proximoPasso: "trate a lista vazia", em: 7 });
  });

  it("cada critério procura a resposta pelo NÚMERO: lista fora de ordem ou com um a menos não desalinha", () => {
    const foraDeOrdem = { criterios: [{ numero: 3, situacao: "falta", porque: "sem menu" }, { numero: 1, situacao: "atende", porque: "ok" }], acertos: [], proximoPasso: "" };
    const avaliacao = normalizarAvaliacao(foraDeOrdem, criterios)!;
    expect(avaliacao.criterios.map((c) => c.situacao)).toEqual(["atende", "sem-avaliacao", "falta"]);
    expect(avaliacao.criterios[2]!.porque).toBe("sem menu");
    // O que a LIA pulou fica à vista e fora da conta: 1 de 2 avaliados.
    expect(avaliacao.criterios[1]!.porque).toMatch(/não avaliou/);
    expect(avaliacao.nota).toBe(50);
  });

  it("sem número, vale a ordem — mas só se a lista veio do tamanho certo", () => {
    const semNumero = (n: number) => ({ criterios: Array.from({ length: n }, () => ({ situacao: "atende", porque: "ok" })), acertos: [], proximoPasso: "" });
    expect(normalizarAvaliacao(semNumero(3), criterios)!.nota).toBe(100);
    // Dois vereditos para três critérios, sem dizer de quais: não dá para saber. Sem avaliação.
    expect(normalizarAvaliacao(semNumero(2), criterios)).toBeNull();
  });

  it("entende as variações que o modelo escreve na situação", () => {
    const ler = (situacao: string) => normalizarAvaliacao({ criterios: [{ numero: 1, situacao, porque: "" }] }, ["c"])?.criterios[0]!.situacao ?? "sem-avaliacao";
    expect(["Atende", "atendido", "OK"].map(ler)).toEqual(["atende", "atende", "atende"]);
    expect(["Parcial", "atende parcialmente", "em parte"].map(ler)).toEqual(["parcial", "parcial", "parcial"]);
    expect(["falta", "Não atende", "ausente"].map(ler)).toEqual(["falta", "falta", "falta"]);
    expect(ler("talvez")).toBe("sem-avaliacao");
  });

  it("nenhum critério avaliado, prosa ou lixo: não há avaliação", () => {
    expect(normalizarAvaliacao({ criterios: [], acertos: [], proximoPasso: "" }, criterios)).toBeNull();
    expect(normalizarAvaliacao("texto", criterios)).toBeNull();
    expect(normalizarAvaliacao(null, criterios)).toBeNull();
    expect(notaDosCriterios([])).toBeNull();
  });

  it("curso antigo sem critérios escritos usa a nota da LIA, trazida para 0–100", () => {
    expect(normalizarAvaliacao({ criterios: [], nota: 140, acertos: [], proximoPasso: "" }, [])!.nota).toBe(100);
    expect(normalizarAvaliacao({ criterios: [] }, [])).toBeNull();
  });
});

describe("aprovar o projeto", () => {
  const avaliar = (...situacoes: string[]) => normalizarAvaliacao(veredito(...situacoes), situacoes.map((_, i) => `c${i}`))!;

  it("critério faltando reprova, por mais alta que seja a média", () => {
    // Nove atendidos e um ausente: 90 de média, e mesmo assim não passa.
    const quase = avaliar(...Array.from({ length: 9 }, () => "atende"), "falta");
    expect(quase.nota).toBe(90);
    expect(projetoAprovado(quase)).toBe(false);
  });

  it("tudo atendido aprova; parcial demais derruba a nota abaixo do corte", () => {
    expect(projetoAprovado(avaliar("atende", "atende", "atende"))).toBe(true);
    expect(projetoAprovado(avaliar("atende", "atende", "atende", "atende", "parcial"))).toBe(true);
    expect(projetoAprovado(avaliar("atende", "parcial", "parcial"))).toBe(false);
    expect(projetoAprovado(undefined)).toBe(false);
  });

  it("critério que a LIA não avaliou não aprova por omissão", () => {
    const comBuraco = normalizarAvaliacao({ criterios: [{ numero: 1, situacao: "atende", porque: "" }] }, ["a", "b"])!;
    expect(comBuraco.nota).toBe(100);
    expect(projetoAprovado(comBuraco)).toBe(false);
  });
});

describe("avaliarProjeto", () => {
  it("não gasta a LIA com entrega vazia ou curta demais", async () => {
    expect(entregaVazia("   ")).toBe(true);
    await expect(avaliarProjeto({ curso, entrega: "print(1)" })).rejects.toThrow(/cole o que você fez/i);
    expect(completeWithLia).not.toHaveBeenCalled();
  });

  it("manda os critérios numerados, o pedido e a entrega, e pede JSON", async () => {
    completeWithLia.mockResolvedValueOnce(resposta(veredito("atende", "atende", "atende")));
    await avaliarProjeto({ curso, entrega });
    const pedido = completeWithLia.mock.calls[0]![0];
    const texto = pedido.messages[1].content as string;
    expect(pedido.responseFormat?.type).toBe("json_schema");
    expect(texto).toContain("2. Não quebra com entrada vazia");
    expect(texto).toContain("Registrar gastos e somar por categoria.");
    expect(texto).toContain("total.get(g.categoria, 0)");
  });

  it("entrega enorme é cortada no pedido, e o pedido diz que cortou", async () => {
    completeWithLia.mockResolvedValueOnce(resposta(veredito("atende", "atende", "atende")));
    await avaliarProjeto({ curso, entrega: `${"x".repeat(LIMITE_DA_ENTREGA)}FIM_QUE_NAO_CABE` });
    const texto = completeWithLia.mock.calls[0]![0].messages[1].content as string;
    expect(texto).not.toContain("FIM_QUE_NAO_CABE");
    expect(texto).toMatch(/cortada nos primeiros/);
  });

  it("guarda a avaliação, a melhor nota e o que ficou pendente vai para o Cérebro", async () => {
    completeWithLia.mockResolvedValueOnce(resposta(veredito("atende", "atende", "atende"))).mockResolvedValueOnce(resposta(veredito("atende", "falta", "parcial")));
    await avaliarProjeto({ curso, entrega });
    await avaliarProjeto({ curso, entrega });
    const salvo = lerProjeto("py");
    expect(salvo.avaliacao!.nota).toBe(50);
    expect(salvo.melhorNota).toBe(100);
    expect(salvo.entrega).toBe(entrega);
    const evento = cerebroAtual().eventos.at(-1)!;
    expect(evento).toMatchObject({ tipo: "exercicio", nota: 50 });
    expect(evento.detalhe).toContain("Não quebra com entrada vazia; Tem menu de opções");
  });

  it("reenviar a mesma entrega não rende XP; só a melhora rende", async () => {
    completeWithLia.mockResolvedValue(resposta(veredito("atende", "parcial", "falta")));
    await avaliarProjeto({ curso, entrega });
    const depoisDaPrimeira = getProgress().xp;
    expect(depoisDaPrimeira).toBe(25);
    await avaliarProjeto({ curso, entrega });
    expect(getProgress().xp).toBe(depoisDaPrimeira);
  });

  it("resposta ilegível vira mensagem que o aluno entende, e nada é gravado por cima", async () => {
    guardarEntrega("py", entrega);
    completeWithLia.mockResolvedValueOnce({ text: "não sei avaliar", model: "m" });
    await expect(avaliarProjeto({ curso, entrega })).rejects.toThrow(/não conseguiu avaliar o projeto/);
    expect(lerProjeto("py").avaliacao).toBeUndefined();
  });
});

describe("guardar o trabalho do aluno", () => {
  it("entregável marcado e desmarcado, sem repetir índice", () => {
    marcarEntregavel("py", 1, true);
    marcarEntregavel("py", 0, true);
    marcarEntregavel("py", 1, true);
    expect(lerProjeto("py").feitos).toEqual([0, 1]);
    expect(marcarEntregavel("py", 0, false).feitos).toEqual([1]);
  });

  it("guardar a entrega não apaga a avaliação anterior, e quem assina fica sabendo", async () => {
    completeWithLia.mockResolvedValueOnce(resposta(veredito("atende", "atende", "atende")));
    await avaliarProjeto({ curso, entrega });
    const ouvinte = vi.fn();
    const sair = assinarProjetos(ouvinte);
    guardarEntrega("py", `${entrega}\n# v2`);
    // Mesmo texto de novo: nada mudou, ninguém é avisado.
    guardarEntrega("py", `${entrega}\n# v2`);
    expect(ouvinte).toHaveBeenCalledTimes(1);
    sair();
    expect(lerProjeto("py")).toMatchObject({ entrega: `${entrega}\n# v2`, melhorNota: 100, avaliacao: { nota: 100 } });
  });

  it("registro estragado no armazenamento vira projeto em branco, sem quebrar a tela", () => {
    window.localStorage.setItem(PROJETOS_KEY, JSON.stringify({ py: { feitos: [1, 1, "x", -2], entrega: 5, avaliacao: { nota: "alta" }, melhorNota: 400 } }));
    expect(lerProjeto("py")).toEqual({ feitos: [1], entrega: "", melhorNota: 100, em: 0 });
    window.localStorage.setItem(PROJETOS_KEY, "{quebrado");
    expect(lerProjeto("py")).toEqual({ feitos: [], entrega: "", melhorNota: 0, em: 0 });
  });

  it("curso sem projeto de verdade não ganha o passo na trilha", () => {
    expect(temProjeto(curso)).toBe(true);
    expect(temProjeto({ project: { title: "Projeto final", brief: "", deliverables: [], acceptance: [] } })).toBe(false);
  });
});
