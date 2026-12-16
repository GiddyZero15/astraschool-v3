/**
 * Contas puras do painel do redesenho.
 *
 * Ficam fora dos componentes porque são o que pode dar errado em silêncio:
 * uma semana desenhada com o dia trocado, um radar com o polígono fora de
 * ordem ou um código de módulo repetido passam despercebidos na tela e não
 * passam num teste.
 */

/** Segunda a domingo, como a tela mostra. */
export const DIAS_DA_SEMANA = ["SEG", "TER", "QUA", "QUI", "SEX", "SÁB", "DOM"] as const;

/** Índice 0–6 com a semana começando na segunda (o `getDay` começa no domingo). */
export function indiceDaSemana(data: Date): number {
  return (data.getDay() + 6) % 7;
}

function mesmoDia(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/**
 * Quais dias desta semana já tiveram estudo.
 *
 * O progresso guarda só a sequência e o último dia estudado, então os dias são
 * deduzidos contando para trás a partir dele. É o máximo que os dados
 * permitem afirmar — pintar a semana inteira de aceso seria inventar.
 */
export function semanaDeEstudo(
  progresso: { streak: number; lastStudyDate: string | null },
  hoje = new Date(),
): boolean[] {
  const semana = [false, false, false, false, false, false, false];
  if (!progresso.lastStudyDate || progresso.streak <= 0) return semana;

  // A data vem como AAAA-MM-DD; `new Date(texto)` leria como UTC e, à noite,
  // acenderia o dia seguinte.
  const partes = progresso.lastStudyDate.split("-").map(Number);
  if (partes.length !== 3 || partes.some((n) => !Number.isFinite(n))) return semana;
  const ultimo = new Date(partes[0]!, partes[1]! - 1, partes[2]!);

  const segunda = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  segunda.setDate(segunda.getDate() - indiceDaSemana(hoje));

  for (let i = 0; i < progresso.streak; i++) {
    const dia = new Date(ultimo.getFullYear(), ultimo.getMonth(), ultimo.getDate() - i);
    if (dia < segunda) break;
    for (let d = 0; d < 7; d++) {
      const candidato = new Date(segunda.getFullYear(), segunda.getMonth(), segunda.getDate() + d);
      if (mesmoDia(candidato, dia)) semana[d] = true;
    }
  }
  return semana;
}

/**
 * Vértices do radar, um por área, na ordem em que foram informadas.
 *
 * O primeiro fica no topo e os demais seguem em sentido horário: começar em
 * outro ângulo faria o desenho girar a cada área nova.
 */
export function radarPontos(valores: number[], raio = 70): string {
  if (!valores.length) return "";
  return valores
    .map((valor, i) => {
      const angulo = (i / valores.length) * Math.PI * 2 - Math.PI / 2;
      const distancia = (Math.max(0, Math.min(100, valor)) / 100) * raio;
      const x = Math.round(Math.cos(angulo) * distancia * 10) / 10;
      const y = Math.round(Math.sin(angulo) * distancia * 10) / 10;
      return `${x},${y}`;
    })
    .join(" ");
}

/** Raios do radar, para o fundo de teia. */
export function radarEixos(quantidade: number, raio = 80): Array<{ x: number; y: number }> {
  return Array.from({ length: quantidade }, (_, i) => {
    const angulo = (i / quantidade) * Math.PI * 2 - Math.PI / 2;
    return {
      x: Math.round(Math.cos(angulo) * raio * 10) / 10,
      y: Math.round(Math.sin(angulo) * raio * 10) / 10,
    };
  });
}

/** Uma letra para o avatar. "?" enquanto o aluno não disser o nome. */
export function inicial(nome: string): string {
  const limpo = nome.trim();
  return limpo ? limpo.slice(0, 1).toUpperCase() : "?";
}

/**
 * O código do módulo — "MOD.03·B · PYTHON".
 *
 * Numeração é a posição na biblioteca, e a letra vem do nível: é um rótulo de
 * telemetria, não um identificador guardado. Serve para o aluno se orientar na
 * grade sem ter que ler o título inteiro.
 */
export function codigoDoModulo(posicao: number, nivel: string, linguagem: string): string {
  const numero = `${Math.max(1, posicao + 1)}`.padStart(2, "0");
  const texto = nivel.toLocaleLowerCase("pt-BR");
  const letra = texto.includes("especialista") ? "D" : texto.includes("avanç") ? "C" : texto.includes("interm") ? "B" : "A";
  return `MOD.${numero}·${letra} · ${linguagem.toLocaleUpperCase("pt-BR")}`;
}

/** "14:32:08" — a hora da barra de estado. */
export function relogio(agora = new Date()): string {
  const dois = (n: number) => `${n}`.padStart(2, "0");
  return `${dois(agora.getHours())}:${dois(agora.getMinutes())}:${dois(agora.getSeconds())}`;
}

/** "há 12s", "há 4min", "há 2h" — quando a última resposta da LIA chegou. */
export function desdeQuando(quando: number, agora = Date.now()): string {
  const segundos = Math.max(0, Math.round((agora - quando) / 1000));
  if (segundos < 60) return `há ${segundos}s`;
  if (segundos < 3600) return `há ${Math.round(segundos / 60)}min`;
  return `há ${Math.round(segundos / 3600)}h`;
}

/**
 * Quanto da sessão já passou, em "08:32".
 *
 * Conta do momento em que a aba foi aberta. Guardar isso entre visitas daria
 * um número que não corresponde a tempo de estudo nenhum.
 */
export function duracaoDaSessao(desde: number, agora = Date.now()): string {
  const total = Math.max(0, Math.floor((agora - desde) / 1000));
  const dois = (n: number) => `${n}`.padStart(2, "0");
  return `${dois(Math.floor(total / 60))}:${dois(total % 60)}`;
}
