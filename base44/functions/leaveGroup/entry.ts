import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

// Takes the signed-in user out of a group. The leader can't leave (the group would have no
// leader); they delete it instead. Nobody is notified, and the person's reading is untouched.
// They can join again later the usual way. Running it again does nothing more.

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
    if (group) {
      if (group.ownerId === user.id) {
        return Response.json({ error: "Leaders can't leave their own group. Delete it instead." }, { status: 400 });
      }
      const memberIds: string[] = group.memberIds ?? [];
      if (memberIds.includes(user.id)) {
        // Re-read right before writing, so someone joining at the same moment isn't dropped.
        await withRetry(async () => {
          const [latest] = (await db.Group.filter({ id: groupId })) ?? [];
          if (!latest) return;
          const ids: string[] = latest.memberIds ?? [];
          if (ids.includes(user.id)) await db.Group.update(groupId, { memberIds: ids.filter((id) => id !== user.id) });
        });
      }
    }

    // Keep the person's own list of groups in step (written when they join).
    const groupIds: string[] = user.groupIds ?? [];
    if (groupIds.includes(groupId)) {
      try {
        await withRetry(() => base44.auth.updateMe({ groupIds: groupIds.filter((id) => id !== groupId) }));
      } catch (err) {
        console.error('[leaveGroup] Could not update groupIds:', (err as Error)?.message);
      }
    }

    return Response.json({ success: true });
  } catch (err) {
    console.error('[leaveGroup] Error:', (err as Error)?.message);
    return Response.json({ error: 'Could not leave the group. Try again.' }, { status: 500 });
  }
});
