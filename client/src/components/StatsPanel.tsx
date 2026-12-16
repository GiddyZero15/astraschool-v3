import React from "react";
import { BarChart3 } from "lucide-react";
import { AREAS, MASTERY_LABELS, currentLevel, getMastery, getProgress, masteryKey, overallPercent, type LearnerProfile } from "../lib/learner";
import { courseProgress, loadCourses } from "../lib/courseBuilder";

/** Painel de números do estudo, com gráficos simples e legíveis. */
export function StatsPanel({ profile }: { profile: LearnerProfile }) {
  const progress = getProgress();
  const courses = loadCourses();

  const lessons = courses.flatMap((course) => course.units.flatMap((unit) => unit.lessons));
  const written = lessons.filter((l) => l.status === "pronta").length;

  // distribuição de domínio: quantos assuntos em cada nível
  const levels = new Array(7).fill(0) as number[];
  for (const lesson of lessons) {
    levels[getMastery(masteryKey(lesson.title))] = (levels[getMastery(masteryKey(lesson.title))] ?? 0) + 1;
  }
  const maxLevel = Math.max(1, ...levels);

  // competências por área, do diagnóstico
  const areas = AREAS.map((area) => ({ label: area.short, value: profile.areas[area.id] ?? 0 })).sort((a, b) => b.value - a.value);

  const xp = progress.xp;
  const level = currentLevel(xp);
  const xpInLevel = xp % 200;

  return (
    <div className="stats">
      <div className="today-head">
        <BarChart3 size={16} />
        <b>Seus números</b>
      </div>

      <div className="stats-cards">
        <Card value={`${overallPercent(profile)}%`} label="progresso geral" tone="steel" />
        <Card value={String(progress.streak)} label="dias seguidos" tone="violet" />
        <Card value={String(progress.completed.length)} label="concluídos" tone="green" />
        <Card value={`${written}/${lessons.length || 0}`} label="aulas escritas" tone="amber" />
      </div>

      <div className="stats-block">
        <div className="stats-block-head">
          <span>Nível {level}</span>
          <b>{xp} XP</b>
        </div>
        <div className="stats-xp" title={`${xpInLevel}/200 para o próximo nível`}>
          <i style={{ width: `${(xpInLevel / 200) * 100}%` }} />
        </div>
        <small>{200 - xpInLevel} XP para o nível {level + 1}</small>
      </div>

      <div className="stats-block">
        <div className="stats-block-head">
          <span>Competências</span>
          <b>por área</b>
        </div>
        <div className="stats-bars">
          {areas.map((area) => (
            <div className="stats-bar" key={area.label}>
              <span className="stats-bar-label">{area.label}</span>
              <div className="stats-bar-track">
                <i style={{ width: `${Math.max(2, area.value)}%` }} className={area.value >= 80 ? "strong" : area.value < 30 ? "weak" : ""} />
              </div>
              <span className="stats-bar-value">{area.value}%</span>
            </div>
          ))}
        </div>
      </div>

      {lessons.length > 0 && (
        <div className="stats-block">
          <div className="stats-block-head">
            <span>Domínio</span>
            <b>{lessons.length} assuntos</b>
          </div>
          <div className="stats-columns">
            {levels.map((count, index) => (
              <div className="stats-column" key={index} title={`${count} em ${MASTERY_LABELS[index]}`}>
                <div className="stats-column-track">
                  <i style={{ height: `${(count / maxLevel) * 100}%` }} data-level={index} />
                </div>
                <span>{count}</span>
                <small>{MASTERY_LABELS[index]?.split(" ")[0]}</small>
              </div>
            ))}
          </div>
        </div>
      )}

      {courses.length > 0 && (
        <div className="stats-block">
          <div className="stats-block-head">
            <span>Módulos</span>
            <b>{courses.length}</b>
          </div>
          <div className="stats-modules">
            {courses.map((course) => {
              const p = courseProgress(course);
              return (
                <div className="stats-module" key={course.id}>
                  <span>{course.title}</span>
                  <div className="course-bar mini"><i style={{ width: `${p.percent}%` }} /></div>
                  <small>{p.ready}/{p.total}</small>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function Card({ value, label, tone }: { value: string; label: string; tone: string }) {
  return (
    <div className={`stats-card tone-${tone}`}>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}
