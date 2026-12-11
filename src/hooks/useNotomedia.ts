/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  SocialProfile,
  SocialPost,
  SocialComment,
  SocialPostType,
  SocialNoteTag,
  NotomediaInboxItem,
  AchievementBadgeId,
  SocialAchievementMetrics,
  QuotaOverrideRecord,
  ModeratedPostRecord,
  AdminNoticeRecord,
  AdminQuotaMember,
  InvitedUser,
} from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { AppUser, PRIMARY_ADMIN_EMAIL, checkIsAdmin } from './useAuth';
import {
  compressFeedPhotoToWebP,
  compressAvatarToWebP,
} from '../lib/imageCompression';
import {
  formatPollVoteContent,
  isPollVoteContent,
  parseNotomediaContent,
  parsePollVoteIndex,
  stripNotomediaHtmlToPlainText,
} from '../lib/notomediaContent';
import {
  MAX_SOCIAL_BIO_CHARS,
  MAX_EQUIPPED_BADGES,
  DAILY_UPLOAD_QUOTA,
  QUOTA_WINDOW_MS,
  clampUploadQuotaLimit,
  parseProfileBioAndBadges,
  composeProfileBioWithBadges,
  getDefaultAchievementMetrics,
  getUnlockedBadgeIds,
  formatQuotaLimitToastMessage,
} from '../lib/notomediaAchievements';

const PAGE_SIZE = 10;
const USERNAME_REGEX = /^[a-z0-9_]{3,24}$/;
const LOCAL_SOCIAL_PROFILES_KEY = 'notomedia_profiles_v1';
const LOCAL_SOCIAL_POSTS_KEY = 'notomedia_posts_v1';
const LOCAL_POLL_VOTES_KEY = 'notomedia_poll_votes_v1';
const LOCAL_PRIMARY_ADMIN_UID_KEY = 'notomedia_primary_admin_uid_v1';
const LOCAL_INVITED_USERS_KEY = 'notome_invited_users_v1';
const LOCAL_QUOTA_OVERRIDES_KEY = 'notomedia_quota_overrides_v1';
const LOCAL_MODERATED_POSTS_KEY = 'notomedia_moderated_posts_v1';
const LOCAL_ADMIN_NOTICES_KEY = 'notomedia_admin_notices_v1';
const LOCAL_UID_EMAIL_MAP_KEY = 'notomedia_uid_email_map_v1';
const APP_SETTINGS_PRIMARY_ADMIN_KEY = 'notomedia_primary_admin_id';
const APP_SETTINGS_QUOTA_OVERRIDES_KEY = 'notomedia_quota_overrides';
const APP_SETTINGS_MODERATED_POSTS_KEY = 'notomedia_moderated_posts';
const APP_SETTINGS_ADMIN_NOTICES_KEY = 'notomedia_admin_notices';
const MAX_ACTION_LOGS = 80;
const MAX_ADMIN_NOTICES = 200;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isValidUuid(value?: string | null): boolean {
  return Boolean(value && UUID_REGEX.test(value.trim()));
}

function loadUidEmailMap(): Record<string, string> {
  const raw = loadLocal<Record<string, string>>(LOCAL_UID_EMAIL_MAP_KEY, {});
  const clean: Record<string, string> = {};
  if (raw && typeof raw === 'object') {
    Object.entries(raw).forEach(([uid, em]) => {
      const normUid = uid.trim();
      const normEm = typeof em === 'string' ? em.toLowerCase().trim() : '';
      if (isValidUuid(normUid) && normEm.includes('@')) {
        clean[normUid] = normEm;
      }
    });
  }
  return clean;
}

function rememberUidEmailMapping(userId?: string | null, email?: string | null) {
  const normUid = userId?.trim() || '';
  const normEm = email?.toLowerCase().trim() || '';
  if (!isValidUuid(normUid) || !normEm.includes('@')) return;
  const current = loadUidEmailMap();
  if (current[normUid] === normEm) return;
  current[normUid] = normEm;
  saveLocal(LOCAL_UID_EMAIL_MAP_KEY, current);
}

export function resolveQuotaOverrideForMember(
  overrides: Record<string, QuotaOverrideRecord>,
  userId?: string | null,
  email?: string | null
): QuotaOverrideRecord | null {
  const byId = userId ? overrides[userId] || null : null;
  const cleanEmail = email ? email.toLowerCase().trim() : '';
  const byEmail = cleanEmail ? overrides[cleanEmail] || null : null;

  if (byId && byEmail) {
    const idTs = Date.parse(byId.updatedAt || byId.cycleStartedAt || '');
    const emailTs = Date.parse(byEmail.updatedAt || byEmail.cycleStartedAt || '');
    if (Number.isFinite(emailTs) && (!Number.isFinite(idTs) || emailTs > idTs)) {
      return byEmail;
    }
    return byId;
  }

  return byId || byEmail || null;
}

const REPLY_MARKER_REGEX = /^\[\[reply:([^\]:\s]+):@([^\]]+)\]\]\s*([\s\S]*)$/;

export function parseReplyMarker(rawContent: string): {
  parentId: string | null;
  replyToUsername: string | null;
  cleanContent: string;
} {
  const match = rawContent.match(REPLY_MARKER_REGEX);
  if (!match) {
    return {
      parentId: null,
      replyToUsername: null,
      cleanContent: rawContent,
    };
  }
  return {
    parentId: match[1],
    replyToUsername: match[2],
    cleanContent: match[3].trimStart(),
  };
}

function sanitizeUsernameCandidate(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (cleaned.length >= 3) {
    return cleaned.slice(0, 20);
  }
  return `${cleaned || 'anggota'}_${Math.floor(100 + Math.random() * 900)}`.slice(0, 20);
}

interface QuotaLogEntry {
  id: string;
  ts: number;
}

function pruneQuotaEntries(entries: QuotaLogEntry[], nowMs: number): QuotaLogEntry[] {
  const cutoff = nowMs - QUOTA_WINDOW_MS;
  const byId = new Map<string, number>();
  entries.forEach((entry) => {
    if (!entry || typeof entry.ts !== 'number' || Number.isNaN(entry.ts)) return;
    if (entry.ts <= cutoff || entry.ts > nowMs + 60_000) return;
    const key = entry.id || `ts-${entry.ts}`;
    const prevTs = byId.get(key);
    if (prevTs === undefined || entry.ts < prevTs) {
      byId.set(key, entry.ts);
    }
  });

  return Array.from(byId.entries())
    .map(([id, ts]) => ({ id, ts }))
    .sort((a, b) => a.ts - b.ts);
}

function computeQuotaSnapshot(
  entries: QuotaLogEntry[],
  nowMs: number,
  override?: QuotaOverrideRecord | null
) {
  const effectiveLimit = override ? clampUploadQuotaLimit(override.limit) : DAILY_UPLOAD_QUOTA;
  const cycleAnchorMs = override?.cycleStartedAt ? Date.parse(override.cycleStartedAt) : Number.NaN;
  const hasCycleOverride = Boolean(override && !Number.isNaN(cycleAnchorMs));

  if (hasCycleOverride) {
    const elapsed = Math.max(0, nowMs - cycleAnchorMs);
    const completedCycles = Math.floor(elapsed / QUOTA_WINDOW_MS);
    const currentCycleStartMs = cycleAnchorMs + completedCycles * QUOTA_WINDOW_MS;
    const nextCycleResetAtMs = currentCycleStartMs + QUOTA_WINDOW_MS;

    const byId = new Map<string, number>();
    entries.forEach((entry) => {
      if (!entry || typeof entry.ts !== 'number' || Number.isNaN(entry.ts)) return;
      if (entry.ts < currentCycleStartMs || entry.ts > nowMs + 60_000) return;
      const key = entry.id || `ts-${entry.ts}`;
      const prevTs = byId.get(key);
      if (prevTs === undefined || entry.ts < prevTs) {
        byId.set(key, entry.ts);
      }
    });

    const cycleEntries = Array.from(byId.entries())
      .map(([id, ts]) => ({ id, ts }))
      .sort((a, b) => a.ts - b.ts);

    const rawCount = cycleEntries.length;
    const quotaUsed = Math.min(effectiveLimit, rawCount);
    const isQuotaReached = rawCount >= effectiveLimit;

    return {
      activeEntries: pruneQuotaEntries(entries, nowMs),
      quotaLimit: effectiveLimit,
      quotaUsed,
      isQuotaReached,
      nextQuotaResetAt: nextCycleResetAtMs,
    };
  }

  const active = pruneQuotaEntries(entries, nowMs);
  const rawCount = active.length;
  const quotaUsed = Math.min(effectiveLimit, rawCount);
  const isQuotaReached = rawCount >= effectiveLimit;

  let nextQuotaResetAt: number | null = null;
  if (rawCount >= effectiveLimit) {
    const blockingEntry = active[rawCount - effectiveLimit];
    nextQuotaResetAt = blockingEntry ? blockingEntry.ts + QUOTA_WINDOW_MS : null;
  } else if (rawCount > 0) {
    nextQuotaResetAt = active[0].ts + QUOTA_WINDOW_MS;
  }

  return {
    activeEntries: active,
    quotaLimit: effectiveLimit,
    quotaUsed,
    isQuotaReached,
    nextQuotaResetAt,
  };
}

function mapProfileRow(row: any): SocialProfile {
  const parsedBio = parseProfileBioAndBadges(String(row.bio ?? ''));
  return {
    id: String(row.id),
    username: String(row.username ?? 'anggota'),
    displayName: String(row.display_name ?? 'Anggota Notomee'),
    avatarUrl: row.avatar_url ?? undefined,
    bio: parsedBio.cleanBio,
    equippedBadges: parsedBio.equippedBadges,
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
  };
}

function fallbackProfile(userId: string): SocialProfile {
  const now = new Date().toISOString();
  return {
    id: userId,
    username: 'anggota',
    displayName: 'Anggota Notomee',
    bio: '',
    equippedBadges: ['notomee'],
    createdAt: now,
    updatedAt: now,
  };
}

