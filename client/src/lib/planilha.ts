/**
 * O motor da planilha.
 *
 * Uma planilha de verdade: célula guarda texto, número ou FÓRMULA, e a fórmula
 * é recalculada quando o que ela usa muda. Fica separada da tela porque é aqui
 * que mora o que erra em silêncio — referência circular, precedência de
 * operador, intervalo invertido. Na tela, um número errado parece um número.
 *
 * O que a planilha entende:
 *   =A1+B2*2        contas com precedência e parênteses
 *   =SOMA(A1:A10)   funções sobre intervalo ou lista
 *   =PRECO("PETR4") a cotação real do mercado, viva
 */

export type Celula = { bruto: string };
export type Planilha = Record<string, Celula>;

/** Preços do mercado que a função PRECO enxerga, em reais. */
export type FontePrecos = Record<string, number>;

export type Valor = number | string;
export type Resultado = { valor: Valor; erro?: string };

export const COLUNAS = 8;
export const LINHAS = 20;

/** "A1" a partir de coluna 0 e linha 0. */
export function nomeDaCelula(coluna: number, linha: number): string {
  return `${String.fromCharCode(65 + coluna)}${linha + 1}`;
}

/** O caminho de volta: "B3" vira { coluna: 1, linha: 2 }. */
export function posicaoDaCelula(nome: string): { coluna: number; linha: number } | null {
  const casa = /^([A-Z])(\d{1,3})$/.exec(nome.trim().toUpperCase());
  if (!casa) return null;
  const coluna = casa[1]!.charCodeAt(0) - 65;
  const linha = Number(casa[2]) - 1;
  if (coluna < 0 || coluna >= COLUNAS || linha < 0 || linha >= LINHAS) return null;
  return { coluna, linha };
}

/** Todas as células de um intervalo, em ordem de leitura. */
export function celulasDoIntervalo(inicio: string, fim: string): string[] {
  const a = posicaoDaCelula(inicio);
  const b = posicaoDaCelula(fim);
  if (!a || !b) return [];
  // Intervalo escrito ao contrário (A10:A1) é o mesmo intervalo — recusar
  // seria pedantismo, e o usuário não tem como saber a regra.
  const c1 = Math.min(a.coluna, b.coluna);
  const c2 = Math.max(a.coluna, b.coluna);
  const l1 = Math.min(a.linha, b.linha);
  const l2 = Math.max(a.linha, b.linha);
  const saida: string[] = [];
  for (let l = l1; l <= l2; l++) for (let c = c1; c <= c2; c++) saida.push(nomeDaCelula(c, l));
  return saida;
}

/* --------------------------- leitura da fórmula --------------------------- */

type Pedaco =
  | { tipo: "numero"; valor: number }
  | { tipo: "texto"; valor: string }
  | { tipo: "celula"; nome: string }
  | { tipo: "intervalo"; inicio: string; fim: string }
  | { tipo: "funcao"; nome: string }
  | { tipo: "sinal"; valor: string };

export function separarEmPedacos(formula: string): Pedaco[] {
  const pedacos: Pedaco[] = [];
  let i = 0;
  const texto = formula;
  while (i < texto.length) {
    const c = texto[i]!;
    if (c === " ") { i++; continue; }

    if (/[0-9.]/.test(c)) {
      let n = "";
      while (i < texto.length && /[0-9.]/.test(texto[i]!)) n += texto[i++]!;
      pedacos.push({ tipo: "numero", valor: Number(n) });
      continue;
    }

    if (c === '"') {
      let s = "";
      i++;
      while (i < texto.length && texto[i] !== '"') s += texto[i++]!;
      i++; // fecha aspas
      pedacos.push({ tipo: "texto", valor: s });
      continue;
    }

    if (/[A-Za-zÀ-ÿ_]/.test(c)) {
      let palavra = "";
      while (i < texto.length && /[A-Za-zÀ-ÿ_0-9]/.test(texto[i]!)) palavra += texto[i++]!;
      const maiuscula = palavra.toUpperCase();

      /*
       * Coluna inteira: C:C.
       *
       * A LIA escreveu `SOMASE(C:C;"entrada";E:E)` e a planilha devolveu
       * #ERRO — a forma existe em toda planilha de verdade e faltava aqui.
       * Vira o intervalo da primeira ate a ultima linha da grade.
       */
      if (texto[i] === ":" && /^[A-H]$/.test(maiuscula) && /^[A-H]$/i.test(texto[i + 1] ?? "")) {
        const colunaFim = texto[i + 1]!.toUpperCase();
        i += 2;
        pedacos.push({ tipo: "intervalo", inicio: maiuscula + "1", fim: colunaFim + LINHAS });
        continue;
      }
      // Intervalo: A1:B4
      if (texto[i] === ":" && posicaoDaCelula(maiuscula)) {
        i++;
        let fim = "";
        while (i < texto.length && /[A-Za-z0-9]/.test(texto[i]!)) fim += texto[i++]!;
        pedacos.push({ tipo: "intervalo", inicio: maiuscula, fim: fim.toUpperCase() });
        continue;
      }
      if (texto[i] === "(") { pedacos.push({ tipo: "funcao", nome: maiuscula }); continue; }
      if (posicaoDaCelula(maiuscula)) { pedacos.push({ tipo: "celula", nome: maiuscula }); continue; }
      // Palavra que não é célula nem função: texto solto.
      pedacos.push({ tipo: "texto", valor: palavra });
      continue;
    }

    pedacos.push({ tipo: "sinal", valor: c });
    i++;
  }
  return pedacos;
}

