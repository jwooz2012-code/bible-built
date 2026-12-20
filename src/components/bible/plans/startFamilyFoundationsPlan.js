import { FF_PLAN_NAME, FF_START, FF_END, familyFoundationsPlanDays } from '@/components/bible/plans/familyFoundations2027';
import { savePlan } from '@/components/bible/plans/savePlan';

// Saves the Family Foundations 2027 plan: the plan record plus one PlanDay per
// reading day. With a current plan, that plan is switched over (see savePlan).
export function startFamilyFoundationsPlan({ userId, currentPlan = null }) {
  return savePlan({
    userId,
    currentPlan,
    planData: { name: FF_PLAN_NAME, scope: 'CUSTOM', startDate: FF_START, endDate: FF_END, chaptersPerDay: 1 },
    planDays: familyFoundationsPlanDays(),
  });
}
