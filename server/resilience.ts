/**
 * Rede de segurança do processo.
 *
 * O padrão do Node para uma promessa rejeitada sem tratamento é encerrar o
 * processo. Num servidor de nuvem isso é aceitável: um supervisor reinicia em
 * segundos. Aqui não existe supervisor nenhum — o servidor é a janela preta que
 * o aluno abriu com dois cliques. Quando ele morre, o app simplesmente some, e
 * quem está estudando vê "não foi possível conectar" sem nenhuma explicação.
 *
 * Aconteceu de verdade: recarregar a página enquanto a LIA respondia abortava a
 * chamada, a rejeição subia sem dono e derrubava tudo.
 *
 * Registrar o problema e seguir vivo é melhor do que sumir em silêncio. Isto
 * não substitui tratar o erro no lugar certo — é o que impede que uma falha
 * esquecida custe a sessão de estudo inteira.
 */

type Logger = Pick<Console, "warn">;

export function describeFailure(reason: unknown): string {
  if (reason instanceof Error) return reason.message || reason.name;
  return String(reason);
}

export function guardAgainstCrashes(process: NodeJS.EventEmitter, logger: Logger = console): void {
  process.on("unhandledRejection", (reason: unknown) => {
    logger.warn(`[servidor] promessa rejeitada sem tratamento (o app continua no ar): ${describeFailure(reason)}`);
  });
  process.on("uncaughtException", (error: unknown) => {
    logger.warn(`[servidor] erro não tratado (o app continua no ar): ${describeFailure(error)}`);
  });
}
