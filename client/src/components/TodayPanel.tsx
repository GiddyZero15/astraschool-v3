import React, { useState } from "react";
import { Languages, Loader2 } from "lucide-react";
import { CODE_LANGUAGES } from "../lib/learner";
import { getBridge, switchLanguage, type LanguageBridge } from "../lib/languageBridge";

/**
 * A troca de linguagem dos exemplos, no fim do perfil.
 *
 * O plano do dia que morava aqui virou a tela "Hoje" (`Hoje.tsx`), que é a
 * primeira do app: dois planos diferentes para o mesmo dia só confundiam.
 */
export function TodayPanel({ language, onLanguageChange }: { language: string; onLanguageChange: (lang: string) => void }) {
  const [bridge, setBridge] = useState<LanguageBridge | null>(() => getBridge());
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function change(next: string) {
    if (next === language || switching) return;
    setSwitching(true);
    setError(null);
    try {
      const result = await switchLanguage(next);
      setBridge(result);
      onLanguageChange(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não consegui trocar a linguagem agora.");
    } finally {
      setSwitching(false);
    }
  }

  return (
    <>
      <div className="lang-switch">
        <div className="today-head">
          <Languages size={16} />
          <b>Linguagem dos exemplos</b>
          {switching && <Loader2 size={14} className="spin" />}
        </div>
        <p className="today-empty">
          Trocar não apaga seu progresso: a LIA mantém os conceitos que você domina e ensina só o que muda.
        </p>
        <div className="diag-chips">
          {CODE_LANGUAGES.map((lang) => (
            <button
              key={lang}
              type="button"
              className={language === lang ? "active" : ""}
              disabled={switching}
              onClick={() => void change(lang)}
            >
              {lang}
            </button>
          ))}
        </div>

        {error && <p className="course-error">{error}</p>}

        {bridge && bridge.toLanguage === language && bridge.items.length > 0 && (
          <div className="bridge">
            <b>De {bridge.fromLanguage} para {bridge.toLanguage}</b>
            <p>{bridge.summary}</p>
            <ul>
              {bridge.items.map((item) => (
                <li key={item.concept}>
                  <b>{item.concept}</b> — {item.whatChanges}
                  {item.example && <code>{item.example}</code>}
                </li>
              ))}
            </ul>
            {bridge.newTopics.length > 0 && (
              <p className="bridge-new">Novo em {bridge.toLanguage}: {bridge.newTopics.join(" · ")}</p>
            )}
          </div>
        )}
      </div>
    </>
  );
}
