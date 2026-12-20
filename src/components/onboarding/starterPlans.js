import { PLAN_PRESETS } from '@/components/bible/plans/planPresets';
import { buildScopeChapters } from '@/components/bible/plans/planUtils';
import { getDateKey } from '@/components/bible/utils/dateUtils';
import { FF_PLAN_NAME, FF_START, FF_END } from '@/components/bible/plans/familyFoundations2027';

export const FF_STARTER_ID = 'family_foundations_2027';

// Family Foundations 2027 runs on fixed calendar dates, so it's offered until it ends.
function familyFoundationsStarter(today) {
  if (today > FF_END) return null;
  return {
    id: FF_STARTER_ID,
    kind: 'family_foundations',
    name: FF_PLAN_NAME,
    hook: 'A Year to HEAR From God. Acts 18 to Revelation 22, one chapter a day with Sundays for rest.',
    scope: 'CUSTOM',
    startDate: FF_START,
    endDate: FF_END,
    paceLabel: today < FF_START ? 'Starts Jan 1 · 1 chapter a day, Mon–Sat' : 'Runs through Dec 31 · 1 chapter a day, Mon–Sat',
  };
}

// Ordered from gentlest to most ambitious.
const STARTER_PLAN_IDS = ['heart_of_god', 'chronological_nt_journey', 'bible_year'];

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function getStarterPlans(startDate = getDateKey()) {
  const featured = familyFoundationsStarter(startDate);
  const presets = STARTER_PLAN_IDS.map((id) => {
    const preset = PLAN_PRESETS.find((p) => p.id === id);
    const { endDate } = preset.getDates(startDate);
    const days = Math.round((new Date(endDate) - new Date(startDate)) / MS_PER_DAY) + 1;
    // Same fallback PlanModal uses for presets without a fixed pace.
    const chaptersPerDay = preset.chaptersPerDay ?? Math.ceil(buildScopeChapters(preset.scope).length / days);
    return {
      id,
      name: preset.name,
      hook: preset.shortHook ?? preset.description,
      scope: preset.scope,
      startDate,
      endDate,
      durationLabel: days >= 360 ? '1 year' : `${days} days`,
      chaptersPerDay,
    };
  });
  return featured ? [featured, ...presets] : presets;
}
