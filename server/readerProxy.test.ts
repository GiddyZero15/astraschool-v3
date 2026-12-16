import { describe, expect, it, vi } from "vitest";
import { buscarComRedirecionamentoSeguro, extractReadableText, isReadableUrl } from "./readerProxy";

describe("isReadableUrl", () => {
  it("aceita páginas públicas", () => {
    expect(isReadableUrl("https://developer.mozilla.org/pt-BR/docs/Web/HTTP")).toBe(true);
    expect(isReadableUrl("http://exemplo.com/artigo")).toBe(true);
  });

  it("recusa endereços que não são páginas web", () => {
    expect(isReadableUrl("file:///C:/Windows/System32/drivers/etc/hosts")).toBe(false);
    expect(isReadableUrl("javascript:alert(1)")).toBe(false);
    expect(isReadableUrl("não é url")).toBe(false);
  });

  it("recusa a rede interna — o servidor não vira ponte para dentro da máquina", () => {
    expect(isReadableUrl("http://localhost:3020/api/lia")).toBe(false);
    expect(isReadableUrl("http://127.0.0.1/segredo")).toBe(false);
    expect(isReadableUrl("http://192.168.0.10/roteador")).toBe(false);
    expect(isReadableUrl("http://10.0.0.5/interno")).toBe(false);
    expect(isReadableUrl("http://172.16.4.4/interno")).toBe(false);
    expect(isReadableUrl("http://169.254.169.254/metadata")).toBe(false);
  });

  it("recusa IPv6 literal, inclusive o 127.0.0.1 disfarçado", () => {
    expect(isReadableUrl("http://[::1]:3020/api/lia")).toBe(false);
    expect(isReadableUrl("http://[::ffff:127.0.0.1]/")).toBe(false);
    expect(isReadableUrl("http://[fd00::1]/")).toBe(false);
  });
});

describe("buscarComRedirecionamentoSeguro", () => {
  const redireciona = (para: string) => new Response(null, { status: 302, headers: { location: para } });

  it("segue redirecionamento entre páginas públicas", async () => {
    const buscar = vi.fn()
      .mockResolvedValueOnce(redireciona("/artigo-novo"))
      .mockResolvedValueOnce(new Response("ok", { status: 200 }));
    const resposta = await buscarComRedirecionamentoSeguro("https://exemplo.com/artigo", {}, buscar as unknown as typeof fetch);
    expect(await resposta.text()).toBe("ok");
    expect(buscar.mock.calls[1]![0]).toBe("https://exemplo.com/artigo-novo");
  });

  it("não segue um link público que redireciona para dentro da máquina", async () => {
    // Era o furo: a checagem só olhava o primeiro endereço.
    const buscar = vi.fn().mockResolvedValueOnce(redireciona("http://127.0.0.1:3020/api/market/rates"));
    await expect(buscarComRedirecionamentoSeguro("https://exemplo.com/x", {}, buscar as unknown as typeof fetch)).rejects.toThrow(/interno/);
    expect(buscar).toHaveBeenCalledTimes(1);
  });

  it("desiste de um laço de redirecionamentos", async () => {
    const buscar = vi.fn().mockImplementation(async () => redireciona("https://exemplo.com/de-novo"));
    await expect(buscarComRedirecionamentoSeguro("https://exemplo.com/x", {}, buscar as unknown as typeof fetch)).rejects.toThrow(/demais/);
  });
});

describe("extractReadableText", () => {
  const html = `<html><head><title>Guia de HTTP</title><style>.a{color:red}</style></head>
    <body><nav>menu inicial</nav><script>rastrear()</script>
    <h1>Métodos HTTP</h1><p>GET busca dados.</p><p>POST envia dados.</p>
    <ul><li>Idempotência</li><li>Cache</li></ul>
    <footer>rodapé do site</footer></body></html>`;

  it("pega o título da página", () => {
    expect(extractReadableText(html).title).toBe("Guia de HTTP");
  });

  it("mantém o conteúdo e descarta script, estilo, menu e rodapé", () => {
    const { text } = extractReadableText(html);
    expect(text).toContain("GET busca dados.");
    expect(text).toContain("Idempotência");
    expect(text).not.toContain("rastrear()");
    expect(text).not.toContain("color:red");
    expect(text).not.toContain("menu inicial");
    expect(text).not.toContain("rodapé do site");
  });

  it("preserva a separação entre blocos em vez de juntar tudo", () => {
    expect(extractReadableText(html).text.split("\n").length).toBeGreaterThan(2);
  });

  it("converte entidades HTML", () => {
    expect(extractReadableText("<p>caf&eacute; &amp; c&#243;digo &lt;tag&gt;</p>").text).toContain("& código <tag>");
  });

  it("não devolve texto quando a página está vazia", () => {
    expect(extractReadableText("<html><body><script>x()</script></body></html>").text).toBe("");
  });
});
