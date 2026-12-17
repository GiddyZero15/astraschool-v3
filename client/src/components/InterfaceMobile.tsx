import React, { useEffect, useMemo, useState } from "react";
import {
  BarChart3, BookOpen, Brain, CalendarDays, ChevronLeft, Compass, FileCode2,
  Hammer, Home, Menu, MessageCircle, NotebookPen, Braces, Search, SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { ArteDaArea } from "./ArteDaArea";
import { AREAS_DE_ESTUDO, ORDEM_DAS_AREAS, areaDoCurso, type AreaId } from "../lib/areas";
import { loadCourses } from "../lib/courseBuilder";
import { getProfile, getProgress } from "../lib/learner";
import { cerebroAtual, assinarCerebro, paraRevisar } from "../lib/cerebro";
import { TEMAS, escolherTema, type TemaId } from "../lib/temas";
import { inicial } from "../lib/painel";
import { StatsPanel } from "./StatsPanel";
import type { DestinoDaAula } from "./Hoje";

/**
 * A casca da interface nova (tema Meta) sobre as funções reais.
 *
 * Nada aqui é dado de exemplo: a busca procura nos módulos de verdade, os
 * círculos das áreas mostram o progresso real de cada uma, a navegação
 * inferior leva às telas que já existem e a tela Mais reúne todas as
 * ferramentas sem cortar nenhuma. Fora do tema Meta no celular, o CSS
 * esconde esta casca e o desenho original segue idêntico.
 */

export type AbaMobile = "inicio" | "estudar" | "lia" | "progresso" | "mais";

/** Progresso real de uma área: aulas concluídas sobre o total dos módulos dela. */
export function progressoDaArea(area: AreaId): { feitas: number; total: number; fracao: number } {
  const concluidas = new Set(getProgress().completed);
  let feitas = 0;
  let total = 0;
  for (const curso of loadCourses()) {
    if (areaDoCurso(curso) !== area || curso.arquivado) continue;
    for (const unidade of curso.units) {
      for (const aula of unidade.lessons) {
        total += 1;
        if (concluidas.has(aula.id)) feitas += 1;
      }
    }
  }
  return { feitas, total, fracao: total ? feitas / total : 0 };
}

type ResultadoBusca = { curso: string; aula: string; destino: DestinoDaAula };

/** Busca de verdade nos módulos e aulas salvos neste aparelho. */
export function buscarNosModulos(termo: string, limite = 8): ResultadoBusca[] {
  const busca = termo.trim().toLocaleLowerCase("pt-BR");
  if (busca.length < 2) return [];
  const resultados: ResultadoBusca[] = [];
  for (const curso of loadCourses()) {
    if (curso.arquivado) continue;
    for (const unidade of curso.units) {
      for (const aula of unidade.lessons) {
        if (`${curso.title} ${aula.title}`.toLocaleLowerCase("pt-BR").includes(busca)) {
          resultados.push({
            curso: curso.title,
            aula: aula.title,
            destino: { area: areaDoCurso(curso), courseId: curso.id, lessonId: aula.id, aba: "aprender" },
          });
          if (resultados.length >= limite) return resultados;
        }
      }
    }
  }
  return resultados;
}

export function TopoMobile({
  nome,
  onAbrirAula,
  onAbrirConfig,
  onIrPara,
  onAbrirArea,
}: {
  nome: string;
  onAbrirAula: (destino: DestinoDaAula) => void;
  onAbrirConfig: () => void;
  onIrPara: (aba: AbaMobile) => void;
  onAbrirArea: (area: AreaId) => void;
}) {
  const [termo, setTermo] = useState("");
  const resultados = useMemo(() => buscarNosModulos(termo), [termo]);

  return (
    <div className="mt-topo">
      <div className="mt-topo-linha">
        <button className="mt-avatar" onClick={() => onIrPara("mais")} aria-label="Seu espaço e temas">
          {inicial(nome)}
        </button>
        <div className="mt-marca">Astra<strong>School</strong></div>
        <button className="mt-acao" onClick={onAbrirConfig} aria-label="Chave e motor da LIA">
          <SlidersHorizontal size={18} />
        </button>
      </div>
      <div className="mt-busca">
        <Search size={17} aria-hidden="true" />
        <input
          value={termo}
          onChange={(e) => setTermo(e.target.value)}
          placeholder="Buscar nos seus módulos e aulas"
          aria-label="Buscar nos seus módulos e aulas"
        />
        {termo.trim().length >= 2 && (
          <div className="mt-busca-resultados">
            {resultados.length === 0 && <p>Nada encontrado nos seus módulos.</p>}
            {resultados.map((r) => (
              <button
                key={`${r.destino.courseId}-${r.destino.lessonId}`}
                onClick={() => { setTermo(""); onAbrirAula(r.destino); }}
              >
                <BookOpen size={15} aria-hidden="true" />
                <span><strong>{r.aula}</strong><small>{r.curso}</small></span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="mt-prateleira" aria-label="Suas áreas de estudo">
        {ORDEM_DAS_AREAS.map((area) => {
          const progresso = progressoDaArea(area);
          return (
            <button
              key={area}
              className="mt-cartao-area"
              onClick={() => onAbrirArea(area)}
              aria-label={`Abrir ${AREAS_DE_ESTUDO[area].nome}`}
            >
              <ArteDaArea area={area} className="mt-cartao-arte" />
              <span className="mt-cartao-texto">
                <strong>{AREAS_DE_ESTUDO[area].curto}</strong>
                <em>{progresso.total ? `${progresso.feitas}/${progresso.total} aulas` : "começar agora"}</em>
                <span className="mt-cartao-barra" aria-hidden="true">
                  <i style={{ width: `${Math.round(progresso.fracao * 100)}%` }} />
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const ABAS: Array<{ id: AbaMobile; label: string; icon: typeof Home }> = [
  { id: "inicio", label: "Início", icon: Home },
  { id: "estudar", label: "Estudar", icon: BookOpen },
  { id: "lia", label: "LIA", icon: MessageCircle },
  { id: "progresso", label: "Progresso", icon: BarChart3 },
  { id: "mais", label: "Mais", icon: Menu },
];

export function BarraInferior({ aba, onIrPara }: { aba: AbaMobile; onIrPara: (aba: AbaMobile) => void }) {
  const indice = ABAS.findIndex((a) => a.id === aba);
  return (
    <nav className="mt-barra" aria-label="Navegação principal">
      <span className="mt-barra-indicador" style={{ transform: `translateX(${indice * 100}%)` }} aria-hidden="true" />
      {ABAS.map((item) => (
        <button
          key={item.id}
          className={aba === item.id ? "on" : ""}
          onClick={() => onIrPara(item.id)}
          aria-current={aba === item.id ? "page" : undefined}
        >
          <item.icon size={20} aria-hidden="true" />
          <small>{item.label}</small>
        </button>
      ))}
    </nav>
  );
}

/** Chips das áreas sobre a biblioteca, no tema Meta. */
export function ChipsDeArea({ area, onTrocar }: { area: AreaId; onTrocar: (area: AreaId) => void }) {
  return (
    <div className="mt-chips" role="tablist" aria-label="Áreas de estudo">
      {ORDEM_DAS_AREAS.map((id) => (
        <button
          key={id}
          role="tab"
          aria-selected={area === id}
          className={area === id ? "on" : ""}
          onClick={() => onTrocar(id)}
        >
          {AREAS_DE_ESTUDO[id].nome}
        </button>
      ))}
    </div>
  );
}

/**
 * A faixa da área aberta: capa ilustrada, nome e progresso real.
 * É a entrada da camada nova na tela de estudar — a área se anuncia com
 * imagem própria em vez de cair direto na biblioteca do layout de PC.
 */
export function FaixaDaArea({ area }: { area: AreaId }) {
  const progresso = progressoDaArea(area);
  return (
    <section className="mt-faixa-area" aria-label={AREAS_DE_ESTUDO[area].nome}>
      <ArteDaArea area={area} className="mt-faixa-arte" />
      <div className="mt-faixa-texto">
        <strong>{AREAS_DE_ESTUDO[area].nome}</strong>
        <small>
          {progresso.total
            ? `${progresso.feitas} de ${progresso.total} aulas concluídas`
            : "Nenhum módulo ainda — crie o primeiro abaixo"}
        </small>
        <span className="mt-cartao-barra" aria-hidden="true">
          <i style={{ width: `${Math.round(progresso.fracao * 100)}%` }} />
        </span>
      </div>
    </section>
  );
}

/** Voltar previsível da camada mobile: sempre para onde a pessoa estava. */
export function BotaoVoltar({ onVoltar }: { onVoltar: () => void }) {
  return (
    <button className="mt-voltar" onClick={onVoltar} aria-label="Voltar para a tela anterior">
      <ChevronLeft size={20} aria-hidden="true" />
      <span>Voltar</span>
    </button>
  );
}

export function SeletorDeTema({ tema, onTrocar }: { tema: TemaId; onTrocar: (tema: TemaId) => void }) {
  return (
    <div className="mt-temas" role="radiogroup" aria-label="Tema da interface">
      {TEMAS.map((opcao) => (
        <button
          key={opcao.id}
          role="radio"
          aria-checked={tema === opcao.id}
          className={tema === opcao.id ? "on" : ""}
          onClick={() => onTrocar(escolherTema(opcao.id))}
        >
          <strong>{opcao.nome}</strong>
          <small>{opcao.descricao}</small>
        </button>
      ))}
    </div>
  );
}

export type DestinoDoMais =
  | "cerebro" | "codigo" | "atlas" | "construtor" | "laboratorio"
  | "caderno" | "agenda" | "perfil" | "criador";

const FERRAMENTAS: Array<{ id: DestinoDoMais; label: string; detalhe: string; icon: typeof Brain }> = [
  { id: "atlas", label: "Atlas — construir módulo", detalhe: "Atlas e LIA criam um módulo do zero", icon: Sparkles },
  { id: "construtor", label: "Construtor de projeto", detalhe: "Projeto guiado, passo a passo", icon: Hammer },
  { id: "cerebro", label: "Cérebro da LIA", detalhe: "O que ela lembra de você", icon: Brain },
  { id: "laboratorio", label: "Laboratório", detalhe: "Escrever e executar código", icon: Braces },
  { id: "codigo", label: "Meu código", detalhe: "Seus arquivos e análises", icon: FileCode2 },
  { id: "caderno", label: "Caderno", detalhe: "Definições e evidências guardadas", icon: NotebookPen },
  { id: "agenda", label: "Agenda", detalhe: "Compromissos e prazos", icon: CalendarDays },
  { id: "perfil", label: "Meu perfil", detalhe: "Diagnóstico e seus dados", icon: Compass },
  { id: "criador", label: "Versão do criador", detalhe: "Versão, criador, novidades e links", icon: Sparkles },
];

export function TelaMais({
  tema,
  onTrocarTema,
  onIrPara,
  onAbrirConfig,
}: {
  tema: TemaId;
  onTrocarTema: (tema: TemaId) => void;
  onIrPara: (destino: DestinoDoMais) => void;
  onAbrirConfig: () => void;
}) {
  return (
    <section className="mt-mais" aria-label="Mais">
      <h1>Mais</h1>
      <h2>Tema da interface</h2>
      <SeletorDeTema tema={tema} onTrocar={onTrocarTema} />
      <h2>Ferramentas</h2>
      <div className="mt-mais-lista">
        {FERRAMENTAS.map((ferramenta) => (
          <button key={ferramenta.id} onClick={() => onIrPara(ferramenta.id)}>
            <span className="mt-mais-icone"><ferramenta.icon size={18} aria-hidden="true" /></span>
            <span><strong>{ferramenta.label}</strong><small>{ferramenta.detalhe}</small></span>
          </button>
        ))}
        <button onClick={onAbrirConfig}>
          <span className="mt-mais-icone"><SlidersHorizontal size={18} aria-hidden="true" /></span>
          <span><strong>Chave e motor da LIA</strong><small>Sua chave, o motor e a cota do dia</small></span>
        </button>
      </div>
    </section>
  );
}

export function TelaProgresso({ onAbrirCerebro }: { onAbrirCerebro: () => void }) {
  const [cerebro, setCerebro] = useState(cerebroAtual);
  useEffect(() => assinarCerebro(setCerebro), []);
  const progresso = getProgress();
  const perfil = getProfile();
  const revisar = paraRevisar(cerebro).length;
  const conceitos = Object.values(cerebro.conceitos);
  const dominio = conceitos.length
    ? Math.round(conceitos.reduce((soma, c) => soma + c.dominio, 0) / conceitos.length)
    : 0;

  return (
    <section className="mt-progresso" aria-label="Seu progresso">
      <h1>Progresso</h1>
      <div className="mt-progresso-cartoes">
        <div><strong>{progresso.streak}</strong><small>{progresso.streak === 1 ? "dia seguido" : "dias seguidos"}</small></div>
        <div><strong>{progresso.completed.length}</strong><small>aulas concluídas</small></div>
        <div><strong>{progresso.xp}</strong><small>XP</small></div>
        <div><strong>{dominio}%</strong><small>domínio médio dos conceitos</small></div>
      </div>
      <button className="mt-progresso-revisar" onClick={onAbrirCerebro}>
        <Brain size={18} aria-hidden="true" />
        <span>
          <strong>{revisar ? `${revisar} ${revisar === 1 ? "conceito" : "conceitos"} para revisar` : "Nada vencido para revisar"}</strong>
          <small>Ver o Cérebro da LIA e o que ela lembra de você</small>
        </span>
      </button>
      {perfil && <StatsPanel profile={perfil} />}
    </section>
  );
}
