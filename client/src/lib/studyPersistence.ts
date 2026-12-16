export type SavedLesson = { id: string; createdAt: number; topic: string; title: string; estimatedMinutes: number; markdown: string };
export const SAVED_LESSONS_KEY = "astraschool.generated.lessons";

export function parseSavedLessons(raw: string | null): SavedLesson[] {
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is SavedLesson => Boolean(item && typeof item.id === "string" && typeof item.title === "string" && typeof item.markdown === "string")) : [];
  } catch { return []; }
}

export function selectSavedLesson(lessons: SavedLesson[], id: string) { return lessons.find((lesson) => lesson.id === id) ?? null; }
export function sessionStorageKey(title: string) { return `astraschool.lia.lesson.${title.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 56)}`; }
export function friendlyLiaError() { return "A LIA não conseguiu responder agora. Tente novamente em alguns instantes."; }
