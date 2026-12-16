import { describe, expect, it } from "vitest";
import {
  aplicarConsolidacao,
  apagarLembranca,
  cerebroVazio,
  contextoDoCerebro,
  ensinar,
  esquecer,
  eventosNovos,
  idDoConceito,
  lerCerebro,
  paraRevisar,
  proximaRevisao,
  registrarAula,
  registrarDesempenho,
  registrarEvento,
} from "./cerebro";

const DIA = 24 * 60 * 60 * 1000;
const T0 = Date.parse("2026-10-31T12:00:00");

describe("mapa de conceitos", () => {
  it("a aula põe os conceitos no mapa, ligados entre si, e ver não é saber", () => {
    const c = registrarAula(cerebroVazio(T0), { area: "uefn", aula: "Eventos", conceitos: ["Subscribe", "creative_device", "OnBegin"] }, T0);
    expect(c.conceitos).toHaveLength(3);
    const sub = c.conceitos.find((k) => k.id === "subscribe")!;
    expect(sub.dominio).toBe(0);
    expect(sub.ligacoes.sort()).toEqual(["creative-device", "onbegin"]);
    expect(sub.revisarEm).toBe(T0 + DIA);
  });

  it("o mesmo conceito escrito diferente não duplica", () => {
    let c = registrarAula(cerebroVazio(T0), { area: "engenharia", aula: "A", conceitos: ["Recursão de cauda"] }, T0);
    c = registrarAula(c, { area: "engenharia", aula: "B", conceitos: ["recursao  de Cauda", "Pilha"] }, T0);
    expect(c.conceitos.map((k) => k.id).sort()).toEqual(["pilha", "recursao-de-cauda"]);
    expect(idDoConceito("<suspends>")).toBe("<suspends>");
  });

  it("a primeira nota vale inteira; depois, um acerto de sorte não vira 'domina'", () => {
    let c = registrarDesempenho(cerebroVazio(T0), { area: "engenharia", aula: "A", conceitos: ["Pilha"], nota: 40, tipo: "quiz", detalhe: "" }, T0);
    expect(c.conceitos[0]!.dominio).toBe(40);
    c = registrarDesempenho(c, { area: "engenharia", aula: "A", conceitos: ["Pilha"], nota: 100, tipo: "exercicio", detalhe: "" }, T0);
    expect(c.conceitos[0]!.dominio).toBe(64);
    expect(c.conceitos[0]!.vezes).toBe(2);
  });

  it("revisão espaçada: o fraco volta amanhã, o forte volta em semanas", () => {
    expect(proximaRevisao(20, T0)).toBe(T0 + DIA);
    expect(proximaRevisao(95, T0)).toBe(T0 + 21 * DIA);
  });

  it("para revisar: só o que venceu, do mais fraco para o mais forte", () => {
    let c = registrarDesempenho(cerebroVazio(T0), { area: "engenharia", aula: "A", conceitos: ["Forte"], nota: 95, tipo: "quiz", detalhe: "" }, T0);
    c = registrarDesempenho(c, { area: "engenharia", aula: "A", conceitos: ["Fraco"], nota: 20, tipo: "quiz", detalhe: "" }, T0);
    expect(paraRevisar(c, T0 + 2 * DIA).map((k) => k.nome)).toEqual(["Fraco"]);
    expect(paraRevisar(c, T0 + 30 * DIA).map((k) => k.nome)).toEqual(["Fraco", "Forte"]);
    expect(paraRevisar(c, T0 + 30 * DIA, "uefn")).toEqual([]);
  });
});

