import React, { useEffect, useMemo, useRef, useState } from "react";
import { Eraser, LoaderCircle, Redo2, RotateCcw, Sparkles, Table2, Undo2 } from "lucide-react";
import { completeWithLia, getLiaSettings, modeloParaJson } from "../lib/liaRuntime";
import { startJob } from "../lib/backgroundJobs";
import { useJob } from "../lib/useJob";
import { extractJson } from "../lib/courseBuilder";
import {
  COLUNAS,
  LINHAS,
  carregarPlanilha,
  exibir,
  nomeDaCelula,
  PLANILHA_KEY,
  planilhaInicial,
  aplicarCelulas,
  barrasDaSelecao,
  bloco,
  daParaDesenhar,
  blocoParaTexto,
  colarTexto,
  corrigirCiclos,
  colunaInteira,
  desfazer,
  gradeInteira,
  historicoVazio,
  podeDesfazer,
  podeRefazer,
  refazer,
  registrar,
  type Historico,
  limparCelulas,
  limparLeitura,
  linhaInteira,
  ocupadas,
  planilhaEmTexto,
  salvarPlanilha,
  valorDaCelula,
  type FontePrecos,
  type Planilha as Folha,
} from "../lib/planilha";
import { BarChart } from "./BarChart";
import "./planilha.css";

/**
 * Quantas vezes insistir com a LIA antes de desistir.
 *
 * Modelo gratuito falha por congestionamento, nao por o pedido estar errado: a
 * mesma pergunta que estourou o tempo costuma sair na tentativa seguinte. E o
 * mesmo numero que as aulas usam — la isso ja evitou que cada tropeco virasse
 * trabalho manual do aluno.
 */
const TENTATIVAS = 3;

async function insistindo<T>(tarefa: (tentativa: number) => Promise<T>): Promise<T> {
  let ultimoErro: unknown;
  for (let n = 1; n <= TENTATIVAS; n++) {
    try {
      return await tarefa(n);
    } catch (erro) {
      ultimoErro = erro;
      // Espera crescente: se o motor esta cheio, voltar na hora nao ajuda.
      if (n < TENTATIVAS) await new Promise((r) => setTimeout(r, 2500 * n));
    }
  }
  throw ultimoErro;
}

/**
 * A planilha das finanças.
 *
 * Grade editável de verdade: célula aceita texto, número ou fórmula, e a
 * fórmula recalcula sozinha. `PRECO("PETR4")` puxa a cotação viva do painel de
 * mercado — é o que separa esta planilha de uma tabela desenhada.
 *
 * O motor mora em `lib/planilha.ts`; aqui só a tela.
 */
