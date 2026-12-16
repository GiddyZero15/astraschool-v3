import { describe, expect, it } from "vitest";
import { pareceJson, repairTruncatedJson } from "./jsonRepair";

const conserta = (texto: string) => JSON.parse(repairTruncatedJson(texto));

/**
 * Cada caso aqui saiu de uma resposta REAL do modelo gratuito, registrada no
 * console quando uma aula foi descartada. O conteúdo estava certo nas três: o
 * que reprovava era a casca.
 */
describe("repairTruncatedJson", () => {
  it("salva a aula que veio com a chave de abertura dobrada", () => {
    // `{\n{\n "summary": ...` — vinte mil caracteres de aula correta eram
    // jogados fora por causa deste caractere a mais.
    const bruto = '{\n{\n  "summary": "Consultar a API de cotações",\n  "concepts": [{"name": "GET", "explanation": "A camada de coleta"}]}';
    expect(conserta(bruto)).toEqual({
      summary: "Consultar a API de cotações",
      concepts: [{ name: "GET", explanation: "A camada de coleta" }],
    });
  });

  it("chave dobrada JUNTO com corte no meio — foi assim que chegou", () => {
    const bruto = '{\n{\n  "summary": "resumo",\n  "concepts": [{"name": "Cache", "explanation": "guarda por uma hora"}, {"name": "Limi';
    const salvo = conserta(bruto) as { summary: string; concepts: unknown[] };
    expect(salvo.summary).toBe("resumo");
    expect(salvo.concepts).toHaveLength(1);
  });

  it("ignora o entulho de linhas vazias com que o modelo termina", () => {
    const bruto = '{"summary": "ok", "concepts": []}' + "\n \n \n \n \n \n \n ".repeat(200);
    expect(conserta(bruto)).toEqual({ summary: "ok", concepts: [] });
  });

  it("fecha o que ficou aberto quando a resposta é cortada no limite", () => {
    const salvo = conserta('{"a": 1, "b": [{"c": 2}, {"c": 3}, {"c":') as { a: number; b: unknown[] };
    expect(salvo.a).toBe(1);
    expect(salvo.b).toHaveLength(2);
  });

  it("descarta a string que ficou pela metade em vez de perder tudo", () => {
    const salvo = conserta('{"titulo": "pronto", "texto": "come') as Record<string, unknown>;
    expect(salvo.titulo).toBe("pronto");
  });

  it("não mexe num JSON que já está correto", () => {
    // O conserto roda depois de uma falha de parse, mas um objeto aninhado
    // legítimo não pode ser mutilado se passar por aqui.
    const certo = '{"a":{"b":[1,2]},"c":"texto com } e { dentro"}';
    expect(repairTruncatedJson(certo)).toBe(certo);
    expect(conserta(certo)).toEqual({ a: { b: [1, 2] }, c: "texto com } e { dentro" });
  });

  it("não confunde chave dentro de string com chave dobrada de verdade", () => {
    const certo = '{"exemplo": "{ isto e texto }"}';
    expect(conserta(certo)).toEqual({ exemplo: "{ isto e texto }" });
  });
});

/**
 * O servidor decide com isto se chama a reserva. Recusar resposta boa gasta
 * cota à toa; aceitar prosa entrega "fora do formato" para o aluno.
 */
describe("pareceJson", () => {
  it("aceita as sujeiras que o cliente já conserta", () => {
    expect(pareceJson('{"a":1}')).toBe(true);
    expect(pareceJson('```json\n{"a":1}\n```')).toBe(true);
    expect(pareceJson('Claro! Aqui está:\n{"a":1}\nBons estudos.')).toBe(true);
    expect(pareceJson('{"titulo":"pronto","aulas":[{"nome":"um"},{"nome":"do')).toBe(true);
  });

  it("recusa prosa — o motor ignorou o formato pedido", () => {
    expect(pareceJson("## Aula 1\nRecursão é quando uma função chama a si mesma.")).toBe(false);
    expect(pareceJson("")).toBe(false);
  });

  it("não se deixa enganar por uma chave perdida no meio da frase", () => {
    // O conserto de "use { para abrir" vira `{}` — vazio não é resposta.
    expect(pareceJson("Em JavaScript, use { para abrir um bloco")).toBe(false);
  });
});
