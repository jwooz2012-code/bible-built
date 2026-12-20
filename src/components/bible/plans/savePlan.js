import { base44 } from '@/api/base44Client';

// The one way a day-by-day reading plan is saved, so every "start a plan" path
// behaves the same and a reader always has exactly one active plan.
//
// - With a current plan, that plan record is switched over (same id) instead of a
//   second plan being created alongside it.
// - The new daily list is saved before anything old is removed, so a failed save
//   leaves the current plan exactly as it was.
// - Only PlanDay records belonging to the replaced plan are removed. Reading logs,
//   streaks, badges and notes are never touched.
//
// planData: { name, scope, startDate, endDate, chaptersPerDay }
// planDays: [{ date, assignments }]
export async function savePlan({ userId, currentPlan = null, planData, planDays }) {
  const replacing = currentPlan?.id && currentPlan.userId === userId ? currentPlan : null;
  const record = { userId, ...planData };

  const oldDays = replacing ? await base44.entities.PlanDay.filter({ planId: replacing.id }) : [];
  const plan = replacing
    ? { ...replacing, ...record, id: replacing.id }
    : await base44.entities.ReadingPlan.create(record);

  try {
    await base44.entities.PlanDay.bulkCreate(planDays.map((day) => ({
      planId: plan.id,
      userId,
      date: day.date,
      assignments: day.assignments,
    })));
  } catch (error) {
    // Don't leave an empty new plan behind.
    if (!replacing) await base44.entities.ReadingPlan.delete(plan.id).catch(() => {});
    throw error;
  }

  if (replacing) {
    await base44.entities.ReadingPlan.update(replacing.id, record);
    const oldIds = oldDays.filter((d) => d.planId === replacing.id).map((d) => d.id);
    // Old days are only removed once the new ones are saved. If a delete fails, the
    // switch still stands; a stray old day only matters if it shares a date.
    await Promise.allSettled(oldIds.map((id) => base44.entities.PlanDay.delete(id)));
  }
  return plan;
}
