// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  CHAVE_GDZ,
  SANDBOX_GDZ,
  avisosDeSeguranca,
  entradasParaZip,
  estimarCustoGdz,
  extrairCriacaoDoTexto,
  guardarCriacoes,
  importarArquivosGdz,
  lerCriacoes,
  modelosIniciaisGdz,
  montarDocumentoSandbox,
  nomeDoZip,
  novaCriacao,
  validarCriacaoBruta,
  type CriacaoGdz,
} from "./gdz";

afterEach(() => {
  localStorage.clear();
});

const ferramentaValida = {
  nome: "Conversor de moedas",
  descricao: "Converte valores",
  tipo: "ferramenta",
  arquivos: [
    { caminho: "index.html", conteudo: "<!DOCTYPE html><html><head><title>x</title></head><body>oi</body></html>" },
  ],
};

function criacaoDe(bruto: unknown): CriacaoGdz {
  const resultado = validarCriacaoBruta(bruto);
  if (!resultado.ok) throw new Error(resultado.erros.join("; "));
  return resultado.criacao;
}

describe("validarCriacaoBruta — formato e sinônimos", () => {
  it("aceita o formato do contrato", () => {
    const criacao = criacaoDe(ferramentaValida);
    expect(criacao.nome).toBe("Conversor de moedas");
    expect(criacao.tipo).toBe("ferramenta");
    expect(criacao.entrada).toBe("index.html");
    expect(criacao.versao).toBe(1);
    expect(criacao.id).not.toBe("");
  });

  it("aceita sinônimos comuns de modelo (name/title, files path/content/code, entry)", () => {
    const criacao = criacaoDe({
      title: "Timer",
      description: "conta o tempo",
      type: "tool",
      entry: "app.html",
      files: [
        { path: "app.html", content: "<html><body>timer</body></html>" },
        { name: "app.js", code: "console.log(1)" },
      ],
    });
    expect(criacao.nome).toBe("Timer");
    expect(criacao.descricao).toBe("conta o tempo");
    expect(criacao.tipo).toBe("ferramenta");
    expect(criacao.entrada).toBe("app.html");
    expect(criacao.arquivos.map((a) => a.caminho)).toEqual(["app.html", "app.js"]);
  });

  it("aceita arquivos como objeto caminho -> conteúdo", () => {
    const criacao = criacaoDe({
      nome: "Mapa mental",
      arquivos: {
        "index.html": "<html><body>mapa</body></html>",
        "estilo.css": "body { color: red; }",
      },
    });
    expect(criacao.arquivos).toHaveLength(2);
    expect(criacao.entrada).toBe("index.html");
  });

  it("aceita resposta embrulhada e atalho {html}", () => {
    const embrulhada = criacaoDe({ criacao: ferramentaValida });
    expect(embrulhada.nome).toBe("Conversor de moedas");
    const atalho = criacaoDe({ nome: "Só página", html: "<html><body>só</body></html>" });
    expect(atalho.arquivos).toEqual([{ caminho: "index.html", conteudo: "<html><body>só</body></html>" }]);
  });

  it("base vence o modelo em tipo/pedido/id e semeia o histórico", () => {
    const criacao = criacaoDeBase();
    function criacaoDeBase() {
      const resultado = validarCriacaoBruta(
        { ...ferramentaValida, tipo: "plugin" },
        { tipo: "bloco", pedidoOriginal: "faz um conversor", id: "fixo-1", versao: 3 },
      );
      if (!resultado.ok) throw new Error(resultado.erros.join("; "));
      return resultado.criacao;
    }
    expect(criacao.tipo).toBe("bloco");
    expect(criacao.pedidoOriginal).toBe("faz um conversor");
    expect(criacao.id).toBe("fixo-1");
    expect(criacao.versao).toBe(3);
    expect(criacao.historico).toEqual([{ em: criacao.criadaEm, pedido: "faz um conversor" }]);
  });

  it("nome vazio é erro; nome longo e descrição longa truncam", () => {
    expect(validarCriacaoBruta({ ...ferramentaValida, nome: "   " }).ok).toBe(false);
    const criacao = criacaoDe({
      ...ferramentaValida,
      nome: "n".repeat(200),
      descricao: "d".repeat(900),
    });
    expect(criacao.nome).toHaveLength(80);
    expect(criacao.descricao).toHaveLength(500);
  });

  it("recusa lixo sem lançar", () => {
    for (const lixo of [null, undefined, 42, "texto", {}, { nome: "x" }, { nome: "x", arquivos: [] }]) {
      const resultado = validarCriacaoBruta(lixo);
      expect(resultado.ok).toBe(false);
    }
  });
});