export function Planilha({
  precos,
  posicoes,
  semente,
  titulo = "PLANILHA · CARTEIRA",
  contexto = "carteira de investimentos",
  chave = PLANILHA_KEY,
}: {
  /** Cotações do mercado, em reais, por código. */
  precos: FontePrecos;
  /** A carteira, usada só na primeira abertura para semear a grade. */
  posicoes: Array<{ symbol: string; quantity: number; avgPriceCents: number }>;
  /** Semente alternativa: as financas usam outra, nao a carteira. */
  semente?: () => Folha;
  titulo?: string;
  /** Do que trata a planilha — vai no pedido a LIA. */
  contexto?: string;
  /** Onde guardar: as duas planilhas do app nao podem dividir a mesma chave. */
  chave?: string;
}) {
  const montar = semente ?? (() => planilhaInicial(posicoes));
  const [folha, setFolha] = useState<Folha>(() => {
    const guardada = carregarPlanilha(chave);
    return Object.keys(guardada).length ? guardada : montar();
  });
  const [historico, setHistorico] = useState<Historico>(historicoVazio);
  const [pedido, setPedido] = useState("");
  const [recado, setRecado] = useState<string | null>(null);
  // O pedido à LIA roda como trabalho em segundo plano (backgroundJobs),
  // fora desta tela, com uma chave por planilha (carteira e finanças não se
  // misturam): sair da página não interrompe, e voltar reencontra o
  // andamento, as células já aplicadas ou o erro.
  const trabalho = useJob(`planilha:${chave}`);
  const pensando = trabalho?.status === "rodando";
  // O recado da LIA vem do trabalho e sobrevive à troca de página; o local é
  // das outras ações desta tela (copiar, colar, desfazer) e tem preferência
  // quando acontece depois — o efeito abaixo limpa o local quando o pedido
  // termina, para o resultado não ficar escondido atrás de um recado antigo.
  const recadoMostrado =
    recado ??
    (trabalho?.status === "erro"
      ? (trabalho.error ?? null)
      : trabalho?.status === "pronto" || trabalho?.status === "rodando"
        ? trabalho.text || null
        : null);

  useEffect(() => {
    if (trabalho?.status !== "pronto" && trabalho?.status !== "erro") return;
    setRecado(null);
    if (trabalho.status !== "pronto") return;
    // As células já foram aplicadas e guardadas dentro do trabalho; aqui a
    // tela relê a grade — tenha o pedido terminado nesta tela ou com o aluno
    // em outra página. O estado anterior entra no histórico para o desfazer
    // continuar cobrindo o que a LIA escreveu.
    const guardada = carregarPlanilha(chave);
    setFolha((atual) => {
      if (JSON.stringify(atual) === JSON.stringify(guardada)) return atual;
      setHistorico((h) => registrar(h, atual));
      return guardada;
    });
  }, [trabalho?.status, trabalho?.finishedAt, chave]);
  const [selecionada, setSelecionada] = useState("A1");
  const [editando, setEditando] = useState<string | null>(null);
  const [rascunho, setRascunho] = useState("");
  const campo = useRef<HTMLInputElement | null>(null);

  useEffect(() => { salvarPlanilha(folha, chave); }, [folha, chave]);
  useEffect(() => { if (editando) campo.current?.focus(); }, [editando]);


  /**
   * Todos os valores de uma vez.
   *
   * Recalcular célula a célula durante o desenho refazia a mesma conta muitas
   * vezes numa grade com fórmulas encadeadas.
   */
  const valores = useMemo(() => {
    const saida: Record<string, ReturnType<typeof valorDaCelula>> = {};
    for (let l = 0; l < LINHAS; l++) {
      for (let c = 0; c < COLUNAS; c++) {
        const nome = nomeDaCelula(c, l);
        saida[nome] = valorDaCelula(nome, folha, precos);
      }
    }
    return saida;
  }, [folha, precos]);

  /**
   * O único caminho para mudar a planilha.
   *
   * Toda alteração passa por aqui — digitar, apagar bloco, recomeçar, e o que
   * a LIA escreve. Se cada lugar chamasse `setFolha` direto, o desfazer
   * cobriria só metade das ações, e o aluno descobriria isso justamente na
   * hora em que precisasse voltar atrás.
   */
  function mudar(transformar: (atual: Folha) => Folha) {
    setFolha((atual) => {
      const nova = transformar(atual);
      // Mudança que não muda nada não entra no histórico: senão Ctrl+Z
      // gastaria passos sem sair do lugar.
      if (nova === atual) return atual;
      setHistorico((h) => registrar(h, atual));
      return nova;
    });
  }

  function voltarAtras() {
    setFolha((atual) => {
      const r = desfazer(historico, atual);
      setHistorico(r.historico);
      return r.planilha;
    });
    setRecado(null);
  }

  function refazerMudanca() {
    setFolha((atual) => {
      const r = refazer(historico, atual);
      setHistorico(r.historico);
      return r.planilha;
    });
  }

  /**
   * Seleção de bloco.
   *
   * `ancora` é onde o arrasto começou e `selecionada` é onde ele está agora —
   * o retângulo entre as duas é o que fica marcado. Guardar só a célula atual
   * não bastaria: sem a âncora não há como saber de onde o bloco parte, e o
   * aluno teria que apagar célula por célula.
   */
  const [ancora, setAncora] = useState("A1");
  const [arrastando, setArrastando] = useState(false);
// Soltar o botao fora da grade tambem termina o arrasto; sem isto a selecao
  // continuava perseguindo o mouse depois de sair da tabela.
  useEffect(() => {
    if (!arrastando) return;
    const soltar = () => setArrastando(false);
    window.addEventListener("mouseup", soltar);
    return () => window.removeEventListener("mouseup", soltar);
  }, [arrastando]);

  const selecao = useMemo(() => bloco(ancora, selecionada), [ancora, selecionada]);
  const noBloco = useMemo(() => new Set(selecao), [selecao]);

  /**
   * Copiar e colar pela area de transferencia do sistema.
   *
   * Usa tabulacao, que e o formato do Excel e do Google Sheets: o bloco
   * copiado aqui cola la, e o de la cola aqui. Ficar preso a uma area interna
   * so do aplicativo isolaria a planilha do resto do computador do aluno.
   */
  async function copiarSelecao(recortar = false) {
    const texto = blocoParaTexto(folha, selecao);
    if (!texto) return;
    try {
      await navigator.clipboard.writeText(texto);
      if (recortar) mudar((atual) => limparCelulas(atual, selecao));
      setRecado(recortar ? selecao.length + " células recortadas." : selecao.length + " células copiadas.");
    } catch {
      // Navegador pode recusar sem gesto reconhecido; o aluno ve o motivo.
      setRecado("O navegador não deixou copiar agora. Tente com Ctrl+C.");
    }
  }

  async function colarNaSelecao() {
    try {
      const texto = await navigator.clipboard.readText();
      if (!texto) return;
      mudar((atual) => colarTexto(atual, selecionada, texto));
      setRecado(null);
    } catch {
      setRecado("O navegador não deixou colar agora. Tente com Ctrl+V.");
    }
  }

  /** Move o cursor levando (ou não) o bloco junto. */
  function irPara(nome: string, estendendo = false) {
    setSelecionada(nome);
    if (!estendendo) setAncora(nome);
  }

  /** Apaga tudo que está selecionado. */
  function apagarSelecao() {
    const quantas = ocupadas(folha, selecao);
    if (quantas === 0) return;
    // Só pergunta quando o estrago é grande: confirmar para apagar uma célula
    // transformaria a tecla Delete num aborrecimento.
    if (quantas > 8 && !confirm(`Apagar ${quantas} células preenchidas?`)) return;
    mudar((atual) => limparCelulas(atual, selecao));
    setRecado(null);
  }

  /** Clique no número da linha: marca a linha inteira. */
  function selecionarLinha(linha: number) {
    const celulas = linhaInteira(linha);
    if (!celulas.length) return;
    setAncora(celulas[0]!);
    setSelecionada(celulas[celulas.length - 1]!);
    setEditando(null);
  }

  /** Clique na letra da coluna: marca a coluna inteira. */
  function selecionarColuna(coluna: number) {
    const celulas = colunaInteira(coluna);
    if (!celulas.length) return;
    setAncora(celulas[0]!);
    setSelecionada(celulas[celulas.length - 1]!);
    setEditando(null);
  }

  function abrirEdicao(nome: string) {
    setSelecionada(nome);
    setEditando(nome);
    setRascunho(folha[nome]?.bruto ?? "");
  }

  function confirmar(nome: string, texto: string, proxima?: string) {
    mudar((atual) => {
      const nova = { ...atual };
      // Célula esvaziada sai do armazenamento em vez de virar entrada vazia.
      if ((atual[nome]?.bruto ?? "") === texto) return atual;
      if (texto.trim() === "") delete nova[nome];
      else nova[nome] = { bruto: texto };
      return nova;
    });
    setEditando(null);
    if (proxima) setSelecionada(proxima);
  }

  function aoTeclar(evento: React.KeyboardEvent<HTMLInputElement>, nome: string, coluna: number, linha: number) {
    if (evento.key === "Enter") {
      evento.preventDefault();
      confirmar(nome, rascunho, linha + 1 < LINHAS ? nomeDaCelula(coluna, linha + 1) : undefined);
    } else if (evento.key === "Tab") {
      evento.preventDefault();
      confirmar(nome, rascunho, coluna + 1 < COLUNAS ? nomeDaCelula(coluna + 1, linha) : undefined);
    } else if (evento.key === "Escape") {
      evento.preventDefault();
      setEditando(null);
    }
  }

  /** Navegar pela grade com as setas, como em qualquer planilha. */
  function navegar(evento: React.KeyboardEvent<HTMLTableSectionElement>) {
    if (editando) return;
    const pos = { A: 0 } as Record<string, number>;
    void pos;
    const casa = /^([A-H])(\d+)$/.exec(selecionada);
    if (!casa) return;
    let coluna = casa[1]!.charCodeAt(0) - 65;
    let linha = Number(casa[2]) - 1;
    const antes = selecionada;

    if (evento.key === "ArrowRight") coluna = Math.min(COLUNAS - 1, coluna + 1);
    else if (evento.key === "ArrowLeft") coluna = Math.max(0, coluna - 1);
    else if (evento.key === "ArrowDown") linha = Math.min(LINHAS - 1, linha + 1);
    else if (evento.key === "ArrowUp") linha = Math.max(0, linha - 1);
    else if (evento.key === "Enter" || evento.key === "F2") { evento.preventDefault(); abrirEdicao(selecionada); return; }
    else if (evento.key === "Delete" || evento.key === "Backspace") { evento.preventDefault(); apagarSelecao(); return; }
    else if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === "c") {
      evento.preventDefault();
      void copiarSelecao();
      return;
    }
    else if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === "x") {
      evento.preventDefault();
      void copiarSelecao(true);
      return;
    }
    else if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === "v") {
      evento.preventDefault();
      void colarNaSelecao();
      return;
    }
    else if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === "z") {
      evento.preventDefault();
      if (evento.shiftKey) refazerMudanca();
      else voltarAtras();
      return;
    }
    else if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === "y") {
      evento.preventDefault();
      refazerMudanca();
      return;
    }
    else if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === "a") {
      // Ctrl+A dentro da grade marca a grade, nao a pagina inteira.
      evento.preventDefault();
      const tudo = gradeInteira();
      setAncora(tudo[0]!);
      setSelecionada(tudo[tudo.length - 1]!);
      return;
    }
    else return;

    evento.preventDefault();
    const destino = nomeDaCelula(coluna, linha);
    // Shift junto estende o bloco em vez de recomecar a selecao.
    if (destino !== antes) irPara(destino, evento.shiftKey);
  }

  /**
   * A LIA trabalhando DENTRO da planilha.
   *
   * Ela recebe a grade inteira — fórmula e valor lado a lado — e devolve duas
   * coisas: uma leitura em texto e as células que quer escrever. Aplicar as
   * células é o que separa "a IA comenta" de "a IA trabalha": o aluno pede
   * "some por categoria" e a coluna aparece montada.
   */
  function pedirALia() {
    const texto = pedido.trim();
    if (!texto || pensando) return;
    setRecado(null);
    // Fotografia do pedido: a grade e os preços de agora vão no pedido, mas
    // as células só são aplicadas no fim, sobre a grade guardada naquele
    // momento — editar a planilha enquanto a LIA pensa (ou sair da página)
    // não pode fazer o resultado cair numa grade velha nem se perder.
    const folhaDoPedido = folha;
    const precosDoPedido = precos;
    void startJob(`planilha:${chave}`, "A LIA está trabalhando na planilha", async (onDelta) => {
    try {
      const dados = await insistindo(async (tentativa) => {
        if (tentativa > 1) onDelta("Nao deu na primeira. Tentando de novo (" + tentativa + " de " + TENTATIVAS + ")...");
        const resposta = await completeWithLia({
        // A planilha depende de JSON estruturado. Se o motor escolhido nao
        // sabe obedecer schema, o pedido rodava ate estourar 90s — foi o que
        // aconteceu com o gpt-oss-20b na maquina do usuario.
        model: modeloParaJson(getLiaSettings()),
        task: "reasoning",
        temperature: 0.2,
        // O aluno costuma descrever a vida inteira num pedido so ("devendo 689
        // do cartao, recebo 1621, gasto 290..."), e a resposta vem com dezenas
        // de celulas. Com 2500 a resposta era cortada ou estourava o tempo.
        maxTokens: 4000,
        responseFormat: {
          type: "json_schema",
          json_schema: {
            name: "planilha",
            strict: true,
            schema: {
              type: "object",
              additionalProperties: false,
              required: ["leitura", "celulas"],
              properties: {
                leitura: { type: "string" },
                celulas: {
                  type: "array",
                  items: {
                    type: "object",
                    additionalProperties: false,
                    required: ["endereco", "conteudo"],
                    properties: { endereco: { type: "string" }, conteudo: { type: "string" } },
                  },
                },
              },
            },
          },
        },
        messages: [
          {
            role: "system",
            content: [
              "Você é a LIA e trabalha dentro de uma planilha do aluno.",
              "A grade tem colunas A a H e linhas 1 a 20.",
              'Fórmulas começam com = e aceitam: + - * / ( ), referência de célula (B2), intervalo (B2:B9)',
              'e as funções SOMA, MEDIA, MIN, MAX, CONT, ARRED, ABS, SOMASE, CONTSE e PRECO("CODIGO").',
              'SOMASE(onde_testar; criterio; onde_somar) — ex.: SOMASE(C:C;"entrada";E:E).',
              "Intervalo de coluna inteira (C:C) e aceito. Separador pode ser ; ou vírgula.",
              "NAO use nenhuma outra funcao: o que nao esta nesta lista vira #ERRO na tela.",
              "Escreva a leitura em TEXTO PURO, sem HTML: <br> aparece literal para o aluno.",
              'Em "celulas", escreva SÓ o que precisa mudar, e não sobrescreva dado do aluno sem motivo:',
              "prefira colunas e linhas vazias.",
              'Em "leitura", explique em português do Brasil o que você fez e o que o número diz.',
              "ATENCAO ao prazo: gasto que se repete todo mes multiplica por 12 no ano;",
              "parcela em N vezes multiplica por N, nao por 12; e divida ja existente entra",
              "UMA vez, sem multiplicar. Errar isso inventa dinheiro que o aluno nao deve.",
              "Se o prazo nao estiver claro no pedido, escreva o que voce assumiu na leitura.",
              "NUNCA inclua a propria celula no intervalo da formula dela: =SOMA(F2:F7) escrita",
              "em F5 e referencia circular e a planilha mostra #CICLO no lugar do numero.",
              "Ao acrescentar linhas abaixo de um total, REESCREVA o total para o fim da lista",
              "e apague o antigo, em vez de deixar uma soma no meio dos dados.",
            ].join(" "),
          },
          {
            role: "user",
            content:
              "Planilha sobre " + contexto + ".\n\nGrade atual:\n" +
              planilhaEmTexto(folhaDoPedido, precosDoPedido) +
              "\n\nPedido do aluno: " + texto,
          },
        ],
        });

        /*
         * O parse acontece DENTRO da tentativa, de proposito.
         *
         * A falha e intermitente: a mesma pergunta volta bem formada numa vez e
         * cortada na outra. Com o parse do lado de fora, uma resposta torta
         * derrubava o pedido inteiro sem nem tentar de novo.
         *
         * `extractJson` tira cerca de markdown, conserta a chave de abertura
         * dobrada e fecha resposta truncada — o mesmo caminho que as aulas e o
         * Atlas ja usavam, e que aqui faltava.
         */
        const lido = extractJson(resposta.text) as {
          leitura?: string;
          celulas?: Array<{ endereco: string; conteudo: string }>;
        };
        // Sem celula nenhuma nao ha trabalho feito; melhor insistir.
        if (!Array.isArray(lido?.celulas) || lido.celulas.length === 0) {
          throw new Error("A LIA nao devolveu celulas.");
        }
        return lido;
      });
      const mudancas: Record<string, string> = {};
      for (const c of dados.celulas ?? []) if (c?.endereco) mudancas[c.endereco] = String(c.conteudo ?? "");
      const quantas = Object.keys(mudancas).length;
      let consertos = "";
      if (quantas) {
        const guardada = carregarPlanilha(chave);
        const base = Object.keys(guardada).length ? guardada : folhaDoPedido;
        // A LIA erra referencia circular mesmo avisada — medido em 1 de 3
        // rodadas do mesmo pedido. O conserto acontece aqui, antes de a
        // planilha do aluno ficar com "#CICLO" no lugar do numero.
        const r = corrigirCiclos(aplicarCelulas(base, mudancas), precosDoPedido);
        if (r.corrigidas.length) consertos = " (ajustei " + r.corrigidas.length + " soma que se referenciava)";
        if (r.descartadas.length) consertos += " (descartei " + r.descartadas.length + " formula circular)";
        // Guardar aqui dentro, fora da tela: se o aluno já saiu da página,
        // as células estão aplicadas quando ele voltar.
        salvarPlanilha(r.planilha, chave);
      }
      return (limparLeitura(dados.leitura ?? "") || quantas + " células atualizadas.") + consertos;
    } catch (erro) {
      // A planilha do aluno fica INTACTA em qualquer falha — nada e escrito
      // pela metade. A mensagem diz o que fazer, nao o nome tecnico do erro.
      const bruto = erro instanceof Error ? erro.message : "";
      const formato = /JSON|property name|Unexpected|formato/i.test(bruto);
      // A mensagem já vai pronta no erro do trabalho: quem voltar para a
      // página depois lê exatamente o que teria lido se tivesse ficado.
      throw new Error(
        formato
          ? "A LIA respondeu fora do formato e nao deu para aplicar. Sua planilha nao foi alterada — tente pedir de novo, de preferencia com um pedido mais curto."
          : "Nao consegui agora. Sua planilha nao foi alterada. " + (bruto || "Tente de novo em instantes."),
      );
    }
    })
      .then(() => setPedido(""))
      .catch(() => undefined);
  }

  const preenchidasNaSelecao = useMemo(() => ocupadas(folha, selecao), [folha, selecao]);

  /*
   * O grafico do que esta marcado.
   *
   * Aparece sozinho quando a selecao vira uma serie legivel — e some quando
   * nao vira. Um grafico que fica sempre na tela, mostrando uma barra so ou
   * vinte, ocupa espaco sem dizer nada.
   */
  const barras = useMemo(() => barrasDaSelecao(folha, selecao, precos), [folha, selecao, precos]);
  const mostrarGrafico = daParaDesenhar(barras);
  const conteudoSelecionado = folha[selecionada]?.bruto ?? "";
  const resultadoSelecionado = valores[selecionada];

  return (
    <div className="pl-caixa">
      <header className="pl-topo">
        <span className="nx-label on"><Table2 size={13} /> {titulo}</span>
        <div className="pl-acoes">
          <button type="button" className="nx-btn" onClick={voltarAtras} disabled={!podeDesfazer(historico)} title="Desfazer (Ctrl+Z)">
            <Undo2 size={12} /> VOLTAR
          </button>
          <button type="button" className="nx-btn" onClick={refazerMudanca} disabled={!podeRefazer(historico)} title="Refazer (Ctrl+Y)">
            <Redo2 size={12} />
          </button>
          {/* O atalho e Delete, mas o botao visivel e o que ensina que da para
              apagar um bloco — teclado sozinho ninguem descobre. */}
          <button type="button" className="nx-btn" onClick={apagarSelecao} disabled={preenchidasNaSelecao === 0}>
            <Eraser size={12} /> APAGAR{preenchidasNaSelecao > 1 ? " " + preenchidasNaSelecao : ""}
          </button>
          <button
            type="button"
            className="nx-btn"
            onClick={() => { if (confirm("Recomeçar a planilha com os seus dados atuais? O que você escreveu será perdido.")) mudar(() => montar()); }}
          >
            <RotateCcw size={12} /> RECOMEÇAR
          </button>
        </div>
      </header>

      {/* Barra de fórmula: mostra o que a célula GUARDA, não o que ela exibe.
          Sem ela não há como ver a fórmula de uma célula já calculada. */}
      <div className="pl-barra">
        <span className="pl-endereco nx-mono">{selecao.length > 1 ? ancora + ":" + selecionada : selecionada}</span>
        <input
          value={editando === selecionada ? rascunho : conteudoSelecionado}
          onChange={(e) => { setEditando(selecionada); setRascunho(e.target.value); }}
          onFocus={() => { setEditando(selecionada); setRascunho(conteudoSelecionado); }}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); confirmar(selecionada, rascunho); }
            if (e.key === "Escape") { e.preventDefault(); setEditando(null); }
          }}
          placeholder='Digite um valor ou uma fórmula: =B2*C2  ·  =SOMA(E2:E9)  ·  =PRECO("PETR4")'
          aria-label={`Conteúdo da célula ${selecionada}`}
        />
      </div>

      {/* A LIA opera a grade: le tudo, responde em texto e ESCREVE as celulas.
          Sem escrever, seria so um comentario ao lado da planilha. */}
      <div className="pl-lia">
        <input
          value={pedido}
          onChange={(e) => setPedido(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") pedirALia(); }}
          placeholder="Peca a LIA: some por categoria - projete 12 meses - qual gasto pesa mais?"
          disabled={pensando}
          aria-label="Pedido para a LIA"
        />
        <button type="button" className="nx-btn primary" onClick={pedirALia} disabled={pensando || !pedido.trim()}>
          {pensando ? <LoaderCircle size={13} className="spin" /> : <Sparkles size={13} />}
          {pensando ? "PENSANDO..." : "PEDIR A LIA"}
        </button>
      </div>

      {recadoMostrado && <p className="pl-recado" role="status">{recadoMostrado}</p>}

      {resultadoSelecionado?.erro && (
        <p className="pl-erro" role="status">{resultadoSelecionado.valor} — {resultadoSelecionado.erro}</p>
      )}

      <div className="pl-grade-rolagem">
        <table className="pl-grade">
          <thead>
            <tr>
              <th className="pl-canto" />
              {Array.from({ length: COLUNAS }, (_, c) => (
                <th key={c} className="nx-mono pl-cab" onClick={() => selecionarColuna(c)} title="Marcar a coluna inteira">
                  {String.fromCharCode(65 + c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody tabIndex={0} onKeyDown={navegar}>
            {Array.from({ length: LINHAS }, (_, l) => (
              <tr key={l}>
                <th className="pl-linha nx-mono pl-cab" onClick={() => selecionarLinha(l)} title="Marcar a linha inteira">{l + 1}</th>
                {Array.from({ length: COLUNAS }, (_, c) => {
                  const nome = nomeDaCelula(c, l);
                  const resultado = valores[nome]!;
                  const eFormula = (folha[nome]?.bruto ?? "").startsWith("=");
                  const numerico = typeof resultado.valor === "number";
                  return (
                    <td
                      key={nome}
                      className={[
                        selecionada === nome ? "sel" : "",
                        noBloco.has(nome) && selecionada !== nome ? "bloco" : "",
                        numerico ? "num" : "",
                        eFormula ? "form" : "",
                        resultado.erro ? "erro" : "",
                      ].filter(Boolean).join(" ")}
                      onMouseDown={(e) => {
                        if (e.button !== 0) return;
                        // Arrastar a partir daqui marca o retangulo ate onde soltar.
                        setArrastando(true);
                        irPara(nome, e.shiftKey);
                      }}
                      onMouseEnter={() => { if (arrastando) setSelecionada(nome); }}
                      onMouseUp={() => setArrastando(false)}
                      onDoubleClick={() => abrirEdicao(nome)}
                      title={eFormula ? folha[nome]?.bruto : undefined}
                    >
                      {editando === nome ? (
                        <input
                          ref={campo}
                          value={rascunho}
                          onChange={(e) => setRascunho(e.target.value)}
                          onBlur={() => confirmar(nome, rascunho)}
                          onKeyDown={(e) => aoTeclar(e, nome, c, l)}
                          aria-label={`Editando ${nome}`}
                        />
                      ) : (
                        exibir(resultado)
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {mostrarGrafico && (
        <div className="pl-grafico">
          <span className="nx-label on">{barras.length} VALORES MARCADOS</span>
          <BarChart barras={barras} altura={110} />
        </div>
      )}

      <footer className="pl-rodape">
        <span className="nx-label">
          ARRASTE OU SHIFT PARA MARCAR UM BLOCO · CLIQUE NA LETRA OU NO NÚMERO PARA A COLUNA/LINHA INTEIRA · DELETE APAGA · CTRL+C/V COPIA E COLA · CTRL+Z VOLTA · FÓRMULAS: SOMA, MEDIA, MIN, MAX, CONT, ARRED, ABS, SOMASE, CONTSE, PRECO
        </span>
      </footer>
    </div>
  );
}
