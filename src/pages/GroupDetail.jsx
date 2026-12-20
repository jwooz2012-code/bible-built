import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Users, Check, Flame, BookOpen, Target, UserPlus, Share2, Pencil, MoreHorizontal, LogOut, Trash2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { useTheme } from '@/components/ThemeProvider';
import { toast } from 'sonner';
import { AvatarDisplay } from '@/components/profile/AvatarPicker';
import GroupEditSheet from '@/components/group/GroupEditSheet';
import { triggerHaptic } from '@/components/utils/haptics';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { friendsPageKey } from '@/components/social/useFriendsPage';
import { groupByDateKey, computeStreakWithGrace } from '@/components/trackers/deriveStats';
import { restDaysOf, streakDaysDesc } from '@/components/streak/restDays';
import { getDateKey } from '@/components/bible/utils/dateUtils';
import CommunityFeed from '@/components/community/CommunityFeed';
import CheerButton from '@/components/community/CheerButton';
import { useCheersFor } from '@/components/community/useCheers';
import WeeklyRecapCard from '@/components/social/WeeklyRecapCard';
import GroupBoards from '@/components/group/GroupBoards';
import GroupSectionTabs from '@/components/group/GroupSectionTabs';
import { boardHasNew } from '@/components/group/boardSeen';
import { useGroupData, groupDataKey, myGroupsKey, isSummary, isPrivateGroupError, forgetSavedGroup } from '@/components/group/useGroupData';

// The section each group last had open, remembered on this device.
const SECTIONS = ['leaders', 'takeaway', 'prayer', 'activity'];
const sectionKey = (groupId) => `bb.groupTab.${groupId}`;
function rememberedSection(groupId) {
  try { return localStorage.getItem(sectionKey(groupId)); } catch { return null; }
}
function rememberSection(groupId, section) {
  try { localStorage.setItem(sectionKey(groupId), section); } catch { /* storage unavailable */ }
}

