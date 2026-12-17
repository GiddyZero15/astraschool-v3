// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHAVE_DO_RELOGIO,
  abrirCofre,
  desinstalarCofre,
  estadoDoCofre,
  exportarTudo,
  gravarPendentes,
  guardadaNoCofre,
  importarTudo,
  lerArquivoDeBackup,
} from "./cofre";
import { apagarChaveOpenRouter, salvarChaveOpenRouter } from "./openRouterKey";

/** Um servidor de mentira com o mesmo contrato do cofre de verdade. */
function servidor(inicial: Record<string, { em: number; valor: string | null }> = {}) {
  const arquivo = new Map(Object.entries(inicial));
  let fora = false;
  const pedidos: string[] = [];
  const responder = (status: number, corpo?: unknown) =>
    ({ ok: status >= 200 && status < 300, status, json: async () => corpo }) as Response;
  const busca = vi.fn(async (url: string, opcoes?: RequestInit) => {
    if (fora) throw new Error("servidor fora");
    const metodo = opcoes?.method ?? "GET";
    pedidos.push(`${metodo} ${url}`);
    if (url === "/api/cofre") {
      const chaves: Record<string, { em: number; tamanho: number }> = {};
      arquivo.forEach((item, chave) => { chaves[chave] = { em: item.em, tamanho: item.valor?.length ?? 0 }; });
      return responder(200, { chaves, backups: ["2026-11-14"], pasta: "C:/app/dados" });
    }
    if (url.startsWith("/api/cofre/item?chave=")) {
      const item = arquivo.get(decodeURIComponent(url.split("=")[1]!));
      return item ? responder(200, item) : responder(404, {});
    }
    if (url === "/api/cofre/item" && metodo === "PUT") {
      const corpo = JSON.parse(String(opcoes!.body)) as { chave: string; em: number; valor: string | null };
      const existente = arquivo.get(corpo.chave);
      if (existente && existente.em > corpo.em) return responder(409, { em: existente.em });
      arquivo.set(corpo.chave, { em: corpo.em, valor: corpo.valor });
      return responder(204);
    }
    if (url === "/api/cerebro") return responder(204);
    return responder(404, {});
  });
  vi.stubGlobal("fetch", busca);
  return { arquivo, pedidos, cair: () => { fora = true; }, voltar: () => { fora = false; } };
}