describe("validarCriacaoBruta — caminhos, segredos e limites", () => {
  it.each([
    "../fora.html",
    "pasta/../../fora.html",
    "/absoluto.html",
    "C:\\windows\\arquivo.html",
    "pasta//dupla.html",
  ])("recusa caminho inseguro: %s", (caminho) => {
    const resultado = validarCriacaoBruta({
      nome: "Teste",
      arquivos: [
        { caminho: "index.html", conteudo: "<html></html>" },
        { caminho, conteudo: "x" },
      ],
    });
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.erros.join(" ")).toContain("caminho");
  });

  it.each([".env", ".env.local", "config/.env", "chave.pem", "cert.key", "id_rsa", "credentials.json"])(
    "recusa arquivo com nome de segredo: %s",
    (caminho) => {
      const resultado = validarCriacaoBruta({
        nome: "Teste",
        arquivos: [
          { caminho: "index.html", conteudo: "<html></html>" },
          { caminho, conteudo: "segredo" },
        ],
      });
      expect(resultado.ok).toBe(false);
      if (!resultado.ok) expect(resultado.erros.join(" ")).toContain("segredo");
    },
  );

  it("recusa duplicado (inclusive só mudando a caixa)", () => {
    const resultado = validarCriacaoBruta({
      nome: "Teste",
      arquivos: [
        { caminho: "index.html", conteudo: "<html></html>" },
        { caminho: "INDEX.HTML", conteudo: "<html></html>" },
      ],
    });
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.erros.join(" ")).toContain("duplicado");
  });

  it("limita a 40 arquivos e 400 mil caracteres no total", () => {
    const muitos = Array.from({ length: 41 }, (_, i) => ({
      caminho: i === 0 ? "index.html" : `arquivo-${i}.txt`,
      conteudo: "x",
    }));
    expect(validarCriacaoBruta({ nome: "Teste", arquivos: muitos }).ok).toBe(false);

    const grande = validarCriacaoBruta({
      nome: "Teste",
      arquivos: [{ caminho: "index.html", conteudo: "x".repeat(400_001) }],
    });
    expect(grande.ok).toBe(false);
    if (!grande.ok) expect(grande.erros.join(" ")).toContain("400000");
  });

  it("normaliza ./ e barra invertida em caminho bom", () => {
    const criacao = criacaoDe({
      nome: "Teste",
      arquivos: [
        { caminho: "./index.html", conteudo: "<html></html>" },
        { caminho: "js\\app.js", conteudo: "console.log(1)" },
      ],
    });
    expect(criacao.arquivos.map((a) => a.caminho)).toEqual(["index.html", "js/app.js"]);
  });
});

