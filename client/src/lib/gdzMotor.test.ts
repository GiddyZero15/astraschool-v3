import { describe, expect, it, vi } from "vitest";
import { construirMensagensGdz, gerarComGdz, type EtapaGdz } from "./gdzMotor";
import { avisosDeSeguranca, type CriacaoGdz } from "./gdz";

/**
 * O motor do GDZ testado sem rede e sem chave: `chamar` é injetado e finge
 * ser o motor, para o ciclo criar → validar → corrigir ser conferido de
 * verdade — inclusive quantos pedidos cada caminho gasta.
 */

const HTML_OK = [
  "<!DOCTYPE html>",
  '<html lang="pt-BR">',
  "<head>",
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  "<title>Calculadora de gorjeta</title>",
  "<style>body{font-family:sans-serif;color:#111;background:#fff}button{min-height:44px;min-width:44px}</style>",
  "</head>",
  "<body>",
  "<h1>Calculadora de gorjeta</h1>",
  '<label for="valor">Valor da conta (R$)</label>',
  '<input id="valor" type="number" min="0" step="0.01">',
  '<button id="calcular" type="button">Calcular 10%</button>',
  '<p id="resultado" aria-live="polite"></p>',
  "<script>",
  "document.getElementById('calcular').addEventListener('click', function () {",
  "  var valor = Number(document.getElementById('valor').value);",
  "  var saida = document.getElementById('resultado');",
  "  if (!isFinite(valor) || valor <= 0) { saida.textContent = 'Informe um valor maior que zero.'; return; }",
  "  saida.textContent = 'Gorjeta de 10%: R$ ' + (valor * 0.1).toFixed(2).replace('.', ',');",
  "});",
  "</script>",
  "</body>",
  "</html>",
].join("\n");

function respostaValida(sobre: Record<string, unknown> = {}): string {
  return JSON.stringify({
    nome: "Calculadora de gorjeta",
    descricao: "Calcula a gorjeta de 10% a partir do valor da conta.",
    tipo: "ferramenta",
    entrada: "index.html",
    arquivos: [{ caminho: "index.html", conteudo: HTML_OK }],
    ...sobre,
  });
}

function criacaoAtual(): CriacaoGdz {
  return {
    id: "gdz-teste-1",
    nome: "Calculadora de gorjeta",
    descricao: "Calcula a gorjeta de 10% a partir do valor da conta.",
    tipo: "ferramenta",
    pedidoOriginal: "uma calculadora de gorjeta de 10%",
    arquivos: [{ caminho: "index.html", conteudo: HTML_OK }],
    entrada: "index.html",
    criadaEm: 1_700_000_000_000,
    atualizadaEm: 1_700_000_100_000,
    versao: 2,
    historico: [
      { em: 1_700_000_000_000, pedido: "uma calculadora de gorjeta de 10%" },
      { em: 1_700_000_100_000, pedido: "deixa o botão maior" },
    ],
  };
}

