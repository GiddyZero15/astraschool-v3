import { describe, expect, it, vi } from "vitest";
import { classificarFalha, falarComOpenRouter, getOpenRouterKeys, lerErroDoCorpo, parseLocalEnv } from "./liaProxy";
import { pareceJson } from "../shared/jsonRepair";

describe("getOpenRouterKeys", () => {
  it("usa as chaves do próprio ambiente, sem expor nada ao navegador", () => {
    expect(getOpenRouterKeys({ OPENROUTER_API_KEY: "principal", OPENROUTER_API_KEY_2: "reserva" }, {})).toEqual([
      "principal",
      "reserva",
    ]);
  });

  it("remove chaves vazias e valores repetidos antes de tentar a LIA", () => {
    expect(
      getOpenRouterKeys({ OPENROUTER_API_KEY: "mesma", OPENROUTER_API_KEY_2: "mesma", NEXT_PUBLIC_OPENROUTER_API_KEY: "" }, {}),
    ).toEqual(["mesma"]);
  });

  it("não busca configuração em outras instalações quando nada é apontado", () => {
    expect(getOpenRouterKeys({}, {})).toEqual([]);
  });

  it("aceita um arquivo de configuração extra quando explicitamente indicado", () => {
    const extra = parseLocalEnv("OPENROUTER_API_KEY='chave-extra'\nOPENROUTER_API_KEY_2=reserva-extra");
    expect(getOpenRouterKeys({}, extra)).toEqual(["chave-extra", "reserva-extra"]);
  });
});

describe("classificarFalha", () => {
  it("cota do OpenRouter é da conta: não adianta trocar de motor", () => {
    expect(classificarFalha(429, "Rate limit exceeded: free-models-per-day")).toBe("cota");
    expect(classificarFalha(429, "")).toBe("cota");
  });

  it("congestionamento no provedor é do motor, mesmo vindo como 429", () => {
    expect(classificarFalha(429, "google/gemma-4-31b-it:free is temporarily rate-limited upstream")).toBe("motor");
  });

  it("chave inválida ou desativada: a outra chave pode resolver", () => {
    expect(classificarFalha(401)).toBe("chave");
    expect(classificarFalha(403, "This key is disabled")).toBe("chave");
  });

  it("motor fora do ar, sem permissão ou que recusa o pedido", () => {
    expect(classificarFalha(404, "Function not found for account")).toBe("motor");
    expect(classificarFalha(403, "only available on agentic harnesses")).toBe("motor");
    expect(classificarFalha(502)).toBe("motor");
  });
});

describe("lerErroDoCorpo", () => {
  it("junta a mensagem e o detalhe do provedor", () => {
    const corpo = JSON.stringify({ error: { message: "Provider returned error", code: 429, metadata: { raw: "x is temporarily rate-limited upstream" } } });
    expect(lerErroDoCorpo(corpo)).toEqual({ status: 429, mensagem: "Provider returned error x is temporarily rate-limited upstream" });
  });

  it("resposta normal não é erro", () => {
    expect(lerErroDoCorpo(JSON.stringify({ choices: [{ message: { content: "oi" } }] }))).toBeNull();
    expect(lerErroDoCorpo("não é json")).toBeNull();
  });
});

