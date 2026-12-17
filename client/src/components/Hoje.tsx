import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, Brain, CheckCircle2, Flame, Layers, Sparkles } from "lucide-react";
import { RevisaoDeCartoes } from "./RevisaoDeCartoes";
import { loadCourses } from "../lib/courseBuilder";
import { AREAS_DE_ESTUDO, ORDEM_DAS_AREAS, type AreaId } from "../lib/areas";
import { assinarCerebro, cerebroAtual } from "../lib/cerebro";
import { diaLocal, getProfile, getProgress } from "../lib/learner";
import { ROTULO_DO_ESTADO, aulasEstudadas, lerPratica } from "../lib/pratica";
import { lerBaralho, quandoVolta } from "../lib/revisao";
import { chamadaDaAula, montarSessaoDeHoje, type AulaDeHoje } from "../lib/sessaoDeHoje";
import type { AbaDaAula } from "./LessonReader";

/**
 * A tela de hoje: a sessão de estudo na ordem em que ela rende.
 *
 * É a primeira tela de quem já fez o diagnóstico. A biblioteca responde "o
 * que eu tenho"; esta responde "o que eu faço agora" — e faz isso sem gastar
 * a LIA, só com o que o aluno já estudou.
 */

export type DestinoDaAula = { area: AreaId; courseId: string; lessonId: string; aba: AbaDaAula };

type Props = {
  nome?: string;
  onAbrirAula: (destino: DestinoDaAula) => void;
  onAbrirCerebro: () => void;
  onAbrirArea: (area: AreaId) => void;
  onAbrirAtlas?: () => void;
};

function saudacao(hora: number): string {
  return hora < 5 ? "Boa madrugada" : hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";
}

