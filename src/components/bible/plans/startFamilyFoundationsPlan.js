import { base44 } from '@/api/base44Client';
import { FF_PLAN_NAME, FF_START, FF_END, familyFoundationsPlanDays } from '@/components/bible/plans/familyFoundations2027';

// Saves the Family Foundations 2027 plan for a reader: the plan record plus one
// PlanDay per reading day, the same records the plan library creates.
// With an existing plan (e.g. someone redoing setup), that plan is switched over
// and its old daily list replaced, so there's still just one active plan.
// Reading history is never touched.
export async function startFamilyFoundationsPlan({ userId, existingPlan = null }) {
  const planData = {
    userId,
    name: FF_PLAN_NAME,
    scope: 'CUSTOM',
    startDate: FF_START,
    endDate: FF_END,
    chaptersPerDay: 1,
  };
  let planId;
  if (existingPlan?.id) {
    await base44.entities.ReadingPlan.update(existingPlan.id, planData);
    planId = existingPlan.id;
    const oldDays = await base44.entities.PlanDay.filter({ planId });
    await Promise.all(oldDays.map((d) => base44.entities.PlanDay.delete(d.id)));
  } else {
    const plan = await base44.entities.ReadingPlan.create(planData);
    planId = plan.id;
  }
  await base44.entities.PlanDay.bulkCreate(familyFoundationsPlanDays().map((day) => ({
    planId,
    userId,
    date: day.date,
    assignments: day.assignments,
  })));
  return planId;
}
