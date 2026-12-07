import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { Search, X, ChevronRight, KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { triggerHaptic } from '@/components/utils/haptics';

const SEARCH_PAUSE_MS = 250;
const MIN_LETTERS = 2;
const CODE = /^[A-Z2-9]{6}$/; // join codes: 6 letters and numbers

const searchKey = (userId, q) => ['groupSearch', userId, q];

function useSettled(value, ms) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return settled;
}

const statusOf = (err) => err?.response?.status ?? err?.status;

function GroupRow({ group, onOpen, onJoin }) {
  const [busy, setBusy] = useState(false);
  const join = async (e) => { e.stopPropagation(); setBusy(true); try { await onJoin(group); } finally { setBusy(false); } };
  const details = [
    `${group.memberCount} ${group.memberCount === 1 ? 'member' : 'members'}`,
    group.readersThisWeek > 0 ? `${group.readersThisWeek} read this week` : null,
  ].filter(Boolean).join(' · ');
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(group)}
      onKeyDown={(e) => { if (e.key === 'Enter') onOpen(group); }}
      className="flex items-center gap-3 px-4 py-3 border-b border-border last:border-0 cursor-pointer active:bg-muted/60"
    >
      {group.avatarUrl ? (
        <img src={group.avatarUrl} alt="" className="w-9 h-9 rounded-xl object-cover border border-border shrink-0" />
      ) : (
        <div className="w-9 h-9 rounded-xl bg-muted border border-border flex items-center justify-center text-sm font-bold text-muted-foreground shrink-0">
          {(group.name ?? '?')[0]?.toUpperCase()}
        </div>
      )}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground truncate">{group.name}</p>
        <p className="text-xs text-muted-foreground">{details}</p>
      </div>
      {group.myStatus === 'member' ? (
        <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
      ) : group.myStatus === 'requested' ? (
        <span className="h-8 px-3 rounded-lg text-xs font-semibold flex items-center bg-muted text-muted-foreground shrink-0">Requested</span>
      ) : (
        <button
          onClick={join}
          disabled={busy}
          className="h-8 px-3 rounded-lg text-xs font-semibold shrink-0 disabled:opacity-50"
          style={{ background: 'rgba(34,197,94,0.12)', color: '#16A34A' }}
        >
          {group.joinMode === 'request' ? 'Ask to join' : 'Join'}
        </button>
      )}
    </div>
  );
}

const List = ({ children }) => (
  <div className="mt-2 rounded-xl border border-border bg-card overflow-hidden">{children}</div>
);

/**
 * Find a Group: search listed groups by name, or type a 6-letter join code. With nothing
 * typed, the biggest listed groups you aren't in. `onJoined` runs after joining a group.
 */
export default function FindGroups({ userId, onJoined }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, updateUser } = useAuth();
  const [text, setText] = useState('');
  const [joiningCode, setJoiningCode] = useState(false);
  const typed = text.trim().toLowerCase();
  const q = useSettled(typed, SEARCH_PAUSE_MS);
  const code = text.trim().toUpperCase();
  const looksLikeCode = CODE.test(code);

  const results = useQuery({
    queryKey: searchKey(userId, q),
    queryFn: async () => (await base44.functions.invoke('searchGroups', { query: q })).data?.groups ?? [],
    enabled: !!userId && q.length >= MIN_LETTERS,
    staleTime: 60 * 1000,
    retry: 1,
    placeholderData: keepPreviousData,
  });
  const browse = useQuery({
    queryKey: searchKey(userId, ''),
    queryFn: async () => (await base44.functions.invoke('searchGroups', { query: '' })).data?.groups ?? [],
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  const setStatus = (id, myStatus) => {
    queryClient.setQueriesData({ queryKey: ['groupSearch', userId] }, (list) =>
      (Array.isArray(list) ? list.map((g) => (g.id === id ? { ...g, myStatus } : g)) : list));
  };

  const joined = (groupId) => {
    triggerHaptic();
    updateUser?.({ groupIds: [...new Set([...(user?.groupIds ?? []), groupId])] });
    setStatus(groupId, 'member');
    onJoined?.();
    navigate(`/group-detail?id=${groupId}`);
  };

  const join = async (group) => {
    try {
      const res = await base44.functions.invoke('joinGroup', { groupId: group.id });
      if (res.data?.requested) {
        setStatus(group.id, 'requested');
        toast.success('Request sent to the group leader');
        return;
      }
      toast.success('You joined the group!');
      joined(group.id);
    } catch (err) {
      toast.error(statusOf(err) === 403 ? 'This group is private now.' : 'Could not join the group. Try again.');
    }
  };

  const joinWithCode = async () => {
    setJoiningCode(true);
    try {
      const res = await base44.functions.invoke('joinGroup', { joinCode: code });
      toast.success('You joined the group!');
      setText('');
      joined(res.data?.group?.id);
    } catch (err) {
      toast.error(statusOf(err) === 404 ? 'No group found with that code' : 'Could not join the group. Try again.');
    } finally {
      setJoiningCode(false);
    }
  };

  const open = (group) => navigate(`/group-detail?id=${group.id}`);
  const waiting = typed.length >= MIN_LETTERS && (typed !== q || results.isFetching);
  const found = results.data ?? [];
  const suggested = browse.data ?? [];

  return (
    <div>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Search groups or enter a join code…"
          aria-label="Search groups by name or enter a join code"
          autoComplete="off"
          autoCapitalize="off"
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

      {looksLikeCode && (
        <button
          onClick={joinWithCode}
          disabled={joiningCode}
          className="mt-2 w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-border bg-card text-left disabled:opacity-60"
        >
          <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: 'rgba(34,197,94,0.12)' }}>
            <KeyRound className="w-4 h-4" style={{ color: '#16A34A' }} />
          </div>
          <p className="flex-1 text-sm text-foreground">
            Join with code <span className="font-mono font-bold tracking-widest">{code}</span>
          </p>
          <span className="text-xs font-semibold" style={{ color: '#16A34A' }}>{joiningCode ? 'Joining…' : 'Join'}</span>
        </button>
      )}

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
          <List>{found.map((g) => <GroupRow key={g.id} group={g} onOpen={open} onJoin={join} />)}</List>
        ) : waiting || results.isPlaceholderData ? (
          <p className="text-xs text-muted-foreground mt-2 text-center">Searching…</p>
        ) : results.isSuccess && !looksLikeCode ? (
          <p className="text-xs text-muted-foreground mt-2 text-center">
            No groups found for “{text.trim()}”. Private groups don't show in search, so ask a member for their invite link or join code.
          </p>
        ) : null
      )}

      {!typed && suggested.length > 0 && (
        <div className="mt-3">
          <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Groups you can join</p>
          <List>{suggested.map((g) => <GroupRow key={g.id} group={g} onOpen={open} onJoin={join} />)}</List>
        </div>
      )}
    </div>
  );
}
