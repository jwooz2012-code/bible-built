import { familyFoundationsDay, isFamilyFoundationsPlan, FF_START, FF_END } from '@/components/bible/plans/familyFoundations2027';

// Rest & Reflect days: on a day your reading plan schedules no reading (like Sundays
// in Family Foundations, or plans built with "Skip Sundays"), you can check the day
// off as a rest day. It counts toward your streak like a reading day and never uses
// a grace day. It is not a reading: chapters, books, XP and the recap don't count it.
//
// They live on the user record as `restDays`: a list of 'YYYY-MM-DD' dates.

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_KEPT = 1000; // about 20 years of weekly rest days

export const restDaysOf = (user) =>
  Array.isArray(user?.restDays) ? user.restDays.filter((d) => typeof d === 'string' && DATE.test(d)) : [];

export const withRestDay = (restDays, dateKey) =>
  [...new Set([...restDays, dateKey])].sort().slice(-MAX_KEPT);

// Streak days, newest first: the days someone read plus the days they rested.
export function streakDaysDesc(readDays, restDays = []) {
  if (!restDays.length) return [...new Set(readDays)].sort().reverse();
  return [...new Set([...readDays, ...restDays])].sort().reverse();
}

// Whether the plan schedules no reading on `dateKey` (a planned rest day).
// `planDays` are the plan's saved days, needed for plans other than Family Foundations.
export function isPlanRestDay(plan, dateKey, planDays) {
  if (!plan?.startDate || !plan?.endDate || plan.scope === 'NONE') return false;
  if (isFamilyFoundationsPlan(plan)) {
    return dateKey >= FF_START && dateKey <= FF_END && !familyFoundationsDay(dateKey);
  }
  if (plan.scope !== 'CUSTOM' || !Array.isArray(planDays) || planDays.length === 0) return false;
  if (dateKey < plan.startDate || dateKey > plan.endDate) return false;
  const last = planDays.reduce((max, d) => (d.date > max ? d.date : max), '');
  if (dateKey > last) return false;
  return !planDays.some((d) => d.date === dateKey);
}