const FUNCOES = ["SOMA", "MEDIA", "MIN", "MAX", "CONT", "ARRED", "ABS", "PRECO", "SOMASE", "CONTSE", "SE"] as const;
export const FUNCOES_CONHECIDAS: readonly string[] = FUNCOES;

/* ------------------------------- avaliação -------------------------------- */

type Contexto = {
  planilha: Planilha;
  precos: FontePrecos;
  /** Células sendo calculadas agora — é como o ciclo é detectado. */
  visitando: string[];
};

class ErroDeFormula extends Error {}

/**
 * Ciclo tem classe própria para sobreviver à subida.
 *
 * A detecção acontece lá no fundo, quando uma célula pede a si mesma. Sem
 * distinguir, o `catch` de cima transformava tudo em "#ERRO" genérico — e
 * "#CICLO" é a única mensagem que diz ao aluno o que fazer.
 */
class ErroDeCiclo extends ErroDeFormula {}

/** O valor de uma célula, já calculado. */
export function valorDaCelula(nome: string, planilha: Planilha, precos: FontePrecos = {}): Resultado {
  return calcular(nome, { planilha, precos, visitando: [] });
}

function calcular(nome: string, ctx: Contexto): Resultado {
  // Referência circular: A1 pedindo A1, ou A1→B1→A1. Sem esta trava a conta
  // entra em recursão infinita e a aba do navegador congela.
  if (ctx.visitando.indexOf(nome) >= 0) return { valor: "#CICLO", erro: "Referência circular" };

  const bruto = (ctx.planilha[nome]?.bruto ?? "").trim();
  if (!bruto) return { valor: "" };
  if (!bruto.startsWith("=")) {
    const numero = comoNumero(bruto);
    return { valor: numero === null ? bruto : numero };
  }

  ctx.visitando.push(nome);
  try {
    const pedacos = separarEmPedacos(bruto.slice(1));
    const leitor = { pedacos, i: 0 };
    const valor = lerExpressao(leitor, ctx);
    if (leitor.i < pedacos.length) throw new ErroDeFormula("Sobrou coisa na fórmula");
    return { valor };
  } catch (erro) {
    if (erro instanceof ErroDeCiclo) return { valor: "#CICLO", erro: erro.message };
    return { valor: "#ERRO", erro: erro instanceof Error ? erro.message : "Fórmula inválida" };
  } finally {
    ctx.visitando.pop();
  }
}

/** Texto que representa número, aceitando vírgula decimal. */
export function comoNumero(texto: string): number | null {
  const limpo = texto.trim().replace(",", ".");
  if (!limpo || !/^-?\d*\.?\d+$/.test(limpo)) return null;
  const n = Number(limpo);
  return Number.isFinite(n) ? n : null;
}

type Leitor = { pedacos: Pedaco[]; i: number };

/** Soma e subtração — o nível de menor precedência. */
function lerExpressao(l: Leitor, ctx: Contexto): number {
  let esquerda = lerTermo(l, ctx);
  for (;;) {
    const p = l.pedacos[l.i];
    if (p?.tipo === "sinal" && (p.valor === "+" || p.valor === "-")) {
      l.i++;
      const direita = lerTermo(l, ctx);
      esquerda = p.valor === "+" ? esquerda + direita : esquerda - direita;
    } else return esquerda;
  }
}

/** Multiplicação e divisão — ligam mais forte que soma. */
function lerTermo(l: Leitor, ctx: Contexto): number {
  let esquerda = lerFator(l, ctx);
  for (;;) {
    const p = l.pedacos[l.i];
    if (p?.tipo === "sinal" && (p.valor === "*" || p.valor === "/")) {
      l.i++;
      const direita = lerFator(l, ctx);
      if (p.valor === "/" && direita === 0) throw new ErroDeFormula("Divisão por zero");
      esquerda = p.valor === "*" ? esquerda * direita : esquerda / direita;
    } else return esquerda;
  }
}

