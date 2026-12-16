import { describe, expect, it } from "vitest";
import {
  celulasDoIntervalo,
  comoNumero,
  exibir,
  nomeDaCelula,
  parsePlanilha,
  planilhaInicial,
  posicaoDaCelula,
  COLUNAS,
  LINHAS,
  aplicarCelulas,
  barrasDaSelecao,
  bloco,
  daParaDesenhar,
  blocoParaTexto,
  colarTexto,
  colunaInteira,
  corrigirCiclos,
  gradeInteira,
  desfazer,
  historicoVazio,
  podeDesfazer,
  podeRefazer,
  refazer,
  registrar,
  limparCelulas,
  limparLeitura,
  linhaInteira,
  ocupadas,
  planilhaDeFinancas,
  planilhaEmTexto,
  valorDaCelula,
  type Planilha,
} from "./planilha";

const folha = (celulas: Record<string, string>): Planilha =>
  Object.fromEntries(Object.entries(celulas).map(([k, v]) => [k, { bruto: v }]));

const calc = (celulas: Record<string, string>, alvo: string, precos = {}) =>
  valorDaCelula(alvo, folha(celulas), precos);

describe("endereço de célula", () => {
  it("vai e volta entre nome e posição", () => {
    expect(nomeDaCelula(0, 0)).toBe("A1");
    expect(nomeDaCelula(7, 19)).toBe("H20");
    expect(posicaoDaCelula("A1")).toEqual({ coluna: 0, linha: 0 });
    expect(posicaoDaCelula("h20")).toEqual({ coluna: 7, linha: 19 });
  });

  it("recusa endereço fora da grade", () => {
    expect(posicaoDaCelula("Z1")).toBeNull();
    expect(posicaoDaCelula("A99")).toBeNull();
    expect(posicaoDaCelula("banana")).toBeNull();
  });
});

describe("intervalo", () => {
  it("percorre em ordem de leitura", () => {
    expect(celulasDoIntervalo("A1", "B2")).toEqual(["A1", "B1", "A2", "B2"]);
  });

  it("aceita o intervalo escrito ao contrário", () => {
    // A10:A1 é o mesmo que A1:A10 — recusar seria pedantismo.
    expect(celulasDoIntervalo("A3", "A1")).toEqual(["A1", "A2", "A3"]);
  });
});

describe("contas", () => {
  it("soma, subtrai, multiplica e divide", () => {
    expect(calc({ A1: "=2+3" }, "A1").valor).toBe(5);
    expect(calc({ A1: "=10-4" }, "A1").valor).toBe(6);
    expect(calc({ A1: "=6*7" }, "A1").valor).toBe(42);
    expect(calc({ A1: "=9/2" }, "A1").valor).toBe(4.5);
  });

  it("multiplicação liga mais forte que soma", () => {
    // Sem precedência, 2+3*4 daria 20 — e ninguém desconfiaria olhando.
    expect(calc({ A1: "=2+3*4" }, "A1").valor).toBe(14);
    expect(calc({ A1: "=(2+3)*4" }, "A1").valor).toBe(20);
  });

  it("entende número negativo e sinal na frente", () => {
    expect(calc({ A1: "=-5+2" }, "A1").valor).toBe(-3);
    expect(calc({ A1: "=10*-2" }, "A1").valor).toBe(-20);
  });

  it("lê o valor de outra célula", () => {
    expect(calc({ A1: "10", B1: "=A1*2" }, "B1").valor).toBe(20);
  });

  it("encadeia por várias células", () => {
    expect(calc({ A1: "2", B1: "=A1*3", C1: "=B1+4" }, "C1").valor).toBe(10);
  });

  it("célula vazia vale zero na conta, e texto também", () => {
    expect(calc({ B1: "=A1+5" }, "B1").valor).toBe(5);
    expect(calc({ A1: "banana", B1: "=A1+5" }, "B1").valor).toBe(5);
  });

  it("aceita vírgula decimal, que é como se digita aqui", () => {
    expect(comoNumero("3,5")).toBe(3.5);
    expect(calc({ A1: "3,5", B1: "=A1*2" }, "B1").valor).toBe(7);
  });
});

