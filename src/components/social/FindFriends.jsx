import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { Search, UserPlus, Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { AvatarDisplay } from '@/components/profile/AvatarPicker';
import { triggerHaptic } from '@/components/utils/haptics';

const SEARCH_PAUSE_MS = 250; // search once typing pauses
const MIN_LETTERS = 2;

const searchKey = (userId, q) => ['userSearch', userId, q];
const suggestionsKey = (userId) => ['friendSuggestions', userId];

function useSettled(value, ms) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return settled;
}

const shownName = (u) => u.displayName || u.full_name || 'Member';

function PersonRow({ person, onAdd, onAccept }) {
  const [busy, setBusy] = useState(false);
  const run = async (fn) => { setBusy(true); try { await fn(person); } finally { setBusy(false); } };
  const status = person.status ?? 'none';
  return (
    <div className="flex items-center gap-3 px-4 py-3 border-b border-border last:border-0">
      <AvatarDisplay initials={shownName(person)[0]?.toUpperCase() ?? '?'} avatarData={person} size={32} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground truncate">{shownName(person)}</p>
        {person.sharedGroups > 0 && (
          <p className="text-xs text-muted-foreground">
            {person.sharedGroups === 1 ? 'In one of your groups' : `In ${person.sharedGroups} of your groups`}
          </p>
        )}
      </div>
      {status === 'friend' ? (
        <span className="h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1 bg-muted text-muted-foreground">
          <Check className="w-3.5 h-3.5" /> Friends
        </span>
      ) : status === 'requested' ? (
        <span className="h-8 px-3 rounded-lg text-xs font-semibold flex items-center bg-muted text-muted-foreground">Requested</span>
      ) : (
        <button
          onClick={() => run(status === 'incoming' ? onAccept : onAdd)}
          disabled={busy}
          className="h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1 disabled:opacity-50"
          style={{ background: 'rgba(34,197,94,0.12)', color: '#16A34A' }}
        >
          {status === 'incoming'
            ? <><Check className="w-3.5 h-3.5" /> Accept</>
            : <><UserPlus className="w-3.5 h-3.5" /> Add</>}
        </button>
      )}
    </div>
  );
}

const List = ({ children }) => (
  <div className="mt-2 rounded-xl border border-border bg-card overflow-hidden">{children}</div>
);

// Add and Accept, shared by the search and the suggestions so a change shows in both.
function useFriendActions(userId, onFriendsChanged) {
  const queryClient = useQueryClient();

  // Shows a new standing everywhere this person appears (results and suggestions).
  const setStanding = (id, patch) => {
    const update = (list) => (Array.isArray(list) ? list.map((u) => (u.id === id ? { ...u, ...patch } : u)) : list);
    queryClient.setQueriesData({ queryKey: ['userSearch', userId] }, update);
    queryClient.setQueryData(suggestionsKey(userId), update);
  };

  const add = async (person) => {
    try {
      await base44.functions.invoke('sendFriendRequest', { targetUserId: person.id });
      triggerHaptic();
      setStanding(person.id, { status: 'requested' });
      toast.success('Friend request sent!');
    } catch (err) {
      const status = err?.response?.status ?? err?.status;
      if (status === 409) {
        setStanding(person.id, { status: 'requested' });
        toast('Already friends or request pending');
      } else {
        toast.error('Could not send request. Try again.');
      }
    }
  };

  const accept = async (person) => {
    try {
      await base44.functions.invoke('acceptFriendRequest', { friendshipId: person.friendshipId });
      triggerHaptic();
      setStanding(person.id, { status: 'friend' });
      toast.success('Friend accepted!');
      onFriendsChanged?.();
    } catch {
      toast.error('Could not accept. Try again.');
    }
  };

  return { add, accept };
}

/**
 * Find Friends: search everyone by name (or a full email address), best matches first, each
 * with the right button for where you stand with them. `onFriendsChanged` runs after accepting.
 */
export default function FindFriends({ userId, onFriendsChanged }) {
  const { add, accept } = useFriendActions(userId, onFriendsChanged);
  const [text, setText] = useState('');
  const typed = text.trim().toLowerCase();
  const q = useSettled(typed, SEARCH_PAUSE_MS);
  const searching = q.length >= MIN_LETTERS;

  const results = useQuery({
    queryKey: searchKey(userId, q),
    queryFn: async () => (await base44.functions.invoke('searchUsers', { query: q })).data?.users ?? [],
    enabled: !!userId && searching,
    staleTime: 60 * 1000,
    retry: 1,
    placeholderData: keepPreviousData, // the last results stay up while a refined search loads
  });

  const waiting = typed.length >= MIN_LETTERS && (typed !== q || results.isFetching);
  const found = results.data ?? [];

  return (
    <div>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Search by name…"
          aria-label="Search for friends by name"
          autoComplete="off"
          className="w-full h-10 pl-9 pr-9 rounded-xl border border-border bg-muted text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring [&::-webkit-search-cancel-button]:hidden"
        />
        {text && (
          <button
            onClick={() => setText('')}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 h-7 w-7 flex items-center justify-center rounded-full text-muted-foreground hover:bg-background"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {typed.length > 0 && typed.length < MIN_LETTERS && (
        <p className="text-xs text-muted-foreground mt-2 text-center">Keep typing…</p>
      )}

      {typed.length >= MIN_LETTERS && (
        results.isError && !waiting ? (
          <div className="mt-2 text-center">
            <p className="text-xs text-muted-foreground">Search isn't working right now.</p>
            <button onClick={() => results.refetch()} className="mt-1 text-xs font-semibold text-foreground underline">Try again</button>
          </div>
        ) : found.length > 0 ? (
          <List>{found.map((u) => <PersonRow key={u.id} person={u} onAdd={add} onAccept={accept} />)}</List>
        ) : waiting || results.isPlaceholderData ? (
          <p className="text-xs text-muted-foreground mt-2 text-center">Searching…</p>
        ) : results.isSuccess ? (
          <p className="text-xs text-muted-foreground mt-2 text-center">
            No one found for “{text.trim()}”. Check the spelling, or try their full email address.
          </p>
        ) : null
      )}
    </div>
  );
}

/**
 * People from your groups you aren't friends with yet. Shows nothing (header included) when
 * there's no one to suggest; `header` is drawn above the list.
 */
export function GroupSuggestions({ userId, onFriendsChanged, header }) {
  const { add, accept } = useFriendActions(userId, onFriendsChanged);
  const suggestions = useQuery({
    queryKey: suggestionsKey(userId),
    queryFn: async () => (await base44.functions.invoke('searchUsers', { query: '' })).data?.suggestions ?? [],
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
  const suggested = (suggestions.data ?? []).filter((u) => u.status !== 'friend');
  if (suggested.length === 0) return null;
  return (
    <div>
      {header}
      <div className="rounded-2xl border border-border bg-card overflow-hidden">
        {suggested.map((u) => <PersonRow key={u.id} person={u} onAdd={add} onAccept={accept} />)}
      </div>
    </div>
  );
}
