import React, { useState } from "react";
import { Compass, Sparkles } from "lucide-react";
import { SkillRadar } from "./SkillRadar";
import { TodayPanel } from "./TodayPanel";
import { StatsPanel } from "./StatsPanel";
import {
  AREAS,
  CODE_LANGUAGES,
  EXPERIENCE_LEVELS,
  GOALS,
  RATING_LABELS,
  currentLevel,
  getProfile,
  getProgress,
  masteredAreas,
  overallPercent,
  ratingToPercent,
  saveProfile,
  weakestAreas,
  type LearnerProfile,
} from "../lib/learner";

type Props = { onDone: (profile: LearnerProfile) => void };

export function Diagnostic({ onDone }: Props) {
  const existing = getProfile();
  const [editing, setEditing] = useState(!existing);

  if (existing && !editing) {
    return <ProfileSummary profile={existing} onRedo={() => setEditing(true)} onStudy={() => onDone(existing)} />;
  }

  return <DiagnosticForm initial={existing} onSave={(profile) => { saveProfile(profile); setEditing(false); onDone(profile); }} />;
}

function DiagnosticForm({ initial, onSave }: { initial: LearnerProfile | null; onSave: (p: LearnerProfile) => void }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [goal, setGoal] = useState(initial?.goal ?? GOALS[0].id);
  const [experience, setExperience] = useState(initial?.experience ?? EXPERIENCE_LEVELS[1].id);
  const [language, setLanguage] = useState(initial?.language ?? "Python");
  const [hours, setHours] = useState(initial?.weeklyHours ?? 6);
  const [ratings, setRatings] = useState<Record<string, number>>(() => {
    const start: Record<string, number> = {};
    AREAS.forEach((a) => {
      const percent = initial?.areas[a.id] ?? 0;
      start[a.id] = Math.round((percent / 100) * 4);
    });
    return start;
  });

  function submit() {
    const areas: Record<string, number> = {};
    AREAS.forEach((a) => (areas[a.id] = ratingToPercent(ratings[a.id] ?? 0)));
    onSave({
      name: name.trim() || undefined,
      goal,
      experience,
      language,
      weeklyHours: hours,
      areas,
      createdAt: Date.now(),
    });
  }

  return (
    <section className="nova-view diagnostic">
      <header className="nova-page-head">
        <div>
          <span>PONTO DE PARTIDA</span>
          <h1>Onde você está agora</h1>
          <p>
            Seja honesto — não existe resposta certa. A LIA usa isto para pular o que você já domina e
            começar exatamente pelas suas lacunas.
          </p>
        </div>
        <Compass size={28} />
      </header>

      <div className="diag-block">
        <h2>Sobre você</h2>
        <label className="diag-field">
          <span>Como quer ser chamado? (opcional)</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Seu nome" />
        </label>

        <div className="diag-field">
          <span>Qual sua experiência com programação?</span>
          <div className="diag-chips">
            {EXPERIENCE_LEVELS.map((option) => (
              <button
                key={option.id}
                type="button"
                className={experience === option.id ? "active" : ""}
                onClick={() => setExperience(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="diag-field">
          <span>Linguagem dos exemplos</span>
          <div className="diag-chips">
            {CODE_LANGUAGES.map((lang) => (
              <button key={lang} type="button" className={language === lang ? "active" : ""} onClick={() => setLanguage(lang)}>
                {lang}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="diag-block">
        <h2>Suas competências</h2>
        <p className="diag-hint">Para cada área, o quanto você já sabe hoje:</p>
        <div className="diag-areas">
          {AREAS.map((area) => (
            <div className="diag-area" key={area.id}>
              <b>{area.label}</b>
              <div className="diag-scale" role="group" aria-label={area.label}>
                {RATING_LABELS.map((label, value) => (
                  <button
                    key={label}
                    type="button"
                    className={ratings[area.id] === value ? "active" : ""}
                    onClick={() => setRatings((prev) => ({ ...prev, [area.id]: value }))}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="diag-block">
        <h2>Objetivo e tempo</h2>
        <div className="diag-grid">
          <label className="diag-field">
            <span>O que você quer alcançar?</span>
            <select value={goal} onChange={(e) => setGoal(e.target.value)}>
              {GOALS.map((option) => (
                <option key={option.id} value={option.id}>{option.label}</option>
              ))}
            </select>
          </label>
          <label className="diag-field">
            <span>Horas de estudo por semana: {hours}h</span>
            <input type="range" min={1} max={40} value={hours} onChange={(e) => setHours(Number(e.target.value))} />
          </label>
        </div>
      </div>

      <button className="course-build diag-submit" onClick={submit}>
        <Sparkles size={16} /> Salvar meu perfil
      </button>
    </section>
  );
}

function ProfileSummary({ profile, onRedo, onStudy }: { profile: LearnerProfile; onRedo: () => void; onStudy: () => void }) {
  const [language, setLanguage] = useState(profile.language);
  const progress = getProgress();
  const overall = overallPercent(profile);
  const gaps = weakestAreas(profile, 3);
  const strong = masteredAreas(profile);
  const radar = AREAS.map((area) => ({ label: area.short, value: profile.areas[area.id] ?? 0 }));

  return (
    <section className="nova-view diagnostic">
      <header className="nova-page-head">
        <div>
          <span>PERFIL TÉCNICO</span>
          <h1>{profile.name ? `Perfil de ${profile.name}` : "Seu perfil"} — {overall}% do caminho</h1>
          <p>É deste retrato que a LIA parte para montar seus módulos.</p>
        </div>
        <Compass size={28} />
      </header>

      <div className="diag-summary">
        <div className="diag-radar">
          <SkillRadar data={radar} size={330} />
        </div>

        <div className="diag-side">
          <div className="diag-stats">
            <div><b>{progress.xp}</b><span>XP · nível {currentLevel(progress.xp)}</span></div>
            <div><b>{progress.streak}</b><span>dias seguidos</span></div>
            <div><b>{progress.completed.length}</b><span>concluídos</span></div>
          </div>

          <div className="diag-card">
            <b>Começar por aqui</b>
            <ul>{gaps.map((area) => <li key={area.id}>{area.label}</li>)}</ul>
          </div>

          {strong.length > 0 && (
            <div className="diag-card strong">
              <b>A LIA não vai reensinar</b>
              <ul>{strong.map((area) => <li key={area.id}>{area.label}</li>)}</ul>
            </div>
          )}

          <div className="diag-actions">
            <button className="course-build" onClick={onStudy}><Sparkles size={16} /> Criar módulo a partir disto</button>
            <button className="diag-redo" onClick={onRedo}>Refazer diagnóstico</button>
          </div>
        </div>
      </div>

      <StatsPanel profile={profile} />
      <TodayPanel language={language} onLanguageChange={setLanguage} />
    </section>
  );
}
