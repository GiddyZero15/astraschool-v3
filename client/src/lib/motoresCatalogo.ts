import { useEffect, useState } from "react";
import type { CatalogoDeMotores } from "@shared/liaMotores";
import { buscarCatalogoOpenRouter } from "@shared/motoresCatalogoCore";
import { MODO_INDEPENDENTE } from "./runtimeMode";

/**
 * O catálogo vivo de motores, do ponto de vista da tela.
 *
 * No PC quem consulta é o servidor local. No celular independente, a consulta
 * pública vai direto ao OpenRouter — sem chave e sem gastar cota de modelo —
 * e fica guardada neste aparelho por 15 minutos.
 */

type Estado = { catalogo: CatalogoDeMotores | null; carregando: boolean; erro: string | null };

const CHAVE_DO_CACHE = "astraschool.motores.catalogo";
const VALIDADE_MS = 15 * 60_000;
const INTERVALO_MINIMO_MS = 20_000;

function catalogoGuardado(): CatalogoDeMotores | null {
  if (typeof window === "undefined") return null;
  try {
    const dados = JSON.parse(window.localStorage.getItem(CHAVE_DO_CACHE) ?? "null") as CatalogoDeMotores | null;
    return dados && Array.isArray(dados.motores) && typeof dados.atualizadoEm === "number" ? dados : null;
  } catch {
    return null;
  }
}

let estado: Estado = { catalogo: MODO_INDEPENDENTE ? catalogoGuardado() : null, carregando: false, erro: null };
const ouvintes: Array<(e: Estado) => void> = [];

function mudar(parcial: Partial<Estado>) {
  estado = { ...estado, ...parcial };
  for (const ouvinte of ouvintes) ouvinte(estado);
}

export function catalogoDeMotoresAtual(): CatalogoDeMotores | null {
  return estado.catalogo;
}

let emCurso: Promise<void> | null = null;
let ultimaConsultaDireta = 0;

async function buscarCatalogo(atualizar: boolean): Promise<CatalogoDeMotores> {
  if (!MODO_INDEPENDENTE) {
    const resposta = await fetch(`/api/lia/motores${atualizar ? "?atualizar=1" : ""}`);
    const dados = (await resposta.json().catch(() => ({}))) as CatalogoDeMotores & { error?: string };
    if (!resposta.ok) throw new Error(dados.error || "Não consegui buscar a lista de motores agora.");
    return dados;
  }

  const guardado = estado.catalogo ?? catalogoGuardado();
  const fresco = guardado && Date.now() - guardado.atualizadoEm < VALIDADE_MS;
  const podeForcar = Date.now() - ultimaConsultaDireta > INTERVALO_MINIMO_MS;
  if (guardado && fresco && (!atualizar || !podeForcar)) return guardado;

  ultimaConsultaDireta = Date.now();
  try {
    const catalogo = await buscarCatalogoOpenRouter();
    try {
      window.localStorage.setItem(CHAVE_DO_CACHE, JSON.stringify(catalogo));
    } catch {
      // Sem espaço para o cache, a lista desta abertura continua valendo.
    }
    return catalogo;
  } catch (erro) {
    if (guardado) return { ...guardado, erro: "Não consegui falar com o OpenRouter agora; mostrando a última lista guardada neste aparelho." };
    throw erro;
  }
}

/** Busca a lista; `atualizar` força uma nova consulta quando o intervalo permite. */
export function carregarMotores(atualizar = false): Promise<void> {
  if (emCurso) return emCurso;
  mudar({ carregando: true, erro: null });
  emCurso = (async () => {
    try {
      const dados = await buscarCatalogo(atualizar);
      mudar({ catalogo: dados, erro: dados.erro ?? null });
    } catch (erro) {
      const mensagem = MODO_INDEPENDENTE
        ? "Não consegui buscar a lista de motores no OpenRouter. A LIA ainda tenta os motores conhecidos; confira a internet para atualizar a lista."
        : erro instanceof TypeError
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
    const velho = !estado.catalogo || Date.now() - estado.catalogo.atualizadoEm >= VALIDADE_MS;
    if (velho && !estado.carregando) void carregarMotores();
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
