import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';

// Joins a group by its code (typed on the Friends tab) or by its id (an invite link, an invite
// notification, or a group found in search). Private groups (the default) only let someone in
// with the code (invite links carry it) or a pending invite from a member; groups listed as
// open let anyone in; in ask-to-join groups it sends the leader a request instead
// (answerJoinRequest approves it). getGroupData uses the same rule for who may preview a group.

const LISTED_MODES = ['open', 'request'];
export const joinModeOf = (g: any) => (LISTED_MODES.includes(g?.joinMode) ? g.joinMode : 'private');
export const codeMatches = (g: any, code: unknown) =>
  typeof code === 'string' && !!g?.joinCode && code.trim().toUpperCase() === String(g.joinCode).toUpperCase();
const isMember = (g: any, userId: string) => g?.ownerId === userId || (g?.memberIds ?? []).includes(userId);

export async function hasInvite(db: any, groupId: string, userId: string) {
  const rows = await db.Notification.filter({ userId, type: 'group_invite', relatedId: groupId }, '-created_date', 1);
  return (rows ?? []).some((n: any) => n?.userId === userId && n?.relatedId === groupId && n?.type === 'group_invite');
}

/** The request someone sent to join a group that the leader hasn't answered yet, if any. */
export async function pendingRequest(db: any, groupId: string, userId: string) {
  const rows = await db.Notification.filter({ type: 'group_join_request', relatedId: groupId }, '-created_date', 500);
  return (rows ?? []).find((n: any) => n?.relatedId === groupId && n?.payload?.requesterId === userId && !n?.payload?.answer) ?? null;
}

async function askToJoin(db: any, group: any, user: any) {
  if (await pendingRequest(db, group.id, user.id)) return;
  const name = user.displayName || user.full_name || 'Someone';
  await db.Notification.create({
    userId: group.ownerId,
    type: 'group_join_request',
    message: `${name} asked to join "${group.name}"`,
    relatedId: group.id,
    isRead: false,
    createdAt: new Date().toISOString(),
    payload: { requesterId: user.id, requesterName: name, groupName: group.name },
  });
}

export async function handleJoinGroup(base44: any, user: any, body: any) {
  const db = base44.asServiceRole.entities;
  const groupId = typeof body?.groupId === 'string' ? body.groupId : '';
  const joinCode = typeof body?.joinCode === 'string' ? body.joinCode.trim().toUpperCase() : '';
  const code = joinCode || (typeof body?.code === 'string' ? body.code : '');
  if (!groupId && !joinCode) return { status: 400, body: { error: 'groupId or joinCode is required' } };

  const found = groupId
    ? await db.Group.filter({ id: groupId })
    : await db.Group.filter({ joinCode });
  const group = (found ?? []).find((g: any) => (groupId ? g?.id === groupId : codeMatches(g, joinCode)));
  if (!group) return { status: 404, body: { error: groupId ? 'Group not found' : 'No group has that code' } };

  if (!isMember(group, user.id)) {
    const allowed = codeMatches(group, code) || joinModeOf(group) === 'open' || (await hasInvite(db, group.id, user.id));
    if (!allowed && joinModeOf(group) === 'request') {
      await askToJoin(db, group, user);
      return { status: 202, body: { requested: true, group: { id: group.id } } };
    }
    if (!allowed) {
      return { status: 403, body: { error: 'This group is private. Ask a member for an invite link.', private: true } };
    }
    await db.Group.update(group.id, { memberIds: [...(group.memberIds ?? []), user.id] });
  }

  const currentGroupIds = user.groupIds ?? [];
  if (!currentGroupIds.includes(group.id)) {
    await base44.auth.updateMe({ groupIds: [...currentGroupIds, group.id] });
  }
  return { status: 200, body: { success: true, group: { id: group.id } } };
}

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  let user;
  try { user = await base44.auth.me(); } catch { return Response.json({ error: 'Unauthorized' }, { status: 401 }); }
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  let body;
  try { body = await req.json(); } catch { return Response.json({ error: 'Invalid JSON body' }, { status: 400 }); }

  try {
    const { status, body: out } = await handleJoinGroup(base44, user, body);
    return Response.json(out, { status });
  } catch (err) {
    console.error('[joinGroup] Error:', (err as Error)?.message, err);
    return Response.json({ error: 'Could not join the group. Try again.' }, { status: 500 });
  }
});
