import { afterEach, describe, expect, it, vi } from "vitest";
import { completeWithLia, parseStream, pickLiaModel, modeloParaJson, streamWithLia } from "./liaRuntime";
import { MOTOR_ESTRUTURADO, MOTOR_POR_TAREFA } from "@shared/liaMotores";

/**
 * O "o que a LIA está pensando" mostra o raciocínio do PRÓPRIO modelo, que vem
 * num campo separado do fluxo. Se isso parar de ser lido, a seção some — o que
 * é melhor que inventar frases, mas precisa ser pego aqui.
 */
describe("leitura do fluxo do modelo", () => {
  const evento = (delta: Record<string, string>) => `data: ${JSON.stringify({ choices: [{ delta }] })}\n`;

  it("separa o raciocínio do texto da resposta", () => {
    const pensado: string[] = [];
    const escrito: string[] = [];
    const buffer = evento({ reasoning: "Primeiro vou mapear os pré-requisitos." }) + evento({ content: "# Aula 1" });
    parseStream(buffer, (t) => escrito.push(t), (t) => pensado.push(t));
    expect(pensado).toEqual(["Primeiro vou mapear os pré-requisitos."]);
    expect(escrito).toEqual(["# Aula 1"]);
  });

  it("funciona sem ouvinte de raciocínio", () => {
    const escrito: string[] = [];
    parseStream(evento({ reasoning: "pensando" }) + evento({ content: "ok" }), (t) => escrito.push(t));
    expect(escrito).toEqual(["ok"]);
  });

  it("devolve o pedaço incompleto para o próximo evento completar", () => {
    const escrito: string[] = [];
    const resto = parseStream(`${evento({ content: "a" })}data: {"choices":[{"delta`, (t) => escrito.push(t));
    expect(escrito).toEqual(["a"]);
    expect(resto).toContain("choices");
  });
});

describe("pickLiaModel", () => {
  it("respeita papéis de modelo configurados na V1 quando o roteamento automático está ativo", () => {
    const settings = {
      model: "modelo-padrao",
      auto: true,
      roles: { fast: "modelo-rapido", code: "modelo-codigo", reasoning: "modelo-raciocinio", cheap: "modelo-economico" },
    };
    expect(pickLiaModel(settings, "chat")).toBe("modelo-rapido");
    expect(pickLiaModel(settings, "code")).toBe("modelo-codigo");
    expect(pickLiaModel(settings, "reasoning")).toBe("modelo-raciocinio");
    expect(pickLiaModel(settings, "summary")).toBe("modelo-economico");
  });

  it("mantém o modelo principal quando o modo automático está desligado", () => {
    expect(pickLiaModel({ model: "manual", auto: false, roles: { code: "outro" } }, "code")).toBe("manual");
  });
});

/**
 * O aluno via "Failed to fetch" na tela — texto cru do navegador, em inglês,
 * a partir do qual ninguém consegue agir.
 */
describe("erros que chegam à tela do aluno", () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  const pergunta = { task: "plan" as const, messages: [{ role: "user" as const, content: "oi" }] };

  it("traduz a falha de rede em algo que o aluno consegue resolver", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(completeWithLia(pergunta)).rejects.toThrow(/janela preta/i);
    await expect(completeWithLia(pergunta)).rejects.not.toThrow(/failed to fetch/i);
  });

  it("repassa a explicação que o servidor mandou, em vez de uma frase genérica", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: "O limite diário do modelo gratuito foi atingido." }) }));
    await expect(completeWithLia(pergunta)).rejects.toThrow(/limite diário/i);
  });

  it("usa a frase padrão quando o servidor não explica nada", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => { throw new Error("sem corpo"); } }));
    await expect(completeWithLia(pergunta)).rejects.toThrow(/não conseguiu preparar a aula/i);
  });

  it("não disfarça um cancelamento pedido pela própria tela", async () => {
    // Trocar de aba não é falha; virar "confira a janela preta" confundiria.
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("cancelado", "AbortError")));
    await expect(completeWithLia(pergunta)).rejects.toThrow(/cancelado/i);
  });

  it("resposta cortada no meio do fluxo não passa por resposta inteira", async () => {
    // O servidor manda {"error":"stream_interrupted"} quando o motor cai no
    // meio; antes o pedaço já recebido virava aula/explicação "pronta".
    const codificador = new TextEncoder();
    const corpo = new ReadableStream({
      start(controle) {
        controle.enqueue(codificador.encode(`data: ${JSON.stringify({ model: "x", choices: [{ delta: { content: "Recursão é quando" } }] })}\n\n`));
        controle.enqueue(codificador.encode(`data: ${JSON.stringify({ error: "stream_interrupted" })}\n\n`));
        controle.close();
      },
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(corpo, { status: 200 })));
    await expect(streamWithLia({ ...pergunta, onDelta: () => undefined })).rejects.toThrow(/interrompida/i);
  });

  it("avisa quando a resposta vem sem conteúdo", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ choices: [{ message: {} }] }) }));
    await expect(completeWithLia(pergunta)).rejects.toThrow(/não retornou conteúdo/i);
  });
});

describe("motor para trabalho estruturado", () => {
  it("respeita a escolha do aluno quando o modelo sabe fazer JSON", () => {
    expect(modeloParaJson({ model: "dots-studio/dots-3-note-preview:free" })).toBe("dots-studio/dots-3-note-preview:free");
  });

  it("troca os que ignoram o schema — medido: respondem prosa e estouram o tempo", () => {
    // Foi exatamente isto na máquina do usuário: gpt-oss-20b rodou 90s três
    // vezes seguidas sem terminar, porque não obedece json_schema.
    expect(modeloParaJson({ model: "nvidia/nemotron-3.5-lightning:free" })).toBe(MOTOR_ESTRUTURADO);
    expect(modeloParaJson({ model: "nvidia/nemotron-3-ultra-550b-a55b:free" })).toBe(MOTOR_ESTRUTURADO);
  });

  it("sem modelo escolhido, usa o que entrega JSON", () => {
    expect(modeloParaJson({})).toBe(MOTOR_ESTRUTURADO);
  });
});

describe("motor por tarefa", () => {
  it("sem escolha do aluno, cada tarefa vai para o melhor motor medido para ela", () => {
    for (const tarefa of ["chat", "code", "reasoning", "plan", "summary"] as const) {
      expect(pickLiaModel({}, tarefa)).toBe(MOTOR_POR_TAREFA[tarefa]);
    }
  });

  it("ignora o motor antigo que ficou gravado no navegador — ele responde 404", () => {
    // Salvar "Motor da LIA" gravava o padrão antigo mesmo sem o aluno escolher.
    const gravado = { model: "nvidia/nemotron-3-super-120b-a12b:free", auto: true, roles: { code: "nvidia/nemotron-nano-9b-v2:free" } };
    expect(pickLiaModel(gravado, "plan")).toBe(MOTOR_POR_TAREFA.plan);
    expect(pickLiaModel(gravado, "code")).toBe(MOTOR_POR_TAREFA.code);
    expect(modeloParaJson(gravado)).toBe(MOTOR_ESTRUTURADO);
  });
});
