import React, { useState } from "react";
import { BookOpen, Download, KeyRound, ShieldCheck, Smartphone, X } from "lucide-react";
import {
  concluirGuia,
  deveLembrarBackup,
  deveMostrarGuia,
  dispensarLembreteDeBackup,
  textoDoUltimoBackup,
} from "../lib/boasVindas";
import { temChaveOpenRouter } from "../lib/openRouterKey";
import { getProfile } from "../lib/learner";
import { loadCourses } from "../lib/courseBuilder";
import { MODO_INDEPENDENTE } from "../lib/runtimeMode";

/**
 * Primeira abertura guiada + lembrete de backup, no topo da tela de hoje.
 *
 * O guia é para quem recebeu o link agora: chave própria, instalar e
 * primeiro módulo — dá para pular e nunca trava quem já usa. O lembrete de
 * backup só aparece quando já há estudo guardado e faz tempo da última
 * exportação; nenhum dos dois gasta pedido da cota.
 */
export function BoasVindas({
  onAbrirConfig,
  onCriarModulo,
  onAbrirDados,
}: {
  onAbrirConfig: () => void;
  onCriarModulo: () => void;
  onAbrirDados: () => void;
}) {
  const [guiaAberto, setGuiaAberto] = useState(() =>
    deveMostrarGuia({ temChave: temChaveOpenRouter(), temDiagnostico: Boolean(getProfile()) }),
  );
  const [lembreteAberto, setLembreteAberto] = useState(() =>
    deveLembrarBackup({ temEstudoGuardado: loadCourses().length > 0 || Boolean(getProfile()) }),
  );

  function fecharGuia() {
    concluirGuia();
    setGuiaAberto(false);
  }

  if (!guiaAberto && !lembreteAberto) return null;

  return (
    <div className="mt-boasvindas">
      {guiaAberto && (
        <section className="mt-guia" aria-label="Primeira abertura guiada">
          <header>
            <strong>Bem-vindo ao AstraSchool</strong>
            <button type="button" onClick={fecharGuia} aria-label="Pular o guia"><X size={16} /></button>
          </header>
          <p>Três passos para começar. Seus dados e sua chave ficam neste aparelho.</p>
          <ol>
            <li>
              <KeyRound size={18} aria-hidden="true" />
              <span><strong>1. Sua chave da LIA</strong><small>Crie sua chave gratuita do OpenRouter e cole aqui — é ela que faz a LIA responder, sem custo escondido.</small></span>
              <button type="button" onClick={onAbrirConfig}>Configurar chave</button>
            </li>
            {MODO_INDEPENDENTE && (
              <li>
                <Smartphone size={18} aria-hidden="true" />
                <span><strong>2. Instale no celular</strong><small>Android: menu do navegador → Instalar app. iPhone: Compartilhar → Adicionar à Tela de Início.</small></span>
                <a href="./baixar.html" target="_blank" rel="noreferrer">Ver guia</a>
              </li>
            )}
            <li>
              <BookOpen size={18} aria-hidden="true" />
              <span><strong>{MODO_INDEPENDENTE ? "3" : "2"}. Crie seu primeiro módulo</strong><small>Escolha uma área e um assunto: o Atlas e a LIA montam o módulo do zero para você.</small></span>
              <button type="button" onClick={() => { fecharGuia(); onCriarModulo(); }}>Criar módulo</button>
            </li>
          </ol>
          <button type="button" className="mt-guia-pular" onClick={fecharGuia}>Pular por agora</button>
        </section>
      )}

      {lembreteAberto && (
        <section className="mt-lembrete-backup" aria-label="Lembrete de backup">
          <ShieldCheck size={18} aria-hidden="true" />
          <span>
            <strong>Hora de guardar um backup</strong>
            <small>
              Seus estudos moram neste aparelho e {textoDoUltimoBackup()}. Exportar leva um arquivo seu,
              sem a chave — trocar de celular sem backup perde tudo.
            </small>
          </span>
          <button type="button" onClick={onAbrirDados}><Download size={14} aria-hidden="true" /> Exportar</button>
          <button
            type="button"
            className="mt-lembrete-depois"
            onClick={() => { dispensarLembreteDeBackup(); setLembreteAberto(false); }}
          >
            Depois
          </button>
        </section>
      )}
    </div>
  );
}
