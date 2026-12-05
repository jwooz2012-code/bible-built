import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { getDateKey } from '@/components/bible/utils/dateUtils';

// Group pages are remembered for a while, so reopening one is instant; anything older
// than a minute refreshes quietly in the background while the remembered copy shows.
const FRESH_MS = 60 * 1000;
const KEEP_MS = 15 * 60 * 1000;

export const groupDataKey = (groupId) => ['groupData', groupId];
export const myGroupsKey = (userId) => ['myGroups', userId];

// The reader's own today and start of week (Sunday), so streaks follow their time zone.
function readerDates() {
  const sunday = new Date();
  sunday.setHours(0, 0, 0, 0);
  sunday.setDate(sunday.getDate() - sunday.getDay());
  return { today: getDateKey(), weekStart: getDateKey(sunday) };
}

async function fetchGroupData(groupId) {
  // `summary` asks for per-member totals and recent reading instead of full histories.
  // A server that doesn't know it yet answers the old way, and the page handles both.
  const res = await base44.functions.invoke('getGroupData', { groupId, summary: true, ...readerDates() });
  return res.data ?? {};
}

/** True when the reply has per-member stats and only recent reading (see getGroupData). */
export const isSummary = (data) => data?.format === 'summary-1';

/**
 * Everything the group page shows: { group, members, logs } and, from newer servers,
 * `milestones` plus `members[].stats` ({ streak, weekChapters, readToday }).
 */
export function useGroupData(groupId) {
  return useQuery({
    queryKey: groupDataKey(groupId),
    queryFn: () => fetchGroupData(groupId),
    enabled: !!groupId,
    staleTime: FRESH_MS,
    gcTime: KEEP_MS,
  });
}

/** Starts loading a group before it's opened (e.g. as a finger touches it). Skips groups loaded in the last minute. */
export function prefetchGroupData(queryClient, groupId) {
  if (!groupId) return Promise.resolve();
  return queryClient.prefetchQuery({
    queryKey: groupDataKey(groupId),
    queryFn: () => fetchGroupData(groupId),
    staleTime: FRESH_MS,
    gcTime: KEEP_MS,
  }).catch(() => {});
}