// Shown while a group loads for the first time: the real header right away, then
// placeholders shaped like the page, so nothing jumps when the data arrives.
function GroupHeaderShell({ name, avatarUrl, memberCount, onBack, children }) {
  return (
    <div className="min-h-screen bg-background pb-28">
      <div className="max-w-lg mx-auto px-5 pt-[max(4rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-3 mb-1">
          <button onClick={onBack} className="h-9 w-9 flex items-center justify-center rounded-xl hover:bg-muted transition-colors shrink-0">
            <ArrowLeft className="w-5 h-5" />
          </button>
          {avatarUrl ? (
            <img src={avatarUrl} alt="group" className="w-10 h-10 rounded-xl object-cover border border-border shrink-0" />
          ) : (
            <div className="w-10 h-10 rounded-xl bg-muted border border-border flex items-center justify-center text-lg font-bold text-muted-foreground shrink-0">
              {name[0]?.toUpperCase()}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-bold text-foreground truncate">{name}</h1>
            {memberCount != null
              ? <p className="text-xs text-muted-foreground">👥 {memberCount} members</p>
              : memberCount === undefined && <div className="h-3 w-20 mt-1 rounded bg-muted animate-pulse" />}
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

function GroupSkeleton() {
  return (
    <div className="mt-5" aria-busy="true" aria-label="Loading group">
      <div className="py-2">
        <div className="h-14 rounded-2xl bg-muted animate-pulse" />
      </div>
      <div className="pt-3 space-y-3">
        <div className="h-10 rounded-xl bg-muted/70 animate-pulse" />
        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3 border-b border-border last:border-0">
              <div className="w-7 h-5 rounded bg-muted animate-pulse" />
              <div className="w-9 h-9 rounded-full bg-muted animate-pulse" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3 w-28 rounded bg-muted animate-pulse" />
                <div className="h-2.5 w-14 rounded bg-muted/70 animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function RankBadge({ rank }) {
  if (rank === 1) return <span className="text-lg">🥇</span>;
  if (rank === 2) return <span className="text-lg">🥈</span>;
  if (rank === 3) return <span className="text-lg">🥉</span>;
  return <span className="w-7 text-center text-sm font-bold text-muted-foreground">{rank}</span>;
}

function LeaderRow({ rank, member, stat, unit, isMe, canCheer, onViewProfile }) {
  const name = member.displayName ?? member.full_name ?? 'Member';
  return (
    <div className={`flex items-center gap-3 px-4 py-3 border-b border-border last:border-0 transition-colors ${isMe ? 'bg-primary/5' : ''}`}>
      <div className="w-7 flex items-center justify-center shrink-0">
        <RankBadge rank={rank} />
      </div>
      <button onClick={onViewProfile} className="flex items-center gap-2 flex-1 min-w-0 text-left">
        <AvatarDisplay initials={name[0]?.toUpperCase() ?? '?'} avatarData={member} size={36} />
        <div className="flex-1 min-w-0">
          <p className={`text-sm font-semibold truncate ${isMe ? 'text-primary' : 'text-foreground'}`}>
            {name} {isMe && <span className="text-xs font-normal text-muted-foreground">(you)</span>}
          </p>
          <p className="text-xs text-muted-foreground">{stat} {unit}</p>
        </div>
      </button>
      {!isMe && canCheer && <CheerButton toUser={member} />}
    </div>
  );
}

/** What someone outside the group sees: who's in it, and that joining shows the rest. */
function GroupPreview({ members, onViewProfile, join, onJoin }) {
  const [busy, setBusy] = useState(false);
  const run = async () => { setBusy(true); try { await onJoin(); } finally { setBusy(false); } };
  return (
    <div className="mt-5">
      {join === 'requested' ? (
        <div className="mb-4 rounded-2xl border border-border bg-card px-4 py-3 text-center">
          <p className="text-sm font-semibold text-foreground">Request sent</p>
          <p className="text-xs text-muted-foreground mt-0.5">The group leader will let you in soon.</p>
        </div>
      ) : (join === 'join' || join === 'ask') && (
        <button
          onClick={run}
          disabled={busy}
          className="mb-4 w-full h-12 rounded-2xl text-sm font-bold text-white disabled:opacity-60"
          style={{ background: 'linear-gradient(135deg,#16A34A,#22C55E)' }}
        >
          {busy ? '…' : join === 'ask' ? 'Ask to Join' : 'Join Group'}
        </button>
      )}
      <div className="rounded-2xl border border-border bg-card overflow-hidden">
        {members.map((m) => {
          const name = m.displayName || m.full_name || 'Member';
          return (
            <button key={m.id} onClick={() => onViewProfile(m.id)}
              className="w-full flex items-center gap-3 px-4 py-3 border-b border-border last:border-0 text-left">
              <AvatarDisplay initials={name[0]?.toUpperCase() ?? '?'} avatarData={m} size={36} />
              <p className="flex-1 min-w-0 text-sm font-semibold text-foreground truncate">{name}</p>
            </button>
          );
        })}
      </div>
      <p className="mt-4 text-center text-sm text-muted-foreground">
        Join this group to see its reading, leaderboard and activity.
      </p>
    </div>
  );
}

export default function GroupDetail() {
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();
  const params = new URLSearchParams(window.location.search);
  const groupId = params.get('id');
  const groupName = params.get('name') ?? 'Group';
  const shouldAutoJoin = params.get('join') === 'true';
  const inviteCode = params.get('code') ?? undefined; // invite links carry the group's code
  const openBoard = params.get('board');
  // A link to a board (e.g. from a prayer notification) opens it; otherwise the last section viewed here.
  const [section, setSection] = useState(() => {
    if (openBoard === 'prayer' || openBoard === 'takeaway') return openBoard;
    const saved = rememberedSection(groupId);
    return SECTIONS.includes(saved) ? saved : 'leaders';
  });
  const tabsRef = useRef(null);

  const queryClient = useQueryClient();
  // Remembered between visits: a group opened in the last few minutes shows instantly and refreshes quietly.
  const { data: groupData, isLoading: loading, isError: loadFailed, error: loadError, refetch } = useGroupData(groupId, user?.id, inviteCode);
  const group = groupData?.group ?? null;
  const members = useMemo(() => groupData?.members ?? [], [groupData]);
  const allLogs = useMemo(() => groupData?.logs ?? [], [groupData]);
  // Newer servers send each member's stats and only recent reading; older ones send full histories.
  const summary = isSummary(groupData);
  const milestones = summary ? (groupData?.milestones ?? []) : null;
  // Someone who isn't in the group only gets names and pictures (the server sends nothing else).
  const preview = !!groupData?.preview;
  const feedUsers = useMemo(() => Object.fromEntries(members.map((u) => [u.id, u])), [members]);
  // Cheers load once the group does (or straight away from the device's saved copy), rather
  // than alongside it: two lookups at once on a busy moment made Base44 refuse the group itself.
  const cheerIds = useMemo(
    () => (group ? [...new Set([group.ownerId, ...(group.memberIds ?? [])])].filter(Boolean) : []),
    [group],
  );
  useCheersFor(preview ? [] : cheerIds);
  const setGroup = (updated) => queryClient.setQueryData(groupDataKey(groupId), (d) => (d ? { ...d, group: updated } : d));
  const [recap, setRecap] = useState(null);
  const [tab, setTab] = useState('streak');
  const [copied, setCopied] = useState(false);
  const [friends, setFriends] = useState([]);
  const [showInviteFriends, setShowInviteFriends] = useState(false);
  const [friendSearch, setFriendSearch] = useState('');
  const [invitedFriends, setInvitedFriends] = useState({});
  const [confirmRemove, setConfirmRemove] = useState(null); // member object to remove
  const [showEditSheet, setShowEditSheet] = useState(false);

  // After joining or removing someone, fetch the group again (the page keeps showing meanwhile).
  const load = useCallback(() => queryClient.invalidateQueries({ queryKey: groupDataKey(groupId) }), [queryClient, groupId]);

  // This week's recap shows once: the first time the group is opened after it arrives (that
  // counts as reading it, on every device). After that it only shows when opened from the
  // notification (`recap=1`), until it's a week old.
  const fromRecapNotification = params.get('recap') === '1';
  useEffect(() => {
    if (!user?.id || !groupId) return;
    base44.entities.Notification.filter({ userId: user.id, type: 'weekly_recap', relatedId: groupId }, '-created_date', 5)
      .then((list) => {
        const latest = [...list].sort((a, b) => new Date(b.createdAt ?? b.created_date) - new Date(a.createdAt ?? a.created_date))[0];
        const fresh = latest && Date.now() - new Date(latest.createdAt ?? latest.created_date).getTime() < 7 * 86400000;
        if (!fresh) { setRecap(null); return; }
        const firstLook = !latest.payload?.seen && !latest.payload?.dismissed;
        setRecap(fromRecapNotification || firstLook ? latest : null);
        if (firstLook) {
          base44.entities.Notification.update(latest.id, { isRead: true, payload: { ...(latest.payload ?? {}), seen: true } }).catch(() => {});
        }
      })
      .catch(() => {});
  }, [user?.id, groupId, fromRecapNotification]);

  useEffect(() => {
    if (!shouldAutoJoin || !groupId || !user?.id || !group) return;
    const alreadyMember = (group.memberIds ?? []).includes(user.id);
    if (alreadyMember) return;
    // Only links that can let someone straight in (a code, an invite or an open group) join here;
    // in an ask-to-join group the preview's button sends the request instead.
    if (groupData?.preview && groupData.join && groupData.join !== 'join') return;
    base44.functions.invoke('joinGroup', { groupId, ...(inviteCode ? { code: inviteCode } : {}) }).then((res) => {
      if (res.data?.requested) return;
      updateUser({ groupIds: [...(user.groupIds ?? []), groupId] });
      toast.success('You joined the group!');
      load(); // reload via the new combined function
    }).catch(() => toast.error('Could not join this group. Ask a member for a new invite link.'));
  }, [shouldAutoJoin, groupId, user?.id, group]);

  // The button on a group's preview: joins, or asks the leader in an ask-to-join group.
  const joinFromPreview = async () => {
    try {
      const res = await base44.functions.invoke('joinGroup', { groupId, ...(inviteCode ? { code: inviteCode } : {}) });
      if (res.data?.requested) {
        queryClient.setQueryData(groupDataKey(groupId), (d) => (d ? { ...d, join: 'requested' } : d));
        toast.success('Request sent to the group leader');
        return;
      }
      updateUser({ groupIds: [...new Set([...(user?.groupIds ?? []), groupId])] });
      toast.success('You joined the group!');
      await load();
    } catch {
      toast.error('Could not join this group. Try again.');
    }
  };

  const loadFriends = useCallback(async () => {
    if (!user?.id) return;
    const [sent, received] = await Promise.all([
      base44.entities.Friendship.filter({ user1Id: user.id, status: 'accepted' }),
      base44.entities.Friendship.filter({ user2Id: user.id, status: 'accepted' }),
    ]);
    const friendIds = [...sent, ...received].map(f => f.user1Id === user.id ? f.user2Id : f.user1Id);
    if (friendIds.length === 0) { setFriends([]); return; }
    const res = await base44.functions.invoke('getUsersByIds', { ids: friendIds });
    setFriends(res.data?.users ?? []);
  }, [user?.id]);

  const today = getDateKey();
  const graceAvailableByMonth = useMemo(() => {
    const map = {};
    if (summary) return map; // the server already worked out streaks
    const currentMonthKey = today.substring(0, 7);
    if (allLogs && allLogs.length) {
      const months = new Set(allLogs.map(l => l.dateKey.substring(0, 7)));
      months.add(currentMonthKey);
      for (const m of months) {
        map[m] = 2; // GRACE_DAYS_PER_MONTH
      }
    } else {
      map[currentMonthKey] = 2;
    }
    return map;
  }, [allLogs, today, summary]);

  const withStats = useMemo(() => members.map(m => {
    if (summary) {
      const s = m.stats ?? {};
      return { member: m, weekChapters: s.weekChapters ?? 0, streak: s.streak ?? 0, xp: m.xpBalance ?? m.spendableXp ?? 0 };
    }
    const now = new Date(); now.setHours(0,0,0,0); now.setDate(now.getDate() - now.getDay());
    const weekKey = getDateKey(now);
    const weekLogs = allLogs.filter(l => l.userId === m.id && l.dateKey >= weekKey && l.dateKey <= today);
    
    // Use the same streak calculation as Home/Profile
    const userLogs = allLogs.filter(l => l.userId === m.id);
    const dateCountMap = groupByDateKey(userLogs);
    const sortedDates = streakDaysDesc(Array.from(dateCountMap.keys()), restDaysOf(m));
    const { currentStreak: streak } = computeStreakWithGrace(sortedDates, today, graceAvailableByMonth);
    
    const xp = m.xpBalance ?? m.spendableXp ?? 0;
    return { member: m, weekChapters: weekLogs.length, streak, xp };
  }), [members, allLogs, today, graceAvailableByMonth, summary]);

  const leaderboards = useMemo(() => ({
    streak: [...withStats].sort((a, b) => b.streak - a.streak),
    chapters: [...withStats].sort((a, b) => b.weekChapters - a.weekChapters),
  }), [withStats]);

  const tabConfig = {
    streak: { label: 'Streak', icon: Flame, stat: r => r.streak, unit: r => r.streak === 1 ? 'day' : 'days' },
    chapters: { label: 'Chapters', icon: BookOpen, stat: r => r.weekChapters, unit: () => 'this week' },
  };

  // The code lets whoever opens the link see and join this private group.
  const inviteLink = `${window.location.origin}/group-detail?id=${groupId}&join=true${group?.joinCode ? `&code=${encodeURIComponent(group.joinCode)}` : ''}`;

  const shareInvite = async () => {
    const shareData = {
      title: `Join "${group?.name ?? groupName}" on BibleBuilt`,
      text: `Come read the Bible with me in our group "${group?.name ?? groupName}"!`,
      url: inviteLink,
    };
    if (navigator.share) {
      try { await navigator.share(shareData); } catch (e) {}
    } else {
      navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      toast.success('Invite link copied!');
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleInviteFriend = async (friend) => {
    try {
      await base44.functions.invoke('sendGroupInvite', { groupId, friendId: friend.id });
      setInvitedFriends(prev => ({ ...prev, [friend.id]: true }));
      toast.success(`Invite sent to ${friend.displayName ?? friend.full_name ?? 'friend'}!`);
    } catch {
      toast.error('Could not send the invite. Try again.');
    }
  };

  const handleRemoveMember = async (member) => {
    try {
      await base44.functions.invoke('removeFromGroup', { groupId, memberIdToRemove: member.id });
      toast.success(`${member.displayName ?? member.full_name ?? 'Member'} removed`);
      setConfirmRemove(null);
      load();
    } catch (err) {
      toast.error('Could not remove member');
    }
  };

  // Leaving (members) or deleting (the leader): asked to confirm first; nobody is notified.
  const [exitAction, setExitAction] = useState(null); // 'leave' | 'delete'
  const [exiting, setExiting] = useState(false);
  const exitGroup = async () => {
    const action = exitAction;
    if (!action || exiting) return;
    const name = group?.name ?? groupName;
    setExiting(true);
    try {
      const res = await base44.functions.invoke(action === 'delete' ? 'deleteGroup' : 'leaveGroup', { groupId });
      if (res?.data?.error) throw new Error(res.data.error);
      // Take the group off this device's lists straight away; the Friends tab refreshes after.
      const notThis = (list) => (list ?? []).filter((g) => g.id !== groupId);
      queryClient.setQueryData(friendsPageKey(user?.id), (d) => d && { ...d, groups: notThis(d.groups) });
      queryClient.setQueryData(myGroupsKey(user?.id), (list) => list && notThis(list));
      queryClient.removeQueries({ queryKey: groupDataKey(groupId) });
      forgetSavedGroup(user?.id, groupId);
      if ((user?.groupIds ?? []).includes(groupId)) updateUser({ groupIds: user.groupIds.filter((id) => id !== groupId) });
      queryClient.invalidateQueries({ queryKey: friendsPageKey(user?.id) });
      queryClient.invalidateQueries({ queryKey: ['groupSearch', user?.id] }); // group search results
      triggerHaptic();
      toast(action === 'delete' ? `Deleted ${name}` : `You left ${name}`);
      setExitAction(null);
      navigate('/social', { replace: true });
    } catch {
      toast.error(action === 'delete' ? "Couldn't delete this group. Try again." : "Couldn't leave this group. Try again.");
    } finally {
      setExiting(false);
    }
  };

  const { energyMode } = useTheme();
  const isOwner = group?.ownerId === user?.id;
  // Only members can cheer here (the server enforces the same rule).
  const isMember = isOwner || (group?.memberIds ?? []).includes(user?.id);

  // Board tabs are for members; anyone else lands on the leaderboard.
  const activeSection = !isMember && (section === 'takeaway' || section === 'prayer') ? 'leaders' : section;

  const changeSection = (next) => {
    if (next === activeSection) return;
    setSection(next);
    rememberSection(groupId, next);
    // When the tabs are pinned, start the new section at its top rather than mid-way down.
    const bar = tabsRef.current;
    if (bar) {
      const pinnedAt = parseFloat(getComputedStyle(bar).top) || 0;
      const barTop = bar.getBoundingClientRect().top;
      if (barTop <= pinnedAt + 0.5) {
        requestAnimationFrame(() => window.scrollTo({ top: window.scrollY + bar.parentElement.getBoundingClientRect().top - pinnedAt }));
      }
    }
  };

  // Opened from a link to a board (e.g. a prayer notification): bring the tabs into view.
  useEffect(() => {
    if (loading || !openBoard) return undefined;
    const t = setTimeout(() => tabsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250);
    return () => clearTimeout(t);
  }, [loading, openBoard]);

  if (loading || (loadFailed && !groupData)) {
    // The Groups list already knows the name, picture and size, so the header can show straight away.
    const listed = queryClient.getQueryData(myGroupsKey(user?.id))?.find((g) => g.id === groupId);
    return (
      <GroupHeaderShell
        name={listed?.name ?? groupName}
        avatarUrl={listed?.avatarUrl}
        memberCount={listed ? (listed.memberIds ?? []).length : isPrivateGroupError(loadError) ? null : undefined}
        onBack={() => navigate(-1)}
      >
        {loading ? <GroupSkeleton /> : isPrivateGroupError(loadError) ? (
          <div className="mt-8 rounded-2xl border border-border bg-card py-8 px-6 flex flex-col items-center gap-3 text-center">
            <p className="text-sm font-semibold text-foreground">This group is private</p>
            <p className="text-xs text-muted-foreground">
              Ask a member to send you an invite link, or enter the group's join code on the Friends tab.
            </p>
            <button onClick={() => navigate('/social')} className="h-9 px-5 rounded-xl text-sm font-semibold bg-muted text-foreground">Go to Friends</button>
          </div>
        ) : (
          <div className="mt-8 rounded-2xl border border-border bg-card py-8 px-6 flex flex-col items-center gap-3 text-center">
            <p className="text-sm font-semibold text-foreground">Couldn't load this group</p>
            <p className="text-xs text-muted-foreground">Check your connection and try again.</p>
            <button onClick={() => refetch()} className="h-9 px-5 rounded-xl text-sm font-semibold bg-muted text-foreground">Try again</button>
          </div>
        )}
      </GroupHeaderShell>
    );
  }

  const rows = leaderboards[tab];
  const cfg = tabConfig[tab];

  return (
    <div className="min-h-screen bg-background pb-28">
      {showEditSheet && (
        <GroupEditSheet
          group={group}
          onClose={() => setShowEditSheet(false)}
          onSaved={(updated) => setGroup(updated)}
        />
      )}
      <AlertDialog open={!!exitAction} onOpenChange={(open) => { if (!open && !exiting) setExitAction(null); }}>
        <AlertDialogContent className="w-[calc(100%-2rem)] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{exitAction === 'delete' ? `Delete ${group?.name ?? 'this group'}?` : `Leave ${group?.name ?? 'this group'}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {exitAction === 'delete'
                ? "This removes the group for everyone, along with its takeaways and prayer requests. Members won't be notified, and everyone keeps their own reading. This can't be undone."
                : "You'll stop seeing this group and its boards. Nobody is notified, your reading stays the same, and you can join again later with an invite."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={exiting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); exitGroup(); }}
              disabled={exiting}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {exitAction === 'delete'
                ? (exiting ? 'Deleting…' : 'Delete group')
                : (exiting ? 'Leaving…' : 'Leave group')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {/* Remove member confirm dialog */}
      {confirmRemove && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-6">
          <div className="bg-card rounded-2xl p-6 w-full max-w-sm shadow-xl">
            <p className="text-base font-semibold text-foreground mb-1">Remove member?</p>
            <p className="text-sm text-muted-foreground mb-5">
              {confirmRemove.displayName ?? confirmRemove.full_name ?? 'This member'} will be removed from the group.
            </p>
            <div className="flex gap-3">
              <button onClick={() => setConfirmRemove(null)}
                className="flex-1 h-10 rounded-xl text-sm bg-muted text-muted-foreground font-semibold">
                Cancel
              </button>
              <button onClick={() => handleRemoveMember(confirmRemove)}
                className="flex-1 h-10 rounded-xl text-sm font-semibold text-white"
                style={{ background: '#EF4444' }}>
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="max-w-lg mx-auto px-5 pt-[max(4rem,env(safe-area-inset-top))]">
        {/* Header */}
        <div className="flex items-center gap-3 mb-1">
          <button onClick={() => navigate(-1)} className="h-9 w-9 flex items-center justify-center rounded-xl hover:bg-muted transition-colors shrink-0">
            <ArrowLeft className="w-5 h-5" />
          </button>
          {/* Group avatar */}
          <div className="relative shrink-0">
            {group?.avatarUrl ? (
              <img src={group.avatarUrl} alt="group" className="w-10 h-10 rounded-xl object-cover border border-border" />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-muted border border-border flex items-center justify-center text-lg font-bold text-muted-foreground">
                {(group?.name ?? groupName)[0]?.toUpperCase()}
              </div>
            )}
            {isOwner && (
              <button
                onClick={() => setShowEditSheet(true)}
                className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-2 border-card flex items-center justify-center"
                style={energyMode
                  ? { background: 'hsl(var(--primary))', boxShadow: '0 0 6px hsl(var(--primary) / 0.7)' }
                  : { background: 'hsl(var(--foreground))' }
                }
              >
                <Pencil className="w-2.5 h-2.5 text-background" />
              </button>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-xl font-bold text-foreground truncate">{group?.name ?? groupName}</h1>
            </div>
            <p className="text-xs text-muted-foreground">👥 {members.length} members</p>
          </div>
          {(isOwner || (!preview && isMember)) && (
            // Not modal, so the confirm dialog it opens isn't left blocked by the closing menu.
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger
                aria-label="Group options"
                className="h-9 w-9 flex items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground transition-colors shrink-0"
              >
                <MoreHorizontal className="w-5 h-5" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-[170px]">
                <DropdownMenuItem
                  onSelect={() => setExitAction(isOwner ? 'delete' : 'leave')}
                  className="text-red-600 focus:text-red-600 dark:text-red-400 dark:focus:text-red-400"
                >
                  {isOwner
                    ? <><Trash2 className="w-4 h-4 mr-2" /> Delete group</>
                    : <><LogOut className="w-4 h-4 mr-2" /> Leave group</>}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        {/* Action buttons below header — owner only */}
        {isOwner && (
          <div className="flex gap-2 mb-4 pl-12">
            <button
              onClick={() => { if (!showInviteFriends) loadFriends(); setShowInviteFriends(p => !p); }}
              className="flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-[11px] font-semibold bg-muted hover:bg-muted/80 transition-colors text-muted-foreground"
            >
              <UserPlus className="w-3 h-3" /> Add Friends
            </button>
            <button
              onClick={shareInvite}
              className="flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-[11px] font-semibold bg-muted hover:bg-muted/80 transition-colors text-muted-foreground"
            >
              {copied ? <Check className="w-3 h-3 text-green-600" /> : <Share2 className="w-3 h-3" />}
              {copied ? 'Copied!' : 'Share Invite'}
            </button>
          </div>
        )}

        {/* Invite Friends Panel */}
        {showInviteFriends && (
          <div className="mt-3 rounded-2xl border border-border bg-card p-4">
            <p className="text-sm font-semibold text-foreground mb-3">Invite a Friend</p>
            <input type="text" value={friendSearch} onChange={e => setFriendSearch(e.target.value)}
              placeholder="Search friends…"
              className="w-full h-9 px-3 rounded-xl border border-border bg-muted text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring mb-3" />
            {friends.filter(f => !friendSearch.trim() || (f.full_name ?? f.displayName ?? f.email ?? '').toLowerCase().includes(friendSearch.toLowerCase())).length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-3">No friends found</p>
            ) : (
              <div className="space-y-1">
                {friends.filter(f => !friendSearch.trim() || (f.full_name ?? f.displayName ?? f.email ?? '').toLowerCase().includes(friendSearch.toLowerCase()))
                  .map(f => {
                    const alreadyMember = (group?.memberIds ?? []).includes(f.id);
                    return (
                      <div key={f.id} className="flex items-center gap-3 py-2">
                        <AvatarDisplay initials={(f.displayName ?? f.full_name ?? '?')[0]?.toUpperCase() ?? '?'} avatarData={f} size={32} />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{f.displayName || f.full_name || 'Member'}</p>
                        </div>
                        {alreadyMember ? (
                          <span className="text-xs text-muted-foreground">In group</span>
                        ) : invitedFriends[f.id] ? (
                          <span className="text-xs font-semibold text-green-600">✓ Invited</span>
                        ) : (
                          <button onClick={() => handleInviteFriend(f)}
                            className="h-8 px-3 rounded-lg text-xs font-semibold"
                            style={{ background: 'rgba(34,197,94,0.12)', color: '#16A34A' }}>
                            Invite
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        )}

        {preview ? (
          <GroupPreview members={members} onViewProfile={(id) => navigate(`/user-detail?id=${id}`)} join={groupData?.join} onJoin={joinFromPreview} />
        ) : (
        <>
        {recap && (
          <div className="mt-4">
            <WeeklyRecapCard
              message={recap.message}
              payload={recap.payload}
              onDismiss={async () => {
                setRecap(null);
                await base44.entities.Notification.update(recap.id, { isRead: true, payload: { ...(recap.payload ?? {}), dismissed: true } }).catch(() => {});
              }}
            />
          </div>
        )}

        {/* Community Goal */}
        {group?.communityGoalTarget > 0 && (() => {
          const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0,0,0,0);
          const monthLogs = allLogs.filter(l => new Date(l.created_date ?? l.timestamp) >= monthStart);
          const uniqueMonthChapters = new Set(monthLogs.map(l => l.chapterId)).size;
          const pct = Math.min(100, Math.round((uniqueMonthChapters / group.communityGoalTarget) * 100));
          const hit = pct >= 100;
          return (
            <div className={`mt-4 rounded-2xl border p-4 ${hit ? 'border-amber-300 dark:border-amber-700' : 'border-border'} bg-card`}>
              <div className="flex items-center gap-2 mb-2">
                <Target className="w-4 h-4 text-muted-foreground" />
                <p className="text-sm font-semibold text-foreground">Community Goal</p>
                {hit && <span className="text-xs font-bold text-amber-500">🏆 Goal hit!</span>}
              </div>
              <p className="text-xs text-muted-foreground mb-2">{group.communityGoal ?? `Read ${group.communityGoalTarget} chapters together`}</p>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: hit ? '#F59E0B' : '#22C55E' }} />
              </div>
              <div className="flex justify-between mt-1">
                <span className="text-xs text-muted-foreground">{uniqueMonthChapters} chapters</span>
                <span className="text-xs text-muted-foreground">{pct}%</span>
              </div>
            </div>
          );
        })()}

        {/* Sections: one at a time, behind tabs that stay pinned while scrolling */}
        <div className="mt-5">
          <GroupSectionTabs
            barRef={tabsRef}
            active={activeSection}
            onChange={changeSection}
            tabs={[
              { key: 'leaders', emoji: '🏆', label: 'Leaders' },
              ...(isMember ? [
                { key: 'takeaway', emoji: '💡', label: 'Takeaways', dot: activeSection !== 'takeaway' && boardHasNew(user?.id, group, 'takeaway') },
                { key: 'prayer', emoji: '🙏', label: 'Prayers', dot: activeSection !== 'prayer' && boardHasNew(user?.id, group, 'prayer') },
              ] : []),
              { key: 'activity', emoji: '✨', label: 'Activity' },
            ]}
          />

          {/* Keeps the page from jumping when switching to a shorter section while the tabs are pinned. */}
          <div className="pt-3 min-h-[calc(100dvh-11rem)]" role="tabpanel">
            {activeSection === 'leaders' && (
              <>
                <div className="flex gap-1 mb-4 bg-muted rounded-xl p-1">
                  {Object.entries(tabConfig).map(([key, { label, icon: Icon }]) => (
                    <button key={key} onClick={() => setTab(key)}
                      className="flex-1 flex items-center justify-center gap-1.5 h-8 rounded-lg text-xs font-semibold transition-all"
                      style={tab === key
                        ? { background: 'hsl(var(--card))', color: 'hsl(var(--foreground))', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }
                        : { color: 'hsl(var(--muted-foreground))' }}>
                      <Icon className="w-3.5 h-3.5" /> {label}
                    </button>
                  ))}
                </div>
                {rows.length === 0 ? (
                  <div className="rounded-2xl border border-border bg-card py-8 flex flex-col items-center gap-2">
                    <Users className="w-6 h-6 text-muted-foreground/40" />
                    <p className="text-sm text-muted-foreground">No members yet</p>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-border bg-card overflow-hidden">
                    {rows.map((row, idx) => (
                      <LeaderRow key={row.member.id} rank={idx + 1} member={row.member}
                        stat={cfg.stat(row)} unit={cfg.unit(row)}
                        isMe={row.member.id === user?.id}
                        canCheer={isMember}
                        onViewProfile={() => navigate(`/user-detail?id=${row.member.id}&groupId=${groupId}`)} />
                    ))}
                  </div>
                )}
              </>
            )}

            {/* Takeaways and prayer requests (members only; the server enforces the same rule) */}
            {(activeSection === 'takeaway' || activeSection === 'prayer') && (
              <GroupBoards key={activeSection} group={group} board={activeSection} />
            )}

            {activeSection === 'activity' && (
              <CommunityFeed
                logs={allLogs}
                usersById={feedUsers}
                people={members}
                meId={user?.id}
                historyCap={2000}
                milestones={milestones}
                cheerIds={cheerIds}
                canCheer={isMember}
                emptyTitle="No activity yet"
                emptyText="Start reading to see activity here"
              />
            )}
          </div>
        </div>
        </>
        )}
      </div>
    </div>
  );
}