beforeEach(() => { localStorage.clear(); });
afterEach(() => { desinstalarCofre(); apagarChaveOpenRouter(); sessionStorage.clear(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("o que vai para o cofre", () => {
  it("dados do aluno sim; Cérebro (tem arquivo próprio), telemetria e chaves de fora não", () => {
    expect(guardadaNoCofre("astraschool.courses")).toBe(true);
    expect(guardadaNoCofre("atlas-v2-profile")).toBe(true);
    expect(guardadaNoCofre("astraschool.cerebro")).toBe(false);
    expect(guardadaNoCofre("astraschool.lia.telemetria")).toBe(false);
    expect(guardadaNoCofre(CHAVE_DO_RELOGIO)).toBe(false);
    expect(guardadaNoCofre("theme")).toBe(false);
  });
});

describe("abrir o cofre", () => {
  it("navegador vazio (outra porta, dados apagados): os cursos voltam do arquivo", async () => {
    servidor({ "astraschool.courses": { em: 500, valor: "[\"curso\"]" } });
    const estado = await abrirCofre();
    expect(localStorage.getItem("astraschool.courses")).toBe("[\"curso\"]");
    expect(estado.ligado).toBe(true);
    expect(estado.restauradas).toBe(1);
  });

  it("dado de antes do cofre existir sobe para o arquivo na primeira abertura", async () => {
    localStorage.setItem("astraschool.courses", "[\"antigo\"]");
    const s = servidor();
    await abrirCofre();
    await gravarPendentes();
    expect(s.arquivo.get("astraschool.courses")?.valor).toBe("[\"antigo\"]");
  });

  it("por chave, vence o mais novo — para um lado e para o outro", async () => {
    localStorage.setItem("astraschool.courses", "local novo");
    localStorage.setItem("astraschool.pratica", "local velho");
    localStorage.setItem(CHAVE_DO_RELOGIO, JSON.stringify({ "astraschool.courses": 900, "astraschool.pratica": 100 }));
    const s = servidor({
      "astraschool.courses": { em: 300, valor: "arquivo velho" },
      "astraschool.pratica": { em: 700, valor: "arquivo novo" },
    });
    await abrirCofre();
    await gravarPendentes();
    expect(localStorage.getItem("astraschool.pratica")).toBe("arquivo novo");
    expect(s.arquivo.get("astraschool.courses")).toEqual({ em: 900, valor: "local novo" });
  });

  it("chave apagada em outra porta some aqui também", async () => {
    localStorage.setItem("astraschool.agenda", "x");
    localStorage.setItem(CHAVE_DO_RELOGIO, JSON.stringify({ "astraschool.agenda": 100 }));
    servidor({ "astraschool.agenda": { em: 200, valor: null } });
    const estado = await abrirCofre();
    expect(localStorage.getItem("astraschool.agenda")).toBeNull();
    expect(estado.restauradas).toBe(0);
  });

  it("servidor fora: a tela abre com o que o navegador tem, sem travar", async () => {
    localStorage.setItem("astraschool.courses", "meus cursos");
    servidor().cair();
    const estado = await abrirCofre();
    expect(estado.ligado).toBe(false);
    expect(localStorage.getItem("astraschool.courses")).toBe("meus cursos");
    // E continua gravando normalmente no navegador.
    localStorage.setItem("astraschool.courses", "mudou");
    expect(localStorage.getItem("astraschool.courses")).toBe("mudou");
  });
});

describe("mudanças depois de aberto", () => {
  it("toda gravação de chave do app chega ao arquivo; chave de fora não", async () => {
    const s = servidor();
    await abrirCofre();
    localStorage.setItem("astraschool.pratica", "{\"a\":1}");
    localStorage.setItem("theme", "dark");
    await gravarPendentes();
    expect(s.arquivo.get("astraschool.pratica")?.valor).toBe("{\"a\":1}");
    expect(s.arquivo.has("theme")).toBe(false);
    expect(estadoDoCofre().pendentes).toBe(0);
  });

  it("regravar o mesmo valor não gera pedido — o perfil é regravado a cada tela", async () => {
    const s = servidor();
    await abrirCofre();
    localStorage.setItem("atlas-v2-profile", "{}");
    await gravarPendentes();
    const antes = s.pedidos.length;
    localStorage.setItem("atlas-v2-profile", "{}");
    await gravarPendentes();
    expect(s.pedidos.length).toBe(antes);
  });

  it("apagar uma chave chega ao arquivo como apagada", async () => {
    const s = servidor();
    await abrirCofre();
    localStorage.setItem("astraschool.agenda", "x");
    await gravarPendentes();
    localStorage.removeItem("astraschool.agenda");
    await gravarPendentes();
    expect(s.arquivo.get("astraschool.agenda")?.valor).toBeNull();
  });

  it("servidor caiu no meio: a mudança fica pendente e sobe quando ele volta", async () => {
    const s = servidor();
    await abrirCofre();
    s.cair();
    localStorage.setItem("astraschool.courses", "aula nova");
    await gravarPendentes();
    expect(estadoDoCofre().pendentes).toBe(1);
    s.voltar();
    await gravarPendentes();
    expect(s.arquivo.get("astraschool.courses")?.valor).toBe("aula nova");
    expect(estadoDoCofre().pendentes).toBe(0);
  });
});

describe("navegador cheio", () => {
  /** Faz o localStorage recusar valor grande, como o de verdade recusa ao passar do teto. */
  function encher(limite: number) {
    const original = Storage.prototype.setItem;
    const espia = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, chave: string, valor: string) {
      if (String(valor).length > limite) throw new DOMException("cheio", "QuotaExceededError");
      return original.call(this, chave, valor);
    });
    return espia;
  }

  it("a aula que não coube continua existindo: na memória para a tela, no arquivo para amanhã", async () => {
    localStorage.setItem("astraschool.courses", "pequeno");
    const espia = encher(50);
    const s = servidor();
    await abrirCofre();
    const grande = "aula ".repeat(40);
    expect(() => localStorage.setItem("astraschool.courses", grande)).not.toThrow();
    // A tela lê o valor novo, não a cópia velha que ficou no navegador.
    expect(localStorage.getItem("astraschool.courses")).toBe(grande);
    await gravarPendentes();
    expect(s.arquivo.get("astraschool.courses")?.valor).toBe(grande);
    expect(estadoDoCofre().navegadorCheio).toBe(true);
    desinstalarCofre();
    espia.mockRestore();
  });

  it("na abertura seguinte o valor grande vem do arquivo, mesmo sem caber no navegador", async () => {
    const grande = "aula ".repeat(40);
    const espia = encher(50);
    servidor({ "astraschool.courses": { em: 500, valor: grande } });
    await abrirCofre();
    expect(localStorage.getItem("astraschool.courses")).toBe(grande);
    desinstalarCofre();
    espia.mockRestore();
  });

  it("sem servidor por trás, o estouro continua sendo erro — fingir que gravou seria pior", async () => {
    const espia = encher(50);
    servidor().cair();
    await abrirCofre();
    expect(() => localStorage.setItem("astraschool.courses", "x".repeat(80))).toThrow();
    desinstalarCofre();
    espia.mockRestore();
  });
});

describe("backup em arquivo", () => {
  it("exporta tudo do aluno, inclusive o Cérebro, e não leva o relógio do cofre", async () => {
    localStorage.setItem("astraschool.courses", "[1]");
    localStorage.setItem("astraschool.cerebro", "{\"versao\":1}");
    localStorage.setItem("theme", "dark");
    servidor();
    await abrirCofre();
    const backup = exportarTudo(123);
    expect(backup).toEqual({ app: "astraschool", versao: 1, em: 123, chaves: { "astraschool.courses": "[1]", "astraschool.cerebro": "{\"versao\":1}" } });
  });

  it("arquivo que não é backup é recusado com o motivo", () => {
    expect(() => lerArquivoDeBackup("isto não é json")).toThrow(/não é JSON/);
    expect(() => lerArquivoDeBackup("{\"app\":\"outro\"}")).toThrow(/não é um backup/);
    expect(() => lerArquivoDeBackup("{\"app\":\"astraschool\",\"chaves\":{}}")).toThrow(/vazio/);
  });

  it("importar só aceita chave do app — um arquivo de fora não escreve o que quiser", async () => {
    const s = servidor();
    await abrirCofre();
    const entrou = await importarTudo(JSON.stringify({ app: "astraschool", versao: 1, em: 1, chaves: { "astraschool.courses": "[9]", token: "roubado", "astraschool.agenda": 5 } }));
    expect(entrou).toBe(1);
    expect(localStorage.getItem("astraschool.courses")).toBe("[9]");
    expect(localStorage.getItem("token")).toBeNull();
    expect(s.arquivo.get("astraschool.courses")?.valor).toBe("[9]");
  });

  it("backup nunca leva a chave OpenRouter, nem escondida nas configurações", async () => {
    const chave = "sk-or-v1-chave-de-teste-sem-valor-real";
    salvarChaveOpenRouter(chave, "aparelho");
    localStorage.setItem("astraschool.ai.settings", JSON.stringify({ apiKey: chave, model: "modelo:free" }));
    localStorage.setItem("astraschool.notebook", `anotação com ${chave}`);
    servidor();
    await abrirCofre();
    const texto = JSON.stringify(exportarTudo());
    expect(texto).not.toContain(chave);
    expect(texto).toContain("modelo:free");

    const lido = lerArquivoDeBackup(JSON.stringify({
      app: "astraschool", versao: 1, em: 1,
      chaves: { "astraschool.ai.settings": JSON.stringify({ apiKeys: [chave], model: "x:free" }) },
    }));
    expect(JSON.stringify(lido)).not.toContain(chave);
  });
});