function lerFator(l: Leitor, ctx: Contexto): number {
  const p = l.pedacos[l.i];
  if (!p) throw new ErroDeFormula("Fórmula incompleta");

  if (p.tipo === "sinal" && p.valor === "-") { l.i++; return -lerFator(l, ctx); }
  if (p.tipo === "sinal" && p.valor === "+") { l.i++; return lerFator(l, ctx); }

  if (p.tipo === "numero") { l.i++; return p.valor; }

  if (p.tipo === "sinal" && p.valor === "(") {
    l.i++;
    const dentro = lerExpressao(l, ctx);
    const fecha = l.pedacos[l.i];
    if (!(fecha?.tipo === "sinal" && fecha.valor === ")")) throw new ErroDeFormula("Falta fechar parêntese");
    l.i++;
    return dentro;
  }

  if (p.tipo === "celula") {
    l.i++;
    const r = calcular(p.nome, ctx);
    if (r.valor === "#CICLO") throw new ErroDeCiclo(r.erro ?? "Referência circular");
    if (r.erro) throw new ErroDeFormula(r.erro);
    return typeof r.valor === "number" ? r.valor : 0;
  }

  if (p.tipo === "funcao") { l.i++; return chamarFuncao(p.nome, l, ctx); }

  throw new ErroDeFormula("Não entendi a fórmula");
}

/** Os argumentos de uma função, já achatados: intervalo vira lista de números. */
function lerArgumentos(l: Leitor, ctx: Contexto): { numeros: number[]; textos: string[]; intervalos: string[][] } {
  const abre = l.pedacos[l.i];
  if (!(abre?.tipo === "sinal" && abre.valor === "(")) throw new ErroDeFormula("Falta abrir parêntese");
  l.i++;

  const numeros: number[] = [];
  const textos: string[] = [];
  // Os intervalos também inteiros: SOMASE compara TEXTO numa coluna e soma
  // outra, então achatar tudo em número perderia justamente o critério.
  const intervalos: string[][] = [];
  const fechado = () => {
    const p = l.pedacos[l.i];
    return p?.tipo === "sinal" && p.valor === ")";
  };

  while (!fechado()) {
    const p = l.pedacos[l.i];
    if (!p) throw new ErroDeFormula("Falta fechar parêntese");

    if (p.tipo === "intervalo") {
      l.i++;
      intervalos.push(celulasDoIntervalo(p.inicio, p.fim));
      for (const celula of celulasDoIntervalo(p.inicio, p.fim)) {
        const r = calcular(celula, ctx);
        if (r.valor === "#CICLO") throw new ErroDeCiclo(r.erro ?? "Referência circular");
        if (r.erro) throw new ErroDeFormula(r.erro);
        // Célula vazia ou texto não entra na conta — como no Excel.
        if (typeof r.valor === "number") numeros.push(r.valor);
      }
    } else if (p.tipo === "texto") {
      l.i++;
      textos.push(p.valor);
    } else {
      numeros.push(lerExpressao(l, ctx));
    }

    const virgula = l.pedacos[l.i];
    if (virgula?.tipo === "sinal" && (virgula.valor === "," || virgula.valor === ";")) l.i++;
    else break;
  }

  const fecha = l.pedacos[l.i];
  if (!(fecha?.tipo === "sinal" && fecha.valor === ")")) throw new ErroDeFormula("Falta fechar parêntese");
  l.i++;
  return { numeros, textos, intervalos };
}

/** O valor bruto de uma célula, para comparar critério de texto. */
function textoDaCelula(nome: string, ctx: Contexto): string {
  const r = calcular(nome, ctx);
  return String(r.valor).trim().toLocaleLowerCase("pt-BR");
}

/**
 * O critério de SOMASE e CONTSE.
 *
 * Aceita texto solto ("entrada") e comparação (">100"), que é como se escreve
 * em planilha de verdade. Sem os operadores só daria para filtrar por
 * igualdade, e a função perderia metade da utilidade.
 */
function casaCriterio(valor: string, criterio: string): boolean {
  const alvo = criterio.trim();
  const comparacao = /^(>=|<=|<>|>|<|=)\s*(.+)$/.exec(alvo);
  if (comparacao) {
    const op = comparacao[1]!;
    const resto = comparacao[2]!.trim();
    const a = comoNumero(valor);
    const b = comoNumero(resto);
    if (a !== null && b !== null) {
      if (op === ">") return a > b;
      if (op === "<") return a < b;
      if (op === ">=") return a >= b;
      if (op === "<=") return a <= b;
      if (op === "<>") return a !== b;
      return a === b;
    }
    const texto = resto.toLocaleLowerCase("pt-BR");
    return op === "<>" ? valor !== texto : valor === texto;
  }
  return valor === alvo.toLocaleLowerCase("pt-BR");
}