export function Hoje({ nome, onAbrirAula, onAbrirCerebro, onAbrirArea, onAbrirAtlas }: Props) {
  const [revisando, setRevisando] = useState(false);
  // Sobe a cada revisão fechada: a sessão é recalculada com o baralho novo.
  const [versao, setVersao] = useState(0);
  const [cerebro, setCerebro] = useState(cerebroAtual);
  useEffect(() => assinarCerebro(setCerebro), []);

  const progresso = useMemo(() => getProgress(), [versao]);
  const sessao = useMemo(
    () => montarSessaoDeHoje({
      cursos: loadCourses(),
      baralho: lerBaralho(),
      estudadas: aulasEstudadas(loadCourses()),
      praticaDe: lerPratica,
      concluidas: new Set(getProgress().completed),
      cerebro,
      horasPorSemana: getProfile()?.weeklyHours ?? 5,
    }),
    [versao, cerebro],
  );
  // Os cartões da sessão ficam os do momento em que ela começou: recalcular no
  // meio (o Cérebro muda a cada resposta) trocaria a fila embaixo do aluno.
  const [cartoesDaSessao, setCartoesDaSessao] = useState(sessao.revisao.cartoes);

  const abrir = (aula: AulaDeHoje) =>
    onAbrirAula({ area: aula.area, courseId: aula.curso.id, lessonId: aula.aula.id, aba: chamadaDaAula(aula).aba });

  const agora = new Date();
  const estudouHoje = progresso.lastStudyDate === diaLocal(agora);

  return (
    <section className="hoje">
      <header className="hoje-topo">
        <div>
          <span className="nx-label on">SESSÃO DE HOJE · {agora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" }).toLocaleUpperCase("pt-BR")}</span>
          <h1>{saudacao(agora.getHours())}{nome ? `, ${nome}` : ""}.</h1>
          <p>Três passos, nesta ordem: lembrar o que já viu, aprender uma coisa nova, fixar o que está fraco.</p>
        </div>
        <dl className="hoje-placar">
          <div title="Dias seguidos com estudo">
            <dt><Flame size={13} aria-hidden="true" /> Sequência</dt>
            <dd>{progresso.streak}<small>{progresso.streak === 1 ? "dia" : "dias"}</small></dd>
          </div>
          <div title="Aulas em que você provou que sabe: 80% do teste e metade dos exercícios com nota 70+">
            <dt><CheckCircle2 size={13} aria-hidden="true" /> Dominadas</dt>
            <dd>{sessao.placar.dominadas}<small>de {sessao.placar.total}</small></dd>
          </div>
          <div title="Cartões de revisão com intervalo acima de duas semanas">
            <dt><Layers size={13} aria-hidden="true" /> Firmes</dt>
            <dd>{sessao.revisao.firmes}<small>de {sessao.revisao.acompanhados + sessao.revisao.novos}</small></dd>
          </div>
        </dl>
      </header>

      {onAbrirAtlas && (
        <button type="button" className="hoje-atlas" onClick={onAbrirAtlas}>
          <Sparkles size={20} aria-hidden="true" />
          <span>
            <strong>Atlas — construir módulo</strong>
            <small>Diga o assunto e o Atlas com a LIA criam um módulo inteiro do zero para você.</small>
          </span>
          <ArrowRight size={18} aria-hidden="true" />
        </button>
      )}

      {sessao.semModulos ? (
        <div className="hoje-vazio">
          <Sparkles size={22} aria-hidden="true" />
          <b>Sua sessão começa com o primeiro módulo.</b>
          <p>Escolha uma área e diga o assunto: a LIA projeta o curso e escreve a primeira aula. A partir daí esta tela monta o seu estudo de cada dia.</p>
          <div className="hoje-areas">
            {ORDEM_DAS_AREAS.map((area) => (
              <button key={area} type="button" className="nx-btn" onClick={() => onAbrirArea(area)}>
                {AREAS_DE_ESTUDO[area].nome} <ArrowRight size={13} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      ) : (
        <ol className="hoje-passos">
          {/* 01 — aquecer */}
          <li className={`hoje-passo${sessao.revisao.cartoes.length === 0 && !revisando ? " feito" : ""}`}>
            <span className="hoje-n" aria-hidden="true">01</span>
            <div className="hoje-corpo">
              <span className="nx-label">AQUECER · REVISÃO ESPAÇADA</span>
              {revisando ? (
                <RevisaoDeCartoes
                  cartoes={cartoesDaSessao}
                  onFechar={() => { setRevisando(false); setVersao((v) => v + 1); }}
                />
              ) : sessao.revisao.cartoes.length > 0 ? (
                <>
                  <b>{sessao.revisao.cartoes.length} {sessao.revisao.cartoes.length === 1 ? "cartão" : "cartões"} para lembrar · cerca de {sessao.revisao.minutos} min</b>
                  <p>
                    {sessao.revisao.vencidos > 0 && <>{sessao.revisao.vencidos} {sessao.revisao.vencidos === 1 ? "está vencendo" : "estão vencendo"} hoje. </>}
                    {sessao.revisao.novos > 0 && <>{Math.min(sessao.revisao.novos, sessao.revisao.cartoes.length)} {sessao.revisao.novos === 1 ? "é novo" : "são novos"}, das aulas que você estudou. </>}
                    {sessao.revisao.deErros > 0 && (
                      <strong className="hoje-erros">
                        {sessao.revisao.deErros === 1 ? "1 é de algo que você errou" : `${sessao.revisao.deErros} são de coisas que você errou`} no teste ou no "pare e responda".{" "}
                      </strong>
                    )}
                    Tente responder de cabeça antes de virar: é o esforço de lembrar que fixa.
                  </p>
                  <button type="button" className="nx-btn primary" onClick={() => { setCartoesDaSessao(sessao.revisao.cartoes); setRevisando(true); }}>
                    Começar a revisão <ArrowRight size={13} aria-hidden="true" />
                  </button>
                </>
              ) : (
                <>
                  <b>{sessao.revisao.acompanhados > 0 ? "Nada vencendo agora" : "Ainda sem cartões"}</b>
                  <p>
                    {sessao.revisao.proximoEm
                      ? `O próximo cartão volta ${quandoVolta(sessao.revisao.proximoEm)}.`
                      : "Os cartões entram aqui quando você estuda uma aula — e voltam em intervalos que crescem a cada acerto."}
                  </p>
                </>
              )}
            </div>
          </li>

          {/* 02 — aprender */}
          <li className={`hoje-passo${sessao.aula ? "" : " feito"}`}>
            <span className="hoje-n" aria-hidden="true">02</span>
            <div className="hoje-corpo">
              <span className="nx-label">APRENDER · UMA AULA</span>
              {sessao.aula ? (
                <>
                  <b>{chamadaDaAula(sessao.aula).titulo}: {sessao.aula.aula.title}</b>
                  <p className="hoje-meta">
                    {sessao.aula.curso.title} · aula {sessao.aula.numero} de {sessao.aula.total} · {ROTULO_DO_ESTADO[sessao.aula.dominio.estado]}
                  </p>
                  {sessao.aula.dominio.porcento > 0 && (
                    <div className="hoje-dominio" role="img" aria-label={`Domínio da aula: ${sessao.aula.dominio.porcento}%`}>
                      <div><i style={{ width: `${sessao.aula.dominio.porcento}%` }} /></div>
                      <span>{sessao.aula.dominio.porcento}%</span>
                    </div>
                  )}
                  {sessao.aula.dominio.faltas.length > 0 && sessao.aula.dominio.estado !== "nova" && (
                    <ul className="hoje-faltas">
                      {sessao.aula.dominio.faltas.map((falta) => <li key={falta}>{falta}</li>)}
                    </ul>
                  )}
                  <button type="button" className="nx-btn primary" onClick={() => abrir(sessao.aula!)}>
                    {chamadaDaAula(sessao.aula).botao} <ArrowRight size={13} aria-hidden="true" />
                  </button>
                  {sessao.outras.length > 0 && (
                    <div className="hoje-outras">
                      <span>Ou siga em outro módulo:</span>
                      {sessao.outras.map((outra) => (
                        <button key={`${outra.curso.id}-${outra.aula.id}`} type="button" onClick={() => abrir(outra)}>
                          <b>{outra.aula.title}</b>
                          <small>{outra.curso.title} · {ROTULO_DO_ESTADO[outra.dominio.estado]}</small>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <b>Todas as aulas dos seus módulos estão dominadas</b>
                  <p>Crie o próximo nível de um módulo ou comece um assunto novo.</p>
                  <div className="hoje-areas">
                    {ORDEM_DAS_AREAS.map((area) => (
                      <button key={area} type="button" className="nx-btn" onClick={() => onAbrirArea(area)}>{AREAS_DE_ESTUDO[area].curto}</button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </li>

          {/* 03 — fixar */}
          <li className={`hoje-passo${sessao.conceitos.length ? "" : " feito"}`}>
            <span className="hoje-n" aria-hidden="true">03</span>
            <div className="hoje-corpo">
              <span className="nx-label">FIXAR · O QUE ESTÁ FRACO</span>
              {sessao.conceitos.length > 0 ? (
                <>
                  <b>{sessao.conceitos.length === 1 ? "1 conceito pede" : `${sessao.conceitos.length} conceitos pedem`} revisão com a LIA</b>
                  <ul className="hoje-conceitos">
                    {sessao.conceitos.map((k) => (
                      <li key={k.nome}><span>{k.nome}</span><em>{k.dominio}%</em></li>
                    ))}
                  </ul>
                  <p>São os que você errou em teste, exercício ou "pare e responda". A LIA faz perguntas novas sobre cada um (um pedido da cota por conceito).</p>
                  <button type="button" className="nx-btn" onClick={onAbrirCerebro}>
                    <Brain size={13} aria-hidden="true" /> Revisar no Cérebro
                  </button>
                </>
              ) : (
                <>
                  <b>Nenhum conceito fraco vencido</b>
                  <p>O que você errar nos testes e exercícios aparece aqui na data certa de rever.</p>
                </>
              )}
            </div>
          </li>
        </ol>
      )}

      {!sessao.semModulos && (
        <p className="hoje-rodape">
          {estudouHoje ? "Você já estudou hoje — a sequência está garantida. " : "Qualquer passo feito hoje mantém a sequência. "}
          Sua meta é de cerca de {sessao.minutosAlvo} min por sessão.
        </p>
      )}
    </section>
  );
}
