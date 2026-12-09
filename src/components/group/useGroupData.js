import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { getDateKey } from '@/components/bible/utils/dateUtils';

// Group pages are remembered for a while, so reopening one is instant; anything older
// than a minute refreshes quietly in the background while the remembered copy shows.
const FRESH_MS = 60 * 1000;
const KEEP_MS = 15 * 60 * 1000;

// A copy of each recently opened group is also saved on the device, so reopening it shows
// straight away (even after the app was closed) while fresh data loads. Only members' copies
// are kept, only for the day they were saved (so "read today" and streaks are never stale),
// and only for the last few groups opened.
const MAX_SAVED_GROUPS = 4;
const MAX_SAVED_BYTES = 300 * 1024;

export const groupDataKey = (groupId) => ['groupData', groupId];
export const myGroupsKey = (userId) => ['myGroups', userId];

// The reader's own today and start of week (Sunday), so streaks follow their time zone.
function readerDates() {
  const sunday = new Date();
  sunday.setHours(0, 0, 0, 0);
  sunday.setDate(sunday.getDate() - sunday.getDay());
  return { today: getDateKey(), weekStart: getDateKey(sunday) };
}

async function fetchGroupData(groupId, code) {
  // `summary` asks for per-member totals and recent reading instead of full histories.
  // A server that doesn't know it yet answers the old way, and the page handles both.
  // `code` (from an invite link) lets someone outside a private group see who's in it.
  const res = await base44.functions.invoke('getGroupData', { groupId, summary: true, ...readerDates(), ...(code ? { code } : {}) });
  return res.data ?? {};
}

const savedKey = (userId, groupId) => `bb.groupData.${userId}.${groupId}`;
const savedListKey = (userId) => `bb.groupData.${userId}`;

function readSaved(userId, groupId) {
  if (!userId || !groupId) return undefined;
  try {
    const saved = JSON.parse(localStorage.getItem(savedKey(userId, groupId)) || 'null');
    const { today, weekStart } = readerDates();
    if (!saved?.data?.group || saved.today !== today || saved.weekStart !== weekStart) return undefined;
    return { ...saved.data, saved: true };
  } catch {
    return undefined;
  }
}

function forget(userId, groupId) {
  try {
    localStorage.removeItem(savedKey(userId, groupId));
    const list = JSON.parse(localStorage.getItem(savedListKey(userId)) || '[]').filter((id) => id !== groupId);
    localStorage.setItem(savedListKey(userId), JSON.stringify(list));
  } catch {
    /* storage unavailable */
  }
}

/** Drops the device's saved copy of a group (after leaving or deleting it). */
export const forgetSavedGroup = (userId, groupId) => { if (userId && groupId) forget(userId, groupId); };

function save(userId, groupId, data) {
  // Only the compact summary is worth keeping; a non-member's view isn't kept at all.
  if (data?.preview) { forget(userId, groupId); return; }
  if (!isSummary(data)) return;
  try {
    const text = JSON.stringify({ ...readerDates(), data });
    if (text.length > MAX_SAVED_BYTES) { forget(userId, groupId); return; }
    const list = [groupId, ...JSON.parse(localStorage.getItem(savedListKey(userId)) || '[]').filter((id) => id !== groupId)];
    list.slice(MAX_SAVED_GROUPS).forEach((id) => localStorage.removeItem(savedKey(userId, id)));
    localStorage.setItem(savedKey(userId, groupId), text);
    localStorage.setItem(savedListKey(userId), JSON.stringify(list.slice(0, MAX_SAVED_GROUPS)));
  } catch {
    /* storage full or unavailable: the group just loads as usual next time */
  }
}

// A busy moment (Base44 refusing, which the server reports as 503) or a dropped connection is
// retried once, after a short pause, so the page doesn't fail on a blip; anything else
// (like not being allowed to see the group) shows straight away.
const statusOf = (err) => err?.status ?? err?.response?.status;
const isTemporary = (err) => { const s = statusOf(err); return s === undefined || s === 429 || s >= 500; };
const retryOnce = (count, err) => count < 1 && isTemporary(err);
/** True when the group is private and this person has no invite or code for it. */
export const isPrivateGroupError = (err) => statusOf(err) === 403;
const retryPause = () => 1500 + Math.random() * 1000;

/** True when the reply has per-member stats and only recent reading (see getGroupData). */
export const isSummary = (data) => data?.format === 'summary-1';

/**
 * Everything the group page shows: { group, members, logs } and, from newer servers,
 * `milestones` plus `members[].stats` ({ streak, weekChapters, readToday }). Someone outside
 * the group gets `preview: true` with names and pictures only. `saved: true` marks the
 * device's copy, shown while fresh data loads.
 */
export function useGroupData(groupId, userId, code) {
  const query = useQuery({
    queryKey: groupDataKey(groupId),
    queryFn: () => fetchGroupData(groupId, code),
    enabled: !!groupId,
    staleTime: FRESH_MS,
    gcTime: KEEP_MS,
    retry: retryOnce,
    retryDelay: retryPause,
    placeholderData: () => readSaved(userId, groupId),
  });

  // Keep the device's copy up to date (including edits like a new group name).
  useEffect(() => {
    if (!userId || !groupId || !query.data || query.isPlaceholderData) return;
    save(userId, groupId, query.data);
  }, [userId, groupId, query.data, query.isPlaceholderData]);

  return query;
}

/** Starts loading a group before it's opened (e.g. as a finger touches it). Skips groups loaded in the last minute. */
export function prefetchGroupData(queryClient, groupId) {
  if (!groupId) return Promise.resolve();
  return queryClient.prefetchQuery({
    queryKey: groupDataKey(groupId),
    queryFn: () => fetchGroupData(groupId),
    staleTime: FRESH_MS,
    gcTime: KEEP_MS,
    retry: false, // only a head start: opening the group loads (and retries) it anyway
  }).catch(() => {});
}
