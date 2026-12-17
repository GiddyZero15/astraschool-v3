import React, { useState } from "react";
import { Download, ExternalLink, Github, Rocket, Sparkles } from "lucide-react";
import { CRIADOR, NOVIDADES_DA_VERSAO, VERSAO_ATUAL } from "../lib/versao";
import { InterruptorModoCriador } from "./ModoCriador";

/**
 * Aba do criador: a versão, quem criou, o que mudou e os links do projeto.
 * Celular e PC, harmonizada com a identidade e com todos os temas (usa os
 * tokens --nx-* e o raio do tema), em português e inglês.
 */
export function TelaDoCriador() {
  const [idioma, setIdioma] = useState<"pt" | "en">("pt");
  const pt = idioma === "pt";
  return (
    <section className="mt-criador" aria-label={pt ? "Versão do criador" : "Creator version"}>
      <header className="mt-criador-topo">
        <span className="mt-criador-selo"><Sparkles size={14} aria-hidden="true" /> {pt ? "ABA DO CRIADOR" : "CREATOR TAB"}</span>
        <h1>AstraSchool <strong>v{VERSAO_ATUAL}</strong></h1>
        <p>
          {pt
            ? "AstraSchool Mobile (PWA) e AstraSchool PC (local) — mesma versão, celular e computador."
            : "AstraSchool Mobile (PWA) and AstraSchool Desktop (local) — same version, phone and computer."}
        </p>
        <div className="mt-criador-idioma" role="radiogroup" aria-label="Idioma / Language">
          <button type="button" role="radio" aria-checked={pt} className={pt ? "on" : ""} onClick={() => setIdioma("pt")}>Português</button>
          <button type="button" role="radio" aria-checked={!pt} className={!pt ? "on" : ""} onClick={() => setIdioma("en")}>English</button>
        </div>
      </header>

      <div className="mt-criador-cartao">
        <h2>{pt ? "Criado por" : "Created by"}</h2>
        <p className="mt-criador-nome">{CRIADOR.nome}</p>
        <p>{pt ? CRIADOR.papelPt : CRIADOR.papelEn} · {pt ? "criador e diretor do projeto" : "creator and director of the project"}</p>
        <p className="mt-criador-nota">
          {pt
            ? "O AstraSchool nasceu das ideias e decisões do Igor, construído com IA como ferramenta sob a direção dele."
            : "AstraSchool was born from Igor's ideas and decisions, built with AI as a tool under his direction."}
        </p>
      </div>

      <div className="mt-criador-cartao">
        <h2>{pt ? `O que mudou na v${VERSAO_ATUAL}` : `What changed in v${VERSAO_ATUAL}`}</h2>
        <ul>
          {(pt ? NOVIDADES_DA_VERSAO.pt : NOVIDADES_DA_VERSAO.en).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>

      <InterruptorModoCriador idioma={idioma} />

      <div className="mt-criador-links">
        <a href={CRIADOR.repositorio} target="_blank" rel="noreferrer">
          <Github size={18} aria-hidden="true" />
          <span><strong>{pt ? "Repositório do projeto" : "Project repository"}</strong><small>github.com/GiddyZero15/astraschool-v3</small></span>
          <ExternalLink size={15} aria-hidden="true" />
        </a>
        <a href={CRIADOR.instalacao} target="_blank" rel="noreferrer">
          <Download size={18} aria-hidden="true" />
          <span><strong>{pt ? "Instalar no celular" : "Install on your phone"}</strong><small>{pt ? "Guia de instalação Android e iPhone" : "Android and iPhone install guide"}</small></span>
          <ExternalLink size={15} aria-hidden="true" />
        </a>
        <a href={CRIADOR.app} target="_blank" rel="noreferrer">
          <Rocket size={18} aria-hidden="true" />
          <span><strong>{pt ? "Abrir o AstraSchool" : "Open AstraSchool"}</strong><small>giddyzero15.github.io/astraschool-v3</small></span>
          <ExternalLink size={15} aria-hidden="true" />
        </a>
        <a href={CRIADOR.releases} target="_blank" rel="noreferrer">
          <Sparkles size={18} aria-hidden="true" />
          <span><strong>{pt ? "Todas as versões" : "All versions"}</strong><small>{pt ? "Histórico de releases no GitHub" : "Release history on GitHub"}</small></span>
          <ExternalLink size={15} aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