describe("falarComOpenRouter", () => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);

  const pedido = { messages: [{ role: "user" as const, content: "oi" }] };
  const resposta = (conteudo: string) => new Response(JSON.stringify({ model: "m", choices: [{ message: { content: conteudo } }] }), { status: 200 });
  const erro = (status: number, mensagem: string, httpStatus = status) =>
    new Response(JSON.stringify({ error: { message: mensagem, code: status } }), { status: httpStatus });
  const fluxo = (...eventos: string[]) => {
    const codificador = new TextEncoder();
    return new Response(new ReadableStream({
      start(controle) {
        controle.enqueue(codificador.encode(": OPENROUTER PROCESSING\n\n"));
        for (const evento of eventos) controle.enqueue(codificador.encode(`data: ${evento}\n\n`));
        controle.close();
      },
    }), { status: 200 });
  };

  /** Responde por motor e registra quem foi chamado, com qual chave. */
  function openRouterFalso(porMotor: Record<string, () => Response | Promise<Response>>) {
    const chamadas: Array<{ motor: string; chave: string }> = [];
    const buscar = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const corpo = JSON.parse(String(init?.body)) as { model: string };
      const chave = String((init?.headers as Record<string, string>).Authorization).replace("Bearer ", "");
      chamadas.push({ motor: corpo.model, chave });
      const responder = porMotor[corpo.model];
      if (!responder) throw new Error(`motor inesperado ${corpo.model}`);
      return responder();
    });
    return { buscar: buscar as unknown as typeof fetch, chamadas };
  }
  const base = { referer: "http://127.0.0.1", chaves: ["k1", "k2"] };

  it("motor fora do ar (404) passa direto para a reserva, sem gastar a outra chave nele", async () => {
    const { buscar, chamadas } = openRouterFalso({ morto: () => erro(404, "Function not found"), vivo: () => resposta("olá") });
    const r = await falarComOpenRouter({ ...base, pedido, motores: ["morto", "vivo"], buscar });
    expect(r).toMatchObject({ tipo: "completo", motor: "vivo" });
    expect(chamadas).toEqual([{ motor: "morto", chave: "k1" }, { motor: "vivo", chave: "k1" }]);
  });

  it("erro dentro de uma resposta 200 também chama a reserva", async () => {
    // Medido: congestionamento no provedor vem com HTTP 200 e o erro no corpo.
    const { buscar } = openRouterFalso({ cheio: () => erro(429, "rate-limited upstream", 200), vivo: () => resposta("olá") });
    expect(await falarComOpenRouter({ ...base, pedido, motores: ["cheio", "vivo"], buscar })).toMatchObject({ tipo: "completo", motor: "vivo" });
  });

  it("cota esgotada tenta a outra chave e depois para — trocar de motor não ajuda", async () => {
    const { buscar, chamadas } = openRouterFalso({ a: () => erro(429, "Rate limit exceeded: free-models-per-day"), b: () => resposta("nunca") });
    const r = await falarComOpenRouter({ ...base, pedido, motores: ["a", "b"], buscar });
    expect(r).toMatchObject({ tipo: "falha", falha: "cota", status: 429 });
    expect(chamadas).toEqual([{ motor: "a", chave: "k1" }, { motor: "a", chave: "k2" }]);
  });

  it("chave inválida sai da rotação também para os motores seguintes", async () => {
    const { buscar, chamadas } = openRouterFalso({
      a: () => (chamadas.at(-1)!.chave === "k1" ? erro(401, "invalid key") : erro(404, "fora do ar")),
      b: () => resposta("olá"),
    });
    await falarComOpenRouter({ ...base, pedido, motores: ["a", "b"], buscar });
    expect(chamadas).toEqual([{ motor: "a", chave: "k1" }, { motor: "a", chave: "k2" }, { motor: "b", chave: "k2" }]);
  });

  it("resposta em prosa para pedido de JSON é recusada e a reserva entra", async () => {
    const { buscar } = openRouterFalso({ prosa: () => resposta("## Aula\nRecursão é..."), json: () => resposta('{"aulas":[1]}') });
    const r = await falarComOpenRouter({ ...base, pedido, motores: ["prosa", "json"], buscar, aceitar: pareceJson });
    expect(r).toMatchObject({ tipo: "completo", motor: "json" });
  });

  it("resposta vazia (o motor pensou e não escreveu) chama a reserva", async () => {
    const { buscar } = openRouterFalso({ vazio: () => resposta(""), vivo: () => resposta("olá") });
    expect(await falarComOpenRouter({ ...base, pedido, motores: ["vazio", "vivo"], buscar })).toMatchObject({ motor: "vivo" });
  });

  it("em fluxo, um erro no primeiro evento troca de motor antes de a tela ver qualquer coisa", async () => {
    const { buscar } = openRouterFalso({
      cheio: () => fluxo(JSON.stringify({ error: { message: "rate-limited upstream", code: 429 } })),
      vivo: () => fluxo(JSON.stringify({ choices: [{ delta: { content: "olá" } }] }), "[DONE]"),
    });
    const r = await falarComOpenRouter({ ...base, pedido: { ...pedido, stream: true }, motores: ["cheio", "vivo"], buscar });
    expect(r.tipo).toBe("fluxo");
    if (r.tipo !== "fluxo") return;
    expect(r.motor).toBe("vivo");
    // O que foi lido para espiar não se perde: vai para a tela primeiro.
    const lido = new TextDecoder().decode(Buffer.concat(r.inicio.map((pedaco) => Buffer.from(pedaco))));
    expect(lido).toContain("olá");
  });

  it("fluxo que termina sem nenhum evento conta como falha do motor", async () => {
    const { buscar } = openRouterFalso({ mudo: () => fluxo(), vivo: () => fluxo(JSON.stringify({ choices: [{ delta: { content: "oi" } }] })) });
    expect(await falarComOpenRouter({ ...base, pedido: { ...pedido, stream: true }, motores: ["mudo", "vivo"], buscar })).toMatchObject({ motor: "vivo" });
  });

  it("motor que não responde no prazo dá lugar ao próximo", async () => {
    const { buscar } = openRouterFalso({ lento: () => new Promise<Response>(() => undefined), vivo: () => resposta("olá") });
    // O fetch falso não ouve o sinal sozinho; aqui ele passa a ouvir, como o de verdade.
    const comSinal = ((url: string, init?: RequestInit) => Promise.race([
      buscar(url, init),
      new Promise<Response>((_, rejeitar) => init?.signal?.addEventListener("abort", () => rejeitar(new DOMException("prazo", "AbortError")))),
    ])) as typeof fetch;
    expect(await falarComOpenRouter({ ...base, pedido, motores: ["lento", "vivo"], buscar: comSinal, prazoMs: 20 })).toMatchObject({ motor: "vivo" });
  });

  it("pedido de JSON sai sem rascunho de raciocínio; conversa sai com", async () => {
    const corpos: Array<Record<string, unknown>> = [];
    const buscar = vi.fn(async (_url: unknown, init?: RequestInit) => {
      corpos.push(JSON.parse(String(init?.body)));
      return resposta('{"ok":true}');
    }) as unknown as typeof fetch;
    await falarComOpenRouter({ ...base, pedido: { ...pedido, responseFormat: { type: "json_object" } }, motores: ["nvidia/x:free"], buscar });
    await falarComOpenRouter({ ...base, pedido, motores: ["nvidia/x:free"], buscar });
    expect(corpos[0]!.reasoning).toEqual({ enabled: false });
    expect(corpos[1]!.reasoning).toBeUndefined();
  });

  it("aluno que sai da página cancela tudo sem tentar a reserva", async () => {
    const saiu = new AbortController();
    saiu.abort();
    const buscar = vi.fn(async () => { throw new DOMException("cancelado", "AbortError"); });
    const r = await falarComOpenRouter({ ...base, pedido, motores: ["a", "b"], buscar: buscar as unknown as typeof fetch, sinal: saiu.signal });
    expect(r).toEqual({ tipo: "cancelado" });
    expect(buscar).toHaveBeenCalledTimes(1);
  });
});
