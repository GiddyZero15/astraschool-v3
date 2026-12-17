/**
 * Primeira abertura guiada e lembrete de backup.
 *
 * Quem recebe o link não pode cair numa tela cheia de ferramentas sem saber
 * por onde começar: chave própria, instalar no celular e primeiro módulo,
 * em três passos que dá para pular. Quem já usa não é travado — o guia só
 * aparece para quem ainda não tem chave nem diagnóstico, e some para sempre
 * depois de concluído ou dispensado neste aparelho.
 *
 * O lembrete de backup protege o que mora só no aparelho: se faz tempo que
 * a pessoa não exporta (ou nunca exportou e já tem estudo guardado), o app
 * avisa — sem gastar nenhum pedido da cota, é só conta de data local.
 */

const CHAVE_GUIA = "astra-guia-v1";
const CHAVE_ULTIMO_BACKUP = "astra-ultimo-backup-v1";
const CHAVE_LEMBRETE_DISPENSADO = "astra-lembrete-backup-v1";

const DIA = 24 * 60 * 60 * 1000;
/** Depois de quantos dias sem backup o lembrete volta a aparecer. */
export const DIAS_PARA_LEMBRAR_BACKUP = 14;

function lerNumero(chave: string): number | null {
  try {
    const valor = Number(localStorage.getItem(chave));
    return Number.isFinite(valor) && valor > 0 ? valor : null;
  } catch {
    return null;
  }
}

function gravar(chave: string, valor: string): void {
  try {
    localStorage.setItem(chave, valor);
  } catch {
    // Sem armazenamento, o guia pode reaparecer; a tela não quebra.
  }
}

/** O guia já foi concluído ou dispensado neste aparelho? */
export function guiaConcluido(): boolean {
  try {
    return localStorage.getItem(CHAVE_GUIA) === "feito";
  } catch {
    return false;
  }
}

export function concluirGuia(): void {
  gravar(CHAVE_GUIA, "feito");
}

/**
 * Mostrar a primeira abertura guiada?
 * Só para quem chegou agora: sem guia concluído, sem chave e sem
 * diagnóstico. Quem já usa (tem chave ou perfil) nunca é travado.
 */
export function deveMostrarGuia(entrada: { temChave: boolean; temDiagnostico: boolean }): boolean {
  if (guiaConcluido()) return false;
  return !entrada.temChave && !entrada.temDiagnostico;
}

/** Quando a pessoa exportou backup pela última vez neste aparelho. */
export function ultimoBackupEm(): number | null {
  return lerNumero(CHAVE_ULTIMO_BACKUP);
}

/** Registra a exportação — chamado pela tela Seus dados ao baixar. */
export function registrarBackup(agora = Date.now()): void {
  gravar(CHAVE_ULTIMO_BACKUP, String(agora));
}

export function dispensarLembreteDeBackup(agora = Date.now()): void {
  gravar(CHAVE_LEMBRETE_DISPENSADO, String(agora));
}

/**
 * Lembrar de exportar backup?
 * Só quando já existe estudo para perder e faz tempo do último backup
 * (ou nunca houve). Dispensar cala o lembrete pelo mesmo período.
 * Nenhum pedido da cota é gasto: é só data guardada no aparelho.
 */
export function deveLembrarBackup(
  entrada: { temEstudoGuardado: boolean },
  agora = Date.now(),
): boolean {
  if (!entrada.temEstudoGuardado) return false;
  const ultimo = ultimoBackupEm();
  if (ultimo !== null && agora - ultimo < DIAS_PARA_LEMBRAR_BACKUP * DIA) return false;
  const dispensado = lerNumero(CHAVE_LEMBRETE_DISPENSADO);
  if (dispensado !== null && agora - dispensado < DIAS_PARA_LEMBRAR_BACKUP * DIA) return false;
  return true;
}

/** "há 3 dias", "hoje", "nunca" — para o texto do lembrete. */
export function textoDoUltimoBackup(agora = Date.now()): string {
  const ultimo = ultimoBackupEm();
  if (ultimo === null) return "você ainda não exportou nenhum backup neste aparelho";
  const dias = Math.floor((agora - ultimo) / DIA);
  if (dias <= 0) return "seu último backup foi hoje";
  if (dias === 1) return "seu último backup foi ontem";
  return `seu último backup foi há ${dias} dias`;
}