function chamarFuncao(nome: string, l: Leitor, ctx: Contexto): number {
  const { numeros, textos, intervalos } = lerArgumentos(l, ctx);

  switch (nome) {
    case "SOMA": return numeros.reduce((s, n) => s + n, 0);
    case "MEDIA": {
      if (!numeros.length) throw new ErroDeFormula("MEDIA sem números");
      return numeros.reduce((s, n) => s + n, 0) / numeros.length;
    }
    case "MIN": {
      if (!numeros.length) throw new ErroDeFormula("MIN sem números");
      return Math.min(...numeros);
    }
    case "MAX": {
      if (!numeros.length) throw new ErroDeFormula("MAX sem números");
      return Math.max(...numeros);
    }
    case "CONT": return numeros.length;
    case "ABS": {
      if (numeros.length !== 1) throw new ErroDeFormula("ABS usa um número");
      return Math.abs(numeros[0]!);
    }
    case "ARRED": {
      if (!numeros.length) throw new ErroDeFormula("ARRED sem número");
      const casas = numeros.length > 1 ? Math.max(0, Math.min(8, Math.round(numeros[1]!))) : 0;
      const fator = 10 ** casas;
      return Math.round(numeros[0]! * fator) / fator;
    }
    case "SOMASE": {
      // SOMASE(onde_testar; critério; onde_somar). Sem o terceiro argumento,
      // soma o próprio intervalo testado — mesmo comportamento do Excel.
      const teste = intervalos[0];
      const soma = intervalos[1] ?? intervalos[0];
      const criterio = textos[0];
      if (!teste || !soma || criterio === undefined) throw new ErroDeFormula("SOMASE precisa do intervalo e do critério");
      let total = 0;
      teste.forEach((celula, i) => {
        if (!casaCriterio(textoDaCelula(celula, ctx), criterio)) return;
        const alvo = soma[i];
        if (!alvo) return;
        const r = calcular(alvo, ctx);
        if (typeof r.valor === "number") total += r.valor;
      });
      return total;
    }
    case "CONTSE": {
      const teste = intervalos[0];
      const criterio = textos[0];
      if (!teste || criterio === undefined) throw new ErroDeFormula("CONTSE precisa do intervalo e do critério");
      return teste.filter((celula) => casaCriterio(textoDaCelula(celula, ctx), criterio)).length;
    }
    case "PRECO": {
      // O elo com a realidade: a cotação viva do painel de mercado.
      const simbolo = (textos[0] ?? "").trim().toUpperCase();
      if (!simbolo) throw new ErroDeFormula('PRECO precisa do código, ex: PRECO("PETR4")');
      const preco = ctx.precos[simbolo];
      if (typeof preco !== "number") throw new ErroDeFormula(`Sem cotação de ${simbolo}`);
      return preco;
    }
    default: throw new ErroDeFormula(`Função desconhecida: ${nome}`);
  }
}

/* ------------------------------ apresentação ------------------------------ */

/** O que aparece na célula quando ela NÃO está sendo editada. */
export function exibir(resultado: Resultado): string {
  if (resultado.erro) return String(resultado.valor);
  if (typeof resultado.valor !== "number") return resultado.valor;
  if (!Number.isFinite(resultado.valor)) return "#ERRO";
  // Duas casas quando há fração; inteiro fica inteiro, como se espera de
  // quantidade. Milhar separado para número grande não virar borrão.
  const casas = Number.isInteger(resultado.valor) ? 0 : 2;
  return resultado.valor.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

/* ------------------------------ persistência ------------------------------ */

export const PLANILHA_KEY = "astraschool.alb5.planilha";

/** Cada planilha guarda no seu proprio lugar; sem isto uma sobrescreve a outra. */
export const PLANILHA_FINANCAS_KEY = "astraschool.financas.planilha";

export function parsePlanilha(bruto: string | null): Planilha {
  try {
    const dados = JSON.parse(bruto ?? "{}") as Record<string, unknown>;
    if (!dados || typeof dados !== "object" || Array.isArray(dados)) return {};
    const saida: Planilha = {};
    for (const [nome, celula] of Object.entries(dados)) {
      if (!posicaoDaCelula(nome)) continue;
      const texto = (celula as Celula | undefined)?.bruto;
      if (typeof texto === "string" && texto !== "") saida[nome] = { bruto: texto };
    }
    return saida;
  } catch {
    return {};
  }
}

export function carregarPlanilha(chave: string = PLANILHA_KEY): Planilha {
  if (typeof window === "undefined") return {};
  return parsePlanilha(window.localStorage.getItem(chave));
}

export function salvarPlanilha(planilha: Planilha, chave: string = PLANILHA_KEY): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(chave, JSON.stringify(planilha));
}

/**
 * A planilha que o aluno encontra na primeira vez.
 *
 * Já vem com a carteira dele e com `PRECO()` ligado ao mercado: uma planilha
 * vazia não ensina nada, e digitar a primeira fórmula do zero é justamente
 * onde a maioria desiste.
 */
