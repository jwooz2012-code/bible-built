import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';

// Ends a friendship between the signed-in user and friendId, from either side.
// The other person isn't notified. Running it again does nothing more, and
// either of them can send a new friend request afterwards.
Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  let user;
  try { user = await base44.auth.me(); } catch { return Response.json({ error: 'Unauthorized' }, { status: 401 }); }
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  let body;
  try { body = await req.json(); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const { friendId } = body ?? {};
  if (!friendId || typeof friendId !== 'string') return Response.json({ error: 'friendId is required' }, { status: 400 });
  if (friendId === user.id) return Response.json({ error: 'Cannot remove yourself' }, { status: 400 });

  try {
    const db = base44.asServiceRole.entities;

    // A friendship is stored once, with either person as user1.
    const [sent, received] = await Promise.all([
      db.Friendship.filter({ user1Id: user.id, user2Id: friendId }),
      db.Friendship.filter({ user1Id: friendId, user2Id: user.id }),
    ]);
    const friendships = [...sent, ...received];
    for (const f of friendships) {
      await db.Friendship.delete(f.id);
    }

    // Keep each person's friendIds list in step (written when a request is accepted).
    const people = await db.User.filter({ $or: [{ id: user.id }, { id: friendId }] });
    for (const person of people) {
      const otherId = person.id === user.id ? friendId : user.id;
      const current = person.friendIds ?? [];
      if (current.includes(otherId)) {
        await db.User.update(person.id, { friendIds: current.filter((id) => id !== otherId) });
      }
    }

    return Response.json({ success: true, removed: friendships.length });
  } catch (err) {
    console.error('[removeFriend] Error:', err?.message);
    return Response.json({ error: err?.message || 'Internal error' }, { status: 500 });
  }
});
