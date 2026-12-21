import { BIBLE_BOOKS, generateChapterId } from '@/components/bible/bibleData';
import { buildScopeChapters } from '@/components/bible/plans/planUtils';

// The chapters of the plan day the reader is on now: the first plan day that isn't
// fully read since the plan started, the same day the Home plan card shows.
// Returns [{ bookIndex, chapter, chapterId }] or [] when there's no plan.
// Read-only: it only looks at data the Home page has already loaded.
export function getCurrentPlanChapters({ plan, customDays = [], logs = [] }) {
  if (!plan?.startDate || !plan?.endDate || plan.scope === 'NONE') return [];

  let days = [];
  if (plan.scope === 'CUSTOM') {
    days = [...customDays]
      .sort((a, b) => (a.date < b.date ? -1 : 1))
      .map((day) => (day.assignments || []).map((a) => {
        const book = BIBLE_BOOKS.find((b) => b.name === a.bookName);
        return book ? { bookIndex: book.index, chapter: a.chapter, chapterId: generateChapterId(book.index, a.chapter) } : null;
      }).filter(Boolean))
      .filter((d) => d.length);
  } else {
    const perDay = Number(plan.chaptersPerDay);
    const scope = perDay ? buildScopeChapters(plan.scope) : [];
    for (let i = 0; i < scope.length; i += perDay) days.push(scope.slice(i, i + perDay));
  }
  if (!days.length) return [];

  const readIds = new Set();
  for (const l of logs) if (l.dateKey >= plan.startDate) readIds.add(l.chapterId);
  const day = days.find((d) => !d.every((ch) => readIds.has(ch.chapterId)));
  return day ? day.map(({ bookIndex, chapter, chapterId }) => ({ bookIndex, chapter, chapterId })) : [];
}