export function planilhaInicial(posicoes: Array<{ symbol: string; quantity: number; avgPriceCents: number }>): Planilha {
  const p: Planilha = {
    A1: { bruto: "Ativo" },
    B1: { bruto: "Qtd" },
    C1: { bruto: "Preço médio" },
    D1: { bruto: "Preço hoje" },
    E1: { bruto: "Investido" },
    F1: { bruto: "Hoje vale" },
    G1: { bruto: "Lucro" },
    H1: { bruto: "%" },
  };

  const usadas = posicoes.slice(0, 12);
  usadas.forEach((posicao, i) => {
    const linha = i + 2;
    p[`A${linha}`] = { bruto: posicao.symbol.toUpperCase() };
    p[`B${linha}`] = { bruto: String(posicao.quantity) };
    p[`C${linha}`] = { bruto: String(posicao.avgPriceCents / 100) };
    p[`D${linha}`] = { bruto: `=PRECO("${posicao.symbol.toUpperCase()}")` };
    p[`E${linha}`] = { bruto: `=B${linha}*C${linha}` };
    p[`F${linha}`] = { bruto: `=B${linha}*D${linha}` };
    p[`G${linha}`] = { bruto: `=F${linha}-E${linha}` };
    p[`H${linha}`] = { bruto: `=ARRED(G${linha}/E${linha}*100,2)` };
  });

  const totais = usadas.length + 2;
  if (usadas.length > 0) {
    p[`A${totais}`] = { bruto: "TOTAL" };
    p[`E${totais}`] = { bruto: `=SOMA(E2:E${totais - 1})` };
    p[`F${totais}`] = { bruto: `=SOMA(F2:F${totais - 1})` };
    p[`G${totais}`] = { bruto: `=F${totais}-E${totais}` };
    p[`H${totais}`] = { bruto: `=ARRED(G${totais}/E${totais}*100,2)` };
  } else {
    p.A2 = { bruto: "PETR4" };
    p.B2 = { bruto: "100" };
    p.C2 = { bruto: "38.50" };
    p.D2 = { bruto: '=PRECO("PETR4")' };
    p.E2 = { bruto: "=B2*C2" };
    p.F2 = { bruto: "=B2*D2" };
    p.G2 = { bruto: "=F2-E2" };
    p.H2 = { bruto: "=ARRED(G2/E2*100,2)" };
  }
  return p;
}

/**
 * A planilha das FINANÇAS, semeada com os lançamentos do aluno.
 *
 * Contexto diferente do mercado: aqui não há cotação, há entrada e saída. A
 * grade já vem com o mês montado e o saldo calculado — abrir numa planilha em
 * branco obrigaria a redigitar o que o aplicativo já sabe.
 */
export function planilhaDeFinancas(
  lancamentos: Array<{ description: string; cents: number; kind: "entrada" | "saida"; category: string; recurring: boolean }>,
): Planilha {
  const p: Planilha = {
    A1: { bruto: "Descrição" },
    B1: { bruto: "Categoria" },
    C1: { bruto: "Tipo" },
    D1: { bruto: "Valor" },
    E1: { bruto: "No ano" },
    F1: { bruto: "Efeito" },
  };

  const usados = lancamentos.slice(0, 14);
  usados.forEach((item, i) => {
    const linha = i + 2;
    p[`A${linha}`] = { bruto: item.description };
    p[`B${linha}`] = { bruto: item.category };
    p[`C${linha}`] = { bruto: item.kind === "entrada" ? "entrada" : "saída" };
    p[`D${linha}`] = { bruto: String(item.cents / 100) };
    // Recorrente pesa doze vezes no ano; avulso pesa uma.
    p[`E${linha}`] = { bruto: item.recurring ? `=D${linha}*12` : `=D${linha}` };
    // Saída entra negativa, para o saldo ser uma soma simples.
    p[`F${linha}`] = { bruto: item.kind === "entrada" ? `=E${linha}` : `=-E${linha}` };
  });

  const total = usados.length + 2;
  if (usados.length > 0) {
    p[`A${total}`] = { bruto: "SALDO NO ANO" };
    p[`F${total}`] = { bruto: `=SOMA(F2:F${total - 1})` };
  } else {
    p.A2 = { bruto: "Curso de inglês" };
    p.B2 = { bruto: "estudo" };
    p.C2 = { bruto: "saída" };
    p.D2 = { bruto: "120" };
    p.E2 = { bruto: "=D2*12" };
    p.F2 = { bruto: "=-E2" };
    p.A3 = { bruto: "SALDO NO ANO" };
    p.F3 = { bruto: "=SOMA(F2:F2)" };
  }
  return p;
}

/**
 * A planilha em texto, para a LIA ler.
 *
 * Manda a FÓRMULA e o valor calculado lado a lado: só o valor esconderia o
 * raciocínio, e só a fórmula obrigaria a LIA a refazer a conta — e errar.
 */
export function planilhaEmTexto(planilha: Planilha, precos: FontePrecos = {}): string {
  const linhas: string[] = [];
  for (let l = 0; l < LINHAS; l++) {
    const celulas: string[] = [];
    for (let c = 0; c < COLUNAS; c++) {
      const nome = nomeDaCelula(c, l);
      const bruto = planilha[nome]?.bruto;
      if (!bruto) continue;
      const r = valorDaCelula(nome, planilha, precos);
      celulas.push(bruto.startsWith("=") ? `${nome}: ${bruto} → ${exibir(r)}` : `${nome}: ${bruto}`);
    }
    if (celulas.length) linhas.push(celulas.join(" | "));
  }
  return linhas.join("\n") || "(planilha vazia)";
}