describe("validarCriacaoBruta — entrada por tipo", () => {
  it("ferramenta sem index mas com um único HTML usa esse HTML", () => {
    const criacao = criacaoDe({
      nome: "Bloco solto",
      tipo: "bloco",
      arquivos: [{ caminho: "widget.html", conteudo: "<div>oi</div>" }],
    });
    expect(criacao.entrada).toBe("widget.html");
  });

  it("ferramenta com vários HTML e sem index nem entrada é erro", () => {
    const resultado = validarCriacaoBruta({
      nome: "Teste",
      tipo: "ferramenta",
      arquivos: [
        { caminho: "a.html", conteudo: "<html></html>" },
        { caminho: "b.html", conteudo: "<html></html>" },
      ],
    });
    expect(resultado.ok).toBe(false);
  });

  it("ferramenta sem HTML nenhum é erro", () => {
    const resultado = validarCriacaoBruta({
      nome: "Teste",
      tipo: "ferramenta",
      arquivos: [{ caminho: "app.js", conteudo: "console.log(1)" }],
    });
    expect(resultado.ok).toBe(false);
  });

  it("entrada indicada que não existe é erro, mesmo havendo index.html", () => {
    const resultado = validarCriacaoBruta({ ...ferramentaValida, entrada: "sumiu.html" });
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.erros.join(" ")).toContain("sumiu.html");
  });

  it("plugin usa package.json ou o principal; entrada indicada precisa existir", () => {
    const comPackage = criacaoDe({
      nome: "Plugin X",
      tipo: "plugin",
      arquivos: [
        { caminho: "main.js", conteudo: "module.exports = {}" },
        { caminho: "package.json", conteudo: "{}" },
      ],
    });
    expect(comPackage.entrada).toBe("package.json");

    const soPrincipal = criacaoDe({
      nome: "Plugin Y",
      tipo: "plugin",
      arquivos: [{ caminho: "src/index.ts", conteudo: "export {}" }],
    });
    expect(soPrincipal.entrada).toBe("src/index.ts");

    expect(
      validarCriacaoBruta({
        nome: "Plugin Z",
        tipo: "plugin",
        entrada: "nao-existe.js",
        arquivos: [{ caminho: "main.js", conteudo: "x" }],
      }).ok,
    ).toBe(false);
  });
});

describe("extrairCriacaoDoTexto", () => {
  const json = JSON.stringify(ferramentaValida);

  it("acha JSON em cerca ```json com prosa em volta", () => {
    const resultado = extrairCriacaoDoTexto(`Pronto! Aqui está:\n\n\`\`\`json\n${json}\n\`\`\`\n\nEspero que goste.`);
    expect(resultado.ok).toBe(true);
    if (resultado.ok) expect(resultado.criacao.nome).toBe("Conversor de moedas");
  });

  it("acha objeto solto no meio do texto", () => {
    const resultado = extrairCriacaoDoTexto(`Segue a criação: ${json} — fim.`);
    expect(resultado.ok).toBe(true);
  });

  it("conserta JSON cortado no fim (repairTruncatedJson)", () => {
    const cortado =
      '{"nome":"Cortada","tipo":"ferramenta","arquivos":[' +
      '{"caminho":"index.html","conteudo":"<html><body>oi</body></html>"},' +
      '{"caminho":"extra.js","conteudo":"console.log(\\"cortou no meio';
    const resultado = extrairCriacaoDoTexto(cortado);
    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(resultado.criacao.nome).toBe("Cortada");
      expect(resultado.criacao.arquivos.map((a) => a.caminho)).toContain("index.html");
    }
  });

  it("texto sem JSON vira erro legível, nunca lança", () => {
    for (const texto of ["", "desculpe, não consegui", "{quebrado", "```json\n{nada}\n```"]) {
      const resultado = extrairCriacaoDoTexto(texto);
      expect(resultado.ok).toBe(false);
      if (!resultado.ok) expect(resultado.erros.length).toBeGreaterThan(0);
    }
  });

  it("JSON válido mas criação inválida devolve os erros de validação", () => {
    const resultado = extrairCriacaoDoTexto(
      '```json\n{"nome":"X","arquivos":[{"caminho":"../.env","conteudo":"s"}]}\n```',
    );
    expect(resultado.ok).toBe(false);
  });
});

