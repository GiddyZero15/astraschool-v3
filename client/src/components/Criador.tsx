import React, { useRef, useState } from "react";
import {
  ArrowUpRight,
  Download,
  Github,
  History,
  Monitor,
  Rocket,
  Smartphone,
} from "lucide-react";
import { CRIADOR, NOVIDADES_DA_VERSAO, VERSAO_ATUAL } from "../lib/versao";
import { InterruptorModoCriador } from "./ModoCriador";
import { EspacoGdz } from "./Gdz";
import "./criador.css";

/**
 * Área do criador — a placa do GiddyZero15 dentro do AstraSchool.
 *
 * Identidade própria (criador.css): trilho de listras azuis à esquerda,
 * fio de neon roxo à direita, fundo azul-marinho fixo em todos os temas
 * e contraste medido (WCAG AA). É aqui que mora o GDZ, o gerador vivo:
 * ele entra emoldurado na própria seção, sem mudar a ligação com o
 * EspacoGdz. Conteúdo: versão, assinatura do criador, novidades PT/EN,
 * GDZ, Modo Criador e os links do projeto. Celular e PC.
 *
 * Crédito só dele: GiddyZero15 — Igor Lima Oliveira, desenvolvedor solo.
 */

const TEXTOS = {
  pt: {
    area: "Área do criador",
    selo: "ÁREA DO CRIADOR",
    versaoAtual: "versão atual",
    sub: (
      <>
        A mesma versão no celular e no computador — e é aqui que mora o{" "}
        <strong>GDZ, o gerador vivo</strong>: peça uma ferramenta, um bloco
        ou um plugin e ele nasce dentro da caixa.
      </>
    ),
    plataformas: ["Mobile (PWA)", "PC (local)"],
    atalhos: ["Novidades", "GDZ", "Modo Criador", "Links"],
    assinaturaRotulo: "Criado por",
    papel: CRIADOR.papelPt,
    assinaturaFrase:
      "Projeto solo: ideia, direção, código e decisões de uma pessoa só, do primeiro rascunho a esta versão.",
    novidadesTitulo: `O que mudou na v${VERSAO_ATUAL}`,
    novidadesSub:
      "O resumo desta versão, direto da fonte. O histórico completo fica nas releases do projeto.",
    gdzTitulo: "GDZ — o gerador vivo",
    gdzSub:
      "O lugar dele é aqui, na área do criador. Cria, recria e apaga ferramentas, blocos e plugins dentro de uma caixa isolada — nada roda fora dela.",
    gdzBarra: "GDZ · gerador vivo",
    gdzBarraNota: "mora nesta área — abra, peça, veja nascer",
    modoTitulo: "Modo Criador",
    modoSub:
      "Explorar tudo, no potencial máximo que a sua chave alcança — sem furar cota e sem prometer o que a chave não entrega.",
    linksTitulo: "Links do projeto",
    linksSub: "Repositório, instalação, o app aberto e o histórico de versões.",
    links: [
      {
        titulo: "Repositório do projeto",
        detalhe: "github.com/GiddyZero15/astraschool-v3",
      },
      {
        titulo: "Instalar no celular",
        detalhe: "Guia de instalação para Android e iPhone",
      },
      {
        titulo: "Abrir o AstraSchool",
        detalhe: "giddyzero15.github.io/astraschool-v3",
      },
      {
        titulo: "Todas as versões",
        detalhe: "Histórico de releases no GitHub",
      },
    ],
    rodapePapel: "desenvolvedor solo",
  },
  en: {
    area: "Creator area",
    selo: "CREATOR AREA",
    versaoAtual: "current version",
    sub: (
      <>
        The same version on phone and computer — and this is where{" "}
        <strong>GDZ, the living generator</strong>, lives: ask for a tool, a
        block or a plugin and it is born inside the box.
      </>
    ),
    plataformas: ["Mobile (PWA)", "Desktop (local)"],
    atalhos: ["What's new", "GDZ", "Creator Mode", "Links"],
    assinaturaRotulo: "Created by",
    papel: CRIADOR.papelEn,
    assinaturaFrase:
      "A solo project: idea, direction, code and decisions from one person alone, from the first draft to this version.",
    novidadesTitulo: `What changed in v${VERSAO_ATUAL}`,
    novidadesSub:
      "This version's summary, straight from the source. The full history lives in the project releases.",
    gdzTitulo: "GDZ — the living generator",
    gdzSub:
      "Its place is here, in the creator area. It creates, recreates and deletes tools, blocks and plugins inside an isolated box — nothing runs outside it.",
    gdzBarra: "GDZ · living generator",
    gdzBarraNota: "lives in this area — open it, ask, watch it be born",
    modoTitulo: "Creator Mode",
    modoSub:
      "Explore everything, at the maximum potential your key reaches — without bypassing quota or promising what the key cannot deliver.",
    linksTitulo: "Project links",
    linksSub: "Repository, installation, the live app and the version history.",
    links: [
      {
        titulo: "Project repository",
        detalhe: "github.com/GiddyZero15/astraschool-v3",
      },
      {
        titulo: "Install on your phone",
        detalhe: "Android and iPhone install guide",
      },
      {
        titulo: "Open AstraSchool",
        detalhe: "giddyzero15.github.io/astraschool-v3",
      },
      {
        titulo: "All versions",
        detalhe: "Release history on GitHub",
      },
    ],
    rodapePapel: "solo developer",
  },
} as const;

const LINKS = [
  { href: CRIADOR.repositorio, Icone: Github },
  { href: CRIADOR.instalacao, Icone: Download },
  { href: CRIADOR.app, Icone: Rocket },
  { href: CRIADOR.releases, Icone: History },
] as const;

