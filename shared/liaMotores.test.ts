import { describe, expect, it } from "vitest";
import { MOTOR_ESTRUTURADO, MOTOR_POR_TAREFA, MOTORES, MOTORES_APOSENTADOS, ajustarFila, entregaJson, expirado, filaDeMotores, motorVivo, raciocinioPara, type CatalogoDeMotores, type MotorDoCatalogo } from "./liaMotores";

describe("catálogo de motores", () => {
  it("nenhum motor recomendado está aposentado", () => {
    // Foi exatamente o que matou a LIA: o padrão saiu do ar e continuou sendo o padrão.
    for (const motor of [...MOTORES.map((m) => m.id), ...Object.values(MOTOR_POR_TAREFA)]) {
      expect(MOTORES_APOSENTADOS.has(motor)).toBe(false);
    }
  });

  it("trabalho estruturado (plan) vai para um motor que entrega JSON", () => {
    expect(entregaJson(MOTOR_POR_TAREFA.plan)).toBe(true);
  });

  it("todo motor por tarefa aparece na tela de escolha", () => {
    const ids = MOTORES.map((m) => m.id);
    for (const motor of Object.values(MOTOR_POR_TAREFA)) expect(ids).toContain(motor);
  });
});

describe("motorVivo", () => {
  it("descarta motor aposentado gravado no navegador", () => {
    expect(motorVivo("nvidia/nemotron-3-super-120b-a12b:free")).toBeUndefined();
    expect(motorVivo("nvidia/nemotron-nano-9b-v2:free")).toBeUndefined();
  });

  it("descarta vazio, lixo e texto comprido demais", () => {
    for (const lixo of [undefined, null, "", "   ", 42, "x".repeat(200)]) expect(motorVivo(lixo)).toBeUndefined();
  });

  it("mantém um motor qualquer do catálogo que o aluno escolheu", () => {
    expect(motorVivo(" google/gemma-4-31b-it:free ")).toBe("google/gemma-4-31b-it:free");
  });
});

describe("filaDeMotores", () => {
  it("o escolhido vai primeiro e sempre há reserva atrás", () => {
    const fila = filaDeMotores("google/gemma-4-31b-it:free", false);
    expect(fila[0]).toBe("google/gemma-4-31b-it:free");
    expect(fila.length).toBeGreaterThan(1);
  });

  it("pedido de JSON nunca vai para motor que ignora o schema", () => {
    const fila = filaDeMotores("nvidia/nemotron-3-ultra-550b-a55b:free", true);
    expect(fila).not.toContain("nvidia/nemotron-3-ultra-550b-a55b:free");
    expect(fila[0]).toBe(MOTOR_ESTRUTURADO);
    expect(fila.every(entregaJson)).toBe(true);
  });

  it("o mesmo motor não entra duas vezes na fila", () => {
    const fila = filaDeMotores(MOTOR_ESTRUTURADO, true);
    expect(new Set(fila).size).toBe(fila.length);
  });

  it("motor aposentado pedido some da fila em vez de gastar uma tentativa com 404", () => {
    expect(filaDeMotores("nvidia/nemotron-3-super-120b-a12b:free", true)).not.toContain("nvidia/nemotron-3-super-120b-a12b:free");
  });
});

describe("raciocinioPara", () => {
  it("trabalho estruturado vai sem rascunho — medido: o rascunho comia o orçamento e cortava o JSON", () => {
    expect(raciocinioPara(MOTOR_ESTRUTURADO, true)).toEqual({ enabled: false });
  });

  it("motor que não deixa desligar recebe um teto em vez de erro 400", () => {
    expect(raciocinioPara("minimax/minimax-m3.1-flash:free", true)).toEqual({ max_tokens: 1024 });
  });

  it("explicação e conversa continuam pensando", () => {
    expect(raciocinioPara(MOTOR_POR_TAREFA.reasoning, false)).toBeUndefined();
  });
});

describe("ajustarFila — a fila conferida contra o catálogo vivo", () => {
  const motor = (id: string, extra: Partial<MotorDoCatalogo> = {}): MotorDoCatalogo => ({
    id, nome: id, contexto: 262_144, json: true, raciocinioObrigatorio: false, expiraEm: null, saude: "no-ar", uptime: 100, papel: null, ...extra,
  });
  const catalogo = (...motores: MotorDoCatalogo[]): CatalogoDeMotores => ({ atualizadoEm: 0, motores, filas: { json: [], texto: [] } });

  it("sem catálogo, a fila curada passa intacta", () => {
    expect(ajustarFila(["a", "b"], true, null)).toEqual(["a", "b"]);
  });

  it("tira o que saiu do plano gratuito — o que matou a LIA em 21/10/2026", () => {
    expect(ajustarFila(["sumiu:free", "b:free"], false, catalogo(motor("b:free")))).toEqual(["b:free"]);
  });

  it("tira o que está fora do ar e o que passou da data de saída", () => {
    const c = catalogo(motor("fora:free", { saude: "fora" }), motor("velho:free", { expiraEm: "2026-10-31" }), motor("bom:free"));
    expect(ajustarFila(["fora:free", "velho:free", "bom:free"], false, c, 4, Date.parse("2026-11-02T12:00:00"))).toEqual(["bom:free"]);
  });

  it("instável vai para o fim, sem sair", () => {
    const c = catalogo(motor("a:free", { saude: "instavel" }), motor("b:free"));
    expect(ajustarFila(["a:free", "b:free"], false, c, 2)).toEqual(["b:free", "a:free"]);
  });

  it("completa com motor gratuito no ar quando os medidos somem", () => {
    const c = catalogo(motor("novo-baixo:free", { uptime: 92 }), motor("novo-alto:free", { uptime: 100 }));
    expect(ajustarFila(["sumiu:free"], false, c)).toEqual(["novo-alto:free", "novo-baixo:free"]);
  });

  it("não completa com modelo pequeno — contexto curto é sinal de modelo fraco", () => {
    const c = catalogo(motor("pequeno:free", { contexto: 65_536 }), motor("grande:free", { contexto: 262_144 }));
    expect(ajustarFila([], false, c)).toEqual(["grande:free"]);
  });

  it("para JSON, só completa com quem aceita json_schema", () => {
    const c = catalogo(motor("sem-json:free", { json: false }), motor("nvidia/nemotron-3-ultra-550b-a55b:free"), motor("com-json:free"));
    expect(ajustarFila([], true, c)).toEqual(["com-json:free"]);
  });

  it("catálogo que zeraria a fila não zera: tentar ainda é melhor que nem tentar", () => {
    expect(ajustarFila(["a:free"], true, catalogo(motor("b:free", { saude: "fora" })))).toEqual(["a:free"]);
  });

  it("nunca traz motor aposentado de volta", () => {
    expect(ajustarFila([], false, catalogo(motor("thinkingmachines/inkling:free")))).toEqual([]);
  });
});

describe("expirado", () => {
  it("vale o dia inteiro anunciado", () => {
    expect(expirado("2026-10-31", Date.parse("2026-10-31T20:00:00"))).toBe(false);
    expect(expirado("2026-10-31", Date.parse("2026-11-01T08:00:00"))).toBe(true);
    expect(expirado(null)).toBe(false);
  });
});

describe("raciocinioPara com o catálogo", () => {
  it("motor que o catálogo diz obrigatório recebe teto, mesmo fora da lista fixa", () => {
    expect(raciocinioPara("novo/modelo:free", true, true)).toEqual({ max_tokens: 1024 });
  });
});
