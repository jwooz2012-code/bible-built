import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

// Deletes a group for everyone. Only its leader (ownerId) can. The group itself goes first, so it
// disappears from everyone's list even if the cleanup after it is interrupted; then its board
// posts and the notifications that point to it (invites, join requests, prayers, recaps).
// Nobody's reading, XP or badges are touched. Running it again on a deleted group does nothing.

const statusOf = (err: any) => err?.status ?? err?.response?.status;
const pause = (attempt: number) => new Promise((r) => setTimeout(r, 400 * 2 ** attempt + Math.random() * 250));

// Retry when Base44 is busy (429), errors (5xx) or drops the request.
async function withRetry<T>(fn: () => Promise<T>, tries = 4): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (err) {
      const status = statusOf(err);
      const transient = status === 429 || status === undefined || status >= 500;
      if (!transient || i >= tries - 1) throw err;
      await pause(i);
    }
  }
}

// A record that's already gone counts as deleted.
async function deleteIfThere(entity: any, id: string) {
  try {
    await withRetry(() => entity.delete(id));
  } catch (err) {
    if (statusOf(err) !== 404) throw err;
  }
}

// Deletes every record of `entity` matching `query`, a page at a time, a few at once.
async function deleteAll(entity: any, query: Record<string, unknown>) {
  let deleted = 0;
  for (let round = 0; round < 50; round++) {
    const rows: any[] = (await withRetry(() => entity.filter(query, '-created_date', 200))) ?? [];
    if (!rows.length) break;
    for (let i = 0; i < rows.length; i += 4) {
      await Promise.all(rows.slice(i, i + 4).map((r) => deleteIfThere(entity, r.id)));
    }
    deleted += rows.length;
    if (rows.length < 200) break;
  }
  return deleted;
}

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  let user;
  try { user = await base44.auth.me(); } catch { return Response.json({ error: 'Unauthorized' }, { status: 401 }); }
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  let body;
  try { body = await req.json(); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const groupId = typeof body?.groupId === 'string' ? body.groupId : '';
  if (!groupId) return Response.json({ error: 'groupId is required' }, { status: 400 });

  const db = base44.asServiceRole.entities;
  try {
    const [group] = (await withRetry(() => db.Group.filter({ id: groupId }))) ?? [];
    if (!group) return Response.json({ success: true, alreadyDeleted: true });
    if (group.ownerId !== user.id) return Response.json({ error: 'Only the group leader can delete this group' }, { status: 403 });

    await deleteIfThere(db.Group, group.id);
  } catch (err) {
    console.error('[deleteGroup] Error:', (err as Error)?.message);
    return Response.json({ error: 'Could not delete the group. Try again.' }, { status: 500 });
  }

  // The group is gone; what's left is tidying up. A failure here is logged, not shown.
  const cleanup: Record<string, number | string> = {};
  for (const [name, entity, query] of [
    ['posts', db.GroupPost, { groupId }],
    ['notifications', db.Notification, { relatedId: groupId }],
  ] as const) {
    try {
      cleanup[name] = await deleteAll(entity, query);
    } catch (err) {
      cleanup[name] = 'incomplete';
      console.error(`[deleteGroup] Cleanup of ${name} for ${groupId} stopped:`, (err as Error)?.message);
    }
  }
  return Response.json({ success: true, cleanup });
});
