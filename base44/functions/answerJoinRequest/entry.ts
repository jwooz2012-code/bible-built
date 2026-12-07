import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';

// A group leader approves or declines a request to join their ask-to-join group (sent by
// joinGroup as a 'group_join_request' notification to the leader). Approving adds the person
// and tells them they're in; declining just closes the request.

export async function handleAnswerJoinRequest(base44: any, user: any, body: any) {
  const db = base44.asServiceRole.entities;
  const notificationId = typeof body?.notificationId === 'string' ? body.notificationId : '';
  if (!notificationId) return { status: 400, body: { error: 'notificationId is required' } };
  const approve = body?.approve === true;

  const [request] = (await db.Notification.filter({ id: notificationId })) ?? [];
  if (!request || request.type !== 'group_join_request' || request.userId !== user.id) {
    return { status: 404, body: { error: 'Request not found' } };
  }
  const [group] = (await db.Group.filter({ id: request.relatedId })) ?? [];
  if (!group || group.ownerId !== user.id) return { status: 403, body: { error: 'Only the group leader can answer requests' } };
  const requesterId = request.payload?.requesterId;
  if (typeof requesterId !== 'string' || !requesterId) return { status: 404, body: { error: 'Request not found' } };

  const alreadyAnswered = request.payload?.answer;
  if (!alreadyAnswered) {
    if (approve && !(group.memberIds ?? []).includes(requesterId)) {
      await db.Group.update(group.id, { memberIds: [...(group.memberIds ?? []), requesterId] });
      await db.Notification.create({
        userId: requesterId,
        type: 'group_join_approved',
        message: `You're in! You joined "${group.name}"`,
        relatedId: group.id,
        isRead: false,
        createdAt: new Date().toISOString(),
        payload: { groupName: group.name },
      });
    }
    await db.Notification.update(request.id, { isRead: true, payload: { ...(request.payload ?? {}), answer: approve ? 'approved' : 'declined' } });
  }
  return { status: 200, body: { success: true, answer: alreadyAnswered ? request.payload.answer : approve ? 'approved' : 'declined' } };
}

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  let user;
  try { user = await base44.auth.me(); } catch { return Response.json({ error: 'Unauthorized' }, { status: 401 }); }
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  let body;
  try { body = await req.json(); } catch { return Response.json({ error: 'Invalid JSON body' }, { status: 400 }); }

  try {
    const { status, body: out } = await handleAnswerJoinRequest(base44, user, body);
    return Response.json(out, { status });
  } catch (err) {
    console.error('[answerJoinRequest] Error:', (err as Error)?.message);
    return Response.json({ error: 'Could not answer the request. Try again.' }, { status: 500 });
  }
});