export function formatRelativeTimeId(isoDate: string): string {
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay} hari lalu`;
  return new Date(isoDate).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveLocal<T>(key: string, data: T) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (e) {
    console.warn('Notomedia local persistence warning:', e);
  }
}

export function useNotomedia(user: AppUser | null, enabled: boolean) {
  const [myProfile, setMyProfile] = useState<SocialProfile | null>(null);
  const [initializingProfile, setInitializingProfile] = useState(false);
  const [refreshingProfile, setRefreshingProfile] = useState(false);

  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [typeFilter, setTypeFilter] = useState<'all' | SocialPostType>('all');
  const [tagFilter, setTagFilter] = useState<SocialNoteTag | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [primaryAdminUserId, setPrimaryAdminUserId] = useState<string | null>(() => {
    if (user && checkIsAdmin(user.email)) return user.id;
    return loadLocal<string | null>(LOCAL_PRIMARY_ADMIN_UID_KEY, null);
  });

  const [socialActivityItems, setSocialActivityItems] = useState<
    Omit<NotomediaInboxItem, 'isRead'>[]
  >([]);
  const [loadingInbox, setLoadingInbox] = useState(false);

  const actionLogsKey = user ? `notomedia_action_logs_v1_${user.id}` : null;
  const readInboxKey = user ? `notomedia_inbox_read_v1_${user.id}` : null;
  const quotaLogKey = user ? `notomedia_quota_log_v1_${user.id}` : null;

  const [actionLogs, setActionLogs] = useState<Omit<NotomediaInboxItem, 'isRead'>[]>(() =>
    actionLogsKey ? loadLocal(actionLogsKey, []) : []
  );
  const [readInboxIds, setReadInboxIds] = useState<string[]>(() =>
    readInboxKey ? loadLocal(readInboxKey, []) : []
  );

  const [quotaEntries, setQuotaEntries] = useState<QuotaLogEntry[]>(() =>
    quotaLogKey ? pruneQuotaEntries(loadLocal<QuotaLogEntry[]>(quotaLogKey, []), Date.now()) : []
  );
  const [quotaNowTick, setQuotaNowTick] = useState<number>(() => Date.now());

  const [achievementMetricsByUser, setAchievementMetricsByUser] = useState<
    Record<string, SocialAchievementMetrics>
  >({});
  const [loadingAchievementsForUser, setLoadingAchievementsForUser] = useState<string | null>(null);

  const [quotaOverrides, setQuotaOverrides] = useState<Record<string, QuotaOverrideRecord>>(() =>
    loadLocal<Record<string, QuotaOverrideRecord>>(LOCAL_QUOTA_OVERRIDES_KEY, {})
  );
  const [moderatedPostsMap, setModeratedPostsMap] = useState<Record<string, ModeratedPostRecord>>(() =>
    loadLocal<Record<string, ModeratedPostRecord>>(LOCAL_MODERATED_POSTS_KEY, {})
  );
  const [adminNotices, setAdminNotices] = useState<AdminNoticeRecord[]>(() =>
    loadLocal<AdminNoticeRecord[]>(LOCAL_ADMIN_NOTICES_KEY, [])
  );

  const offsetRef = useRef(0);
  const myProfileRef = useRef<SocialProfile | null>(null);
  myProfileRef.current = myProfile;
  const achievementMetricsRef = useRef<Record<string, SocialAchievementMetrics>>({});
  achievementMetricsRef.current = achievementMetricsByUser;
  const quotaOverridesRef = useRef<Record<string, QuotaOverrideRecord>>(quotaOverrides);
  quotaOverridesRef.current = quotaOverrides;
  const moderatedPostsRef = useRef<Record<string, ModeratedPostRecord>>(moderatedPostsMap);
  moderatedPostsRef.current = moderatedPostsMap;
  const cleanedOwnedModeratedIdsRef = useRef<Set<string>>(new Set());

  const isCloudReady = Boolean(isSupabaseConfigured && supabase && user && user.provider !== 'guest');

  // Re-sync local action logs, read IDs, and quota entries when user switches
  useEffect(() => {
    setMyProfile((prev) => (prev && user && prev.id === user.id ? prev : null));
    setActionLogs(actionLogsKey ? loadLocal(actionLogsKey, []) : []);
    setReadInboxIds(readInboxKey ? loadLocal(readInboxKey, []) : []);
    setQuotaEntries(
      quotaLogKey ? pruneQuotaEntries(loadLocal<QuotaLogEntry[]>(quotaLogKey, []), Date.now()) : []
    );
    setAchievementMetricsByUser({});
  }, [actionLogsKey, quotaLogKey, readInboxKey, user]);

  // Periodically refresh rolling 24h window clock while Notomedia is active
  useEffect(() => {
    if (!enabled) return;
    setQuotaNowTick(Date.now());
    const timer = window.setInterval(() => {
      setQuotaNowTick(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [enabled]);

  // Helper: Aggregate per-user latest poll votes into counts + current user choice
  const computePollTallies = useCallback(
    (
      optionCount: number,
      votes: Array<{ userId: string; optionIndex: number }>,
      currentUserId?: string
    ) => {
      const latestByUser = new Map<string, number>();
      votes.forEach((v) => {
        if (v.optionIndex >= 0 && v.optionIndex < optionCount) {
          latestByUser.set(v.userId, v.optionIndex);
        }
      });

      const pollVotes: Record<number, number> = {};
      latestByUser.forEach((optIdx) => {
        pollVotes[optIdx] = (pollVotes[optIdx] || 0) + 1;
      });

      const myPollVote =
        currentUserId && latestByUser.has(currentUserId)
          ? latestByUser.get(currentUserId) ?? null
          : null;

      return {
        pollVotes,
        totalPollVotes: latestByUser.size,
        myPollVote,
      };
    },
    []
  );

  // Helper: Enrich raw social_posts rows with profiles, likes, comments, and poll tallies
  const hydratePosts = useCallback(
    async (rawRows: any[], currentUserId?: string): Promise<SocialPost[]> => {
      if (!supabase || rawRows.length === 0) return [];

      const postIds = rawRows.map((r) => String(r.id));
      const authorIds = new Set<string>(rawRows.map((r) => String(r.user_id)));

      const [likesRes, commentsRes] = await Promise.all([
        supabase.from('social_likes').select('post_id, user_id').in('post_id', postIds),
        supabase
          .from('social_comments')
          .select('id, post_id, user_id, content, created_at')
          .in('post_id', postIds)
          .order('created_at', { ascending: true }),
      ]);

      const likesRows = likesRes.data || [];
      const commentsRows = commentsRes.data || [];
      commentsRows.forEach((c: any) => {
        if (!isPollVoteContent(String(c.content ?? ''))) {
          authorIds.add(String(c.user_id));
        }
      });

      const { data: profilesData } = await supabase
        .from('social_profiles')
        .select('*')
        .in('id', Array.from(authorIds));

      const profileMap = new Map<string, SocialProfile>();
      (profilesData || []).forEach((p: any) => {
        const mapped = mapProfileRow(p);
        profileMap.set(mapped.id, mapped);
      });

      const likesCountMap = new Map<string, number>();
      const likedByMeSet = new Set<string>();
      likesRows.forEach((l: any) => {
        const pid = String(l.post_id);
        likesCountMap.set(pid, (likesCountMap.get(pid) || 0) + 1);
        if (currentUserId && String(l.user_id) === currentUserId) {
          likedByMeSet.add(pid);
        }
      });

      const commentsMap = new Map<string, SocialComment[]>();
      const pollVotesRawMap = new Map<string, Array<{ userId: string; optionIndex: number }>>();

      commentsRows.forEach((c: any) => {
        const pid = String(c.post_id);
        const uid = String(c.user_id);
        const rawText = String(c.content ?? '');

        const voteIdx = parsePollVoteIndex(rawText);
        if (voteIdx !== null) {
          const voteList = pollVotesRawMap.get(pid) || [];
          voteList.push({ userId: uid, optionIndex: voteIdx });
          pollVotesRawMap.set(pid, voteList);
          return;
        }

        if (isPollVoteContent(rawText)) {
          return;
        }

        const list = commentsMap.get(pid) || [];
        list.push({
          id: String(c.id),
          postId: pid,
          userId: uid,
          content: rawText,
          createdAt: c.created_at || new Date().toISOString(),
          author: profileMap.get(uid) || fallbackProfile(uid),
        });
        commentsMap.set(pid, list);
      });

      return rawRows.map((row) => {
        const pid = String(row.id);
        const uid = String(row.user_id);
        const postType: SocialPostType = row.post_type === 'photo' ? 'photo' : 'note';
        const rawContent = String(row.content ?? '');
        const parsedContent = parseNotomediaContent(rawContent, postType);
        const poll = parsedContent.poll;
        const tallies = poll
          ? computePollTallies(
              poll.options.length,
              pollVotesRawMap.get(pid) || [],
              currentUserId
            )
          : { pollVotes: undefined, totalPollVotes: undefined, myPollVote: undefined };

        return {
          id: pid,
          userId: uid,
          postType,
          content: rawContent,
          imageUrl: row.image_url ?? undefined,
          imagePath: row.image_path ?? undefined,
          noteTag: row.note_tag ?? undefined,
          createdAt: row.created_at || new Date().toISOString(),
          updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
          author: profileMap.get(uid) || fallbackProfile(uid),
          likesCount: likesCountMap.get(pid) || 0,
          likedByMe: likedByMeSet.has(pid),
          comments: commentsMap.get(pid) || [],
          poll,
          pollVotes: tallies.pollVotes,
          totalPollVotes: tallies.totalPollVotes,
          myPollVote: tallies.myPollVote,
        };
      });
    },
    [computePollTallies]
  );

  // Ensure current user's social_profiles row exists automatically
  const ensureMyProfile = useCallback(async (): Promise<SocialProfile | null> => {
    if (!user) return null;

    if (!isCloudReady || !supabase) {
      const localProfiles = loadLocal<Record<string, SocialProfile>>(LOCAL_SOCIAL_PROFILES_KEY, {});
      if (localProfiles[user.id]) {
        const parsed = parseProfileBioAndBadges(localProfiles[user.id].bio);
        const normalized: SocialProfile = {
          ...localProfiles[user.id],
          bio: parsed.cleanBio,
          equippedBadges: localProfiles[user.id].equippedBadges ?? parsed.equippedBadges,
        };
        setMyProfile(normalized);
        return normalized;
      }
      const now = new Date().toISOString();
      const baseName = user.fullName?.trim() || user.email.split('@')[0] || 'Anggota Notomee';
      const created: SocialProfile = {
        id: user.id,
        username: sanitizeUsernameCandidate(user.email.split('@')[0] || baseName),
        displayName: baseName,
        avatarUrl: user.avatarUrl,
        bio: '',
        equippedBadges: ['notomee'],
        createdAt: now,
        updatedAt: now,
      };
      localProfiles[user.id] = created;
      saveLocal(LOCAL_SOCIAL_PROFILES_KEY, localProfiles);
      setMyProfile(created);
      return created;
    }

    setInitializingProfile(true);
    try {
      const { data: existing, error: fetchErr } = await supabase
        .from('social_profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (fetchErr) {
        console.warn('Fetch social_profiles note:', fetchErr.message);
      }

      if (existing) {
        const mapped = mapProfileRow(existing);
        setMyProfile(mapped);
        return mapped;
      }

      const emailPrefix = user.email ? user.email.split('@')[0] : 'anggota';
      const displayName = (user.fullName || emailPrefix || 'Anggota Notomee').trim().slice(0, 60);
      let candidateUsername = sanitizeUsernameCandidate(emailPrefix);
      const initialBioWithDefaultBadge = composeProfileBioWithBadges('', ['notomee']);

      let insertRes = await supabase
        .from('social_profiles')
        .insert([
          {
            id: user.id,
            username: candidateUsername,
            display_name: displayName,
            avatar_url: user.avatarUrl || null,
            bio: initialBioWithDefaultBadge,
          },
        ])
        .select('*')
        .single();

      // Retry with random suffix if username is already taken
      if (insertRes.error && insertRes.error.code === '23505') {
        candidateUsername = `${candidateUsername.slice(0, 18)}_${Math.floor(1000 + Math.random() * 9000)}`;
        insertRes = await supabase
          .from('social_profiles')
          .insert([
            {
              id: user.id,
              username: candidateUsername,
              display_name: displayName,
              avatar_url: user.avatarUrl || null,
              bio: initialBioWithDefaultBadge,
            },
          ])
          .select('*')
          .single();
      }

      if (insertRes.error) {
        throw insertRes.error;
      }

      const mapped = mapProfileRow(insertRes.data);
      setMyProfile(mapped);
      return mapped;
    } catch (err: any) {
      console.error('Failed to ensure social profile:', err);
      setError(err?.message || 'Gagal menyiapkan profil Notomedia.');
      return null;
    } finally {
      setInitializingProfile(false);
    }
  }, [isCloudReady, user]);

  // Load initial feed (or reset pagination)
  const loadFeed = useCallback(
    async (reset = true) => {
      if (!user) return;

      if (!isCloudReady || !supabase) {
        const localPosts = loadLocal<SocialPost[]>(LOCAL_SOCIAL_POSTS_KEY, []).filter(
          (p) => !moderatedPostsRef.current[p.id]
        );
        const localVotes = loadLocal<Record<string, Record<string, number>>>(LOCAL_POLL_VOTES_KEY, {});
        const hydratedLocal = localPosts.map((post) => {
          const parsed = parseNotomediaContent(post.content, post.postType);
          if (!parsed.poll) return post;
          const postVoteMap = localVotes[post.id] || {};
          const voteEntries = Object.entries(postVoteMap).map(([uid, optionIndex]) => ({
            userId: uid,
            optionIndex,
          }));
          const tallies = computePollTallies(parsed.poll.options.length, voteEntries, user.id);
          return {
            ...post,
            poll: parsed.poll,
            ...tallies,
          };
        });
        setPosts(hydratedLocal);
        setHasMore(false);
        return;
      }

      if (reset) {
        setLoadingPosts(true);
        offsetRef.current = 0;
      } else {
        setLoadingMore(true);
      }
      setError(null);

      try {
        const start = reset ? 0 : offsetRef.current;
        const end = start + PAGE_SIZE - 1;

        let query = supabase
          .from('social_posts')
          .select('*')
          .order('created_at', { ascending: false })
          .range(start, end);

        if (typeFilter !== 'all') {
          query = query.eq('post_type', typeFilter);
        }
        if (tagFilter) {
          query = query.eq('note_tag', tagFilter);
        }

        const { data, error: queryErr } = await query;
        if (queryErr) throw queryErr;

        const rows = data || [];
        const visibleRows = rows.filter((r: any) => !moderatedPostsRef.current[String(r.id)]);
        const hydrated = await hydratePosts(visibleRows, user.id);

        if (reset) {
          setPosts(hydrated);
          offsetRef.current = rows.length;
        } else {
          setPosts((prev) => {
            const existingIds = new Set(prev.map((p) => p.id));
            const uniqueNew = hydrated.filter(
              (p) => !existingIds.has(p.id) && !moderatedPostsRef.current[p.id]
            );
            return [...prev, ...uniqueNew];
          });
          offsetRef.current = start + rows.length;
        }
        setHasMore(rows.length === PAGE_SIZE);
      } catch (err: any) {
        console.error('Failed to fetch Notomedia feed:', err);
        setError(
          err?.message ||
            'Gagal memuat feed Notomedia. Pastikan skrip SQL Notomedia telah dijalankan oleh Admin.'
        );
      } finally {
        setLoadingPosts(false);
        setLoadingMore(false);
      }
    },
    [hydratePosts, isCloudReady, tagFilter, typeFilter, user]
  );

  // Record personal action log (upload or delete post) locally per user
  const recordActionLog = useCallback(
    (
      kind: 'log_post_created' | 'log_post_deleted',
      postType: SocialPostType,
      contentSnippet: string,
      postId?: string
    ) => {
      if (!actionLogsKey) return;
      const trimmed = stripNotomediaHtmlToPlainText(contentSnippet);
      const previewText = trimmed
        ? trimmed.slice(0, 120) + (trimmed.length > 120 ? '...' : '')
        : postType === 'photo'
        ? 'Postingan foto tanpa keterangan'
        : 'Kartu catatan';

      const entry: Omit<NotomediaInboxItem, 'isRead'> = {
        id: `${kind}-${postId || 'item'}-${Date.now()}`,
        kind,
        category: 'personal_log',
        createdAt: new Date().toISOString(),
        postId,
        postType,
        previewText,
      };

      setActionLogs((prev) => {
        const next = [entry, ...prev].slice(0, MAX_ACTION_LOGS);
        saveLocal(actionLogsKey, next);
        return next;
      });
    },
    [actionLogsKey]
  );

  // Publish or fetch Primary Admin user ID via existing app_settings table (zero SQL migration)
  const syncPrimaryAdminIdentity = useCallback(async () => {
    if (!user) return;
    if (checkIsAdmin(user.email)) {
      setPrimaryAdminUserId(user.id);
      saveLocal(LOCAL_PRIMARY_ADMIN_UID_KEY, user.id);

      if (isCloudReady && supabase) {
        try {
          await supabase.from('app_settings').upsert(
            {
              key: APP_SETTINGS_PRIMARY_ADMIN_KEY,
              value: { userId: user.id },
              updated_at: new Date().toISOString(),
              updated_by: user.email,
            },
            { onConflict: 'key' }
          );
        } catch (err) {
          console.warn('Note syncing primary admin ID to app_settings:', err);
        }
      }
      return;
    }

    if (isCloudReady && supabase) {
      try {
        const { data } = await supabase
          .from('app_settings')
          .select('value')
          .eq('key', APP_SETTINGS_PRIMARY_ADMIN_KEY)
          .maybeSingle();

        const resolvedUid = (data?.value as { userId?: string } | null)?.userId;
        if (resolvedUid) {
          setPrimaryAdminUserId(String(resolvedUid));
          saveLocal(LOCAL_PRIMARY_ADMIN_UID_KEY, String(resolvedUid));
        }
      } catch (err) {
        console.warn('Note reading primary admin ID from app_settings:', err);
      }
    }
  }, [isCloudReady, user]);

  // Apply parsed app_settings governance values cleanly
  const applyGovernanceRow = useCallback((key: string, rawValue: unknown) => {
    if (key === APP_SETTINGS_QUOTA_OVERRIDES_KEY && rawValue && typeof rawValue === 'object') {
      const normalized: Record<string, QuotaOverrideRecord> = {};
      Object.entries(rawValue as Record<string, any>).forEach(([rawKey, rec]) => {
        if (!rec || typeof rec !== 'object') return;
        const normalizedKey = rawKey.includes('@') ? rawKey.toLowerCase().trim() : rawKey.trim();
        if (!normalizedKey) return;
        const limitNum = clampUploadQuotaLimit(Number(rec.limit));
        normalized[normalizedKey] = {
          limit: limitNum,
          cycleStartedAt:
            typeof rec.cycleStartedAt === 'string' && rec.cycleStartedAt
              ? rec.cycleStartedAt
              : new Date().toISOString(),
          updatedAt:
            typeof rec.updatedAt === 'string' && rec.updatedAt
              ? rec.updatedAt
              : new Date().toISOString(),
          updatedBy: typeof rec.updatedBy === 'string' ? rec.updatedBy : undefined,
          userId:
            typeof rec.userId === 'string' && isValidUuid(rec.userId)
              ? rec.userId.trim()
              : undefined,
          email:
            typeof rec.email === 'string' && rec.email.includes('@')
              ? rec.email.toLowerCase().trim()
              : undefined,
        };
      });
      quotaOverridesRef.current = normalized;
      setQuotaOverrides(normalized);
      saveLocal(LOCAL_QUOTA_OVERRIDES_KEY, normalized);
      return;
    }

    if (key === APP_SETTINGS_MODERATED_POSTS_KEY && rawValue && typeof rawValue === 'object') {
      const normalized: Record<string, ModeratedPostRecord> = {};
      Object.entries(rawValue as Record<string, any>).forEach(([pid, rec]) => {
        if (!rec || typeof rec !== 'object') return;
        normalized[pid] = {
          postId: String(rec.postId || pid),
          ownerUserId: String(rec.ownerUserId || ''),
          reason: String(rec.reason || ''),
          category: typeof rec.category === 'string' ? rec.category : undefined,
          moderatedAt: String(rec.moderatedAt || new Date().toISOString()),
          moderatedBy: String(rec.moderatedBy || ''),
        };
      });
      moderatedPostsRef.current = normalized;
      setModeratedPostsMap(normalized);
      saveLocal(LOCAL_MODERATED_POSTS_KEY, normalized);
      setPosts((prev) => prev.filter((p) => !normalized[p.id]));
      return;
    }

    if (key === APP_SETTINGS_ADMIN_NOTICES_KEY && rawValue && typeof rawValue === 'object') {
      const rawItems = Array.isArray((rawValue as { items?: unknown[] }).items)
        ? ((rawValue as { items: any[] }).items)
        : [];
      const normalized: AdminNoticeRecord[] = rawItems
        .filter((item) => item && typeof item === 'object' && typeof item.id === 'string')
        .map((item) => ({
          id: String(item.id),
          targetUserId: String(item.targetUserId || ''),
          targetEmail:
            typeof item.targetEmail === 'string' && item.targetEmail.trim()
              ? item.targetEmail.toLowerCase().trim()
              : undefined,
          kind:
            item.kind === 'moderation_warning' || item.kind === 'moderation_deleted'
              ? item.kind
              : 'admin_quota_updated',
          createdAt: String(item.createdAt || new Date().toISOString()),
          category: typeof item.category === 'string' ? item.category : undefined,
          reason: typeof item.reason === 'string' ? item.reason : undefined,
          quotaLimit: typeof item.quotaLimit === 'number' ? item.quotaLimit : undefined,
          postId: typeof item.postId === 'string' ? item.postId : undefined,
          postType:
            item.postType === 'photo' || item.postType === 'note' ? item.postType : undefined,
          targetSnippet: typeof item.targetSnippet === 'string' ? item.targetSnippet : undefined,
          actorName: typeof item.actorName === 'string' ? item.actorName : undefined,
        }))
        .slice(0, MAX_ADMIN_NOTICES);
      setAdminNotices(normalized);
      saveLocal(LOCAL_ADMIN_NOTICES_KEY, normalized);
    }
  }, []);

  const syncGovernanceSettings = useCallback(async () => {
    if (!isCloudReady || !supabase) {
      const localOverrides = loadLocal<Record<string, QuotaOverrideRecord>>(LOCAL_QUOTA_OVERRIDES_KEY, {});
      const localModerated = loadLocal<Record<string, ModeratedPostRecord>>(LOCAL_MODERATED_POSTS_KEY, {});
      const localNotices = loadLocal<AdminNoticeRecord[]>(LOCAL_ADMIN_NOTICES_KEY, []);
      quotaOverridesRef.current = localOverrides;
      moderatedPostsRef.current = localModerated;
      setQuotaOverrides(localOverrides);
      setModeratedPostsMap(localModerated);
      setAdminNotices(localNotices);
      return;
    }

    try {
      const { data } = await supabase
        .from('app_settings')
        .select('key, value')
        .in('key', [
          APP_SETTINGS_QUOTA_OVERRIDES_KEY,
          APP_SETTINGS_MODERATED_POSTS_KEY,
          APP_SETTINGS_ADMIN_NOTICES_KEY,
        ]);

      (data || []).forEach((row: any) => {
        applyGovernanceRow(String(row.key), row.value);
      });
    } catch (err) {
      console.warn('Failed to sync Notomedia governance settings:', err);
    }
  }, [applyGovernanceRow, isCloudReady]);

  // Assemble chronological social activity notifications for current user from existing tables
  const loadInboxActivity = useCallback(
    async (resolvedProfile?: SocialProfile | null) => {
      if (!user) return;
      const myUsername = (resolvedProfile || myProfileRef.current)?.username?.toLowerCase();

      if (!isCloudReady || !supabase) {
        const localPosts = loadLocal<SocialPost[]>(LOCAL_SOCIAL_POSTS_KEY, []);
        const myPostIds = new Set(localPosts.filter((p) => p.userId === user.id).map((p) => p.id));
        const myCommentIds = new Set<string>();
        localPosts.forEach((p) =>
          p.comments.forEach((c) => {
            if (c.userId === user.id) myCommentIds.add(c.id);
          })
        );

        const items: Omit<NotomediaInboxItem, 'isRead'>[] = [];
        localPosts.forEach((post) => {
          const cleanPlain = stripNotomediaHtmlToPlainText(post.content);
          const parsed = parseNotomediaContent(post.content, post.postType);
          const postSnippet =
            cleanPlain.slice(0, 80) ||
            parsed.poll?.question.slice(0, 80) ||
            (post.postType === 'photo' ? 'Postingan foto' : 'Kartu catatan');

          post.comments.forEach((c) => {
            if (c.userId === user.id || isPollVoteContent(c.content)) return;
            const parsedReply = parseReplyMarker(c.content);
            const isReplyToMe = Boolean(
              (parsedReply.parentId && myCommentIds.has(parsedReply.parentId)) ||
                (myUsername &&
                  parsedReply.replyToUsername &&
                  parsedReply.replyToUsername.toLowerCase() === myUsername)
            );
            const isCommentOnMyPost = myPostIds.has(post.id);

            if (!isReplyToMe && !isCommentOnMyPost) return;

            items.push({
              id: `cmt-${c.id}`,
              kind: isReplyToMe ? 'social_reply' : 'social_comment',
              category: 'activity',
              createdAt: c.createdAt,
              actorProfile: c.author || fallbackProfile(c.userId),
              postId: post.id,
              postType: post.postType,
              previewText: parsedReply.cleanContent,
              targetSnippet: postSnippet,
            });
          });
        });

        setSocialActivityItems(items);
        return;
      }

      setLoadingInbox(true);
      try {
        const [ownPostsRes, myCommentsRes, replyCommentsRes] = await Promise.all([
          supabase
            .from('social_posts')
            .select('id, post_type, content, created_at')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(50),
          supabase
            .from('social_comments')
            .select('id, post_id, content')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(100),
          supabase
            .from('social_comments')
            .select('id, post_id, user_id, content, created_at')
            .neq('user_id', user.id)
            .ilike('content', '[[reply:%')
            .order('created_at', { ascending: false })
            .limit(120),
        ]);

        const ownPosts = ownPostsRes.data || [];
        const ownPostMap = new Map<string, { postType: SocialPostType; snippet: string }>();
        ownPosts.forEach((p: any) => {
          const pType: SocialPostType = p.post_type === 'photo' ? 'photo' : 'note';
          const rawStr = String(p.content ?? '');
          const cleanPlain = stripNotomediaHtmlToPlainText(rawStr);
          const parsed = parseNotomediaContent(rawStr, pType);
          ownPostMap.set(String(p.id), {
            postType: pType,
            snippet:
              cleanPlain.slice(0, 80) ||
              parsed.poll?.question.slice(0, 80) ||
              (pType === 'photo' ? 'Postingan foto' : 'Kartu catatan'),
          });
        });

        const ownPostIds = Array.from(ownPostMap.keys());
        const myCommentIds = new Set(
          (myCommentsRes.data || [])
            .filter((c: any) => !isPollVoteContent(String(c.content ?? '')))
            .map((c: any) => String(c.id))
        );

        const [likesRes, ownPostCommentsRes] =
          ownPostIds.length > 0
            ? await Promise.all([
                supabase
                  .from('social_likes')
                  .select('post_id, user_id, created_at')
                  .in('post_id', ownPostIds)
                  .neq('user_id', user.id)
                  .order('created_at', { ascending: false })
                  .limit(120),
                supabase
                  .from('social_comments')
                  .select('id, post_id, user_id, content, created_at')
                  .in('post_id', ownPostIds)
                  .neq('user_id', user.id)
                  .order('created_at', { ascending: false })
                  .limit(120),
              ])
            : [{ data: [] }, { data: [] }];

        const likesRows = likesRes.data || [];
        const commentMap = new Map<string, any>();

        (ownPostCommentsRes.data || []).forEach((c: any) => {
          if (isPollVoteContent(String(c.content ?? ''))) return;
          commentMap.set(String(c.id), c);
        });

        // Include replies directed at my comment ID or @username (even on others' posts)
        const extraPostIds = new Set<string>();
        (replyCommentsRes.data || []).forEach((c: any) => {
          if (isPollVoteContent(String(c.content ?? ''))) return;
          const parsed = parseReplyMarker(String(c.content ?? ''));
          const targetsMe = Boolean(
            (parsed.parentId && myCommentIds.has(parsed.parentId)) ||
              (myUsername &&
                parsed.replyToUsername &&
                parsed.replyToUsername.toLowerCase() === myUsername)
          );
          if (targetsMe) {
            commentMap.set(String(c.id), c);
            if (!ownPostMap.has(String(c.post_id))) {
              extraPostIds.add(String(c.post_id));
            }
          }
        });

        // Fetch snippets for external posts where user received a reply
        if (extraPostIds.size > 0) {
          const { data: extPosts } = await supabase
            .from('social_posts')
            .select('id, post_type, content')
            .in('id', Array.from(extraPostIds));
          (extPosts || []).forEach((p: any) => {
            const pType: SocialPostType = p.post_type === 'photo' ? 'photo' : 'note';
            const rawStr = String(p.content ?? '');
            const cleanPlain = stripNotomediaHtmlToPlainText(rawStr);
            const parsed = parseNotomediaContent(rawStr, pType);
            ownPostMap.set(String(p.id), {
              postType: pType,
              snippet:
                cleanPlain.slice(0, 80) ||
                parsed.poll?.question.slice(0, 80) ||
                (pType === 'photo' ? 'Postingan foto' : 'Kartu catatan'),
            });
          });
        }

        const actorIds = new Set<string>();
        likesRows.forEach((l: any) => actorIds.add(String(l.user_id)));
        commentMap.forEach((c: any) => actorIds.add(String(c.user_id)));

        const profileMap = new Map<string, SocialProfile>();
        if (actorIds.size > 0) {
          const { data: profilesData } = await supabase
            .from('social_profiles')
            .select('*')
            .in('id', Array.from(actorIds));
          (profilesData || []).forEach((p: any) => {
            const mapped = mapProfileRow(p);
            profileMap.set(mapped.id, mapped);
          });
        }

        const activityList: Omit<NotomediaInboxItem, 'isRead'>[] = [];

        commentMap.forEach((c: any) => {
          const parsed = parseReplyMarker(String(c.content ?? ''));
          const isReplyToMe = Boolean(
            (parsed.parentId && myCommentIds.has(parsed.parentId)) ||
              (myUsername &&
                parsed.replyToUsername &&
                parsed.replyToUsername.toLowerCase() === myUsername)
          );
          const pid = String(c.post_id);
          const postMeta = ownPostMap.get(pid);
          const uid = String(c.user_id);

          activityList.push({
            id: `cmt-${c.id}`,
            kind: isReplyToMe ? 'social_reply' : 'social_comment',
            category: 'activity',
            createdAt: c.created_at || new Date().toISOString(),
            actorProfile: profileMap.get(uid) || fallbackProfile(uid),
            postId: pid,
            postType: postMeta?.postType,
            previewText: parsed.cleanContent,
            targetSnippet: postMeta?.snippet,
          });
        });

        likesRows.forEach((l: any) => {
          const pid = String(l.post_id);
          const uid = String(l.user_id);
          const postMeta = ownPostMap.get(pid);
          activityList.push({
            id: `like-${pid}-${uid}`,
            kind: 'social_like',
            category: 'activity',
            createdAt: l.created_at || new Date().toISOString(),
            actorProfile: profileMap.get(uid) || fallbackProfile(uid),
            postId: pid,
            postType: postMeta?.postType,
            previewText: '',
            targetSnippet: postMeta?.snippet,
          });
        });

        setSocialActivityItems(activityList);
      } catch (err) {
        console.warn('Failed to fetch Notomedia inbox activity:', err);
      } finally {
        setLoadingInbox(false);
      }
    },
    [isCloudReady, user]
  );

  // Ensure a post ID is present in posts state (used when jumping from Inbox to an older post)
  const ensurePostLoaded = useCallback(
    async (postId: string): Promise<boolean> => {
      if (moderatedPostsRef.current[postId]) return false;
      if (posts.some((p) => p.id === postId)) return true;
      if (!isCloudReady || !supabase || !user) return false;

      try {
        const { data } = await supabase
          .from('social_posts')
          .select('*')
          .eq('id', postId)
          .maybeSingle();

        if (!data) return false;
        const hydrated = await hydratePosts([data], user.id);
        if (hydrated.length === 0) return false;

        setPosts((prev) => {
          if (prev.some((p) => p.id === postId)) return prev;
          return [...prev, ...hydrated].sort((a, b) =>
            b.createdAt.localeCompare(a.createdAt)
          );
        });
        return true;
      } catch {
        return false;
      }
    },
    [hydratePosts, isCloudReady, posts, user]
  );

  // Compute accurate real-time metrics for the 10-badge Achievement system
  const fetchAchievementMetrics = useCallback(
    async (targetUserId: string): Promise<SocialAchievementMetrics> => {
      if (!targetUserId) return getDefaultAchievementMetrics();
      setLoadingAchievementsForUser(targetUserId);

      try {
        if (!isCloudReady || !supabase) {
          const localPosts = loadLocal<SocialPost[]>(LOCAL_SOCIAL_POSTS_KEY, []).filter(
            (p) => !moderatedPostsRef.current[p.id]
          );
          const ownPosts = localPosts.filter((p) => p.userId === targetUserId);
          const postsUploaded = ownPosts.length;
          const likesReceived = ownPosts.reduce((sum, p) => sum + p.likesCount, 0);
          const commentsReceived = ownPosts.reduce(
            (sum, p) => sum + p.comments.filter((c) => !isPollVoteContent(c.content)).length,
            0
          );

          let externalInteractions = 0;
          localPosts.forEach((p) => {
            if (p.userId === targetUserId) return;
            if (user && targetUserId === user.id && p.likedByMe) {
              externalInteractions += 1;
            }
            p.comments.forEach((c) => {
              if (c.userId === targetUserId && !isPollVoteContent(c.content)) {
                externalInteractions += 1;
              }
            });
          });

          const metrics: SocialAchievementMetrics = {
            postsUploaded,
            externalInteractions,
            likesReceived,
            commentsReceived,
          };
          setAchievementMetricsByUser((prev) => ({ ...prev, [targetUserId]: metrics }));
          return metrics;
        }

        const client = supabase;

        const { data: ownPostRows } = await client
          .from('social_posts')
          .select('id')
          .eq('user_id', targetUserId)
          .limit(2000);

        const ownPostIds = (ownPostRows || [])
          .map((r: any) => String(r.id))
          .filter((pid) => !moderatedPostsRef.current[pid]);
        const ownPostIdSet = new Set(ownPostIds);
        const postsUploaded = ownPostIds.length;

        const [givenLikesRes, givenCommentsRes] = await Promise.all([
          client
            .from('social_likes')
            .select('post_id')
            .eq('user_id', targetUserId)
            .limit(1000),
          client
            .from('social_comments')
            .select('post_id')
            .eq('user_id', targetUserId)
            .not('content', 'like', '[[pollvote:%')
            .limit(1000),
        ]);

        const externalLikesCount = (givenLikesRes.data || []).filter(
          (row: any) => !ownPostIdSet.has(String(row.post_id))
        ).length;
        const externalCommentsCount = (givenCommentsRes.data || []).filter(
          (row: any) => !ownPostIdSet.has(String(row.post_id))
        ).length;
        const externalInteractions = externalLikesCount + externalCommentsCount;

        let likesReceived = 0;
        let commentsReceived = 0;

        if (ownPostIds.length > 0) {
          const CHUNK_SIZE = 200;
          const chunks: string[][] = [];
          for (let i = 0; i < ownPostIds.length; i += CHUNK_SIZE) {
            chunks.push(ownPostIds.slice(i, i + CHUNK_SIZE));
          }

          const chunkCounts = await Promise.all(
            chunks.map(async (chunkIds) => {
              const [likesCountRes, commentsCountRes] = await Promise.all([
                client
                  .from('social_likes')
                  .select('post_id', { count: 'exact', head: true })
                  .in('post_id', chunkIds),
                client
                  .from('social_comments')
                  .select('id', { count: 'exact', head: true })
                  .in('post_id', chunkIds)
                  .not('content', 'like', '[[pollvote:%'),
              ]);
              return {
                likes: likesCountRes.count || 0,
                comments: commentsCountRes.count || 0,
              };
            })
          );

          chunkCounts.forEach((c) => {
            likesReceived += c.likes;
            commentsReceived += c.comments;
          });
        }

        const metrics: SocialAchievementMetrics = {
          postsUploaded,
          externalInteractions,
          likesReceived,
          commentsReceived,
        };
        setAchievementMetricsByUser((prev) => ({ ...prev, [targetUserId]: metrics }));
        return metrics;
      } catch (err) {
        console.warn('Failed to fetch achievement metrics:', err);
        return achievementMetricsRef.current[targetUserId] || getDefaultAchievementMetrics();
      } finally {
        setLoadingAchievementsForUser((prev) => (prev === targetUserId ? null : prev));
      }
    },
    [isCloudReady, user]
  );

  // Sync rolling/cycle 24h upload quota from cloud social_posts + app_settings overrides
  const refreshQuota = useCallback(async () => {
    const nowMs = Date.now();
    setQuotaNowTick(nowMs);
    if (!user) {
      return {
        quotaLimit: DAILY_UPLOAD_QUOTA,
        quotaUsed: 0,
        isQuotaReached: false,
        nextQuotaResetAt: null as number | null,
      };
    }

    let activeOverride: QuotaOverrideRecord | null = resolveQuotaOverrideForMember(
      quotaOverridesRef.current,
      user.id,
      user.email
    );

    if (isCloudReady && supabase) {
      try {
        const { data: overrideRow } = await supabase
          .from('app_settings')
          .select('value')
          .eq('key', APP_SETTINGS_QUOTA_OVERRIDES_KEY)
          .maybeSingle();

        if (overrideRow?.value) {
          applyGovernanceRow(APP_SETTINGS_QUOTA_OVERRIDES_KEY, overrideRow.value);
          activeOverride = resolveQuotaOverrideForMember(
            quotaOverridesRef.current,
            user.id,
            user.email
          );
        }
      } catch {
        // fallback to latest cached override
      }
    }

    const storedLocal = quotaLogKey ? loadLocal<QuotaLogEntry[]>(quotaLogKey, []) : [];
    const cutoffIso = new Date(nowMs - QUOTA_WINDOW_MS).toISOString();

    let combined: QuotaLogEntry[] = [...storedLocal];

    if (!isCloudReady || !supabase) {
      const localPosts = loadLocal<SocialPost[]>(LOCAL_SOCIAL_POSTS_KEY, []);
      localPosts.forEach((p) => {
        if (p.userId !== user.id) return;
        const ts = Date.parse(p.createdAt);
        if (!Number.isNaN(ts)) {
          combined.push({ id: p.id, ts });
        }
      });
    } else {
      try {
        const { data } = await supabase
          .from('social_posts')
          .select('id, created_at')
          .eq('user_id', user.id)
          .gte('created_at', cutoffIso)
          .order('created_at', { ascending: true })
          .limit(60);

        (data || []).forEach((row: any) => {
          const ts = Date.parse(String(row.created_at || ''));
          if (!Number.isNaN(ts)) {
            combined.push({ id: String(row.id), ts });
          }
        });
      } catch (err) {
        console.warn('Failed to refresh upload quota from cloud:', err);
      }
    }

    const snapshot = computeQuotaSnapshot(combined, nowMs, activeOverride);
    if (quotaLogKey) {
      saveLocal(quotaLogKey, snapshot.activeEntries);
    }
    setQuotaEntries(snapshot.activeEntries);
    return {
      quotaLimit: snapshot.quotaLimit,
      quotaUsed: snapshot.quotaUsed,
      isQuotaReached: snapshot.isQuotaReached,
      nextQuotaResetAt: snapshot.nextQuotaResetAt,
    };
  }, [applyGovernanceRow, isCloudReady, quotaLogKey, user]);

  const recordQuotaUpload = useCallback(
    (postId: string, createdAtIso: string) => {
      const nowMs = Date.now();
      const ts = Date.parse(createdAtIso);
      const entry: QuotaLogEntry = {
        id: postId,
        ts: Number.isNaN(ts) ? nowMs : ts,
      };
      setQuotaNowTick(nowMs);
      setQuotaEntries((prev) => {
        const next = pruneQuotaEntries([...prev, entry], nowMs);
        if (quotaLogKey) {
          saveLocal(quotaLogKey, next);
        }
        return next;
      });
    },
    [quotaLogKey]
  );

  const myQuotaOverride = useMemo(
    () =>
      user
        ? resolveQuotaOverrideForMember(quotaOverrides, user.id, user.email)
        : null,
    [quotaOverrides, user]
  );

  const quotaSnapshot = useMemo(
    () => computeQuotaSnapshot(quotaEntries, quotaNowTick, myQuotaOverride),
    [myQuotaOverride, quotaEntries, quotaNowTick]
  );

  useEffect(() => {
    if (!enabled || !user) return;
    let cancelled = false;
    if (user.provider !== 'guest' && user.email) {
      rememberUidEmailMapping(user.id, user.email);
    }
    void syncPrimaryAdminIdentity();
    void syncGovernanceSettings().then(() => {
      if (!cancelled) {
        void loadFeed(true);
        void refreshQuota();
      }
    });
    void ensureMyProfile().then((prof) => {
      if (!cancelled) {
        void loadInboxActivity(prof);
      }
    });
    void fetchAchievementMetrics(user.id);
    return () => {
      cancelled = true;
    };
  }, [
    enabled,
    user,
    syncPrimaryAdminIdentity,
    syncGovernanceSettings,
    ensureMyProfile,
    loadFeed,
    loadInboxActivity,
    refreshQuota,
    fetchAchievementMetrics,
  ]);

  // Realtime + polling sync on app_settings for quota overrides, moderated posts, and admin Inbox notices
  useEffect(() => {
    if (!enabled || !user) return;

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'hidden') return;
      void syncGovernanceSettings();
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    const pollInterval = window.setInterval(() => {
      void syncGovernanceSettings();
    }, 20000);

    const channel =
      isCloudReady && supabase
        ? supabase
            .channel(`notomedia_governance_${user.id}`)
            .on(
              'postgres_changes',
              {
                event: '*',
                schema: 'public',
                table: 'app_settings',
              },
              (payload) => {
                const row = payload.new as { key?: string; value?: unknown } | undefined;
                if (row?.key) {
                  applyGovernanceRow(row.key, row.value);
                }
              }
            )
            .subscribe()
        : null;

    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.clearInterval(pollInterval);
      if (channel && supabase) {
        void supabase.removeChannel(channel);
      }
    };
  }, [applyGovernanceRow, enabled, isCloudReady, syncGovernanceSettings, user]);

  // Background cleanup when the current user's own post was moderated-deleted by admin
  useEffect(() => {
    if (!enabled || !isCloudReady || !supabase || !user) return;
    const client = supabase;
    const ownedModerated = Object.values(moderatedPostsMap).filter(
      (rec) => rec.ownerUserId === user.id && !cleanedOwnedModeratedIdsRef.current.has(rec.postId)
    );
    if (ownedModerated.length === 0) return;

    ownedModerated.forEach((rec) => {
      cleanedOwnedModeratedIdsRef.current.add(rec.postId);
      void client
        .from('social_posts')
        .delete()
        .eq('id', rec.postId)
        .eq('user_id', user.id)
        .then(() => {
          void fetchAchievementMetrics(user.id);
        });
    });
  }, [enabled, fetchAchievementMetrics, isCloudReady, moderatedPostsMap, user]);

  // Fetch another member's profile + their posts + achievement metrics
  const fetchMemberProfileAndPosts = useCallback(
    async (targetUserId: string): Promise<{ profile: SocialProfile | null; posts: SocialPost[] }> => {
      if (!isCloudReady || !supabase) {
        const localProfiles = loadLocal<Record<string, SocialProfile>>(LOCAL_SOCIAL_PROFILES_KEY, {});
        const localPosts = loadLocal<SocialPost[]>(LOCAL_SOCIAL_POSTS_KEY, []).filter(
          (p) => p.userId === targetUserId && !moderatedPostsRef.current[p.id]
        );
        await fetchAchievementMetrics(targetUserId);
        const rawLocal = localProfiles[targetUserId];
        if (rawLocal) {
          const parsed = parseProfileBioAndBadges(rawLocal.bio);
          return {
            profile: {
              ...rawLocal,
              bio: parsed.cleanBio,
              equippedBadges: rawLocal.equippedBadges ?? parsed.equippedBadges,
            },
            posts: localPosts,
          };
        }
        return {
          profile: fallbackProfile(targetUserId),
          posts: localPosts,
        };
      }

      const [profRes, postsRes] = await Promise.all([
        supabase.from('social_profiles').select('*').eq('id', targetUserId).maybeSingle(),
        supabase
          .from('social_posts')
          .select('*')
          .eq('user_id', targetUserId)
          .order('created_at', { ascending: false })
          .limit(30),
        fetchAchievementMetrics(targetUserId),
      ]);

      const profile = profRes.data ? mapProfileRow(profRes.data) : fallbackProfile(targetUserId);
      const visibleRows = (postsRes.data || []).filter(
        (row: any) => !moderatedPostsRef.current[String(row.id)]
      );
      const hydrated = await hydratePosts(visibleRows, user?.id);
      return { profile, posts: hydrated };
    },
    [fetchAchievementMetrics, hydratePosts, isCloudReady, user?.id]
  );

  // Create a new photo or note post (with rolling 24h quota enforcement)
  const createPost = useCallback(
    async (input: {
      postType: SocialPostType;
      content: string;
      noteTag?: SocialNoteTag;
      imageFile?: File | null;
    }): Promise<{
      success: boolean;
      post?: SocialPost;
      error?: string;
      quotaReached?: boolean;
      nextResetAt?: number | null;
    }> => {
      if (!user) return { success: false, error: 'Anda belum masuk.' };

      const ensuredProfile = myProfileRef.current || (await ensureMyProfile());
      const author = ensuredProfile || fallbackProfile(user.id);
      const trimmedContent = input.content.trim();

      if (input.postType === 'note' && !trimmedContent) {
        return { success: false, error: 'Isi catatan tidak boleh kosong.' };
      }
      if (input.postType === 'photo' && !input.imageFile) {
        return { success: false, error: 'Pilih gambar untuk diunggah.' };
      }

      const freshQuota = await refreshQuota();
      if (freshQuota.isQuotaReached) {
        return {
          success: false,
          quotaReached: true,
          nextResetAt: freshQuota.nextQuotaResetAt,
          error: formatQuotaLimitToastMessage(freshQuota.nextQuotaResetAt, freshQuota.quotaLimit),
        };
      }

      if (!isCloudReady || !supabase) {
        let localPreview: string | undefined;
        if (input.postType === 'photo' && input.imageFile) {
          const compressed = await compressFeedPhotoToWebP(input.imageFile);
          localPreview = compressed.previewUrl;
        }
        const now = new Date().toISOString();
        const parsedCreated = parseNotomediaContent(trimmedContent, input.postType);
        const newPost: SocialPost = {
          id: `local-${Date.now()}`,
          userId: user.id,
          postType: input.postType,
          content: trimmedContent,
          imageUrl: localPreview,
          noteTag: input.noteTag || (input.postType === 'note' ? 'Catatan' : undefined),
          createdAt: now,
          updatedAt: now,
          author,
          likesCount: 0,
          likedByMe: false,
          comments: [],
          poll: parsedCreated.poll,
          pollVotes: parsedCreated.poll ? {} : undefined,
          totalPollVotes: parsedCreated.poll ? 0 : undefined,
          myPollVote: parsedCreated.poll ? null : undefined,
        };
        setPosts((prev) => {
          const next = [newPost, ...prev];
          saveLocal(LOCAL_SOCIAL_POSTS_KEY, next);
          return next;
        });
        recordActionLog('log_post_created', input.postType, trimmedContent, newPost.id);
        recordQuotaUpload(newPost.id, newPost.createdAt);
        void fetchAchievementMetrics(user.id);
        return { success: true, post: newPost };
      }

      let uploadedPath: string | undefined;
      let publicUrl: string | undefined;

      try {
        if (input.postType === 'photo' && input.imageFile) {
          const compressed = await compressFeedPhotoToWebP(input.imageFile);
          const ext = compressed.mimeType === 'image/jpeg' ? 'jpg' : 'webp';
          uploadedPath = `${user.id}/${Date.now()}.${ext}`;

          const { error: uploadErr } = await supabase.storage
            .from('social-uploads')
            .upload(uploadedPath, compressed.blob, {
              contentType: compressed.mimeType,
              upsert: false,
            });

          URL.revokeObjectURL(compressed.previewUrl);

          if (uploadErr) {
            throw new Error(`Gagal mengunggah foto: ${uploadErr.message}`);
          }

          const urlRes = supabase.storage.from('social-uploads').getPublicUrl(uploadedPath);
          publicUrl = urlRes.data.publicUrl;
        }

        const { data: inserted, error: insertErr } = await supabase
          .from('social_posts')
          .insert([
            {
              user_id: user.id,
              post_type: input.postType,
              content: trimmedContent,
              image_url: publicUrl || null,
              image_path: uploadedPath || null,
              note_tag: input.noteTag || (input.postType === 'note' ? 'Catatan' : null),
            },
          ])
          .select('*')
          .single();

        if (insertErr) {
          // Clean up orphan upload if DB insert failed
          if (uploadedPath) {
            await supabase.storage.from('social-uploads').remove([uploadedPath]);
          }
          throw insertErr;
        }

        const pType: SocialPostType = inserted.post_type === 'photo' ? 'photo' : 'note';
        const storedContent = String(inserted.content ?? '');
        const parsedCreated = parseNotomediaContent(storedContent, pType);
        const newPost: SocialPost = {
          id: String(inserted.id),
          userId: String(inserted.user_id),
          postType: pType,
          content: storedContent,
          imageUrl: inserted.image_url ?? undefined,
          imagePath: inserted.image_path ?? undefined,
          noteTag: inserted.note_tag ?? undefined,
          createdAt: inserted.created_at || new Date().toISOString(),
          updatedAt: inserted.updated_at || inserted.created_at || new Date().toISOString(),
          author,
          likesCount: 0,
          likedByMe: false,
          comments: [],
          poll: parsedCreated.poll,
          pollVotes: parsedCreated.poll ? {} : undefined,
          totalPollVotes: parsedCreated.poll ? 0 : undefined,
          myPollVote: parsedCreated.poll ? null : undefined,
        };

        setPosts((prev) => [newPost, ...prev]);
        recordActionLog('log_post_created', newPost.postType, trimmedContent, newPost.id);
        recordQuotaUpload(newPost.id, newPost.createdAt);
        void fetchAchievementMetrics(user.id);
        return { success: true, post: newPost };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Gagal menerbitkan postingan.' };
      }
    },
    [
      ensureMyProfile,
      fetchAchievementMetrics,
      isCloudReady,
      recordActionLog,
      recordQuotaUpload,
      refreshQuota,
      user,
    ]
  );

  // Delete own post (and clean up uploaded WebP from Storage; does NOT restore 24h upload quota)
  const deletePost = useCallback(
    async (post: SocialPost): Promise<{ success: boolean; error?: string }> => {
      if (!user || post.userId !== user.id) {
        return { success: false, error: 'Anda tidak memiliki izin menghapus postingan ini.' };
      }

      if (!isCloudReady || !supabase) {
        setPosts((prev) => {
          const next = prev.filter((p) => p.id !== post.id);
          saveLocal(LOCAL_SOCIAL_POSTS_KEY, next);
          return next;
        });
        recordActionLog('log_post_deleted', post.postType, post.content, post.id);
        void fetchAchievementMetrics(user.id);
        return { success: true };
      }

      try {
        const { error: delErr } = await supabase
          .from('social_posts')
          .delete()
          .eq('id', post.id)
          .eq('user_id', user.id);

        if (delErr) throw delErr;

        if (post.imagePath) {
          await supabase.storage.from('social-uploads').remove([post.imagePath]);
        }

        setPosts((prev) => prev.filter((p) => p.id !== post.id));
        recordActionLog('log_post_deleted', post.postType, post.content, post.id);
        void fetchAchievementMetrics(user.id);
        return { success: true };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Gagal menghapus postingan.' };
      }
    },
    [fetchAchievementMetrics, isCloudReady, recordActionLog, user]
  );

  // Toggle Apresiasi (Like) with optimistic update
  const toggleLike = useCallback(
    async (postId: string, currentlyLikedOverride?: boolean) => {
      if (!user) return;

      const target = posts.find((p) => p.id === postId);
      const currentlyLiked =
        currentlyLikedOverride !== undefined
          ? currentlyLikedOverride
          : Boolean(target?.likedByMe);

      const applyToggle = (list: SocialPost[]) =>
        list.map((p) => {
          if (p.id !== postId) return p;
          const nextLiked = !p.likedByMe;
          return {
            ...p,
            likedByMe: nextLiked,
            likesCount: Math.max(0, p.likesCount + (nextLiked ? 1 : -1)),
          };
        });

      setPosts((prev) => {
        const next = applyToggle(prev);
        if (!isCloudReady) saveLocal(LOCAL_SOCIAL_POSTS_KEY, next);
        return next;
      });

      if (!isCloudReady || !supabase) {
        void fetchAchievementMetrics(user.id);
        return;
      }

      try {
        if (currentlyLiked) {
          const { error: delErr } = await supabase
            .from('social_likes')
            .delete()
            .eq('post_id', postId)
            .eq('user_id', user.id);
          if (delErr) throw delErr;
        } else {
          const { error: insErr } = await supabase
            .from('social_likes')
            .insert([{ post_id: postId, user_id: user.id }]);
          if (insErr && insErr.code !== '23505') throw insErr;
        }
        void fetchAchievementMetrics(user.id);
      } catch (err) {
        console.error('Failed to toggle like:', err);
        // Rollback on failure
        setPosts((prev) => applyToggle(prev));
      }
    },
    [fetchAchievementMetrics, isCloudReady, posts, user]
  );

  // Vote or switch vote on a post's optional poll (zero SQL migration via [[pollvote:...]] marker)
  const votePoll = useCallback(
    async (
      postId: string,
      optionIndex: number,
      currentVoteOverride?: number | null
    ): Promise<{ success: boolean; error?: string }> => {
      if (!user) return { success: false, error: 'Anda belum masuk.' };
      if (optionIndex < 0 || optionIndex > 3) {
        return { success: false, error: 'Pilihan polling tidak valid.' };
      }

      const target = posts.find((p) => p.id === postId);
      const previousVote =
        currentVoteOverride !== undefined ? currentVoteOverride : (target?.myPollVote ?? null);

      const applyVote = (list: SocialPost[], prevVote: number | null, nextVote: number | null) =>
        list.map((p) => {
          if (p.id !== postId) return p;
          const nextVotes: Record<number, number> = { ...(p.pollVotes || {}) };
          if (prevVote !== null && prevVote !== undefined && nextVotes[prevVote]) {
            nextVotes[prevVote] = Math.max(0, nextVotes[prevVote] - 1);
          }
          if (nextVote !== null && nextVote !== undefined) {
            nextVotes[nextVote] = (nextVotes[nextVote] || 0) + 1;
          }
          const totalPollVotes = Object.values(nextVotes).reduce((sum, n) => sum + n, 0);
          return {
            ...p,
            pollVotes: nextVotes,
            totalPollVotes,
            myPollVote: nextVote,
          };
        });

      // Avoid unnecessary write if clicking the exact same already-selected option
      if (previousVote === optionIndex) {
        return { success: true };
      }

      setPosts((prev) => applyVote(prev, previousVote, optionIndex));

      if (!isCloudReady || !supabase) {
        const localVotes = loadLocal<Record<string, Record<string, number>>>(LOCAL_POLL_VOTES_KEY, {});
        const postVoteMap = { ...(localVotes[postId] || {}), [user.id]: optionIndex };
        localVotes[postId] = postVoteMap;
        saveLocal(LOCAL_POLL_VOTES_KEY, localVotes);
        return { success: true };
      }

      try {
        await supabase
          .from('social_comments')
          .delete()
          .eq('post_id', postId)
          .eq('user_id', user.id)
          .like('content', '[[pollvote:%');

        const { error: insErr } = await supabase
          .from('social_comments')
          .insert([{ post_id: postId, user_id: user.id, content: formatPollVoteContent(optionIndex) }]);

        if (insErr) throw insErr;
        return { success: true };
      } catch (err: any) {
        console.error('Failed to save poll vote:', err);
        setPosts((prev) => applyVote(prev, optionIndex, previousVote));
        return { success: false, error: err?.message || 'Gagal menyimpan pilihan polling.' };
      }
    },
    [isCloudReady, posts, user]
  );

  // Add comment
  const addComment = useCallback(
    async (
      postId: string,
      rawContent: string
    ): Promise<{ success: boolean; comment?: SocialComment; error?: string }> => {
      if (!user) return { success: false, error: 'Anda belum masuk.' };
      const content = rawContent.trim();
      if (!content) return { success: false, error: 'Komentar tidak boleh kosong.' };

      const author = myProfileRef.current || (await ensureMyProfile()) || fallbackProfile(user.id);

      if (!isCloudReady || !supabase) {
        const newComment: SocialComment = {
          id: `cmt-${Date.now()}`,
          postId,
          userId: user.id,
          content,
          createdAt: new Date().toISOString(),
          author,
        };
        setPosts((prev) => {
          const next = prev.map((p) =>
            p.id === postId ? { ...p, comments: [...p.comments, newComment] } : p
          );
          saveLocal(LOCAL_SOCIAL_POSTS_KEY, next);
          return next;
        });
        void fetchAchievementMetrics(user.id);
        return { success: true, comment: newComment };
      }

      try {
        const { data, error: insErr } = await supabase
          .from('social_comments')
          .insert([{ post_id: postId, user_id: user.id, content }])
          .select('*')
          .single();

        if (insErr) throw insErr;

        const newComment: SocialComment = {
          id: String(data.id),
          postId,
          userId: user.id,
          content: String(data.content),
          createdAt: data.created_at || new Date().toISOString(),
          author,
        };

        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, comments: [...p.comments, newComment] } : p))
        );
        void fetchAchievementMetrics(user.id);
        return { success: true, comment: newComment };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Gagal mengirim komentar.' };
      }
    },
    [ensureMyProfile, fetchAchievementMetrics, isCloudReady, user]
  );

  // Delete own comment
  const deleteComment = useCallback(
    async (commentId: string, postId: string): Promise<{ success: boolean; error?: string }> => {
      if (!user) return { success: false, error: 'Tidak diizinkan.' };

      if (!isCloudReady || !supabase) {
        setPosts((prev) => {
          const next = prev.map((p) =>
            p.id === postId
              ? { ...p, comments: p.comments.filter((c) => c.id !== commentId) }
              : p
          );
          saveLocal(LOCAL_SOCIAL_POSTS_KEY, next);
          return next;
        });
        void fetchAchievementMetrics(user.id);
        return { success: true };
      }

      try {
        const { error: delErr } = await supabase
          .from('social_comments')
          .delete()
          .eq('id', commentId)
          .eq('user_id', user.id);

        if (delErr) throw delErr;

        setPosts((prev) =>
          prev.map((p) =>
            p.id === postId
              ? { ...p, comments: p.comments.filter((c) => c.id !== commentId) }
              : p
          )
        );
        void fetchAchievementMetrics(user.id);
        return { success: true };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Gagal menghapus komentar.' };
      }
    },
    [fetchAchievementMetrics, isCloudReady, user]
  );

  // Update own profile (Display Name, Username, 120-char Bio preserving [[badges:...]], 256x256 WebP Avatar)
  const updateProfile = useCallback(
    async (input: {
      displayName: string;
      username: string;
      bio: string;
      avatarFile?: File | null;
    }): Promise<{ success: boolean; profile?: SocialProfile; error?: string }> => {
      if (!user) return { success: false, error: 'Anda belum masuk.' };

      const cleanDisplayName = input.displayName.trim();
      const cleanUsername = input.username.trim().toLowerCase().replace(/^@+/, '');
      const cleanBio = parseProfileBioAndBadges(input.bio)
        .cleanBio.slice(0, MAX_SOCIAL_BIO_CHARS)
        .trim();
      const preservedBadges = myProfileRef.current?.equippedBadges ?? ['notomee'];

      if (!cleanDisplayName) {
        return { success: false, error: 'Nama tampilan tidak boleh kosong.' };
      }
      if (!USERNAME_REGEX.test(cleanUsername)) {
        return {
          success: false,
          error: 'Username harus 3–24 karakter dan hanya berisi huruf kecil, angka, atau garis bawah (_).',
        };
      }

      if (!isCloudReady || !supabase) {
        let nextAvatar = myProfileRef.current?.avatarUrl;
        if (input.avatarFile) {
          const compressed = await compressAvatarToWebP(input.avatarFile);
          nextAvatar = compressed.previewUrl;
        }
        const updated: SocialProfile = {
          ...(myProfileRef.current || fallbackProfile(user.id)),
          displayName: cleanDisplayName,
          username: cleanUsername,
          bio: cleanBio,
          equippedBadges: preservedBadges,
          avatarUrl: nextAvatar,
          updatedAt: new Date().toISOString(),
        };
        const localProfiles = loadLocal<Record<string, SocialProfile>>(LOCAL_SOCIAL_PROFILES_KEY, {});
        localProfiles[user.id] = updated;
        saveLocal(LOCAL_SOCIAL_PROFILES_KEY, localProfiles);
        setMyProfile(updated);
        setPosts((prev) =>
          prev.map((p) => (p.userId === user.id ? { ...p, author: updated } : p))
        );
        return { success: true, profile: updated };
      }

      try {
        let nextAvatarUrl = myProfileRef.current?.avatarUrl || null;

        if (input.avatarFile) {
          const compressed = await compressAvatarToWebP(input.avatarFile);
          const ext = compressed.mimeType === 'image/jpeg' ? 'jpg' : 'webp';
          const avatarPath = `${user.id}/avatar-${Date.now()}.${ext}`;

          const { error: uploadErr } = await supabase.storage
            .from('social-uploads')
            .upload(avatarPath, compressed.blob, {
              contentType: compressed.mimeType,
              upsert: true,
            });

          URL.revokeObjectURL(compressed.previewUrl);

          if (uploadErr) {
            throw new Error(`Gagal mengunggah foto profil: ${uploadErr.message}`);
          }

          const urlRes = supabase.storage.from('social-uploads').getPublicUrl(avatarPath);
          nextAvatarUrl = urlRes.data.publicUrl;
        }

        const serializedBio = composeProfileBioWithBadges(cleanBio, preservedBadges);

        const { data, error: upErr } = await supabase
          .from('social_profiles')
          .upsert(
            [
              {
                id: user.id,
                display_name: cleanDisplayName,
                username: cleanUsername,
                bio: serializedBio,
                avatar_url: nextAvatarUrl,
                updated_at: new Date().toISOString(),
              },
            ],
            { onConflict: 'id' }
          )
          .select('*')
          .single();

        if (upErr) {
          if (upErr.code === '23505') {
            return { success: false, error: `Username @${cleanUsername} sudah dipakai anggota lain.` };
          }
          throw upErr;
        }

        const updated = mapProfileRow(data);
        setMyProfile(updated);
        setPosts((prev) =>
          prev.map((p) =>
            p.userId === user.id
              ? {
                  ...p,
                  author: updated,
                  comments: p.comments.map((c) =>
                    c.userId === user.id ? { ...c, author: updated } : c
                  ),
                }
              : {
                  ...p,
                  comments: p.comments.map((c) =>
                    c.userId === user.id ? { ...c, author: updated } : c
                  ),
                }
          )
        );
        return { success: true, profile: updated };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Gagal memperbarui profil.' };
      }
    },
    [isCloudReady, user]
  );

  // Equip or unequip up to 3 unlocked Achievement emblems synced inside social_profiles.bio
  const updateEquippedBadges = useCallback(
    async (
      nextBadges: AchievementBadgeId[]
    ): Promise<{ success: boolean; equippedBadges?: AchievementBadgeId[]; error?: string }> => {
      if (!user) return { success: false, error: 'Anda belum masuk.' };

      const currentProfile = myProfileRef.current || (await ensureMyProfile());
      if (!currentProfile) {
        return { success: false, error: 'Profil belum siap.' };
      }

      const metrics =
        achievementMetricsRef.current[user.id] || (await fetchAchievementMetrics(user.id));
      const unlockedSet = new Set(getUnlockedBadgeIds(metrics));

      const validatedBadges: AchievementBadgeId[] = [];
      const seen = new Set<AchievementBadgeId>();
      for (const badgeId of nextBadges) {
        if (!unlockedSet.has(badgeId) || seen.has(badgeId)) continue;
        seen.add(badgeId);
        validatedBadges.push(badgeId);
        if (validatedBadges.length >= MAX_EQUIPPED_BADGES) break;
      }

      if (nextBadges.length > MAX_EQUIPPED_BADGES) {
        return {
          success: false,
          error: `Maksimal ${MAX_EQUIPPED_BADGES} emblem pencapaian dapat dipasang bersamaan.`,
        };
      }

      if (!isCloudReady || !supabase) {
        const updated: SocialProfile = {
          ...currentProfile,
          equippedBadges: validatedBadges,
          updatedAt: new Date().toISOString(),
        };
        const localProfiles = loadLocal<Record<string, SocialProfile>>(LOCAL_SOCIAL_PROFILES_KEY, {});
        localProfiles[user.id] = updated;
        saveLocal(LOCAL_SOCIAL_PROFILES_KEY, localProfiles);
        setMyProfile(updated);
        setPosts((prev) =>
          prev.map((p) => (p.userId === user.id ? { ...p, author: updated } : p))
        );
        return { success: true, equippedBadges: validatedBadges };
      }

      try {
        const serializedBio = composeProfileBioWithBadges(currentProfile.bio, validatedBadges);
        const { data, error: upErr } = await supabase
          .from('social_profiles')
          .update({
            bio: serializedBio,
            updated_at: new Date().toISOString(),
          })
          .eq('id', user.id)
          .select('*')
          .single();

        if (upErr) throw upErr;

        const updated = mapProfileRow(data);
        setMyProfile(updated);
        setPosts((prev) =>
          prev.map((p) => (p.userId === user.id ? { ...p, author: updated } : p))
        );
        return { success: true, equippedBadges: updated.equippedBadges || [] };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Gagal menyimpan emblem profil.' };
      }
    },
    [ensureMyProfile, fetchAchievementMetrics, isCloudReady, user]
  );

  // Client-side search filter applied cleanly over loaded posts (excluding moderated-deleted posts)
  const filteredPosts = posts.filter((post) => {
    if (moderatedPostsMap[post.id]) return false;
    if (typeFilter !== 'all' && post.postType !== typeFilter) return false;
    if (tagFilter && post.noteTag !== tagFilter) return false;
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    const plainBody = stripNotomediaHtmlToPlainText(post.content).toLowerCase();
    const pollText = post.poll
      ? `${post.poll.question} ${post.poll.options.join(' ')}`.toLowerCase()
      : '';
    return (
      plainBody.includes(q) ||
      pollText.includes(q) ||
      post.author.displayName.toLowerCase().includes(q) ||
      post.author.username.toLowerCase().includes(q) ||
      (post.noteTag && post.noteTag.toLowerCase().includes(q))
    );
  });

  // Resolve whether a user/profile is the Primary Admin
  const isAuthorAdmin = useCallback(
    (targetUserId?: string | null, username?: string | null): boolean => {
      if (user && targetUserId && targetUserId === user.id && checkIsAdmin(user.email)) {
        return true;
      }
      if (primaryAdminUserId && targetUserId && targetUserId === primaryAdminUserId) {
        return true;
      }
      if (username && username.toLowerCase().trim() === 'mike777rafael') {
        return true;
      }
      return false;
    },
    [primaryAdminUserId, user]
  );

  // Admin: fetch merged member list from social_profiles + invited_users (strictly 1 row per account)
  const fetchAllMembersForAdmin = useCallback(async (): Promise<AdminQuotaMember[]> => {
    if (!user || !checkIsAdmin(user.email)) return [];

    const profileById = new Map<string, SocialProfile>();
    const upsertProfile = (candidate: SocialProfile) => {
      const existing = profileById.get(candidate.id);
      if (!existing) {
        profileById.set(candidate.id, candidate);
        return;
      }
      const existingTs = Date.parse(existing.updatedAt || existing.createdAt || '');
      const candidateTs = Date.parse(candidate.updatedAt || candidate.createdAt || '');
      if (Number.isFinite(candidateTs) && (!Number.isFinite(existingTs) || candidateTs >= existingTs)) {
        profileById.set(candidate.id, candidate);
      }
    };

    interface RawInviteRow {
      rowId?: string;
      rawUserId?: string;
      email: string;
      fullName?: string;
      role: 'primary_admin' | 'member';
      status: 'active' | 'revoked';
      lastLoginAt?: string;
      createdAt?: string;
    }
    let invitedList: RawInviteRow[] = [];
    let latestOverrides: Record<string, QuotaOverrideRecord> = { ...quotaOverridesRef.current };

    if (!isCloudReady || !supabase) {
      const localProfiles = loadLocal<Record<string, SocialProfile>>(LOCAL_SOCIAL_PROFILES_KEY, {});
      const allLocal = Object.values(localProfiles).map((p) => ({
        ...p,
        bio: parseProfileBioAndBadges(p.bio).cleanBio,
      }));

      allLocal.forEach((p) => {
        if (!isValidUuid(p.id) && p.id !== user.id) return;
        upsertProfile(p);
      });
      if (myProfileRef.current && myProfileRef.current.id === user.id) {
        upsertProfile(myProfileRef.current);
      }

      const localInvites = loadLocal<InvitedUser[]>(LOCAL_INVITED_USERS_KEY, []);
      invitedList = localInvites.map((u) => ({
        rowId: typeof u.id === 'string' && isValidUuid(u.id) ? u.id.trim() : undefined,
        email: String(u.email || '').toLowerCase().trim(),
        fullName: u.fullName?.trim() || undefined,
        role: u.role === 'primary_admin' ? 'primary_admin' : 'member',
        status: u.status === 'revoked' ? 'revoked' : 'active',
        lastLoginAt: u.lastLoginAt || undefined,
        createdAt: u.createdAt || undefined,
      }));
    } else {
      const [profilesRes, invitesRes, overridesRes] = await Promise.all([
        supabase
          .from('social_profiles')
          .select('*')
          .order('updated_at', { ascending: false })
          .limit(200),
        supabase
          .from('invited_users')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(500),
        supabase
          .from('app_settings')
          .select('value')
          .eq('key', APP_SETTINGS_QUOTA_OVERRIDES_KEY)
          .maybeSingle(),
      ]);

      if (profilesRes.error) {
        console.warn('Failed to fetch social_profiles for admin quota panel:', profilesRes.error.message);
      }

      if (overridesRes.data?.value && typeof overridesRes.data.value === 'object') {
        latestOverrides = { ...(overridesRes.data.value as Record<string, QuotaOverrideRecord>) };
      }

      const cloudProfiles = (profilesRes.data || [])
        .map(mapProfileRow)
        .filter((p) => isValidUuid(p.id));

      cloudProfiles.forEach((p) => upsertProfile(p));

      // Only fall back to in-memory myProfileRef for the active user UUID if Supabase has no row for it
      if (
        myProfileRef.current &&
        myProfileRef.current.id === user.id &&
        isValidUuid(myProfileRef.current.id) &&
        !profileById.has(user.id)
      ) {
        upsertProfile(myProfileRef.current);
      }

      if (invitesRes.error) {
        console.warn('Failed to fetch invited_users for admin quota panel:', invitesRes.error.message);
        const localInvites = loadLocal<InvitedUser[]>(LOCAL_INVITED_USERS_KEY, []);
        invitedList = localInvites.map((u) => ({
          rowId: typeof u.id === 'string' && isValidUuid(u.id) ? u.id.trim() : undefined,
          email: String(u.email || '').toLowerCase().trim(),
          fullName: u.fullName?.trim() || undefined,
          role: u.role === 'primary_admin' ? 'primary_admin' : 'member',
          status: u.status === 'revoked' ? 'revoked' : 'active',
          lastLoginAt: u.lastLoginAt || undefined,
          createdAt: u.createdAt || undefined,
        }));
      } else {
        invitedList = (invitesRes.data || []).map((u: any) => {
          const explicitUid =
            typeof u.user_id === 'string' && isValidUuid(u.user_id)
              ? u.user_id.trim()
              : typeof u.auth_user_id === 'string' && isValidUuid(u.auth_user_id)
              ? u.auth_user_id.trim()
              : undefined;
          return {
            rowId: typeof u.id === 'string' && isValidUuid(u.id) ? u.id.trim() : undefined,
            rawUserId: explicitUid,
            email: String(u.email || '').toLowerCase().trim(),
            fullName:
              typeof u.full_name === 'string' && u.full_name.trim() ? u.full_name.trim() : undefined,
            role: u.role === 'primary_admin' ? 'primary_admin' : 'member',
            status: u.status === 'revoked' ? 'revoked' : 'active',
            lastLoginAt: typeof u.last_login_at === 'string' ? u.last_login_at : undefined,
            createdAt: typeof u.created_at === 'string' ? u.created_at : undefined,
          };
        });
      }
    }

    const socialProfiles = Array.from(profileById.values());

    // Deduplicate invited users by lowercase email and guarantee active admin session email is represented
    const inviteByEmail = new Map<string, RawInviteRow>();
    invitedList.forEach((inv) => {
      const clean = inv.email.toLowerCase().trim();
      if (!clean) return;
      const prev = inviteByEmail.get(clean);
      if (!prev) {
        inviteByEmail.set(clean, { ...inv, email: clean });
        return;
      }
      inviteByEmail.set(clean, {
        ...prev,
        rowId: prev.rowId || inv.rowId,
        rawUserId: prev.rawUserId || inv.rawUserId,
        fullName: prev.fullName || inv.fullName,
        role: prev.role === 'primary_admin' || inv.role === 'primary_admin' ? 'primary_admin' : 'member',
        status: prev.status === 'active' || inv.status === 'active' ? 'active' : 'revoked',
        lastLoginAt: prev.lastLoginAt || inv.lastLoginAt,
        createdAt: prev.createdAt || inv.createdAt,
      });
    });

    const sessionEmailLower = (user.email || PRIMARY_ADMIN_EMAIL).toLowerCase().trim();
    if (sessionEmailLower && user.email) {
      rememberUidEmailMapping(user.id, sessionEmailLower);
    }

    if (sessionEmailLower && !inviteByEmail.has(sessionEmailLower)) {
      inviteByEmail.set(sessionEmailLower, {
        rawUserId: isValidUuid(user.id) ? user.id : undefined,
        email: sessionEmailLower,
        fullName: user.fullName || 'Mike Rafael',
        role: 'primary_admin',
        status: 'active',
      });
    } else if (sessionEmailLower && inviteByEmail.has(sessionEmailLower) && isValidUuid(user.id)) {
      const existingAdminInv = inviteByEmail.get(sessionEmailLower)!;
      if (!existingAdminInv.rawUserId) {
        inviteByEmail.set(sessionEmailLower, { ...existingAdminInv, rawUserId: user.id });
      }
    }

    // Build known userId -> email lookup from localStorage map, active session, and quotaOverrides metadata
    const uidToKnownEmail = new Map<string, string>();
    Object.entries(loadUidEmailMap()).forEach(([uid, em]) => {
      uidToKnownEmail.set(uid, em);
    });
    if (isValidUuid(user.id) && sessionEmailLower) {
      uidToKnownEmail.set(user.id, sessionEmailLower);
    }

    const overrideUuidEntries: Array<{ uid: string; updatedAt: string }> = [];
    const overrideEmailEntries: Array<{ email: string; updatedAt: string }> = [];
    Object.entries(latestOverrides).forEach(([rawKey, rec]) => {
      if (!rec || typeof rec !== 'object') return;
      const k = rawKey.trim();
      if (isValidUuid(k)) {
        if (typeof rec.email === 'string' && rec.email.includes('@')) {
          uidToKnownEmail.set(k, rec.email.toLowerCase().trim());
        } else if (rec.updatedAt) {
          overrideUuidEntries.push({ uid: k, updatedAt: rec.updatedAt });
        }
      } else if (k.includes('@')) {
        const cleanEm = k.toLowerCase().trim();
        if (typeof rec.userId === 'string' && isValidUuid(rec.userId)) {
          uidToKnownEmail.set(rec.userId.trim(), cleanEm);
        } else if (rec.updatedAt) {
          overrideEmailEntries.push({ email: cleanEm, updatedAt: rec.updatedAt });
        }
      }
    });

    // Pair legacy quota override keys that share the exact same updatedAt timestamp
    overrideUuidEntries.forEach(({ uid, updatedAt }) => {
      if (uidToKnownEmail.has(uid)) return;
      const sameTsEmails = overrideEmailEntries.filter((e) => e.updatedAt === updatedAt);
      if (sameTsEmails.length === 1) {
        uidToKnownEmail.set(uid, sameTsEmails[0].email);
      }
    });

    const dedupedInvites = Array.from(inviteByEmail.values());
    const matchedInviteEmailByProfileId = new Map<string, string>();
    const claimedInviteEmails = new Set<string>();

    const claimProfileInviteMatch = (profileId: string, email: string) => {
      const cleanEmail = email.toLowerCase().trim();
      if (!cleanEmail) return;
      if (matchedInviteEmailByProfileId.has(profileId) || claimedInviteEmails.has(cleanEmail)) return;
      matchedInviteEmailByProfileId.set(profileId, cleanEmail);
      claimedInviteEmails.add(cleanEmail);
    };

    // Pass 0: Direct UUID link from invited_users (user_id, auth_user_id, or id matching social_profiles.id)
    dedupedInvites.forEach((inv) => {
      const linkedUid =
        inv.rawUserId || (inv.rowId && profileById.has(inv.rowId) ? inv.rowId : undefined);
      if (linkedUid && profileById.has(linkedUid)) {
        claimProfileInviteMatch(linkedUid, inv.email);
      }
    });

    // Pass 1: Active Primary Admin session exact user.id <-> email link
    const myProfileMatch = profileById.get(user.id);
    if (myProfileMatch && sessionEmailLower) {
      claimProfileInviteMatch(myProfileMatch.id, sessionEmailLower);
    }

    // Pass 1b: Local userId -> email login map & quotaOverrides metadata link
    socialProfiles.forEach((profile) => {
      if (matchedInviteEmailByProfileId.has(profile.id)) return;
      const knownEmail = uidToKnownEmail.get(profile.id);
      if (knownEmail) {
        claimProfileInviteMatch(profile.id, knownEmail);
      }
    });

    const sanitizePrefix = (email: string) => {
      const prefix = email.split('@')[0] || '';
      return prefix
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_+|_+$/g, '');
    };

    // Pass 2: Exact username match with email prefix
    socialProfiles.forEach((profile) => {
      if (matchedInviteEmailByProfileId.has(profile.id)) return;
      const candidates = dedupedInvites.filter(
        (inv) => !claimedInviteEmails.has(inv.email) && sanitizePrefix(inv.email) === profile.username
      );
      if (candidates.length === 1) {
        claimProfileInviteMatch(profile.id, candidates[0].email);
      }
    });

    // Pass 3: Collision-suffixed username match (prefix_1234)
    socialProfiles.forEach((profile) => {
      if (matchedInviteEmailByProfileId.has(profile.id)) return;
      const candidates = dedupedInvites.filter((inv) => {
        if (claimedInviteEmails.has(inv.email)) return false;
        const prefix = sanitizePrefix(inv.email).slice(0, 18);
        return Boolean(prefix && new RegExp(`^${prefix}_\\d{3,4}$`).test(profile.username));
      });
      if (candidates.length === 1) {
        claimProfileInviteMatch(profile.id, candidates[0].email);
      }
    });

    // Pass 4: Unique case-insensitive fullName === displayName match
    socialProfiles.forEach((profile) => {
      if (matchedInviteEmailByProfileId.has(profile.id)) return;
      const cleanDisplay = profile.displayName.toLowerCase().trim();
      if (!cleanDisplay) return;
      const candidates = dedupedInvites.filter(
        (inv) =>
          !claimedInviteEmails.has(inv.email) &&
          inv.fullName &&
          inv.fullName.toLowerCase().trim() === cleanDisplay
      );
      if (candidates.length === 1) {
        claimProfileInviteMatch(profile.id, candidates[0].email);
      }
    });

    // Pass 5: Active-profile & last_login_at coverage match for customized usernames (e.g. @avd)
    const unmatchedProfiles = socialProfiles
      .filter((p) => !matchedInviteEmailByProfileId.has(p.id))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const unmatchedInvites = dedupedInvites
      .filter((inv) => !claimedInviteEmails.has(inv.email))
      .sort((a, b) =>
        (a.lastLoginAt || a.createdAt || '').localeCompare(b.lastLoginAt || b.createdAt || '')
      );
    const unmatchedLoggedInInvites = unmatchedInvites.filter((inv) => Boolean(inv.lastLoginAt));

    if (unmatchedProfiles.length === 1 && unmatchedInvites.length === 1) {
      claimProfileInviteMatch(unmatchedProfiles[0].id, unmatchedInvites[0].email);
    } else if (
      unmatchedLoggedInInvites.length > 0 &&
      unmatchedProfiles.length === unmatchedLoggedInInvites.length
    ) {
      unmatchedProfiles.forEach((prof, idx) => {
        claimProfileInviteMatch(prof.id, unmatchedLoggedInInvites[idx].email);
      });
    } else if (
      socialProfiles.length >= dedupedInvites.length &&
      unmatchedInvites.length > 0 &&
      unmatchedProfiles.length >= unmatchedInvites.length
    ) {
      unmatchedInvites.forEach((inv, idx) => {
        claimProfileInviteMatch(unmatchedProfiles[idx].id, inv.email);
      });
    }

    // Strict 2-key deduplication Maps: userId (primary) + lowercase email (secondary)
    const memberByUserId = new Map<string, AdminQuotaMember>();
    const memberByEmail = new Map<string, AdminQuotaMember>();

    socialProfiles.forEach((profile) => {
      const matchedEmail = matchedInviteEmailByProfileId.get(profile.id)?.toLowerCase().trim();
      const matchedInvite = matchedEmail ? inviteByEmail.get(matchedEmail) : undefined;

      if (memberByUserId.has(profile.id) || (matchedEmail && memberByEmail.has(matchedEmail))) {
        return;
      }

      const member: AdminQuotaMember = {
        key: profile.id,
        userId: profile.id,
        email: matchedEmail,
        hasSocialProfile: true,
        displayName: profile.displayName,
        username: profile.username,
        avatarUrl: profile.avatarUrl,
        inviteStatus: matchedInvite?.status,
        role: matchedInvite?.role || (profile.id === user.id ? 'primary_admin' : undefined),
      };

      memberByUserId.set(profile.id, member);
      if (matchedEmail) {
        memberByEmail.set(matchedEmail, member);
      }
    });

    dedupedInvites.forEach((inv) => {
      const cleanEmail = inv.email.toLowerCase().trim();
      if (!cleanEmail) return;

      const invUid =
        inv.rawUserId ||
        (inv.rowId && memberByUserId.has(inv.rowId) ? inv.rowId : undefined) ||
        (cleanEmail === sessionEmailLower && isValidUuid(user.id) ? user.id : undefined);

      const existing =
        (invUid ? memberByUserId.get(invUid) : undefined) || memberByEmail.get(cleanEmail);

      if (existing) {
        if (!existing.email) existing.email = cleanEmail;
        if (!existing.inviteStatus) existing.inviteStatus = inv.status;
        if (!existing.role) existing.role = inv.role;
        if (existing.userId) memberByUserId.set(existing.userId, existing);
        memberByEmail.set(cleanEmail, existing);
        return;
      }

      // Hide logged-in admin email from appearing as "Belum aktif di Notomedia"
      if (sessionEmailLower && cleanEmail === sessionEmailLower) {
        return;
      }

      const member: AdminQuotaMember = {
        key: invUid || cleanEmail,
        userId: invUid,
        email: cleanEmail,
        hasSocialProfile: false,
        displayName: inv.fullName || cleanEmail,
        inviteStatus: inv.status,
        role: inv.role,
      };

      if (invUid) {
        memberByUserId.set(invUid, member);
      }
      memberByEmail.set(cleanEmail, member);
    });

    const uniqueMembers = Array.from(
      new Set<AdminQuotaMember>([...memberByUserId.values(), ...memberByEmail.values()])
    );

    return uniqueMembers.sort((a, b) => {
      const aSelf = a.userId === user.id || (sessionEmailLower ? a.email === sessionEmailLower : false);
      const bSelf = b.userId === user.id || (sessionEmailLower ? b.email === sessionEmailLower : false);
      if (aSelf && !bSelf) return -1;
      if (!aSelf && bSelf) return 1;
      if (a.hasSocialProfile !== b.hasSocialProfile) {
        return a.hasSocialProfile ? -1 : 1;
      }
      const aLabel = (a.username || a.email || a.displayName).toLowerCase();
      const bLabel = (b.username || b.email || b.displayName).toLowerCase();
      return aLabel.localeCompare(bLabel);
    });
  }, [isCloudReady, user]);

  // Helper: append an admin notice to app_settings (and local mirror)
  const appendAdminNotice = useCallback(
    async (notice: AdminNoticeRecord) => {
      if (!user || !checkIsAdmin(user.email)) return;

      let existingNotices: AdminNoticeRecord[] = loadLocal<AdminNoticeRecord[]>(
        LOCAL_ADMIN_NOTICES_KEY,
        []
      );

      if (isCloudReady && supabase) {
        try {
          const { data } = await supabase
            .from('app_settings')
            .select('value')
            .eq('key', APP_SETTINGS_ADMIN_NOTICES_KEY)
            .maybeSingle();
          const cloudItems = (data?.value as { items?: AdminNoticeRecord[] } | null)?.items;
          if (Array.isArray(cloudItems)) {
            existingNotices = cloudItems;
          }
        } catch {
          // fallback to current state
        }
      }

      const nextNotices = [
        notice,
        ...existingNotices.filter((item) => item && item.id !== notice.id),
      ].slice(0, MAX_ADMIN_NOTICES);

      setAdminNotices(nextNotices);
      saveLocal(LOCAL_ADMIN_NOTICES_KEY, nextNotices);

      if (isCloudReady && supabase) {
        const { error: upErr } = await supabase.from('app_settings').upsert(
          {
            key: APP_SETTINGS_ADMIN_NOTICES_KEY,
            value: { items: nextNotices },
            updated_at: new Date().toISOString(),
            updated_by: user.email,
          },
          { onConflict: 'key' }
        );
        if (upErr) throw upErr;
      }
    },
    [isCloudReady, user]
  );

  // Admin: update daily upload quota (10-25) keyed by userId and/or lowercase email & notify Inbox
  const updateMemberQuotaLimit = useCallback(
    async (
      targetMember: AdminQuotaMember,
      newLimitInput: number
    ): Promise<{ success: boolean; limit?: number; error?: string }> => {
      if (!user || !checkIsAdmin(user.email)) {
        return { success: false, error: 'Akses ditolak: hanya Primary Admin.' };
      }

      const safeLimit = clampUploadQuotaLimit(newLimitInput);
      const nowIso = new Date().toISOString();
      const targetUserId = targetMember.userId?.trim() || undefined;
      const targetEmail = targetMember.email?.toLowerCase().trim() || undefined;

      if (!targetUserId && !targetEmail) {
        return { success: false, error: 'Identitas anggota tidak valid.' };
      }

      try {
        let currentMap: Record<string, QuotaOverrideRecord> = { ...quotaOverridesRef.current };

        if (isCloudReady && supabase) {
          const { data } = await supabase
            .from('app_settings')
            .select('value')
            .eq('key', APP_SETTINGS_QUOTA_OVERRIDES_KEY)
            .maybeSingle();
          if (data?.value && typeof data.value === 'object') {
            const raw = data.value as Record<string, QuotaOverrideRecord>;
            currentMap = {};
            Object.entries(raw).forEach(([k, v]) => {
              const normKey = k.includes('@') ? k.toLowerCase().trim() : k.trim();
              if (normKey && v) currentMap[normKey] = v;
            });
          }
        }

        const record: QuotaOverrideRecord = {
          limit: safeLimit,
          cycleStartedAt: nowIso,
          updatedAt: nowIso,
          updatedBy: user.email,
          userId: targetUserId,
          email: targetEmail,
        };

        if (targetUserId) {
          currentMap[targetUserId] = record;
        }
        if (targetEmail) {
          currentMap[targetEmail] = record;
        }
        if (targetUserId && targetEmail) {
          rememberUidEmailMapping(targetUserId, targetEmail);
        }

        if (isCloudReady && supabase) {
          const { error: upErr } = await supabase.from('app_settings').upsert(
            {
              key: APP_SETTINGS_QUOTA_OVERRIDES_KEY,
              value: currentMap,
              updated_at: nowIso,
              updated_by: user.email,
            },
            { onConflict: 'key' }
          );
          if (upErr) throw upErr;
        }

        quotaOverridesRef.current = currentMap;
        setQuotaOverrides(currentMap);
        saveLocal(LOCAL_QUOTA_OVERRIDES_KEY, currentMap);

        await appendAdminNotice({
          id: `quota-${targetUserId || targetEmail}-${Date.now()}`,
          targetUserId: targetUserId || '',
          targetEmail,
          kind: 'admin_quota_updated',
          createdAt: nowIso,
          quotaLimit: safeLimit,
          actorName: 'Primary Admin',
        });

        if (
          (targetUserId && targetUserId === user.id) ||
          (targetEmail && targetEmail === user.email.toLowerCase().trim())
        ) {
          void refreshQuota();
        }

        return { success: true, limit: safeLimit };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Gagal memperbarui kuota anggota.' };
      }
    },
    [appendAdminNotice, isCloudReady, refreshQuota, user]
  );

  // Admin: warn post owner (Inbox notice only, post stays live)
  const warnPostOwner = useCallback(
    async (
      post: SocialPost,
      category: string,
      reason: string
    ): Promise<{ success: boolean; error?: string }> => {
      if (!user || !checkIsAdmin(user.email)) {
        return { success: false, error: 'Akses ditolak: hanya Primary Admin.' };
      }
      if (post.userId === user.id) {
        return { success: false, error: 'Tidak dapat memoderasi postingan milik sendiri.' };
      }

      const cleanCategory = category.trim();
      const cleanReason = reason.trim();
      if (!cleanCategory && !cleanReason) {
        return { success: false, error: 'Pilih kategori atau isi alasan peringatan.' };
      }

      const cleanPlain = stripNotomediaHtmlToPlainText(post.content);
      const snippet =
        cleanPlain.slice(0, 80) ||
        post.poll?.question.slice(0, 80) ||
        (post.postType === 'photo' ? 'Postingan foto' : 'Kartu catatan');

      try {
        await appendAdminNotice({
          id: `warn-${post.id}-${Date.now()}`,
          targetUserId: post.userId,
          kind: 'moderation_warning',
          createdAt: new Date().toISOString(),
          category: cleanCategory || undefined,
          reason: cleanReason || undefined,
          postId: post.id,
          postType: post.postType,
          targetSnippet: snippet,
          actorName: 'Primary Admin',
        });

        return { success: true };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Gagal mengirim peringatan moderasi.' };
      }
    },
    [appendAdminNotice, user]
  );

  // Admin: delete/hide another user's post globally with reason & deliver Inbox notice
  const moderateDeletePost = useCallback(
    async (
      post: SocialPost,
      category: string,
      reason: string
    ): Promise<{ success: boolean; error?: string }> => {
      if (!user || !checkIsAdmin(user.email)) {
        return { success: false, error: 'Akses ditolak: hanya Primary Admin.' };
      }
      if (post.userId === user.id) {
        return { success: false, error: 'Gunakan tombol hapus biasa untuk postingan milik sendiri.' };
      }

      const cleanCategory = category.trim();
      const cleanReason = reason.trim();
      if (!cleanCategory && !cleanReason) {
        return { success: false, error: 'Pilih kategori atau isi alasan penghapusan.' };
      }

      const nowIso = new Date().toISOString();
      const cleanPlain = stripNotomediaHtmlToPlainText(post.content);
      const snippet =
        cleanPlain.slice(0, 80) ||
        post.poll?.question.slice(0, 80) ||
        (post.postType === 'photo' ? 'Postingan foto' : 'Kartu catatan');

      try {
        let currentModerated: Record<string, ModeratedPostRecord> = {
          ...moderatedPostsRef.current,
        };

        if (isCloudReady && supabase) {
          const { data } = await supabase
            .from('app_settings')
            .select('value')
            .eq('key', APP_SETTINGS_MODERATED_POSTS_KEY)
            .maybeSingle();
          if (data?.value && typeof data.value === 'object') {
            currentModerated = { ...(data.value as Record<string, ModeratedPostRecord>) };
          }
        }

        currentModerated[post.id] = {
          postId: post.id,
          ownerUserId: post.userId,
          category: cleanCategory || undefined,
          reason: cleanReason || cleanCategory,
          moderatedAt: nowIso,
          moderatedBy: user.email,
        };

        if (isCloudReady && supabase) {
          const { error: upErr } = await supabase.from('app_settings').upsert(
            {
              key: APP_SETTINGS_MODERATED_POSTS_KEY,
              value: currentModerated,
              updated_at: nowIso,
              updated_by: user.email,
            },
            { onConflict: 'key' }
          );
          if (upErr) throw upErr;

          // Best-effort DB delete if RLS allows; otherwise moderated_posts sync hides it globally
          await supabase.from('social_posts').delete().eq('id', post.id);
        }

        moderatedPostsRef.current = currentModerated;
        setModeratedPostsMap(currentModerated);
        saveLocal(LOCAL_MODERATED_POSTS_KEY, currentModerated);

        setPosts((prev) => {
          const next = prev.filter((p) => p.id !== post.id);
          if (!isCloudReady) saveLocal(LOCAL_SOCIAL_POSTS_KEY, next);
          return next;
        });

        await appendAdminNotice({
          id: `moddel-${post.id}-${Date.now()}`,
          targetUserId: post.userId,
          kind: 'moderation_deleted',
          createdAt: nowIso,
          category: cleanCategory || undefined,
          reason: cleanReason || undefined,
          postId: post.id,
          postType: post.postType,
          targetSnippet: snippet,
          actorName: 'Primary Admin',
        });

        void fetchAchievementMetrics(post.userId);
        return { success: true };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Gagal menghapus postingan melalui moderasi.' };
      }
    },
    [appendAdminNotice, fetchAchievementMetrics, isCloudReady, user]
  );

  // Unified chronological Inbox list (social interactions + admin/moderation notices + personal logs)
  const inboxItems: NotomediaInboxItem[] = useMemo(() => {
    const readSet = new Set(readInboxIds);
    const myEmail = user?.email ? user.email.toLowerCase().trim() : '';
    const myAdminNoticeItems: Omit<NotomediaInboxItem, 'isRead'>[] = user
      ? adminNotices
          .filter(
            (n) =>
              (n.targetUserId && n.targetUserId === user.id) ||
              (myEmail && n.targetEmail && n.targetEmail.toLowerCase().trim() === myEmail)
          )
          .map((n) => {
            if (n.kind === 'admin_quota_updated') {
              return {
                id: n.id,
                kind: 'admin_quota_updated',
                category: 'activity',
                createdAt: n.createdAt,
                previewText: `Batas unggahan harian Anda kini ${n.quotaLimit ?? DAILY_UPLOAD_QUOTA} postingan per 24 jam (siklus baru dimulai).`,
                badgeLabel: 'Info Kuota Admin',
              };
            }
            const reasonJoined = [n.category, n.reason].filter(Boolean).join(' — ');
            return {
              id: n.id,
              kind: n.kind,
              category: 'activity',
              createdAt: n.createdAt,
              postId: n.kind === 'moderation_warning' ? n.postId : undefined,
              postType: n.postType,
              previewText:
                reasonJoined ||
                (n.kind === 'moderation_deleted'
                  ? 'Postingan dihapus oleh Primary Admin karena melanggar ketentuan komunitas.'
                  : 'Peringatan moderasi dari Primary Admin.'),
              targetSnippet: n.targetSnippet,
              badgeLabel: n.category,
            };
          })
      : [];

    return [...socialActivityItems, ...myAdminNoticeItems, ...actionLogs]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 120)
      .map((item) => ({
        ...item,
        isRead: readSet.has(item.id),
      }));
  }, [actionLogs, adminNotices, readInboxIds, socialActivityItems, user]);

  const unreadInboxCount = useMemo(
    () => inboxItems.filter((item) => !item.isRead).length,
    [inboxItems]
  );

  const markInboxItemRead = useCallback(
    (itemId: string) => {
      if (!readInboxKey) return;
      setReadInboxIds((prev) => {
        if (prev.includes(itemId)) return prev;
        const next = [...prev, itemId].slice(-400);
        saveLocal(readInboxKey, next);
        return next;
      });
    },
    [readInboxKey]
  );

  const markAllInboxRead = useCallback(() => {
    if (!readInboxKey) return;
    setReadInboxIds((prev) => {
      const merged = Array.from(new Set([...prev, ...inboxItems.map((i) => i.id)])).slice(-400);
      saveLocal(readInboxKey, merged);
      return merged;
    });
  }, [inboxItems, readInboxKey]);

  return {
    myProfile,
    initializingProfile,
    posts: filteredPosts,
    allLoadedCount: posts.length,
    loadingPosts,
    loadingMore,
    hasMore,
    error,
    typeFilter,
    setTypeFilter,
    tagFilter,
    setTagFilter,
    searchQuery,
    setSearchQuery,
    loadMore: () => loadFeed(false),
    refreshFeed: () => {
      void syncGovernanceSettings();
      void loadInboxActivity();
      return loadFeed(true);
    },
    refreshingProfile,
    refreshMyProfile: async () => {
      if (!user) return;
      setRefreshingProfile(true);
      try {
        await syncGovernanceSettings();
        await Promise.all([
          ensureMyProfile(),
          loadFeed(true),
          loadInboxActivity(),
          refreshQuota(),
          fetchAchievementMetrics(user.id),
        ]);
      } finally {
        setRefreshingProfile(false);
      }
    },
    fetchMemberProfileAndPosts,
    ensurePostLoaded,
    createPost,
    deletePost,
    toggleLike,
    votePoll,
    addComment,
    deleteComment,
    updateProfile,
    updateEquippedBadges,
    achievementMetricsByUser,
    loadingAchievementsForUser,
    fetchAchievementMetrics,
    quotaUsed: quotaSnapshot.quotaUsed,
    quotaLimit: quotaSnapshot.quotaLimit,
    isQuotaReached: quotaSnapshot.isQuotaReached,
    nextQuotaResetAt: quotaSnapshot.nextQuotaResetAt,
    refreshQuota,
    quotaOverrides,
    fetchAllMembersForAdmin,
    updateMemberQuotaLimit,
    warnPostOwner,
    moderateDeletePost,
    isAuthorAdmin,
    inboxItems,
    unreadInboxCount,
    loadingInbox,
    refreshInbox: () => {
      void syncGovernanceSettings();
      return loadInboxActivity();
    },
    markInboxItemRead,
    markAllInboxRead,
  };
}
