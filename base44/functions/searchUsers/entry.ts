import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';

// Find Friends search: matches the names people are shown by, or a full email address
// typed exactly. Part of an email address never matches (so nobody can list accounts by
// typing "@gmail"), and no email address is ever sent back.

const MAX_RESULTS = 10;
const ALL_USERS = 5000; // the whole user list, not just Base44's default first page

// A name to show for someone who never set one: the part of their email before the @
// (as cheer notifications already do). The email itself is never sent to anyone.
export function nameOf(u: any) {
  if (u?.full_name || u?.displayName) return u.full_name;
  return typeof u?.email === 'string' && u.email.includes('@') ? u.email.split('@')[0] : u?.full_name;
}

export function matches(u: any, q: string) {
  // For someone with no name this is the start of their email, which the app already shows as
  // their name; the rest of the address (like "@gmail.com") is never searched.
  const fullName = String(nameOf(u) ?? '').toLowerCase();
  const displayName = String(u?.displayName ?? '').toLowerCase();
  const email = String(u?.email ?? '').trim().toLowerCase();
  return fullName.includes(q) || displayName.includes(q) || (q.includes('@') && email === q);
}

export async function handleSearchUsers(base44: any, user: any, body: any) {
  const q = typeof body?.query === 'string' ? body.query.trim().toLowerCase() : '';
  if (!q) return { users: [] };
  const allUsers = await base44.asServiceRole.entities.User.list('-created_date', ALL_USERS);
  return {
    users: (allUsers ?? [])
      .filter((u: any) => u.id !== user.id && matches(u, q))
      .slice(0, MAX_RESULTS)
      .map((u: any) => ({ id: u.id, full_name: nameOf(u), displayName: u.displayName })),
  };
}

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  let user;
  try { user = await base44.auth.me(); } catch { return Response.json({ error: 'Unauthorized' }, { status: 401 }); }
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  let body;
  try { body = await req.json(); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }

  try {
    return Response.json(await handleSearchUsers(base44, user, body));
  } catch (err) {
    console.error('[searchUsers] Error:', (err as Error)?.message);
    return Response.json({ error: 'Search failed. Try again.' }, { status: 500 });
  }
});