describe("lembranças", () => {
  it("o que o aluno conta entra com peso máximo, sem repetir e sem enfraquecer", () => {
    let c = ensinar(cerebroVazio(T0), "Prefiro exemplos com jogos", null, T0);
    c = ensinar(c, "prefiro exemplos com JOGOS.", null, T0);
    expect(c.lembrancas).toHaveLength(1);
    expect(esquecer(c, T0 + 100 * DIA).lembrancas[0]!.peso).toBe(1);
  });

  it("o tempo enfraquece o que não é confirmado, e esquece de vez abaixo do mínimo", () => {
    let c = aplicarConsolidacao(cerebroVazio(T0), [{ acao: "criar", tipo: "lacuna", texto: "Confunde == com ===", area: "engenharia" }], "", [], T0);
    expect(c.lembrancas[0]!.peso).toBe(0.5);
    c = esquecer(c, T0 + 2 * 7 * DIA);
    expect(c.lembrancas[0]!.peso).toBeCloseTo(0.405, 3);
    expect(esquecer(c, T0 + 40 * 7 * DIA).lembrancas).toHaveLength(0);
  });

  it("esquecer todo dia não desgasta duas vezes a mesma semana", () => {
    let c = aplicarConsolidacao(cerebroVazio(T0), [{ acao: "criar", tipo: "lacuna", texto: "x", area: null }], "", [], T0);
    for (let dia = 1; dia <= 14; dia++) c = esquecer(c, T0 + dia * DIA);
    expect(c.lembrancas[0]!.peso).toBeCloseTo(0.405, 3);
  });

  it("criar o que já existe vira reforço, não frase repetida", () => {
    let c = aplicarConsolidacao(cerebroVazio(T0), [{ acao: "criar", tipo: "erro", texto: "Esquece o caso base", area: "engenharia" }], "", [], T0);
    c = aplicarConsolidacao(c, [{ acao: "criar", tipo: "erro", texto: "esquece o caso base!", area: "engenharia" }], "", [], T0);
    expect(c.lembrancas).toHaveLength(1);
    expect(c.lembrancas[0]).toMatchObject({ peso: 0.7, evidencias: 2 });
  });

  it("a LIA não apaga nem enfraquece o que o aluno contou", () => {
    let c = ensinar(cerebroVazio(T0), "Tenho prova de Java dia 10", "engenharia", T0);
    c = aplicarConsolidacao(c, [{ acao: "esquecer", tipo: "aluno", texto: "Tenho prova de Java dia 10", area: "engenharia" }], "", [], T0);
    expect(c.lembrancas).toHaveLength(1);
  });

  it("o aluno pode apagar qualquer lembrança", () => {
    const c = ensinar(cerebroVazio(T0), "Gosto de Python", null, T0);
    expect(apagarLembranca(c, c.lembrancas[0]!.id).lembrancas).toEqual([]);
  });

  it("a consolidação marca quando foi, guarda o resumo e liga conceitos", () => {
    let c = registrarAula(cerebroVazio(T0), { area: "uefn", aula: "A", conceitos: ["Sleep"] }, T0);
    c = registrarAula(c, { area: "uefn", aula: "B", conceitos: ["spawn"] }, T0);
    c = aplicarConsolidacao(c, [], "Ligou espera e paralelismo.", [["Sleep", "spawn"]], T0 + 1000);
    expect(c.consolidadoEm).toBe(T0 + 1000);
    expect(c.consolidacoes.at(-1)!.resumo).toBe("Ligou espera e paralelismo.");
    expect(c.conceitos.find((k) => k.id === "sleep")!.ligacoes).toContain("spawn");
    expect(eventosNovos(c)).toEqual([]);
  });
});

describe("contextoDoCerebro", () => {
  it("cérebro vazio não diz nada — não gasta contexto à toa", () => {
    expect(contextoDoCerebro(cerebroVazio(T0))).toBe("");
  });

  it("diz à LIA o que o aluno domina, o que está fraco e as lembranças da área", () => {
    let c = registrarDesempenho(cerebroVazio(T0), { area: "uefn", aula: "A", conceitos: ["Subscribe"], nota: 95, tipo: "quiz", detalhe: "" }, T0);
    c = registrarDesempenho(c, { area: "uefn", aula: "A", conceitos: ["<suspends>"], nota: 20, tipo: "quiz", detalhe: "" }, T0);
    c = aplicarConsolidacao(c, [
      { acao: "criar", tipo: "erro", texto: "Usa // em vez de # nos comentários", area: "uefn" },
      { acao: "criar", tipo: "lacuna", texto: "Não sabe juros compostos", area: "investimentos" },
    ], "", [], T0);
    const texto = contextoDoCerebro(c, { area: "uefn" }, T0);
    expect(texto).toContain("já domina (não reensine do zero): Subscribe");
    expect(texto).toContain("<suspends> (20%)");
    expect(texto).toContain("Usa // em vez de #");
    // Lembrança de outra área não entra.
    expect(texto).not.toContain("juros compostos");
  });
});

describe("eventos e leitura", () => {
  it("guarda no máximo 200 eventos, os mais recentes", () => {
    let c = cerebroVazio(T0);
    for (let i = 0; i < 230; i++) c = registrarEvento(c, { tipo: "pergunta", area: null, detalhe: `p${i}` }, T0 + i);
    expect(c.eventos).toHaveLength(200);
    expect(c.eventos.at(-1)!.detalhe).toBe("p229");
  });

  it("descarta o que não tem forma de cérebro", () => {
    expect(lerCerebro(null)).toBeNull();
    expect(lerCerebro({ versao: 2 })).toBeNull();
    expect(lerCerebro({ ...cerebroVazio(T0), lembrancas: [{ texto: "ok", peso: 1 }, { lixo: true }] })!.lembrancas).toHaveLength(1);
  });
});