export function TelaDoCriador() {
  const [idioma, setIdioma] = useState<"pt" | "en">("pt");
  const t = TEXTOS[idioma];
  const novidadesRef = useRef<HTMLElement>(null);
  const gdzRef = useRef<HTMLElement>(null);
  const modoRef = useRef<HTMLElement>(null);
  const linksRef = useRef<HTMLElement>(null);
  const secoes = [novidadesRef, gdzRef, modoRef, linksRef];

  const irPara = (indice: number) => {
    const alvo = secoes[indice]?.current;
    if (!alvo) return;
    const reduzir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    alvo.scrollIntoView({ behavior: reduzir ? "auto" : "smooth", block: "start" });
  };

  return (
    <section className="cr" aria-label={t.area} lang={idioma === "pt" ? "pt-BR" : "en"}>
      <div className="cr-trilho cr-trilho--listras" aria-hidden="true" />
      <div className="cr-trilho cr-trilho--neon" aria-hidden="true" />

      <div className="cr-miolo">
        <header className="cr-hero">
          <div className="cr-hero-linha">
            <span className="cr-selo">{t.selo}</span>
            <div className="cr-idioma" role="radiogroup" aria-label="Idioma / Language">
              <button
                type="button"
                role="radio"
                aria-checked={idioma === "pt"}
                className={idioma === "pt" ? "on" : ""}
                onClick={() => setIdioma("pt")}
              >
                Português
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={idioma === "en"}
                className={idioma === "en" ? "on" : ""}
                onClick={() => setIdioma("en")}
              >
                English
              </button>
            </div>
          </div>

          <h1 className="cr-titulo">
            AstraSchool
            <span className="cr-versao">
              <small>{t.versaoAtual}</small>
              <strong>v{VERSAO_ATUAL}</strong>
            </span>
          </h1>

          <p className="cr-hero-sub">{t.sub}</p>

          <div className="cr-plataformas">
            <span>
              <Smartphone size={16} aria-hidden="true" /> {t.plataformas[0]}
            </span>
            <span>
              <Monitor size={16} aria-hidden="true" /> {t.plataformas[1]}
            </span>
          </div>

          <nav className="cr-atalhos" aria-label={t.area}>
            {t.atalhos.map((rotulo, i) => (
              <button key={rotulo} type="button" onClick={() => irPara(i)}>
                <b aria-hidden="true">{String(i + 1).padStart(2, "0")}</b>
                {rotulo}
              </button>
            ))}
          </nav>
        </header>

        <div className="cr-assinatura">
          <div className="cr-monograma" aria-hidden="true">
            GZ
          </div>
          <div className="cr-assinatura-texto">
            <span className="cr-assinatura-rotulo">{t.assinaturaRotulo}</span>
            <p className="cr-assinatura-nome">{CRIADOR.nome}</p>
            <p className="cr-assinatura-papel">{t.papel}</p>
            <p className="cr-assinatura-frase">{t.assinaturaFrase}</p>
          </div>
        </div>

        <section className="cr-secao" ref={novidadesRef} aria-labelledby="cr-novidades-titulo">
          <div className="cr-secao-topo">
            <span className="cr-indice" aria-hidden="true">
              01
            </span>
            <h2 id="cr-novidades-titulo">{t.novidadesTitulo}</h2>
            <p>{t.novidadesSub}</p>
          </div>
          <ol className="cr-novidades">
            {NOVIDADES_DA_VERSAO[idioma].map((item, i) => (
              <li key={item}>
                <span className="cr-num" aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <p>{item}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="cr-secao" ref={gdzRef} aria-labelledby="cr-gdz-titulo">
          <div className="cr-secao-topo">
            <span className="cr-indice" aria-hidden="true">
              02
            </span>
            <h2 id="cr-gdz-titulo">{t.gdzTitulo}</h2>
            <p>{t.gdzSub}</p>
          </div>
          <div className="cr-gdz-moldura">
            <div className="cr-gdz-barra">
              <span className="cr-gdz-ponto" aria-hidden="true" />
              <strong>{t.gdzBarra}</strong>
              <span>{t.gdzBarraNota}</span>
            </div>
            <EspacoGdz idioma={idioma} />
          </div>
        </section>

        <section className="cr-secao" ref={modoRef} aria-labelledby="cr-modo-titulo">
          <div className="cr-secao-topo">
            <span className="cr-indice" aria-hidden="true">
              03
            </span>
            <h2 id="cr-modo-titulo">{t.modoTitulo}</h2>
            <p>{t.modoSub}</p>
          </div>
          <InterruptorModoCriador idioma={idioma} />
        </section>

        <section className="cr-secao" ref={linksRef} aria-labelledby="cr-links-titulo">
          <div className="cr-secao-topo">
            <span className="cr-indice" aria-hidden="true">
              04
            </span>
            <h2 id="cr-links-titulo">{t.linksTitulo}</h2>
            <p>{t.linksSub}</p>
          </div>
          <div className="cr-links">
            {LINKS.map(({ href, Icone }, i) => (
              <a key={href} href={href} target="_blank" rel="noreferrer">
                <span className="cr-link-icone">
                  <Icone size={21} aria-hidden="true" />
                </span>
                <span className="cr-link-texto">
                  <strong>{t.links[i].titulo}</strong>
                  <small>{t.links[i].detalhe}</small>
                </span>
                <ArrowUpRight size={18} aria-hidden="true" />
              </a>
            ))}
          </div>
        </section>

        <footer className="cr-rodape">
          <span>
            <b>{CRIADOR.nome}</b> · {t.rodapePapel}
          </span>
          <span className="cr-rodape-listras" aria-hidden="true" />
          <span>AstraSchool v{VERSAO_ATUAL}</span>
        </footer>
      </div>
    </section>
  );
}