describe("erros que não podem passar", () => {
  it("referência circular não trava o navegador", () => {
    // Sem a trava isto é recursão infinita e a aba congela.
    const direto = calc({ A1: "=A1+1" }, "A1");
    expect(direto.valor).toBe("#CICLO");

    const indireto = calc({ A1: "=B1", B1: "=A1" }, "A1");
    expect(String(indireto.valor)).toMatch(/#(CICLO|ERRO)/);
  });

  it("divisão por zero avisa em vez de mostrar infinito", () => {
    const r = calc({ A1: "=5/0" }, "A1");
    expect(r.valor).toBe("#ERRO");
    expect(r.erro).toMatch(/zero/i);
  });

  it("parêntese aberto e função desconhecida viram erro legível", () => {
    expect(calc({ A1: "=(2+3" }, "A1").erro).toMatch(/parêntese/i);
    expect(calc({ A1: "=BANANA(1)" }, "A1").erro).toMatch(/desconhecida/i);
  });

  it("erro em célula usada contamina quem usa — e não vira zero silencioso", () => {
    const r = calc({ A1: "=1/0", B1: "=A1+10" }, "B1");
    expect(r.valor).toBe("#ERRO");
  });
});

describe("funções", () => {
  const dados = { A1: "10", A2: "20", A3: "30", A4: "texto" };

  it("SOMA, MEDIA, MIN, MAX e CONT sobre intervalo", () => {
    expect(calc({ ...dados, B1: "=SOMA(A1:A4)" }, "B1").valor).toBe(60);
    expect(calc({ ...dados, B1: "=MEDIA(A1:A3)" }, "B1").valor).toBe(20);
    expect(calc({ ...dados, B1: "=MIN(A1:A3)" }, "B1").valor).toBe(10);
    expect(calc({ ...dados, B1: "=MAX(A1:A3)" }, "B1").valor).toBe(30);
    // Texto não entra na conta, como no Excel.
    expect(calc({ ...dados, B1: "=CONT(A1:A4)" }, "B1").valor).toBe(3);
  });

  it("aceita lista solta além de intervalo", () => {
    expect(calc({ A1: "=SOMA(1,2,3)" }, "A1").valor).toBe(6);
    expect(calc({ A1: "5", B1: "=SOMA(A1,10,5)" }, "B1").valor).toBe(20);
  });

  it("ARRED corta as casas pedidas", () => {
    expect(calc({ A1: "=ARRED(3.14159,2)" }, "A1").valor).toBe(3.14);
    expect(calc({ A1: "=ARRED(2.5)" }, "A1").valor).toBe(3);
  });

  it("função dentro de conta e conta dentro de função", () => {
    expect(calc({ A1: "10", A2: "20", B1: "=SOMA(A1:A2)*2" }, "B1").valor).toBe(60);
    expect(calc({ A1: "=SOMA(2*3,4)" }, "A1").valor).toBe(10);
  });
});

describe("PRECO — o elo com o mercado", () => {
  it("puxa a cotação real", () => {
    expect(calc({ A1: '=PRECO("PETR4")' }, "A1", { PETR4: 38.5 }).valor).toBe(38.5);
  });

  it("entra na conta como qualquer número", () => {
    const r = calc({ A1: "100", B1: '=A1*PRECO("PETR4")' }, "B1", { PETR4: 38.5 });
    expect(r.valor).toBe(3850);
  });

  it("sem cotação, avisa qual ativo faltou — não mostra zero", () => {
    // Zero silencioso aqui viraria "sua carteira vale R$ 0".
    const r = calc({ A1: '=PRECO("XPTO9")' }, "A1", { PETR4: 38.5 });
    expect(r.valor).toBe("#ERRO");
    expect(r.erro).toMatch(/XPTO9/);
  });

  it("não se importa com a caixa do código", () => {
    expect(calc({ A1: '=PRECO("petr4")' }, "A1", { PETR4: 38.5 }).valor).toBe(38.5);
  });
});

describe("apresentação", () => {
  it("inteiro fica inteiro; fração ganha duas casas", () => {
    expect(exibir({ valor: 1000 })).toBe("1.000");
    expect(exibir({ valor: 1234.5 })).toBe("1.234,50");
  });

  it("texto passa direto e erro aparece como está", () => {
    expect(exibir({ valor: "Ativo" })).toBe("Ativo");
    expect(exibir({ valor: "#ERRO", erro: "x" })).toBe("#ERRO");
  });
});

describe("planilha inicial", () => {
  const posicoes = [
    { symbol: "PETR4", quantity: 100, avgPriceCents: 3850 },
    { symbol: "VALE3", quantity: 50, avgPriceCents: 6200 },
  ];

  it("monta a carteira do aluno com fórmulas ligadas ao mercado", () => {
    const p = planilhaInicial(posicoes);
    expect(p.A2?.bruto).toBe("PETR4");
    expect(p.D2?.bruto).toBe('=PRECO("PETR4")');
    expect(p.E2?.bruto).toBe("=B2*C2");
  });

  it("as contas fecham com preço real", () => {
    const p = planilhaInicial(posicoes);
    const precos = { PETR4: 40, VALE3: 60 };
    // 100 × 38,50 investido, 100 × 40 hoje → lucro de 150
    expect(valorDaCelula("E2", p, precos).valor).toBe(3850);
    expect(valorDaCelula("F2", p, precos).valor).toBe(4000);
    expect(valorDaCelula("G2", p, precos).valor).toBe(150);
  });

  it("a linha de TOTAL soma as posições", () => {
    const p = planilhaInicial(posicoes);
    const precos = { PETR4: 40, VALE3: 60 };
    // investido: 3850 + 3100 = 6950
    expect(valorDaCelula("E4", p, precos).valor).toBe(6950);
    expect(p.A4?.bruto).toBe("TOTAL");
  });

  it("carteira vazia ganha um exemplo, não uma grade em branco", () => {
    const p = planilhaInicial([]);
    expect(p.A2?.bruto).toBe("PETR4");
    expect(valorDaCelula("E2", p, { PETR4: 40 }).valor).toBe(3850);
  });
});

describe("persistência", () => {
  it("guarda e devolve as células", () => {
    const p = parsePlanilha(JSON.stringify({ A1: { bruto: "=1+1" } }));
    expect(p.A1?.bruto).toBe("=1+1");
  });

  it("armazenamento corrompido não derruba a tela", () => {
    expect(parsePlanilha("{quebrado")).toEqual({});
    expect(parsePlanilha(null)).toEqual({});
    expect(parsePlanilha("[1,2]")).toEqual({});
  });

  it("descarta endereço inválido guardado", () => {
    const p = parsePlanilha(JSON.stringify({ ZZ99: { bruto: "x" }, A1: { bruto: "ok" } }));
    expect(p.ZZ99).toBeUndefined();
    expect(p.A1?.bruto).toBe("ok");
  });
});

describe("planilha das finanças", () => {
  const lancamentos = [
    { description: "Curso de inglês", cents: 12000, kind: "saida" as const, category: "estudo", recurring: true },
    { description: "Salário", cents: 300000, kind: "entrada" as const, category: "renda", recurring: true },
    { description: "Livro", cents: 8000, kind: "saida" as const, category: "estudo", recurring: false },
  ];

  it("monta o ano: recorrente pesa 12 vezes, avulso pesa uma", () => {
    const p = planilhaDeFinancas(lancamentos);
    expect(valorDaCelula("E2", p).valor).toBe(1440); // 120 × 12
    expect(valorDaCelula("E4", p).valor).toBe(80);   // avulso
  });

  it("saída entra negativa para o saldo ser uma soma simples", () => {
    const p = planilhaDeFinancas(lancamentos);
    expect(valorDaCelula("F2", p).valor).toBe(-1440);
    expect(valorDaCelula("F3", p).valor).toBe(36000);
  });

  it("o saldo do ano fecha", () => {
    const p = planilhaDeFinancas(lancamentos);
    // 36000 de entrada − 1440 − 80 de saída
    expect(valorDaCelula("F5", p).valor).toBe(34480);
  });

  it("sem lançamento, mostra um exemplo em vez de grade vazia", () => {
    const p = planilhaDeFinancas([]);
    expect(p.A2?.bruto).toBe("Curso de inglês");
    expect(valorDaCelula("F3", p).valor).toBe(-1440);
  });
});

describe("a LIA operando a grade", () => {
  const folha = { A1: { bruto: "10" }, B1: { bruto: "=A1*2" } };

  it("a grade em texto leva a fórmula E o valor", () => {
    const texto = planilhaEmTexto(folha);
    expect(texto).toContain("A1: 10");
    expect(texto).toContain("B1: =A1*2 → 20");
  });

  it("planilha vazia se anuncia em vez de mandar texto em branco", () => {
    expect(planilhaEmTexto({})).toBe("(planilha vazia)");
  });

  it("aplica as células que a LIA devolveu", () => {
    const nova = aplicarCelulas(folha, { C1: "=A1+B1", A1: "20" });
    expect(nova.C1?.bruto).toBe("=A1+B1");
    expect(valorDaCelula("C1", nova).valor).toBe(60);
  });

  it("descarta endereço fora da grade — LIA erra e não pode virar entrada fantasma", () => {
    const nova = aplicarCelulas(folha, { ZZ99: "x", "3": "y", "": "z" });
    expect(nova.ZZ99).toBeUndefined();
    expect(Object.keys(nova)).toEqual(["A1", "B1"]);
  });

  it("conteúdo vazio apaga a célula", () => {
    expect(aplicarCelulas(folha, { A1: "" }).A1).toBeUndefined();
  });

  it("não estraga o que não foi citado", () => {
    const nova = aplicarCelulas(folha, { C1: "1" });
    expect(nova.A1?.bruto).toBe("10");
    expect(nova.B1?.bruto).toBe("=A1*2");
  });
});

describe("selecionar e apagar blocos", () => {
  const folha3x3 = {
    A1: { bruto: "1" }, B1: { bruto: "2" }, C1: { bruto: "3" },
    A2: { bruto: "4" }, B2: { bruto: "5" }, C2: { bruto: "6" },
    A3: { bruto: "=SOMA(A1:C2)" },
  };

  it("o bloco é o retângulo entre as duas pontas, em qualquer ordem de arrasto", () => {
    expect(bloco("A1", "B2")).toEqual(["A1", "B1", "A2", "B2"]);
    // Arrastar de baixo para cima dá o mesmo retângulo.
    expect(bloco("B2", "A1")).toEqual(["A1", "B1", "A2", "B2"]);
  });

  it("linha e coluna inteiras cobrem a grade toda naquele eixo", () => {
    expect(linhaInteira(0)).toHaveLength(COLUNAS);
    expect(linhaInteira(0)[0]).toBe("A1");
    expect(colunaInteira(0)).toHaveLength(LINHAS);
    expect(colunaInteira(0)[19]).toBe("A20");
    expect(gradeInteira()).toHaveLength(COLUNAS * LINHAS);
  });

  it("linha ou coluna fora da grade não devolve nada", () => {
    expect(linhaInteira(-1)).toEqual([]);
    expect(linhaInteira(99)).toEqual([]);
    expect(colunaInteira(99)).toEqual([]);
  });

  it("apaga o bloco inteiro de uma vez", () => {
    const limpa = limparCelulas(folha3x3, bloco("A1", "B2"));
    expect(limpa.A1).toBeUndefined();
    expect(limpa.B2).toBeUndefined();
    // Fora do bloco continua intacto.
    expect(limpa.C1?.bruto).toBe("3");
    expect(limpa.A3?.bruto).toBe("=SOMA(A1:C2)");
  });

  it("apagar REMOVE a chave, não deixa célula vazia guardada", () => {
    // Célula vazia guardada volta como entrada fantasma na próxima abertura.
    const limpa = limparCelulas(folha3x3, ["A1"]);
    expect(Object.keys(limpa)).not.toContain("A1");
  });

  it("endereço inválido é ignorado em vez de quebrar", () => {
    expect(() => limparCelulas(folha3x3, ["ZZ99", "", "banana"])).not.toThrow();
    expect(Object.keys(limparCelulas(folha3x3, ["ZZ99"]))).toHaveLength(7);
  });

  it("a fórmula que apontava para o bloco apagado passa a somar zero, não a quebrar", () => {
    const limpa = limparCelulas(folha3x3, bloco("A1", "C2"));
    expect(valorDaCelula("A3", limpa).valor).toBe(0);
  });

  it("conta quantas células do bloco têm conteúdo, para avisar antes de apagar", () => {
    expect(ocupadas(folha3x3, bloco("A1", "C2"))).toBe(6);
    expect(ocupadas(folha3x3, bloco("A5", "C7"))).toBe(0);
  });
});

describe("conserto de referência circular", () => {
  it("encurta o intervalo que engloba a própria célula", () => {
    // A LIA escreveu =SOMA(F2:F7) dentro de F5 — visto numa rodada real.
    const folha = {
      F2: { bruto: "10" }, F3: { bruto: "20" }, F4: { bruto: "30" },
      F5: { bruto: "=SOMA(F2:F7)" },
      F6: { bruto: "5" }, F7: { bruto: "5" },
    };
    expect(valorDaCelula("F5", folha).valor).toBe("#CICLO");

    const { planilha, corrigidas } = corrigirCiclos(folha);
    expect(corrigidas).toEqual(["F5"]);
    expect(planilha.F5?.bruto).toBe("=SOMA(F2:F4)");
    expect(valorDaCelula("F5", planilha).valor).toBe(60);
  });

  it("não mexe em intervalo que já está fora da própria célula", () => {
    const folha = { A1: { bruto: "1" }, A2: { bruto: "2" }, A5: { bruto: "=SOMA(A1:A2)" } };
    const { planilha, corrigidas } = corrigirCiclos(folha);
    expect(corrigidas).toEqual([]);
    expect(planilha.A5?.bruto).toBe("=SOMA(A1:A2)");
  });

  it("ciclo que não dá para encurtar é descartado, não deixado como #CICLO", () => {
    // Melhor célula vazia do que um "#CICLO" fingindo ser um número.
    const folha = { A1: { bruto: "=A1+1" } };
    const { planilha, descartadas } = corrigirCiclos(folha);
    expect(descartadas).toEqual(["A1"]);
    expect(planilha.A1).toBeUndefined();
  });

  it("ciclo indireto entre duas células também é desfeito", () => {
    const folha = { A1: { bruto: "=B1" }, B1: { bruto: "=A1" } };
    const { planilha } = corrigirCiclos(folha);
    expect(valorDaCelula("A1", planilha).valor).not.toBe("#CICLO");
  });

  it("planilha sã passa intacta", () => {
    const folha = { A1: { bruto: "10" }, A2: { bruto: "=A1*2" } };
    const r = corrigirCiclos(folha);
    expect(r.corrigidas).toEqual([]);
    expect(r.descartadas).toEqual([]);
    expect(r.planilha).toEqual(folha);
  });
});

describe("SOMASE, CONTSE e coluna inteira", () => {
  // A grade do print do usuário: tipo na C, valor anual na E.
  const orcamento = folha({
    C1: "Tipo", E1: "No ano",
    C2: "saida", E2: "689",
    C3: "saida", E3: "1374",
    C4: "entrada", E4: "19452",
    C5: "entrada", E5: "12000",
  });

  it("soma só o que casa com o critério", () => {
    // Foi exatamente esta fórmula que a LIA escreveu e deu #ERRO.
    expect(valorDaCelula("A9", { ...orcamento, A9: { bruto: '=SOMASE(C:C;"entrada";E:E)' } }).valor).toBe(31452);
    expect(valorDaCelula("A9", { ...orcamento, A9: { bruto: '=SOMASE(C:C;"saida";E:E)' } }).valor).toBe(2063);
  });

  it("aceita ponto e vírgula ou vírgula como separador", () => {
    expect(valorDaCelula("A9", { ...orcamento, A9: { bruto: '=SOMASE(C2:C5,"entrada",E2:E5)' } }).valor).toBe(31452);
  });

  it("sem o terceiro argumento, soma o próprio intervalo testado", () => {
    const so = folha({ A1: "10", A2: "50", A3: "200" });
    expect(valorDaCelula("B1", { ...so, B1: { bruto: '=SOMASE(A1:A3;">40")' } }).valor).toBe(250);
  });

  it("entende comparação além de igualdade", () => {
    expect(valorDaCelula("A9", { ...orcamento, A9: { bruto: '=SOMASE(E:E;">10000";E:E)' } }).valor).toBe(31452);
  });

  it("CONTSE conta em vez de somar", () => {
    expect(valorDaCelula("A9", { ...orcamento, A9: { bruto: '=CONTSE(C:C;"saida")' } }).valor).toBe(2);
  });

  it("coluna inteira cobre a grade e ignora o cabeçalho de texto", () => {
    // "No ano" na E1 é texto: não entra na soma, como no Excel.
    expect(valorDaCelula("A9", { ...orcamento, A9: { bruto: "=SOMA(E:E)" } }).valor).toBe(33515);
  });

  it("critério que não casa com nada dá zero, não erro", () => {
    expect(valorDaCelula("A9", { ...orcamento, A9: { bruto: '=SOMASE(C:C;"banana";E:E)' } }).valor).toBe(0);
  });
});

describe("limpar a leitura da LIA", () => {
  it("troca <br> por quebra de linha de verdade", () => {
    // Apareceu literal na tela: "As correções foram: <br>• E9 e E10...".
    expect(limparLeitura("Corrigi as fórmulas.<br>• E9 passou a calcular.")).toBe("Corrigi as fórmulas.\n• E9 passou a calcular.");
    expect(limparLeitura("a<br/>b<BR />c")).toBe("a\nb\nc");
  });

  it("tira as demais etiquetas sem comer o texto", () => {
    expect(limparLeitura("<p>Total <strong>25.789</strong></p>")).toBe("Total 25.789");
  });

  it("desfaz entidade HTML", () => {
    expect(limparLeitura("saldo &gt; 0 &amp; positivo")).toBe("saldo > 0 & positivo");
  });

  it("não estraga texto limpo", () => {
    expect(limparLeitura("Somei as entradas e as saídas.")).toBe("Somei as entradas e as saídas.");
  });

  it("junta quebras demais", () => {
    expect(limparLeitura("a<br><br><br><br>b")).toBe("a\n\nb");
  });
});

describe("desfazer e refazer", () => {
  const a = folha({ A1: "1" });
  const b = folha({ A1: "2" });
  const c = folha({ A1: "3" });

  it("volta ao estado anterior", () => {
    const h = registrar(historicoVazio(), a);
    const r = desfazer(h, b);
    expect(r.planilha).toEqual(a);
    expect(podeRefazer(r.historico)).toBe(true);
  });

  it("refazer traz de volta o que foi desfeito", () => {
    const h = registrar(historicoVazio(), a);
    const d = desfazer(h, b);
    const rf = refazer(d.historico, d.planilha);
    expect(rf.planilha).toEqual(b);
  });

  it("volta vários passos, na ordem certa", () => {
    let h = registrar(historicoVazio(), a);
    h = registrar(h, b);
    const primeiro = desfazer(h, c);
    expect(primeiro.planilha).toEqual(b);
    const segundo = desfazer(primeiro.historico, primeiro.planilha);
    expect(segundo.planilha).toEqual(a);
  });

  it("sem passado, desfazer não muda nada", () => {
    const r = desfazer(historicoVazio(), a);
    expect(r.planilha).toEqual(a);
    expect(podeDesfazer(r.historico)).toBe(false);
  });

  it("mudar de rumo apaga o refazer", () => {
    // Desfiz, escrevi outra coisa: o "futuro" antigo virou um caminho que
    // nunca existiu, e refazê-lo devolveria uma planilha inventada.
    const h = registrar(historicoVazio(), a);
    const d = desfazer(h, b);
    expect(podeRefazer(d.historico)).toBe(true);
    const novo = registrar(d.historico, c);
    expect(podeRefazer(novo)).toBe(false);
  });

  it("o histórico não cresce sem limite", () => {
    let h = historicoVazio();
    for (let i = 0; i < 60; i++) h = registrar(h, folha({ A1: String(i) }));
    expect(h.passado.length).toBeLessThanOrEqual(30);
    // E guarda os MAIS RECENTES, não os primeiros.
    expect(h.passado[h.passado.length - 1]).toEqual(folha({ A1: "59" }));
  });
});

describe("copiar e colar", () => {
  const grade = folha({
    A1: "Nome", B1: "Valor",
    A2: "Curso", B2: "120",
    A3: "Livro", B3: "=B2*2",
  });

  it("copia o bloco separado por tabulação, como as outras planilhas", () => {
    const texto = blocoParaTexto(grade, bloco("A1", "B3"));
    expect(texto).toBe("Nome\tValor\nCurso\t120\nLivro\t=B2*2");
  });

  it("copia a FÓRMULA, não o número que ela mostrava", () => {
    // Copiar "240" em vez de "=B2*2" quebraria a planilha ao colar.
    expect(blocoParaTexto(grade, ["B3"])).toBe("=B2*2");
  });

  it("cola a partir da célula escolhida", () => {
    const nova = colarTexto({}, "C5", "a\tb\nc\td");
    expect(nova.C5?.bruto).toBe("a");
    expect(nova.D5?.bruto).toBe("b");
    expect(nova.C6?.bruto).toBe("c");
    expect(nova.D6?.bruto).toBe("d");
  });

  it("aceita ponto e vírgula, que é como o CSV brasileiro vem", () => {
    const nova = colarTexto({}, "A1", "Curso;120");
    expect(nova.A1?.bruto).toBe("Curso");
    expect(nova.B1?.bruto).toBe("120");
  });

  it("o que passa da borda é descartado, sem estourar", () => {
    // Colar 5 colunas a partir de G não pode inventar coluna I.
    const nova = colarTexto({}, "G1", "1\t2\t3\t4\t5");
    expect(nova.G1?.bruto).toBe("1");
    expect(nova.H1?.bruto).toBe("2");
    expect(Object.keys(nova)).toHaveLength(2);
  });

  it("copiar e colar de volta devolve o mesmo bloco", () => {
    const texto = blocoParaTexto(grade, bloco("A1", "B3"));
    const nova = colarTexto({}, "A1", texto);
    expect(nova.A2?.bruto).toBe("Curso");
    expect(nova.B3?.bruto).toBe("=B2*2");
  });

  it("célula vazia no meio do bloco continua vazia ao colar", () => {
    const nova = colarTexto(folha({ B1: "antigo" }), "A1", "x\t\ty");
    expect(nova.A1?.bruto).toBe("x");
    expect(nova.B1).toBeUndefined();
    expect(nova.C1?.bruto).toBe("y");
  });
});

describe("gráfico da seleção", () => {
  const grade = folha({
    A1: "Curso", B1: "120",
    A2: "Livro", B2: "89",
    A3: "Remédio", B3: "=100*3",
    A4: "Total", B4: "=SOMA(B1:B3)",
  });

  it("duas colunas: a esquerda nomeia, a direita vale", () => {
    const barras = barrasDaSelecao(grade, bloco("A1", "B3"));
    expect(barras).toEqual([
      { rotulo: "Curso", valor: 120 },
      { rotulo: "Livro", valor: 89 },
      { rotulo: "Remédio", valor: 300 },
    ]);
  });

  it("uma coluna só: o nome vem da coluna à esquerda", () => {
    // Marcar a coluna de valores é o gesto natural; sem esta regra o gráfico
    // sairia com "B1, B2, B3" no lugar dos nomes.
    const barras = barrasDaSelecao(grade, bloco("B1", "B3"));
    expect(barras.map((b) => b.rotulo)).toEqual(["Curso", "Livro", "Remédio"]);
  });

  it("usa o valor CALCULADO da fórmula, não o texto dela", () => {
    expect(barrasDaSelecao(grade, bloco("B3", "B4"))[1]).toEqual({ rotulo: "Total", valor: 509 });
  });

  it("linha com texto no lugar do número fica de fora", () => {
    const comTexto = { ...grade, B2: { bruto: "sem valor" } };
    expect(barrasDaSelecao(comTexto, bloco("A1", "B3")).map((b) => b.rotulo)).toEqual(["Curso", "Remédio"]);
  });

  it("na coluna A, sem coluna à esquerda, o rótulo é o endereço", () => {
    const so = folha({ A1: "10", A2: "20" });
    expect(barrasDaSelecao(so, bloco("A1", "A2"))).toEqual([
      { rotulo: "A1", valor: 10 },
      { rotulo: "A2", valor: 20 },
    ]);
  });

  it("bloco de três colunas ou mais não é uma série só", () => {
    expect(barrasDaSelecao(grade, bloco("A1", "C3"))).toEqual([]);
  });

  it("só oferece o gráfico quando ele diz alguma coisa", () => {
    expect(daParaDesenhar([{ rotulo: "x", valor: 10 }])).toBe(false);
    expect(daParaDesenhar([{ rotulo: "x", valor: 0 }, { rotulo: "y", valor: 0 }])).toBe(false);
    expect(daParaDesenhar([{ rotulo: "x", valor: 10 }, { rotulo: "y", valor: 5 }])).toBe(true);
    // Treze barras na largura da planilha viram um pente.
    expect(daParaDesenhar(Array.from({ length: 13 }, (_, i) => ({ rotulo: String(i), valor: i + 1 })))).toBe(false);
  });
});

describe("de onde vem o nome da barra", () => {
  it("pula a coluna vazia e acha o nome mais à esquerda", () => {
    // Medido numa planilha real: valores na D, nomes na A, C vazia — o
    // gráfico saía rotulado "D2, D3, D4" com os nomes ao lado, sem uso.
    const grade = folha({
      A2: "Aluguel", D2: "1200",
      A3: "Mercado", D3: "800",
      A4: "Curso", D4: "120",
    });
    expect(barrasDaSelecao(grade, bloco("D2", "D4")).map((b) => b.rotulo)).toEqual(["Aluguel", "Mercado", "Curso"]);
  });

  it("a coluna vizinha ganha da distante quando a distante repete", () => {
    // Estar perto da coluna de valores não basta, e estar longe não elimina:
    // o que decide é separar uma linha da outra. Aqui a coluna A diz "Fixo"
    // nas duas linhas e a C dá nomes diferentes — a C nomeia.
    const grade = folha({ A2: "Fixo", C2: "Aluguel", D2: "10", A3: "Fixo", C3: "Mercado", D3: "20" });
    expect(barrasDaSelecao(grade, bloco("D2", "D3")).map((b) => b.rotulo)).toEqual(["Aluguel", "Mercado"]);
  });

  it("coluna à esquerda com número não serve de nome", () => {
    // Número é dado, não rótulo: usar "1200" como nome da barra não ajuda.
    const grade = folha({ A2: "Aluguel", C2: "999", D2: "1200", A3: "Mercado", C3: "888", D3: "800" });
    expect(barrasDaSelecao(grade, bloco("D2", "D3")).map((b) => b.rotulo)).toEqual(["Aluguel", "Mercado"]);
  });

  it("sem nome em lugar nenhum, cai no endereço", () => {
    const grade = folha({ C2: "10", C3: "20" });
    expect(barrasDaSelecao(grade, bloco("C2", "C3")).map((b) => b.rotulo)).toEqual(["C2", "C3"]);
  });
});

describe("gráfico — de onde vem o nome da barra", () => {
  // Planilha de despesas como alguém realmente monta: descrição, categoria,
  // tipo e valor. A coluna vizinha ao valor é a que menos identifica a linha.
  const despesas = folha({
    A1: "Descrição", B1: "Categoria", C1: "Tipo",  D1: "Valor",
    A2: "Aluguel",   B2: "Moradia",   C2: "Fixo",  D2: "1200",
    A3: "Mercado",   B3: "Comida",    C3: "Fixo",  D3: "800",
    A4: "Curso",     B4: "Estudo",    C4: "Fixo",  D4: "120",
  });
  const marcar = (p: Planilha, cels: string[]) => barrasDaSelecao(p, cels);

  it("ignora a coluna que repete o mesmo texto em toda linha", () => {
    // A coluna C é a vizinha e tem texto — mas é "Fixo" três vezes. Um
    // gráfico com três barras chamadas FIXO é bonito e ilegível.
    const barras = marcar(despesas, ["D2", "D3", "D4"]);
    expect(barras.map((b) => b.rotulo)).toEqual(["Aluguel", "Mercado", "Curso"]);
  });

  it("pula coluna vazia até achar quem nomeie", () => {
    const semVizinha = folha({
      A2: "Aluguel", D2: "1200",
      A3: "Mercado", D3: "800",
    });
    // Sem isto o gráfico sairia rotulado "D2, D3" com os nomes na coluna A.
    expect(marcar(semVizinha, ["D2", "D3"]).map((b) => b.rotulo)).toEqual(["Aluguel", "Mercado"]);
  });

  it("marcando duas colunas, a da esquerda nomeia sem discussão", () => {
    const barras = marcar(despesas, ["C2", "D2", "C3", "D3"]);
    expect(barras.map((b) => b.rotulo)).toEqual(["Fixo", "Fixo"]);
  });

  it("empate fica com a coluna-chave, que é a primeira", () => {
    // A e B distinguem igualmente bem. Quem monta a planilha põe o nome do
    // item na primeira coluna — é dali que o gráfico deve tirar o rótulo.
    const duasBoas = folha({
      A2: "Aluguel", B2: "Moradia", C2: "1200",
      A3: "Mercado", B3: "Comida",  C3: "800",
    });
    expect(marcar(duasBoas, ["C2", "C3"]).map((b) => b.rotulo)).toEqual(["Aluguel", "Mercado"]);
  });

  it("usa o valor calculado, não o texto da fórmula", () => {
    const comFormula = folha({ A2: "Aluguel", D2: "=600*2", A3: "Mercado", D3: "800" });
    expect(marcar(comFormula, ["D2", "D3"]).map((b) => b.valor)).toEqual([1200, 800]);
  });
});