/** Só as células que a LIA pode escrever, já filtradas por endereço válido. */
export function aplicarCelulas(planilha: Planilha, novas: Record<string, string>): Planilha {
  const saida: Planilha = { ...planilha };
  for (const [nome, bruto] of Object.entries(novas)) {
    const endereco = nome.trim().toUpperCase();
    // Endereço fora da grade é descartado em vez de virar entrada fantasma.
    if (!posicaoDaCelula(endereco) || typeof bruto !== "string") continue;
    if (bruto.trim() === "") delete saida[endereco];
    else saida[endereco] = { bruto: bruto.trim() };
  }
  return saida;
}

/* ------------------------------- seleção ---------------------------------- */

/**
 * O retângulo entre duas células, em qualquer ordem de arrasto.
 *
 * É o mesmo cálculo do intervalo de fórmula, mas o nome deixa claro que aqui
 * ele descreve o que está SELECIONADO na tela, não o argumento de uma função.
 */
export function bloco(de: string, ate: string): string[] {
  return celulasDoIntervalo(de, ate);
}

/** Uma linha inteira, para o clique no número da linha. */
export function linhaInteira(linha: number): string[] {
  if (linha < 0 || linha >= LINHAS) return [];
  return Array.from({ length: COLUNAS }, (_, c) => nomeDaCelula(c, linha));
}

/** Uma coluna inteira, para o clique na letra da coluna. */
export function colunaInteira(coluna: number): string[] {
  if (coluna < 0 || coluna >= COLUNAS) return [];
  return Array.from({ length: LINHAS }, (_, l) => nomeDaCelula(coluna, l));
}

/** A grade toda — o Ctrl+A. */
export function gradeInteira(): string[] {
  const saida: string[] = [];
  for (let l = 0; l < LINHAS; l++) for (let c = 0; c < COLUNAS; c++) saida.push(nomeDaCelula(c, l));
  return saida;
}

/**
 * Apaga um bloco de células.
 *
 * Remove a chave em vez de guardar texto vazio: uma célula "apagada" que
 * continua no armazenamento reaparece como entrada fantasma na próxima
 * abertura e engorda o que é salvo sem necessidade.
 */
export function limparCelulas(planilha: Planilha, nomes: string[]): Planilha {
  const saida: Planilha = { ...planilha };
  for (const nome of nomes) {
    const endereco = nome.trim().toUpperCase();
    if (posicaoDaCelula(endereco)) delete saida[endereco];
  }
  return saida;
}

/** Quantas células do bloco realmente têm conteúdo — para avisar antes de apagar. */
export function ocupadas(planilha: Planilha, nomes: string[]): number {
  return nomes.filter((n) => (planilha[n.trim().toUpperCase()]?.bruto ?? "").trim() !== "").length;
}

/**
 * Conserta fórmula que se auto-referencia, vinda da LIA.
 *
 * Medido em três rodadas do mesmo pedido: numa delas a LIA escreveu
 * `=SOMA(F2:F7)` na própria F5 e a planilha mostrou `#CICLO`. Instrução no
 * pedido reduz, mas não elimina — modelo gratuito erra, e o aluno é quem fica
 * com a planilha quebrada.
 *
 * A correção é a que o autor queria: encurtar o intervalo para terminar na
 * linha ANTERIOR à da própria célula. Se ainda assim sobrar ciclo, a fórmula
 * é descartada — melhor a célula vazia do que um `#CICLO` mentindo que existe
 * um número ali.
 */
export function corrigirCiclos(planilha: Planilha, precos: FontePrecos = {}): { planilha: Planilha; corrigidas: string[]; descartadas: string[] } {
  let atual: Planilha = { ...planilha };
  const corrigidas: string[] = [];
  const descartadas: string[] = [];

  for (const nome of Object.keys(atual)) {
    if (valorDaCelula(nome, atual, precos).valor !== "#CICLO") continue;
    const bruto = atual[nome]!.bruto;
    const pos = posicaoDaCelula(nome);
    if (!pos) continue;

    // Encurta todo intervalo que engloba a própria célula.
    const encurtada = bruto.replace(/([A-H])(\d{1,3})\s*:\s*([A-H])(\d{1,3})/gi, (todo, c1, l1, c2, l2) => {
      const inicio = Number(l1);
      const fim = Number(l2);
      const dentro = pos.linha + 1 >= Math.min(inicio, fim) && pos.linha + 1 <= Math.max(inicio, fim);
      if (!dentro) return todo;
      const novoFim = pos.linha; // linha anterior, em base 1
      return novoFim >= Math.min(inicio, fim) ? `${c1}${Math.min(inicio, fim)}:${c2}${novoFim}` : todo;
    });

    if (encurtada !== bruto) {
      const tentativa: Planilha = { ...atual, [nome]: { bruto: encurtada } };
      if (valorDaCelula(nome, tentativa, precos).valor !== "#CICLO") {
        atual = tentativa;
        corrigidas.push(nome);
        continue;
      }
    }

    delete atual[nome];
    descartadas.push(nome);
  }

  return { planilha: atual, corrigidas, descartadas };
}