describe("gerarComGdz", () => {
  it("sucesso de primeira: 1 pedido, criação validada e etapas na ordem", async () => {
    const chamar = vi.fn(async () => ({ text: respostaValida(), model: "motor-teste:free" }));
    const etapas: EtapaGdz[] = [];

    const resultado = await gerarComGdz({
      pedido: "uma calculadora de gorjeta de 10%",
      tipo: "ferramenta",
      onEtapa: (etapa) => etapas.push(etapa),
      chamar,
    });

    expect(chamar).toHaveBeenCalledTimes(1);
    expect(resultado.pedidosUsados).toBe(1);
    expect(resultado.modelo).toBe("motor-teste:free");
    expect(resultado.criacao.nome).toBe("Calculadora de gorjeta");
    expect(resultado.criacao.tipo).toBe("ferramenta");
    expect(resultado.criacao.entrada).toBe("index.html");
    expect(resultado.criacao.pedidoOriginal).toBe("uma calculadora de gorjeta de 10%");
    expect(resultado.avisos).toEqual(avisosDeSeguranca(resultado.criacao));
    expect(etapas).toEqual(["gerando", "validando", "pronto"]);
  });

  it("conserta depois de JSON inválido, levando os erros de volta ao motor", async () => {
    const respostas = ["Claro! Aqui está sua calculadora: ...", respostaValida()];
    const chamar = vi.fn(async () => ({
      text: respostas.shift() ?? "",
      model: "motor-teste:free",
    }));
    const etapas: EtapaGdz[] = [];

    const resultado = await gerarComGdz({
      pedido: "uma calculadora de gorjeta de 10%",
      tipo: "ferramenta",
      onEtapa: (etapa) => etapas.push(etapa),
      chamar,
    });

    expect(chamar).toHaveBeenCalledTimes(2);
    expect(resultado.pedidosUsados).toBe(2);
    expect(resultado.criacao.nome).toBe("Calculadora de gorjeta");
    expect(etapas).toContain("corrigindo");

    // A segunda chamada carrega a mensagem de conserto com a resposta que
    // falhou, para o motor corrigir em vez de chutar de novo.
    const mensagensDoConserto = chamar.mock.calls[1][0];
    const ultima = mensagensDoConserto[mensagensDoConserto.length - 1];
    expect(ultima.role).toBe("user");
    expect(ultima.content).toContain("não passou na validação");
    expect(ultima.content).toContain("Aqui está sua calculadora");
  });

  it("falha após 3 tentativas dizendo quantos pedidos gastou e que nada foi guardado", async () => {
    const chamar = vi.fn(async () => ({ text: "não é JSON", model: "motor-teste:free" }));

    await expect(
      gerarComGdz({ pedido: "uma calculadora", tipo: "ferramenta", chamar }),
    ).rejects.toThrow(/3 rodadas/);
    await expect(
      gerarComGdz({ pedido: "uma calculadora", tipo: "ferramenta", chamar }),
    ).rejects.toThrow(/nada foi guardado/);
    // Duas gerações completas, três chamadas cada: nenhuma a mais, nenhuma a menos.
    expect(chamar).toHaveBeenCalledTimes(6);
  });

  it("edição preserva id e pedido original, sobe a versão e entra no histórico", async () => {
    const atual = criacaoAtual();
    const chamar = vi.fn(async () => ({
      text: respostaValida({ descricao: "Calcula gorjeta de 10% ou 15%." }),
      model: "motor-teste:free",
    }));

    const resultado = await gerarComGdz({
      pedido: "adiciona a opção de 15%",
      tipo: "ferramenta",
      atual,
      chamar,
    });

    expect(resultado.pedidosUsados).toBe(1);
    expect(resultado.criacao.id).toBe(atual.id);
    expect(resultado.criacao.criadaEm).toBe(atual.criadaEm);
    expect(resultado.criacao.versao).toBe(atual.versao + 1);
    expect(resultado.criacao.pedidoOriginal).toBe(atual.pedidoOriginal);
    expect(resultado.criacao.historico).toHaveLength(atual.historico.length + 1);
    expect(resultado.criacao.historico[resultado.criacao.historico.length - 1].pedido).toBe(
      "adiciona a opção de 15%",
    );

    // O motor enxerga os arquivos atuais e o novo pedido antes de mexer.
    const mensagens = chamar.mock.calls[0][0];
    const doUsuario = mensagens[mensagens.length - 1].content;
    expect(doUsuario).toContain("adiciona a opção de 15%");
    expect(doUsuario).toContain("Calculadora de gorjeta");
    expect(mensagens[0].content).toContain("Preserve o que já funciona");
  });

  it("pedido vazio erra sem chamar o motor e sem gastar pedido", async () => {
    const chamar = vi.fn(async () => ({ text: respostaValida(), model: "motor-teste:free" }));

    await expect(gerarComGdz({ pedido: "   ", tipo: "ferramenta", chamar })).rejects.toThrow(
      /vazio/,
    );
    expect(chamar).not.toHaveBeenCalled();
  });
});

describe("construirMensagensGdz", () => {
  it("ferramenta: só JSON, index.html autocontido, sem rede/CDN/localStorage/chave", () => {
    const mensagens = construirMensagensGdz({
      pedido: "um cronômetro",
      tipo: "ferramenta",
    });
    const system = mensagens[0].content;

    expect(mensagens[0].role).toBe("system");
    expect(system).toContain("SOMENTE com um objeto JSON");
    expect(system).toContain('"arquivos"');
    expect(system).toContain("index.html");
    expect(system).toMatch(/Sem rede/);
    expect(system).toContain("CDN");
    expect(system).toContain("localStorage");
    expect(system).toMatch(/sem chave|Sem chave|nenhum segredo/i);
    expect(system).toContain("contraste AA");
    expect(system).toContain("44px");
    expect(mensagens[1].content).toContain("um cronômetro");
  });

  it("ferramenta com rede permitida troca a proibição por regra de falha tratada", () => {
    const system = construirMensagensGdz({
      pedido: "um painel de cotação",
      tipo: "ferramenta",
      permitirRede: true,
    })[0].content;

    expect(system).toContain("Rede permitida neste pedido");
    expect(system).not.toMatch(/Sem rede:/);
    // Rede liberada não libera segredo nem armazenamento da sandbox.
    expect(system).toContain("localStorage");
    expect(system).toMatch(/Nunca embuta chave/);
  });

  it("plugin: projeto completo exportável, com README e sem fingir que instala", () => {
    const system = construirMensagensGdz({
      pedido: "uma extensão do VS Code que conta palavras",
      tipo: "plugin",
    })[0].content;

    expect(system).toMatch(/projeto completo e exportável/);
    expect(system).toContain("README.md");
    expect(system).toContain("package.json");
    expect(system).toContain("VS Code");
    expect(system).toMatch(/NÃO instala nada/);
    expect(system).toMatch(/instalação é manual/);
    expect(system).toContain("SOMENTE com um objeto JSON");
  });

  it("bloco: peça focada em index.html autocontido, também sem rede", () => {
    const system = construirMensagensGdz({
      pedido: "um bloco de respiração guiada",
      tipo: "bloco",
    })[0].content;

    expect(system).toContain("BLOCO");
    expect(system).toContain("index.html");
    expect(system).toMatch(/Sem rede/);
  });
});