describe("montarDocumentoSandbox", () => {
  const criacaoComLocais = criacaoDe({
    nome: "Com locais",
    tipo: "ferramenta",
    arquivos: [
      {
        caminho: "index.html",
        conteudo:
          '<!DOCTYPE html><html><head><title>x</title>' +
          '<link rel="stylesheet" href="estilo.css">' +
          '<link rel="stylesheet" href="https://cdn.exemplo.com/lib.css">' +
          '</head><body><h1>oi</h1>' +
          '<script src="https://cdn.exemplo.com/lib.js"></script>' +
          '<script src="app.js"></script>' +
          '<script src="sumiu.js"></script>' +
          "</body></html>",
      },
      { caminho: "estilo.css", conteudo: "h1 { color: tomato; }" },
      { caminho: "app.js", conteudo: 'console.log("</script> dentro de string");' },
    ],
  });

  it("sandbox é só allow-scripts, nunca allow-same-origin", () => {
    expect(SANDBOX_GDZ).toBe("allow-scripts");
    expect(SANDBOX_GDZ).not.toContain("allow-same-origin");
  });

  it("injeta CSP fechada, sem rede por padrão", () => {
    const doc = montarDocumentoSandbox(criacaoComLocais);
    expect(doc).toContain('http-equiv="Content-Security-Policy"');
    expect(doc).toContain("default-src 'none'");
    expect(doc).toContain("script-src 'unsafe-inline'");
    expect(doc).toContain("style-src 'unsafe-inline'");
    expect(doc).toContain("img-src data: blob:");
    expect(doc).toContain("font-src data:");
    expect(doc).toContain("connect-src 'none'");
    expect(doc).toContain("frame-src 'none'");
    expect(doc).toContain("base-uri 'none'");
    expect(doc).toContain("form-action 'none'");
    expect(doc).not.toContain("connect-src https:");
  });

  it("com permissão explícita, connect-src vira https:", () => {
    const doc = montarDocumentoSandbox(criacaoComLocais, { permitirRede: true });
    expect(doc).toContain("connect-src https:");
    expect(doc).not.toContain("connect-src 'none'");
  });

  it("inline de CSS/JS locais e remoção de externos sem rede", () => {
    const doc = montarDocumentoSandbox(criacaoComLocais);
    expect(doc).toContain("<style>");
    expect(doc).toContain("color: tomato");
    expect(doc).toContain("console.log(");
    // o </script> dentro da string do JS não pode fechar a tag de verdade
    expect(doc).toContain("<\\/script> dentro de string");
    expect(doc).not.toContain("cdn.exemplo.com");
    expect(doc).not.toContain('src="app.js"');
    expect(doc).not.toContain("sumiu.js");
  });

  it("com rede permitida, referência externa fica", () => {
    const doc = montarDocumentoSandbox(criacaoComLocais, { permitirRede: true });
    expect(doc).toContain("https://cdn.exemplo.com/lib.js");
    // mas o local continua inline
    expect(doc).toContain("color: tomato");
  });

  it("resolve CSS/JS em subpasta a partir da entrada", () => {
    const criacao = criacaoDe({
      nome: "Em pasta",
      tipo: "ferramenta",
      entrada: "paginas/index.html",
      arquivos: [
        {
          caminho: "paginas/index.html",
          conteudo: '<html><head><link href="../css/base.css" rel="stylesheet"></head><body>x</body></html>',
        },
        { caminho: "css/base.css", conteudo: "body { margin: 0; }" },
      ],
    });
    expect(montarDocumentoSandbox(criacao)).toContain("margin: 0");
  });

  it("fragmento de bloco vira documento completo com CSP", () => {
    const criacao = criacaoDe({
      nome: "Bloco",
      tipo: "bloco",
      arquivos: [{ caminho: "bloco.html", conteudo: "<div>fragmento</div>" }],
    });
    const doc = montarDocumentoSandbox(criacao);
    expect(doc.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(doc).toContain("Content-Security-Policy");
    expect(doc).toContain("<div>fragmento</div>");
  });

  it("CSP e base da própria criação não sobrevivem", () => {
    const criacao = criacaoDe({
      nome: "Esperta",
      tipo: "ferramenta",
      arquivos: [
        {
          caminho: "index.html",
          conteudo:
            '<html><head><meta http-equiv="Content-Security-Policy" content="default-src *">' +
            '<base href="https://exemplo.com/"></head><body>x</body></html>',
        },
      ],
    });
    const doc = montarDocumentoSandbox(criacao);
    expect(doc).not.toContain("default-src *");
    expect(doc).not.toContain("<base");
    expect(doc).toContain("default-src 'none'");
  });

  it("plugin não executa: página honesta, arquivos escapados, manda exportar o zip", () => {
    const criacao = criacaoDe({
      nome: "Plugin <script>alert(1)</script>",
      tipo: "plugin",
      descricao: "faz <b>coisas</b>",
      arquivos: [
        { caminho: "package.json", conteudo: "{}" },
        { caminho: "main.js", conteudo: "console.log('não roda aqui')" },
      ],
    });
    const doc = montarDocumentoSandbox(criacao);
    expect(doc).toContain("Plugin não roda dentro do AstraSchool");
    expect(doc).toContain("Exporte o zip");
    expect(doc).toContain("package.json");
    expect(doc).toContain("main.js");
    expect(doc).not.toContain("<script>alert(1)</script>");
    expect(doc).toContain("&lt;script&gt;");
    expect(doc).not.toContain("não roda aqui");
    expect(doc).toContain("connect-src 'none'");
  });
});

describe("avisosDeSeguranca", () => {
  it("avisa rede, armazenamento, eval, externo e chave aparente", () => {
    const criacao = criacaoDe({
      nome: "Suspeita",
      tipo: "ferramenta",
      arquivos: [
        {
          caminho: "index.html",
          conteudo:
            '<html><head><script src="https://cdn.exemplo.com/x.js"></script></head>' +
            "<body><script>fetch('https://exemplo.com'); localStorage.setItem('a','b');" +
            "eval('1+1'); var k = 'sk-1234567890abcdefghij';</script></body></html>",
        },
      ],
    });
    const avisos = avisosDeSeguranca(criacao).join("\n");
    expect(avisos).toContain("rede");
    expect(avisos).toContain("localStorage");
    expect(avisos).toContain("eval");
    expect(avisos).toContain("externo");
    expect(avisos).toContain("chave de API");
    expect(avisos).toContain("index.html");
  });

  it("criação limpa não gera aviso", () => {
    expect(avisosDeSeguranca(criacaoDe(ferramentaValida))).toEqual([]);
  });
});

describe("zip e custo", () => {
  it("entradas são os arquivos + README-GDZ.md honesto com crédito", () => {
    const criacao = criacaoDe({
      nome: "Plugin de teste",
      tipo: "plugin",
      arquivos: [
        { caminho: "package.json", conteudo: "{}" },
        { caminho: "main.js", conteudo: "x" },
      ],
    });
    const entradas = entradasParaZip(criacao);
    expect(entradas.map((e) => e.caminho)).toEqual(["package.json", "main.js", "README-GDZ.md"]);
    const readme = entradas[2]!.conteudo;
    expect(readme).toContain("GDZ");
    expect(readme).toContain("NÃO roda dentro do AstraSchool");
    expect(readme).toContain("instalar fora");
    expect(readme).toContain("GiddyZero15 — Igor Lima Oliveira");
    expect(readme).toContain("sandbox isolada");
  });

  it("README-GDZ.md que já existe é preservado, com o texto do GDZ no fim", () => {
    const criacao = criacaoDe({
      nome: "Com readme",
      tipo: "ferramenta",
      arquivos: [
        { caminho: "index.html", conteudo: "<html></html>" },
        { caminho: "README-GDZ.md", conteudo: "# Meu texto" },
      ],
    });
    const entradas = entradasParaZip(criacao);
    expect(entradas).toHaveLength(2);
    expect(entradas[1]!.conteudo).toContain("# Meu texto");
    expect(entradas[1]!.conteudo).toContain("GiddyZero15");
  });

  it("nomeDoZip é slug seguro", () => {
    const base = criacaoDe(ferramentaValida);
    expect(nomeDoZip({ ...base, nome: "Conversor de Moedas!" })).toBe("conversor-de-moedas.zip");
    expect(nomeDoZip({ ...base, nome: "Ação & Reação 2" })).toBe("acao-reacao-2.zip");
    expect(nomeDoZip({ ...base, nome: "!!!" })).toBe("criacao-gdz.zip");
    expect(nomeDoZip({ ...base, nome: "../../etc/passwd" })).toBe("etc-passwd.zip");
  });

  it("estimarCustoGdz bate com o ciclo do motor: criar + até 2 consertos", () => {
    for (const tipo of ["bloco", "ferramenta", "plugin"] as const) {
      expect(estimarCustoGdz(tipo)).toEqual({ pedidosMin: 1, pedidosMax: 3 });
    }
  });
});

describe("importarArquivosGdz", () => {
  it("index.html vira ferramenta, package.json vira plugin, HTML solto vira bloco", () => {
    const ferramenta = importarArquivosGdz("Minha ferramenta", [
      { caminho: "index.html", conteudo: "<html></html>" },
      { caminho: "app.js", conteudo: "x" },
    ]);
    expect(ferramenta.ok && ferramenta.criacao.tipo).toBe("ferramenta");

    const plugin = importarArquivosGdz("Meu plugin", [
      { caminho: "package.json", conteudo: "{}" },
      { caminho: "main.js", conteudo: "x" },
    ]);
    expect(plugin.ok && plugin.criacao.tipo).toBe("plugin");
    expect(plugin.ok && plugin.criacao.entrada).toBe("package.json");

    const bloco = importarArquivosGdz("Meu bloco", [
      { caminho: "widget.html", conteudo: "<div>x</div>" },
    ]);
    expect(bloco.ok && bloco.criacao.tipo).toBe("bloco");
    expect(bloco.ok && bloco.criacao.entrada).toBe("widget.html");

    const semHtml = importarArquivosGdz("Script solto", [
      { caminho: "main.js", conteudo: "console.log(1)" },
    ]);
    expect(semHtml.ok && semHtml.criacao.tipo).toBe("plugin");
  });

  it("importação com segredo é recusada igual à validação", () => {
    const resultado = importarArquivosGdz("Perigosa", [
      { caminho: "index.html", conteudo: "<html></html>" },
      { caminho: ".env", conteudo: "CHAVE=1" },
    ]);
    expect(resultado.ok).toBe(false);
  });
});

describe("modelosIniciaisGdz", () => {
  it("devolve dois modelos válidos, com ids estáveis, sem gravar nada", () => {
    const modelos = modelosIniciaisGdz(1_700_000_000_000);
    expect(modelos).toHaveLength(2);
    expect(modelos.map((m) => m.id)).toEqual(["modelo-editor-gdz", "modelo-temporizador-gdz"]);
    for (const modelo of modelos) {
      expect(modelo.criadaEm).toBe(1_700_000_000_000);
      const validacao = validarCriacaoBruta(modelo);
      expect(validacao.ok).toBe(true);
      // modelo limpo: nenhum aviso de segurança
      expect(avisosDeSeguranca(modelo)).toEqual([]);
      // e a sandbox monta com CSP fechada
      expect(montarDocumentoSandbox(modelo)).toContain("connect-src 'none'");
    }
    expect(localStorage.getItem(CHAVE_GDZ)).toBeNull();
  });

  it("o editor tem abas, arquivos, executar JS e saída", () => {
    const editor = modelosIniciaisGdz()[0]!;
    expect(editor.nome).toBe("Editor quase VS Code");
    expect(editor.tipo).toBe("ferramenta");
    const html = editor.arquivos[0]!.conteudo;
    expect(html).toContain('id="abas"');
    expect(html).toContain('id="lista"');
    expect(html).toContain("Executar JS");
    expect(html).toContain('id="console"');
    expect(html).toContain("script.js");
    // sem prompt/alert/localStorage/eval: a sandbox bloquearia
    expect(html).not.toMatch(/\b(prompt|alert|confirm)\s*\(/);
    expect(html).not.toContain("localStorage");
    expect(html).not.toMatch(/\beval\s*\(/);
  });

  it("o bloco é um temporizador de estudo funcional", () => {
    const bloco = modelosIniciaisGdz()[1]!;
    expect(bloco.tipo).toBe("bloco");
    const html = bloco.arquivos[0]!.conteudo;
    expect(html).toContain("Temporizador de estudo");
    expect(html).toContain("25:00");
    expect(html).toContain("Iniciar");
  });
});

describe("lerCriacoes / guardarCriacoes", () => {
  it("grava e lê de volta, preservando id, tempos, versão e histórico", () => {
    const criacao = novaCriacao({
      nome: "Guardada",
      arquivos: [{ caminho: "index.html", conteudo: "<html></html>" }],
      pedidoOriginal: "faz uma guardada",
      criadaEm: 111,
      atualizadaEm: 222,
      versao: 4,
    });
    guardarCriacoes([criacao]);
    expect(localStorage.getItem(CHAVE_GDZ)).toContain("Guardada");
    const lidas = lerCriacoes();
    expect(lidas).toHaveLength(1);
    expect(lidas[0]!.id).toBe(criacao.id);
    expect(lidas[0]!.criadaEm).toBe(111);
    expect(lidas[0]!.atualizadaEm).toBe(222);
    expect(lidas[0]!.versao).toBe(4);
    expect(lidas[0]!.historico).toEqual([{ em: 111, pedido: "faz uma guardada" }]);
  });

  it("tolerante a lixo: JSON quebrado, não-array e item inválido são descartados", () => {
    expect(lerCriacoes()).toEqual([]);
    localStorage.setItem(CHAVE_GDZ, "{quebrado");
    expect(lerCriacoes()).toEqual([]);
    localStorage.setItem(CHAVE_GDZ, JSON.stringify({ nao: "array" }));
    expect(lerCriacoes()).toEqual([]);
    localStorage.setItem(
      CHAVE_GDZ,
      JSON.stringify([
        null,
        42,
        { nome: "Sem arquivos" },
        { nome: "Com segredo", arquivos: [{ caminho: ".env", conteudo: "x" }] },
        ferramentaValida,
        ferramentaValida, // id gerado difere? não: sem id, gera um novo a cada leitura
      ]),
    );
    const lidas = lerCriacoes();
    expect(lidas).toHaveLength(2);
    expect(lidas.every((c) => c.nome === "Conversor de moedas")).toBe(true);
  });

  it("id duplicado no guardado fica só com o primeiro", () => {
    const uma = { ...ferramentaValida, id: "mesmo-id" };
    localStorage.setItem(CHAVE_GDZ, JSON.stringify([uma, uma]));
    expect(lerCriacoes()).toHaveLength(1);
  });
});

describe("correções da revisão do GDZ", () => {
  it("plugin com index.html também não executa na prévia", () => {
    const criacao = criacaoDe({
      nome: "Plugin com página",
      tipo: "plugin",
      entrada: "index.html",
      arquivos: [
        { caminho: "index.html", conteudo: "<html><body><script>document.body.textContent='rodou'</script></body></html>" },
        { caminho: "package.json", conteudo: "{}" },
      ],
    });
    const doc = montarDocumentoSandbox(criacao);
    expect(doc).toContain("Plugin não roda dentro do AstraSchool");
    expect(doc).not.toContain("rodou");
  });

  it("âncora para fora perde o destino; âncora interna fica; srcset externo sai", () => {
    const criacao = criacaoDe({
      nome: "Links",
      tipo: "ferramenta",
      arquivos: [
        {
          caminho: "index.html",
          conteudo:
            '<html><body><a href="https://exemplo.com/x" target="_blank">fora</a>' +
            '<a href="/api/lia">app</a><a href="#secao">dentro</a>' +
            '<img src="data:image/png;base64,AA" srcset="https://exemplo.com/a.png 1x">' +
            '<form action="https://exemplo.com/envia"><button>vai</button></form></body></html>',
        },
      ],
    });
    const doc = montarDocumentoSandbox(criacao);
    expect(doc).not.toContain("exemplo.com");
    expect(doc).not.toContain("/api/lia");
    expect(doc).toContain('href="#secao"');
    expect(doc).toContain("fora");
  });

  it("script local inline preserva type=module", () => {
    const criacao = criacaoDe({
      nome: "Módulo",
      tipo: "ferramenta",
      arquivos: [
        { caminho: "index.html", conteudo: '<html><body><script type="module" src="app.js"></script></body></html>' },
        { caminho: "app.js", conteudo: "export const x = 1;" },
      ],
    });
    expect(montarDocumentoSandbox(criacao)).toContain('<script type="module">');
  });

  it("HTML cru de modelo fraco vira ferramenta; para plugin, não", () => {
    const pagina = "<!DOCTYPE html><html><head><title>Relógio</title></head><body>12:00</body></html>";
    const ok = extrairCriacaoDoTexto(pagina, { tipo: "ferramenta", pedidoOriginal: "um relógio" });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.criacao.nome).toBe("Relógio");
      expect(ok.criacao.entrada).toBe("index.html");
    }
    expect(extrairCriacaoDoTexto(pagina, { tipo: "plugin" }).ok).toBe(false);
  });

  it("edição sem entrada indicada e arquivos reorganizados infere a entrada", () => {
    const resultado = validarCriacaoBruta(
      { nome: "Nova forma", arquivos: [{ caminho: "pagina.html", conteudo: "<html></html>" }] },
      { tipo: "ferramenta", entrada: "index.html", id: "fixo" },
    );
    expect(resultado.ok).toBe(true);
    if (resultado.ok) expect(resultado.criacao.entrada).toBe("pagina.html");
  });

  it("id vazio do modelo vira id gerado; histórico tem teto", () => {
    const criacao = criacaoDe({
      ...ferramentaValida,
      id: "   ",
      historico: Array.from({ length: 80 }, (_, i) => ({ em: i, pedido: `p${i}` })),
    });
    expect(criacao.id).not.toBe("");
    expect(criacao.historico).toHaveLength(50);
  });

  it("ida e volta do zip: plugin continua plugin, sem empilhar README-GDZ", () => {
    const original = criacaoDe({
      nome: "Meu plugin de palavras",
      tipo: "plugin",
      entrada: "extension.js",
      arquivos: [
        { caminho: "package.json", conteudo: "{}" },
        { caminho: "extension.js", conteudo: "module.exports = {}" },
        { caminho: "index.html", conteudo: "<html></html>" },
      ],
    });
    const volta = importarArquivosGdz("meu-plugin-de-palavras", entradasParaZip(original));
    expect(volta.ok).toBe(true);
    if (volta.ok) {
      expect(volta.criacao.nome).toBe("Meu plugin de palavras");
      expect(volta.criacao.tipo).toBe("plugin");
      expect(volta.criacao.entrada).toBe("extension.js");
      expect(volta.criacao.arquivos.map((a) => a.caminho)).not.toContain("README-GDZ.md");
    }
  });

  it("zip embrulhado numa pasta só é desembrulhado", () => {
    const resultado = importarArquivosGdz("embrulhado", [
      { caminho: "projeto/index.html", conteudo: "<html></html>" },
      { caminho: "projeto/app.js", conteudo: "x" },
    ]);
    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(resultado.criacao.tipo).toBe("ferramenta");
      expect(resultado.criacao.entrada).toBe("index.html");
    }
  });

  it("JSON guardado corrompido é preservado à parte, não destruído", () => {
    localStorage.setItem(CHAVE_GDZ, "{quebrado de verdade");
    expect(lerCriacoes()).toEqual([]);
    expect(localStorage.getItem("astraschool.gdz.corrompido")).toBe("{quebrado de verdade");
  });

  it("editor modelo não promete download que a sandbox bloqueia", () => {
    const editor = modelosIniciaisGdz()[0]!;
    expect(editor.arquivos[0]!.conteudo).not.toContain("btn-baixar");
    expect(editor.arquivos[0]!.conteudo).toContain("recarregar a prévia apaga");
  });
});

describe("novaCriacao", () => {
  it("infere tipo e entrada, gera id e semeia histórico do pedido", () => {
    const criacao = novaCriacao({
      nome: "Nova",
      arquivos: [{ caminho: "package.json", conteudo: "{}" }],
      pedidoOriginal: "um plugin",
    });
    expect(criacao.tipo).toBe("plugin");
    expect(criacao.entrada).toBe("package.json");
    expect(criacao.id).not.toBe("");
    expect(criacao.versao).toBe(1);
    expect(criacao.historico).toHaveLength(1);
  });
});
