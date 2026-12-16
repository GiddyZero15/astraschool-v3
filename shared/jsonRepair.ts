/**
 * Conserto de JSON cortado no meio.
 *
 * Modelos gratuitos truncam com frequência: o cliente já convivia com isso no
 * courseBuilder, mas o servidor do Atlas não, e jogava fora respostas quase
 * completas com "Unexpected end of JSON input". Esta função nasceu no cliente e
 * veio para cá justamente para os dois lados usarem o mesmo código já testado,
 * em vez de cada um ter a sua versão.
 *
 * Descarta o pedaço incompleto e fecha o que ficou aberto, aproveitando o que
 * já chegou inteiro em vez de perder tudo.
 */
export function repairTruncatedJson(text: string): string {
  let result = text;

  /*
   * 0. chave dobrada na abertura.
   *
   * Medido numa resposta real: veio `{\n{\n  "summary": ...`. Nenhum JSON
   * válido começa com duas chaves seguidas, e uma aula inteira — vinte mil
   * caracteres de conteúdo correto — era descartada por causa de um caractere.
   * O fecho automático do passo 3 não salva este caso: ele acrescenta a chave
   * que falta no fim, e `{{ ... }}` continua inválido.
   */
  result = result.replace(/^\s*\{\s*(?=\{)/, "");

  // Lixo de espaço no fim: o modelo às vezes degenera em centenas de linhas
  // vazias depois de cortar, e isso atrapalha o passo 2.
  result = result.replace(/\s+$/, "");

  // 1. corta uma string que ficou aberta
  let inString = false;
  let escaped = false;
  let lastSafe = -1;
  // Última vírgula fora de string: é o ponto de corte quando a resposta é
  // cortada no PRIMEIRO campo de texto e ainda não existe nenhum `}` ou `]`
  // para trás. Sem isto, `{"titulo":"pronto","texto":"come` não tinha salvação
  // e a resposta inteira era perdida.
  let ultimaVirgula = -1;
  const stack: string[] = [];
  for (let i = 0; i < result.length; i++) {
    const char = result[i]!;
    if (escaped) { escaped = false; continue; }
    if (char === "\\") { escaped = true; continue; }
    if (char === '"') { inString = !inString; continue; }
    if (inString) continue;
    if (char === "{" || char === "[") stack.push(char);
    else if (char === "}" || char === "]") stack.pop();
    else if (char === ",") ultimaVirgula = i;
    // ponto seguro: fim de um item completo fora de string
    if (char === "}" || char === "]") lastSafe = i;
  }

  const corte = Math.max(lastSafe, ultimaVirgula - 1);
  if (inString && corte >= 0) result = result.slice(0, corte + 1);

  /*
   * 2. remove o pedaço pela metade que sobrou no fim.
   *
   * A primeira expressão engole também o `{` de um item recém-aberto: o corte
   * costuma cair em `..., {"nome":` — com só a vírgula removida sobrava
   * `{"nome":}` depois do fecho, que é inválido do mesmo jeito.
   */
  result = result
    .replace(/,?\s*[{[]?\s*"[^"]*"\s*:\s*$/, "")
    .replace(/,\s*[{[]\s*$/, "")
    .replace(/,\s*$/, "");

  /*
   * 3. fecha o que sobrou aberto, de dentro para fora.
   *
   * A pilha é recontada AGORA, e não durante a primeira varredura: os cortes
   * dos passos 1 e 2 podem ter levado embora chaves que já estavam contadas, e
   * fechar por uma pilha velha acrescentaria fecho a mais.
   */
  const abertos: string[] = [];
  let emTexto = false;
  let fuga = false;
  for (const char of result) {
    if (fuga) { fuga = false; continue; }
    if (char === "\\") { fuga = true; continue; }
    if (char === '"') { emTexto = !emTexto; continue; }
    if (emTexto) continue;
    if (char === "{" || char === "[") abertos.push(char);
    else if (char === "}" || char === "]") abertos.pop();
  }
  for (let i = abertos.length - 1; i >= 0; i--) {
    result += abertos[i] === "{" ? "}" : "]";
  }
  return result;
}

/**
 * Dá para tirar JSON com conteúdo deste texto?
 *
 * O servidor usa para decidir se a resposta de um motor serve antes de
 * entregá-la: motor que responde prosa a um pedido de JSON é tratado como
 * falha e a reserva é chamada, em vez de o aluno receber "fora do formato".
 * Aceita as mesmas sujeiras que o cliente já conserta — cerca de markdown,
 * frase antes, corte no fim —, senão o servidor recusaria resposta boa.
 */
export function pareceJson(texto: string): boolean {
  const limpo = texto.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const inicio = limpo.search(/[{[]/);
  if (inicio < 0) return false;
  const corpo = limpo.slice(inicio);
  for (const candidato of [corpo, corpo.slice(0, corpo.lastIndexOf("}") + 1), repairTruncatedJson(corpo)]) {
    try {
      const valor: unknown = JSON.parse(candidato);
      // `{}` sozinho é o conserto de uma frase com uma chave perdida, não resposta.
      if (valor && typeof valor === "object" && Object.keys(valor).length > 0) return true;
    } catch { /* tenta o próximo candidato */ }
  }
  return false;
}
