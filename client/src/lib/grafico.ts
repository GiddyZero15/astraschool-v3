/**
 * As contas do gráfico de preço.
 *
 * Ficam fora do componente porque erro de escala não aparece como defeito: a
 * linha continua sendo desenhada, só que descrevendo outra coisa. Um teste
 * pega; o olho, não.
 */

export type Faixa = { menor: number; maior: number };

/** Menor e maior da série, com folga para a linha não encostar na borda. */
export function faixaDaSerie(precos: number[]): Faixa {
  if (!precos.length) return { menor: 0, maior: 1 };
  let menor = precos[0]!;
  let maior = precos[0]!;
  for (const preco of precos) {
    if (preco < menor) menor = preco;
    if (preco > maior) maior = preco;
  }
  // Série constante desenharia uma divisão por zero; abre uma faixa mínima
  // para a linha sair reta no meio, que é a leitura correta.
  if (maior === menor) {
    const folga = Math.abs(maior) * 0.01 || 1;
    return { menor: menor - folga, maior: maior + folga };
  }
  return { menor, maior };
}

/**
 * O caminho SVG da série.
 *
 * Preço MAIOR desenha mais ALTO — o eixo do SVG cresce para baixo, e trocar
 * isso inverte o gráfico inteiro sem parecer errado.
 */
export function caminhoDoPreco(precos: number[], largura: number, altura: number, margem = 2): string {
  if (precos.length < 2) return "";
  const { menor, maior } = faixaDaSerie(precos);
  const util = altura - margem * 2;
  const passo = largura / (precos.length - 1);
  const arredonda = (n: number) => Math.round(n * 100) / 100;
  return precos
    .map((preco, i) => {
      const x = arredonda(i * passo);
      const y = arredonda(margem + (1 - (preco - menor) / (maior - menor)) * util);
      return `${i === 0 ? "M" : "L"}${x},${y}`;
    })
    .join(" ");
}

/** Fecha o caminho até a base, para o preenchimento por baixo da linha. */
export function areaDoPreco(precos: number[], largura: number, altura: number, margem = 2): string {
  const linha = caminhoDoPreco(precos, largura, altura, margem);
  return linha ? `${linha} L${largura},${altura} L0,${altura} Z` : "";
}

/**
 * Variação da série, em porcentagem, do primeiro ao último preço.
 *
 * É o número que decide a COR do gráfico, então precisa ser o mesmo critério
 * em toda a tela — daí morar aqui e não em cada componente.
 */
export function variacaoDaSerie(precos: number[]): number | null {
  if (precos.length < 2) return null;
  const primeiro = precos[0]!;
  const ultimo = precos[precos.length - 1]!;
  if (!primeiro) return null;
  return ((ultimo - primeiro) / Math.abs(primeiro)) * 100;
}

/** Sobe, cai ou está de lado — o que dá a cor do traço. */
export function rumoDaSerie(precos: number[]): "alta" | "baixa" | "lado" {
  const variacao = variacaoDaSerie(precos);
  if (variacao === null || Math.abs(variacao) < 0.05) return "lado";
  return variacao > 0 ? "alta" : "baixa";
}

/**
 * Reduz a série para caber no desenho.
 *
 * Noventa pontos numa faixa de 96px viram borrão: cada pixel receberia mais de
 * um ponto. A amostragem preserva SEMPRE o último preço — é o atual, e perdê-lo
 * faria o fim da linha discordar do número ao lado.
 */
export function amostrar(precos: number[], maximo: number): number[] {
  if (precos.length <= maximo || maximo < 2) return precos;
  const passo = (precos.length - 1) / (maximo - 1);
  const saida: number[] = [];
  for (let i = 0; i < maximo; i++) saida.push(precos[Math.round(i * passo)]!);
  saida[saida.length - 1] = precos[precos.length - 1]!;
  return saida;
}
