import { useEffect, useState } from "react";
import type { CatalogoDeMotores } from "@shared/liaMotores";

/**
 * O catálogo vivo de motores, do ponto de vista da tela.
 *
 * Quem consulta o OpenRouter é o servidor (server/motoresCatalogo.ts); aqui só
 * se pede a ele. Um estado só, compartilhado: a janela "Motor da LIA" e o
 * Atlas mostram a mesma lista, e atualizar num atualiza no outro.
 */

type Estado = { catalogo: CatalogoDeMotores | null; carregando: boolean; erro: string | null };

let estado: Estado = { catalogo: null, carregando: false, erro: null };
const ouvintes: Array<(e: Estado) => void> = [];

function mudar(parcial: Partial<Estado>) {
  estado = { ...estado, ...parcial };
  for (const ouvinte of ouvintes) ouvinte(estado);
}

let emCurso: Promise<void> | null = null;

/** Busca a lista. Com `atualizar`, pede ao servidor para reconsultar o OpenRouter agora. */
export function carregarMotores(atualizar = false): Promise<void> {
  if (emCurso) return emCurso;
  mudar({ carregando: true, erro: null });
  emCurso = (async () => {
    try {
      const resposta = await fetch(`/api/lia/motores${atualizar ? "?atualizar=1" : ""}`);
      const dados = (await resposta.json().catch(() => ({}))) as CatalogoDeMotores & { error?: string };
      if (!resposta.ok) throw new Error(dados.error || "Não consegui buscar a lista de motores agora.");
      mudar({ catalogo: dados, erro: dados.erro ?? null });
    } catch (erro) {
      const mensagem = erro instanceof TypeError
        ? "Não consegui falar com o ASTRASCHOOL nesta máquina. Veja se a janela preta do atalho continua aberta."
        : erro instanceof Error ? erro.message : "Não consegui buscar a lista de motores agora.";
      mudar({ erro: mensagem });
    } finally {
      mudar({ carregando: false });
      emCurso = null;
    }
  })();
  return emCurso;
}

/** A lista, viva: carrega na primeira vez que alguém olha e acompanha as atualizações. */
export function useMotores(): Estado & { atualizar: () => void } {
  const [atual, setAtual] = useState(estado);
  useEffect(() => {
    ouvintes.push(setAtual);
    if (!estado.catalogo && !estado.carregando) void carregarMotores();
    return () => {
      const i = ouvintes.indexOf(setAtual);
      if (i >= 0) ouvintes.splice(i, 1);
    };
  }, []);
  return { ...atual, atualizar: () => void carregarMotores(true) };
}

/** "há 3 min", "agora há pouco" — para o aluno saber se a lista é de agora. */
export function idadeDaLista(atualizadoEm: number, agora = Date.now()): string {
  const minutos = Math.floor((agora - atualizadoEm) / 60_000);
  if (minutos < 1) return "agora há pouco";
  if (minutos < 60) return `há ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  return `há ${horas} h`;
}

/** "262k", "1M" — o tamanho do contexto do jeito curto. */
export function contextoCurto(tokens: number | null): string {
  if (!tokens) return "—";
  if (tokens >= 1_000_000) return `${Math.round(tokens / 100_000) / 10}M`.replace(".0M", "M");
  return `${Math.round(tokens / 1000)}k`;
}

/** "31/10" a partir de "2026-10-31". */
export function dataCurta(iso: string): string {
  const [, mes, dia] = iso.slice(0, 10).split("-");
  return dia && mes ? `${dia}/${mes}` : iso;
}
