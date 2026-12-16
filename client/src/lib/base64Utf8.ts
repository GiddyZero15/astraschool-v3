/**
 * Base64 que sobrevive a acento e cedilha.
 *
 * `btoa` só aceita caractere de 0 a 255, e "Decisões" já estoura isso. O texto
 * vira bytes UTF-8 antes, e volta a ser texto na leitura — sem isso qualquer
 * ponte (Atlas → LIA, Construtor de projeto → LIA) quebraria justamente nos
 * módulos em português.
 */
export function paraBase64(valor: string): string {
  const bytes = new TextEncoder().encode(valor);
  let bruto = "";
  // Byte a byte de propósito: `String.fromCharCode(...bytes)` estoura a pilha
  // de chamada num módulo grande, e o espalhamento do Uint8Array não compila
  // no alvo deste tsconfig.
  for (let i = 0; i < bytes.length; i++) bruto += String.fromCharCode(bytes[i]!);
  return btoa(bruto).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function deBase64(valor: string): string {
  const normalizado = valor.replace(/-/g, "+").replace(/_/g, "/");
  const bruto = atob(normalizado.padEnd(Math.ceil(normalizado.length / 4) * 4, "="));
  const bytes = Uint8Array.from(bruto, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