/**
 * Limpa a leitura que a LIA devolve.
 *
 * Ela às vezes escreve HTML no meio do texto — `<br>` apareceu literal na tela
 * do aluno, no meio da explicação. Aqui a marca vira quebra de linha de
 * verdade e o resto das etiquetas some, em vez de o aluno ler código.
 */
export function limparLeitura(texto: string): string {
  return texto
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?(p|div|li|ul|ol|strong|b|em|i|span)[^>]*>/gi, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    // Três quebras seguidas viram duas: o resto é espaço morto na tela.
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/* -------------------------------- desfazer -------------------------------- */

/**
 * Histórico de desfazer.
 *
 * Numa planilha comum o aluno erra uma célula por vez; aqui a LIA escreve
 * dezenas de uma vez, e um pedido mal interpretado reescreve a grade inteira.
 * Sem desfazer, o único caminho de volta é "RECOMEÇAR" — que joga fora
 * também o que estava certo.
 */
export type Historico = { passado: Planilha[]; futuro: Planilha[] };

/** Quantos passos guardar. Além disso é memória parada. */
const PASSOS = 30;

export function historicoVazio(): Historico {
  return { passado: [], futuro: [] };
}

/** Guarda o estado ANTERIOR à mudança e limpa o refazer. */
export function registrar(h: Historico, anterior: Planilha): Historico {
  return {
    // Um caminho novo apaga o futuro: refazer depois de mudar de rumo
    // devolveria uma planilha que nunca existiu.
    futuro: [],
    passado: [...h.passado, anterior].slice(-PASSOS),
  };
}

export function podeDesfazer(h: Historico): boolean {
  return h.passado.length > 0;
}

export function podeRefazer(h: Historico): boolean {
  return h.futuro.length > 0;
}

export function desfazer(h: Historico, atual: Planilha): { historico: Historico; planilha: Planilha } {
  const anterior = h.passado[h.passado.length - 1];
  if (!anterior) return { historico: h, planilha: atual };
  return {
    historico: { passado: h.passado.slice(0, -1), futuro: [atual, ...h.futuro].slice(0, PASSOS) },
    planilha: anterior,
  };
}

export function refazer(h: Historico, atual: Planilha): { historico: Historico; planilha: Planilha } {
  const proxima = h.futuro[0];
  if (!proxima) return { historico: h, planilha: atual };
  return {
    historico: { passado: [...h.passado, atual].slice(-PASSOS), futuro: h.futuro.slice(1) },
    planilha: proxima,
  };
}

/* ----------------------------- copiar e colar ----------------------------- */

/**
 * O bloco em texto separado por tabulação.
 *
 * É o formato que Excel, Google Sheets e Calc usam na área de transferência —
 * copiar aqui e colar lá funciona, e vice-versa. Vai o CONTEÚDO BRUTO: colar
 * uma fórmula tem que colar a fórmula, não o número que ela mostrava.
 */
export function blocoParaTexto(planilha: Planilha, celulas: string[]): string {
  if (!celulas.length) return "";
  const posicoes = celulas.map(posicaoDaCelula).filter((p): p is { coluna: number; linha: number } => p !== null);
  if (!posicoes.length) return "";
  const l1 = Math.min(...posicoes.map((p) => p.linha));
  const l2 = Math.max(...posicoes.map((p) => p.linha));
  const c1 = Math.min(...posicoes.map((p) => p.coluna));
  const c2 = Math.max(...posicoes.map((p) => p.coluna));

  const linhas: string[] = [];
  for (let l = l1; l <= l2; l++) {
    const colunas: string[] = [];
    for (let c = c1; c <= c2; c++) colunas.push(planilha[nomeDaCelula(c, l)]?.bruto ?? "");
    linhas.push(colunas.join("\t"));
  }
  return linhas.join("\n");
}

/**
 * Cola o texto a partir de uma célula.
 *
 * Aceita tabulação (vindo de planilha) e ponto e vírgula (vindo de CSV
 * brasileiro). O que passa da borda da grade é descartado em silêncio — colar
 * uma tabela de 50 linhas não deve estourar nem gerar endereço inválido.
 */
export function colarTexto(planilha: Planilha, alvo: string, texto: string): Planilha {
  const inicio = posicaoDaCelula(alvo);
  if (!inicio || !texto) return planilha;

  const separador = texto.includes("\t") ? "\t" : texto.includes(";") ? ";" : "\t";
  const saida: Planilha = { ...planilha };
  texto.replace(/\r/g, "").split("\n").forEach((linha, dl) => {
    linha.split(separador).forEach((valor, dc) => {
      const nome = nomeDaCelula(inicio.coluna + dc, inicio.linha + dl);
      if (!posicaoDaCelula(nome)) return;
      const limpo = valor.trim();
      if (limpo === "") delete saida[nome];
      else saida[nome] = { bruto: limpo };
    });
  });
  return saida;
}

/* ------------------------- gráfico da seleção ----------------------------- */

export type BarraDaPlanilha = { rotulo: string; valor: number };

/**
 * Transforma o bloco marcado num gráfico de barras.
 *
 * A leitura é a que o aluno espera de uma planilha: se ele marcou DUAS colunas,
 * a primeira vira rótulo e a segunda vira valor; se marcou UMA, o rótulo vem da
 * coluna à esquerda — que é onde a descrição costuma estar. Sem essa segunda
 * regra, marcar a coluna de valores daria um gráfico de barras sem nome.
 */
export function barrasDaSelecao(
  planilha: Planilha,
  celulas: string[],
  precos: FontePrecos = {},
): BarraDaPlanilha[] {
  const posicoes = celulas.map(posicaoDaCelula).filter((p): p is { coluna: number; linha: number } => p !== null);
  if (posicoes.length < 2) return [];

  // Sem `new Set` espalhado: o tsconfig deste projeto nao define `target`, e
  // percorrer um Set exige ES2015. A grade tem 8 colunas e 20 linhas.
  const unicos = (n: number[]) => n.filter((v, i) => n.indexOf(v) === i).sort((a, b) => a - b);
  const colunas = unicos(posicoes.map((p) => p.coluna));
  const linhas = unicos(posicoes.map((p) => p.linha));
  // Bloco largo demais não é série: são várias, e desenhar uma só mentiria.
  if (colunas.length > 2) return [];

  const colunaValor = colunas[colunas.length - 1]!;

  /*
   * De onde vem o nome de cada barra.
   *
   * Marcou duas colunas: a da esquerda nomeia, sem discussao.
   *
   * Marcou uma so: procura para a esquerda a coluna que melhor DISTINGUE as
   * linhas — nao simplesmente a primeira que tenha texto. Duas medicoes em
   * planilha real ensinaram cada metade da regra:
   *
   *   1. a coluna vizinha estava vazia e o grafico saiu "D2, D3, D4" enquanto
   *      os nomes esperavam la na coluna A — por isso pular as vazias;
   *   2. a coluna vizinha era "Tipo", com "Fixo" repetido em toda linha, e o
   *      grafico saiu com cinco barras chamadas FIXO — por isso preferir a
   *      coluna com mais nomes diferentes.
   *
   * Rotulo que nao separa uma linha da outra nao e rotulo: o grafico fica
   * bonito e ilegivel, que e pior do que nao aparecer.
   */
  let colunaRotulo = colunas.length === 2 ? colunas[0]! : -1;
  if (colunaRotulo < 0) {
    const textosDaColuna = (c: number) =>
      linhas
        .map((linha) => valorDaCelula(nomeDaCelula(c, linha), planilha, precos).valor)
        .filter((v): v is string => typeof v === "string" && v.trim() !== "")
        .map((v) => v.trim());

    let melhorDistintos = 0;
    // Varre ate a coluna A. Sao no maximo 7 colunas a esquerda, entao olhar
    // todas custa nada e evita parar cedo numa escolha pior.
    for (let c = colunaValor - 1; c >= 0; c--) {
      const textos = textosDaColuna(c);
      if (textos.length === 0) continue;
      const distintos = textos.filter((v, i) => textos.indexOf(v) === i).length;
      // `>=` e nao `>`: como a varredura vai da direita para a esquerda, o
      // empate acaba ficando com a coluna mais a esquerda. E de proposito —
      // numa planilha a coluna-chave e a primeira. Em "Descricao | Categoria
      // | Tipo | Valor", ambas nomeiam as linhas sem repetir, e o que o dono
      // da planilha quer ler no grafico e "Aluguel", nao "Moradia".
      if (distintos >= melhorDistintos) {
        melhorDistintos = distintos;
        colunaRotulo = c;
      }
    }
  }

  const barras: BarraDaPlanilha[] = [];
  for (const linha of linhas) {
    const r = valorDaCelula(nomeDaCelula(colunaValor, linha), planilha, precos);
    if (typeof r.valor !== "number") continue;

    let rotulo = "";
    if (colunaRotulo >= 0) {
      const nomeCelula = valorDaCelula(nomeDaCelula(colunaRotulo, linha), planilha, precos);
      rotulo = String(nomeCelula.valor).trim();
    }
    barras.push({ rotulo: rotulo || nomeDaCelula(colunaValor, linha), valor: r.valor });
  }
  return barras;
}

/**
 * Vale desenhar?
 *
 * Uma barra só não é comparação, e vinte viram um pente ilegível na largura
 * que a planilha tem. Fora dessa faixa a tela não oferece o gráfico, em vez de
 * mostrar um desenho que não ajuda.
 */
export function daParaDesenhar(barras: BarraDaPlanilha[]): boolean {
  return barras.length >= 2 && barras.length <= 12 && barras.some((b) => b.valor !== 0);
}
