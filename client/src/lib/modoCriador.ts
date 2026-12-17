import { MOTOR_POR_TAREFA, expirado, type CatalogoDeMotores } from "@shared/liaMotores";
import { lerPerfil, paraRevisar, perfilPreenchido, type Cerebro } from "./cerebro";

/**
 * Modo Criador — "explorar tudo / potencial máximo", com honestidade.
 *
 * O que ele faz de verdade, usando só o que a chave da própria pessoa
 * permite:
 * - pede o motor gratuito mais forte disponível agora (maior contexto,
 *   no ar, conferido no catálogo vivo) em vez do motor rápido da conversa;
 * - leva o contexto mais completo do Cérebro (perfil declarado, lembranças,
 *   conceitos fortes/fracos e revisões vencidas);
 * - pede resposta mais profunda e exploração ampla do tema, com mais
 *   espaço de resposta.
 *
 * O que ele NÃO faz: não fura cota, não desbloqueia modelo pago sem
 * crédito e não promete inteligência ilimitada. O limite continua sendo a
 * chave e a cota da pessoa — cada exploração gasta pedido como qualquer
 * conversa, e pode demorar mais porque o motor é maior.
 */

const CHAVE = "astra-modo-criador-v1";
const ouvintes = new Set<(ligado: boolean) => void>();

export function modoCriadorLigado(): boolean {
  try {
    return localStorage.getItem(CHAVE) === "ligado";
  } catch {
    return false;
  }
}

export function assinarModoCriador(ouvinte: (ligado: boolean) => void): () => void {
  ouvintes.add(ouvinte);
  return () => ouvintes.delete(ouvinte);
}

export function definirModoCriador(ligado: boolean): boolean {
  try {
    localStorage.setItem(CHAVE, ligado ? "ligado" : "desligado");
  } catch {
    // Sem armazenamento, vale só nesta visita.
  }
  ouvintes.forEach((ouvinte) => ouvinte(ligado));
  return ligado;
}

/**
 * O motor gratuito mais forte que a chave alcança agora: no ar, não
 * expirado, contexto de modelo grande; entre eles, o de maior contexto
 * (e melhor disponibilidade). Sem catálogo, o Profundo medido do projeto.
 * Nunca devolve modelo pago: só `:free` entra.
 */
export function motorMaisForte(catalogo: CatalogoDeMotores | null, agora = Date.now()): string {
  const candidatos = (catalogo?.motores ?? [])
    .filter(
      (m) =>
        m.id.endsWith(":free") &&
        m.saude === "no-ar" &&
        !expirado(m.expiraEm, agora) &&
        (m.contexto ?? 0) >= 128_000,
    )
    .sort((a, b) => (b.contexto ?? 0) - (a.contexto ?? 0) || (b.uptime ?? 0) - (a.uptime ?? 0));
  return candidatos[0]?.id ?? MOTOR_POR_TAREFA.reasoning;
}

/** Contexto mais completo do Cérebro para a exploração máxima. */
export function contextoCompletoDoCerebro(c: Cerebro, agora = Date.now()): string {
  const perfil = lerPerfil(c.perfil);
  const lembrancas = [...c.lembrancas]
    .filter((l) => l.peso >= 0.15)
    .sort((a, b) => b.peso - a.peso || b.reforcadaEm - a.reforcadaEm)
    .slice(0, 20);
  const medidos = c.conceitos.filter((k) => k.vezes > 0);
  const fortes = medidos.filter((k) => k.dominio >= 85).sort((a, b) => b.dominio - a.dominio).slice(0, 12);
  const fracos = medidos.filter((k) => k.dominio < 55).sort((a, b) => a.dominio - b.dominio).slice(0, 12);
  const vencidos = paraRevisar(c, agora).slice(0, 8);
  const linhas = [
    perfilPreenchido(perfil) ? "Perfil declarado do aluno:" : "",
    perfil.objetivo ? `- objetivo: ${perfil.objetivo}` : "",
    perfil.minutosPorDia ? `- tempo de estudo: cerca de ${perfil.minutosPorDia} min/dia` : "",
    perfil.jeitoDeAprender ? `- jeito de aprender: ${perfil.jeitoDeAprender}` : "",
    perfil.prazo ? `- prazo: ${perfil.prazo}` : "",
    lembrancas.length ? "Lembranças da LIA sobre o aluno:" : "",
    ...lembrancas.map((l) => `- [${l.tipo}${l.area ? `, ${l.area}` : ""}] ${l.texto}`),
    fortes.length ? `- já domina: ${fortes.map((k) => k.nome).join(", ")}` : "",
    fracos.length ? `- ainda fraco: ${fracos.map((k) => `${k.nome} (${k.dominio}%)`).join(", ")}` : "",
    vencidos.length ? `- revisão vencida: ${vencidos.map((k) => k.nome).join(", ")}` : "",
  ].filter(Boolean);
  return linhas.join("\n");
}

/** Instrução de exploração ampla — profundidade sem promessa falsa. */
export const INSTRUCAO_EXPLORACAO_MAXIMA =
  "MODO CRIADOR — EXPLORAR TUDO: explore o tema no potencial máximo que este motor permite. " +
  "Vá fundo: fundamentos, porquês, trade-offs, casos extremos, conexões com o que o aluno já estudou, " +
  "caminhos alternativos e próximos passos práticos. Organize em seções claras, seja concreto e honesto " +
  "sobre incerteza — nunca invente dado nem prometa resultado. Profundidade de verdade vale mais que tamanho.";
