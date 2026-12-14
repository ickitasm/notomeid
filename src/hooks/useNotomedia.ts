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
  SocialMusicTrack,
  NotomediaInboxItem,
  NotomediaNotification,
  NotomediaNotificationType,
  AchievementBadgeId,
  SocialAchievementMetrics,
  QuotaOverrideRecord,
  ModeratedPostRecord,
  AdminNoticeRecord,
  AdminQuotaMember,
  AdminQuarantinedComment,
  InvitedUser,
  NotomediaReportRecord,
  SocialModerationStatus,
} from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { AppUser, PRIMARY_ADMIN_EMAIL, SECOND_ADMIN_EMAIL, checkIsAdmin } from './useAuth';
import {
  compressFeedPhotoToWebP,
  compressAvatarToWebP,
  isSafeImageUrl,
} from '../lib/imageCompression';
import {
  encodeMediaUrlsMarker,
  encodeMusicTrackMarker,
  encodeYoutubeMarker,
  extractMentionUsernames,
  formatPollVoteContent,
  isPollVoteContent,
  normalizeMusicTrack,
  parseNotomediaContent,
  parsePollVoteIndex,
  stripNotomediaHtmlToPlainText,
} from '../lib/notomediaContent';
import {
  checkTextModeration,
  isValidYoutubeVideoId,
} from '../lib/notomediaModeration';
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
const LOCAL_SOCIAL_FOLLOWS_KEY = 'notomedia_follows_v1';
const LOCAL_NOTOMEDIA_NOTIFICATIONS_KEY = 'notomedia_notifications_v1';
const LOCAL_NOTOMEDIA_REPORTS_KEY = 'notomedia_reports_v1';
const LOCAL_BOT_NOTIFY_SUBSCRIBERS_KEY = 'notomedia_bot_notify_subscribers_v1';
const APP_SETTINGS_PRIMARY_ADMIN_KEY = 'notomedia_primary_admin_id';
const APP_SETTINGS_QUOTA_OVERRIDES_KEY = 'notomedia_quota_overrides';
const APP_SETTINGS_MODERATED_POSTS_KEY = 'notomedia_moderated_posts';
const APP_SETTINGS_ADMIN_NOTICES_KEY = 'notomedia_admin_notices';
const APP_SETTINGS_FOLLOWS_KEY = 'notomedia_follows';
const APP_SETTINGS_BOT_SUBSCRIBERS_KEY = 'notomedia_bot_notify_subscribers';
const MAX_ACTION_LOGS = 80;
const MAX_ADMIN_NOTICES = 200;

function normalizeBotSubscriberIds(rawValue: unknown, requireUuid = false): string[] {
  const rawList = Array.isArray(rawValue)
    ? rawValue
    : rawValue &&
      typeof rawValue === 'object' &&
      Array.isArray((rawValue as { subscribers?: unknown[] }).subscribers)
    ? (rawValue as { subscribers: unknown[] }).subscribers
    : [];

  return Array.from(
    new Set(
      rawList
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter((item) => (requireUuid ? isValidUuid(item) : item.length > 0))
    )
  );
}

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

interface FollowEdge {
  followerId: string;
  followingId: string;
  createdAt: string;
}

function extractStoragePathFromPublicUrl(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const marker = '/storage/v1/object/public/social-uploads/';
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const rawPath = url.slice(idx + marker.length).split('?')[0];
  try {
    return decodeURIComponent(rawPath);
  } catch {
    return rawPath || null;
  }
}

function normalizeModerationStatus(value: unknown): SocialModerationStatus {
  if (value === 'quarantined') return 'quarantined';
  if (value === 'pending') return 'pending';
  return 'approved';
}

function resolveRowMediaUrls(row: any, embeddedMediaUrls: string[]): string[] {
  const candidates: string[] = [];
  const rawMedia = row?.media_urls;
  if (Array.isArray(rawMedia)) {
    rawMedia.forEach((item) => {
      if (typeof item === 'string') candidates.push(item.trim());
    });
  } else if (typeof rawMedia === 'string' && rawMedia.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(rawMedia);
      if (Array.isArray(parsed)) {
        parsed.forEach((item) => {
          if (typeof item === 'string') candidates.push(item.trim());
        });
      }
    } catch {
      // ignore invalid json string
    }
  }

  embeddedMediaUrls.forEach((u) => {
    if (typeof u === 'string') candidates.push(u.trim());
  });

  if (typeof row?.image_url === 'string' && row.image_url.trim()) {
    candidates.push(row.image_url.trim());
  }

  const deduped: string[] = [];
  const seen = new Set<string>();
  candidates.forEach((url) => {
    if (!url || seen.has(url) || !isSafeImageUrl(url)) return;
    seen.add(url);
    deduped.push(url);
  });

  return deduped.slice(0, 3);
}

function isMissingSchemaError(err: any, targetName?: string): boolean {
  if (!err) return false;
  const code = String(err.code || '');
  const msg = String(err.message || '').toLowerCase();
  if (code === '42P01' || code === '42703' || code === 'PGRST204' || code === 'PGRST205') {
    return targetName ? msg.includes(targetName.toLowerCase()) || true : true;
  }
  if (targetName && msg.includes(targetName.toLowerCase())) {
    return (
      msg.includes('does not exist') ||
      msg.includes('could not find') ||
      msg.includes('schema cache')
    );
  }
  return false;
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

function extractNotoplayAchievementMetrics(walletRow: any) {
  if (!walletRow || typeof walletRow !== 'object') {
    return {
      notoplayTotalPlayed: 0,
      wordieWins: 0,
      gachaSpins: 0,
      memoryWins: 0,
      mathHighScore: 0,
      gachaUnlockedCount: 0,
      arenaTotalWins: 0,
    };
  }
  const stats =
    walletRow.game_stats && typeof walletRow.game_stats === 'object'
      ? walletRow.game_stats
      : {};
  const wordiePlayed = Math.max(0, Math.round(Number(stats.wordie_played ?? 0)) || 0);
  const memoryPlayed = Math.max(0, Math.round(Number(stats.memory_played ?? 0)) || 0);
  const mathPlayed = Math.max(0, Math.round(Number(stats.math_played ?? 0)) || 0);
  const crosswordPlayed = Math.max(0, Math.round(Number(stats.crossword_played ?? 0)) || 0);
  const wordieWins = Math.max(0, Math.round(Number(stats.wordie_won ?? 0)) || 0);
  const memoryWins = Math.max(0, Math.round(Number(stats.memory_won ?? 0)) || 0);
  const crosswordWins = Math.max(0, Math.round(Number(stats.crossword_won ?? 0)) || 0);
  const mathHighScore = Math.max(0, Math.round(Number(stats.math_high_score ?? 0)) || 0);
  const gachaSpins = Math.max(0, Math.round(Number(stats.gacha_spins ?? 0)) || 0);
  const gachaUnlockedCount = Array.isArray(walletRow.unlocked_items)
    ? walletRow.unlocked_items.filter((item: unknown) => typeof item === 'string' && item.trim())
        .length
    : 0;

  return {
    notoplayTotalPlayed: wordiePlayed + memoryPlayed + mathPlayed + crosswordPlayed,
    wordieWins,
    gachaSpins,
    memoryWins,
    mathHighScore,
    gachaUnlockedCount,
    arenaTotalWins: wordieWins + memoryWins + crosswordWins,
  };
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
  const [tagFilter, setTagFilterState] = useState<SocialNoteTag | null>(null);
  const [youtubeFilter, setYoutubeFilterState] = useState<boolean>(false);
  const [botFilter, setBotFilterState] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState('');

  const setTagFilter: React.Dispatch<React.SetStateAction<SocialNoteTag | null>> = useCallback(
    (updater) => {
      setTagFilterState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        if (next) {
          setYoutubeFilterState(false);
          setBotFilterState(false);
        }
        return next;
      });
    },
    []
  );

  const setYoutubeFilter: React.Dispatch<React.SetStateAction<boolean>> = useCallback(
    (updater) => {
      setYoutubeFilterState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        if (next) {
          setTagFilterState(null);
          setBotFilterState(false);
        }
        return next;
      });
    },
    []
  );

  const setBotFilter: React.Dispatch<React.SetStateAction<boolean>> = useCallback((updater) => {
    setBotFilterState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (next) {
        setTagFilterState(null);
        setYoutubeFilterState(false);
      }
      return next;
    });
  }, []);

  const [primaryAdminUserIds, setPrimaryAdminUserIds] = useState<string[]>(() => {
    const stored = loadLocal<string[] | string | null>(LOCAL_PRIMARY_ADMIN_UID_KEY, null);
    const list = Array.isArray(stored)
      ? stored.filter((id): id is string => typeof id === 'string' && Boolean(id))
      : typeof stored === 'string' && stored
      ? [stored]
      : [];
    if (user && checkIsAdmin(user.email) && !list.includes(user.id)) {
      return [...list, user.id];
    }
    return list;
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

  const [allProfiles, setAllProfiles] = useState<SocialProfile[]>([]);
  const [followEdges, setFollowEdges] = useState<FollowEdge[]>(() =>
    loadLocal<FollowEdge[]>(LOCAL_SOCIAL_FOLLOWS_KEY, [])
  );
  const [notifications, setNotifications] = useState<NotomediaNotification[]>([]);
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const [botNotifySubscribers, setBotNotifySubscribers] = useState<string[]>(() =>
    normalizeBotSubscriberIds(loadLocal<unknown>(LOCAL_BOT_NOTIFY_SUBSCRIBERS_KEY, []))
  );

  const offsetRef = useRef(0);
  const myProfileRef = useRef<SocialProfile | null>(null);
  myProfileRef.current = myProfile;
  const postsRef = useRef<SocialPost[]>([]);
  postsRef.current = posts;
  const achievementMetricsRef = useRef<Record<string, SocialAchievementMetrics>>({});
  achievementMetricsRef.current = achievementMetricsByUser;
  const quotaOverridesRef = useRef<Record<string, QuotaOverrideRecord>>(quotaOverrides);
  quotaOverridesRef.current = quotaOverrides;
  const moderatedPostsRef = useRef<Record<string, ModeratedPostRecord>>(moderatedPostsMap);
  moderatedPostsRef.current = moderatedPostsMap;
  const botNotifySubscribersRef = useRef<string[]>(botNotifySubscribers);
  botNotifySubscribersRef.current = botNotifySubscribers;
  const cleanedOwnedModeratedIdsRef = useRef<Set<string>>(new Set());

  const isCloudReady = Boolean(isSupabaseConfigured && supabase && user && user.provider !== 'guest');

  const profilesById = useMemo(() => {
    const map: Record<string, SocialProfile> = {};
    allProfiles.forEach((p) => {
      map[p.id] = p;
    });
    if (myProfile) {
      map[myProfile.id] = myProfile;
    }
    return map;
  }, [allProfiles, myProfile]);

  const profilesByUsername = useMemo(() => {
    const map: Record<string, SocialProfile> = {};
    Object.values(profilesById).forEach((p) => {
      const uname = (p.username || '').toLowerCase().trim();
      if (uname) {
        map[uname] = p;
      }
    });
    return map;
  }, [profilesById]);

  const allProfilesRef = useRef<SocialProfile[]>(allProfiles);
  allProfilesRef.current = allProfiles;
  const profilesByIdRef = useRef<Record<string, SocialProfile>>(profilesById);
  profilesByIdRef.current = profilesById;
  const profilesByUsernameRef = useRef<Record<string, SocialProfile>>(profilesByUsername);
  profilesByUsernameRef.current = profilesByUsername;

  const mergeKnownProfiles = useCallback((incoming: SocialProfile[]) => {
    if (!incoming || incoming.length === 0) return;
    setAllProfiles((prev) => {
      const nextMap = new Map<string, SocialProfile>();
      prev.forEach((p) => nextMap.set(p.id, p));
      let changed = false;
      incoming.forEach((p) => {
        if (!p || !p.id) return;
        const existing = nextMap.get(p.id);
        const sameBadges =
          (existing?.equippedBadges || []).join(',') === (p.equippedBadges || []).join(',');
        if (
          !existing ||
          existing.username !== p.username ||
          existing.displayName !== p.displayName ||
          existing.avatarUrl !== p.avatarUrl ||
          existing.bio !== p.bio ||
          !sameBadges ||
          existing.updatedAt !== p.updatedAt
        ) {
          nextMap.set(p.id, p);
          changed = true;
        }
      });
      return changed ? Array.from(nextMap.values()) : prev;
    });
  }, []);

  // Re-sync local action logs, read IDs, and quota entries when user switches
  useEffect(() => {
    setMyProfile((prev) => (prev && user && prev.id === user.id ? prev : null));
    setActionLogs(actionLogsKey ? loadLocal(actionLogsKey, []) : []);
    setReadInboxIds(readInboxKey ? loadLocal(readInboxKey, []) : []);
    setQuotaEntries(
      quotaLogKey ? pruneQuotaEntries(loadLocal<QuotaLogEntry[]>(quotaLogKey, []), Date.now()) : []
    );
    setAchievementMetricsByUser({});
    setNotifications([]);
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
          .select('*')
          .in('post_id', postIds)
          .order('created_at', { ascending: true }),
      ]);

      const likesRows = likesRes.data || [];
      const commentsRows = commentsRes.data || [];
      commentsRows.forEach((c: any) => {
        if (isPollVoteContent(String(c.content ?? ''))) return;
        const cUid = String(c.user_id);
        const cStatus = normalizeModerationStatus(c.moderation_status);
        if (cStatus === 'quarantined' && cUid !== currentUserId) return;
        authorIds.add(cUid);
      });

      const { data: profilesData } = await supabase
        .from('social_profiles')
        .select('*')
        .in('id', Array.from(authorIds));

      const profileMap = new Map<string, SocialProfile>();
      const hydratedProfileList: SocialProfile[] = [];
      (profilesData || []).forEach((p: any) => {
        const mapped = mapProfileRow(p);
        profileMap.set(mapped.id, mapped);
        hydratedProfileList.push(mapped);
      });
      if (hydratedProfileList.length > 0) {
        mergeKnownProfiles(hydratedProfileList);
      }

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

        const commentStatus = normalizeModerationStatus(c.moderation_status);
        if (commentStatus === 'quarantined' && uid !== currentUserId) {
          return;
        }
        const commentReason =
          typeof c.moderation_reason === 'string' && c.moderation_reason.trim()
            ? c.moderation_reason.trim()
            : null;

        const list = commentsMap.get(pid) || [];
        list.push({
          id: String(c.id),
          postId: pid,
          userId: uid,
          content: rawText,
          moderationStatus: commentStatus,
          moderationReason: commentReason,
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
        const mediaUrls =
          postType === 'photo' ? resolveRowMediaUrls(row, parsedContent.embeddedMediaUrls) : [];
        const mediaPaths = mediaUrls
          .map((u) => extractStoragePathFromPublicUrl(u))
          .filter((p): p is string => Boolean(p));
        if (row.image_path && !mediaPaths.includes(String(row.image_path))) {
          mediaPaths.unshift(String(row.image_path));
        }

        const poll = parsedContent.poll;
        const tallies = poll
          ? computePollTallies(
              poll.options.length,
              pollVotesRawMap.get(pid) || [],
              currentUserId
            )
          : { pollVotes: undefined, totalPollVotes: undefined, myPollVote: undefined };

        const resolvedMusicTrack =
          normalizeMusicTrack(row.music_track) || parsedContent.embeddedMusicTrack || null;
        const resolvedYoutubeVideoId =
          (isValidYoutubeVideoId(row.youtube_video_id) ? String(row.youtube_video_id).trim() : null) ||
          parsedContent.embeddedYoutubeVideoId ||
          null;
        const moderationStatus: SocialModerationStatus = normalizeModerationStatus(
          row.moderation_status
        );
        const moderationReason =
          typeof row.moderation_reason === 'string' && row.moderation_reason.trim()
            ? row.moderation_reason.trim()
            : null;
        const reportCount =
          typeof row.report_count === 'number' && Number.isFinite(row.report_count)
            ? Math.max(0, row.report_count)
            : 0;

        return {
          id: pid,
          userId: uid,
          postType,
          content: rawContent,
          imageUrl: mediaUrls[0] ?? (row.image_url ?? undefined),
          imagePath: row.image_path ?? mediaPaths[0] ?? undefined,
          mediaUrls: mediaUrls.length > 0 ? mediaUrls : undefined,
          mediaPaths: mediaPaths.length > 0 ? mediaPaths : undefined,
          youtubeVideoId: resolvedYoutubeVideoId,
          musicTrack: resolvedMusicTrack,
          noteTag: row.note_tag ?? undefined,
          moderationStatus,
          moderationReason,
          reportCount,
          createdAt: row.created_at || new Date().toISOString(),
          updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
          author: profileMap.get(uid) || fallbackProfile(uid),
          likesCount: likesCountMap.get(pid) || 0,
          likedByMe: likedByMeSet.has(pid),
          comments: commentsMap.get(pid) || [],
          commentsDisabled: parsedContent.commentsDisabled,
          likesDisabled: parsedContent.likesDisabled,
          poll,
          pollVotes: tallies.pollVotes,
          totalPollVotes: tallies.totalPollVotes,
          myPollVote: tallies.myPollVote,
        };
      });
    },
    [computePollTallies, mergeKnownProfiles]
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
        mergeKnownProfiles([normalized]);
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
      mergeKnownProfiles([created]);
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
        mergeKnownProfiles([mapped]);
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
      mergeKnownProfiles([mapped]);
      return mapped;
    } catch (err: any) {
      console.error('Failed to ensure social profile:', err);
      setError(err?.message || 'Gagal menyiapkan profil Notomedia.');
      return null;
    } finally {
      setInitializingProfile(false);
    }
  }, [isCloudReady, mergeKnownProfiles, user]);

  // Load initial feed (or reset pagination)
  const loadFeed = useCallback(
    async (reset = true) => {
      if (!user) return;

      if (!isCloudReady || !supabase) {
        const localPosts = loadLocal<SocialPost[]>(LOCAL_SOCIAL_POSTS_KEY, []).filter(
          (p) =>
            !moderatedPostsRef.current[p.id] &&
            (p.userId === user.id ||
              (p.moderationStatus !== 'quarantined' && p.moderationStatus !== 'pending'))
        );
        const localVotes = loadLocal<Record<string, Record<string, number>>>(LOCAL_POLL_VOTES_KEY, {});
        const hydratedLocal = localPosts.map((post) => {
          const visibleComments = (post.comments || []).filter(
            (c) => c.moderationStatus !== 'quarantined' || c.userId === user.id
          );
          const parsed = parseNotomediaContent(post.content, post.postType);
          const commentsDisabled = parsed.commentsDisabled || Boolean(post.commentsDisabled);
          const likesDisabled = parsed.likesDisabled || Boolean(post.likesDisabled);
          if (!parsed.poll) {
            return {
              ...post,
              comments: visibleComments,
              commentsDisabled,
              likesDisabled,
            };
          }
          const postVoteMap = localVotes[post.id] || {};
          const voteEntries = Object.entries(postVoteMap).map(([uid, optionIndex]) => ({
            userId: uid,
            optionIndex,
          }));
          const tallies = computePollTallies(parsed.poll.options.length, voteEntries, user.id);
          return {
            ...post,
            comments: visibleComments,
            commentsDisabled,
            likesDisabled,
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

        let botUserIds: string[] | null = null;
        if (botFilter) {
          const { data: botProfiles } = await supabase
            .from('social_profiles')
            .select('id, username')
            .or('username.eq.notobot,username.ilike.%_bot');
          botUserIds = (botProfiles || [])
            .filter((p: any) => {
              const uname = String(p.username || '').trim().toLowerCase();
              return uname === 'notobot' || uname.endsWith('_bot');
            })
            .map((p: any) => String(p.id));

          if (botUserIds.length === 0) {
            if (reset) {
              setPosts([]);
              offsetRef.current = 0;
            }
            setHasMore(false);
            return;
          }
        }

        const buildFeedQuery = (filterModeration: boolean, filterYoutubeCol: boolean) => {
          let q = supabase!
            .from('social_posts')
            .select('*')
            .order('created_at', { ascending: false })
            .range(start, end);

          if (filterModeration) {
            q = q.or(`moderation_status.eq.approved,moderation_status.is.null,user_id.eq.${user.id}`);
          }
          if (typeFilter !== 'all') {
            q = q.eq('post_type', typeFilter);
          }
          if (tagFilter) {
            q = q.eq('note_tag', tagFilter);
          }
          if (youtubeFilter && filterYoutubeCol) {
            q = q.not('youtube_video_id', 'is', null);
          }
          if (botUserIds && botUserIds.length > 0) {
            q = q.in('user_id', botUserIds);
          }
          return q;
        };

        let useModFilter = true;
        let useYtColFilter = youtubeFilter;
        let { data, error: queryErr } = await buildFeedQuery(useModFilter, useYtColFilter);
        if (
          queryErr &&
          ((useModFilter && isMissingSchemaError(queryErr, 'moderation_status')) ||
            (useYtColFilter && isMissingSchemaError(queryErr, 'youtube_video_id')))
        ) {
          if (isMissingSchemaError(queryErr, 'moderation_status')) {
            useModFilter = false;
          }
          if (isMissingSchemaError(queryErr, 'youtube_video_id')) {
            useYtColFilter = false;
          }
          const fallbackRes = await buildFeedQuery(useModFilter, useYtColFilter);
          data = fallbackRes.data;
          queryErr = fallbackRes.error;
          if (
            queryErr &&
            ((useModFilter && isMissingSchemaError(queryErr, 'moderation_status')) ||
              (useYtColFilter && isMissingSchemaError(queryErr, 'youtube_video_id')))
          ) {
            const secondFallback = await buildFeedQuery(false, false);
            data = secondFallback.data;
            queryErr = secondFallback.error;
          }
        }
        if (queryErr) throw queryErr;

        const rows = data || [];
        const visibleRows = rows.filter(
          (r: any) =>
            !moderatedPostsRef.current[String(r.id)] &&
            (String(r.user_id) === user.id ||
              (r.moderation_status !== 'quarantined' && r.moderation_status !== 'pending'))
        );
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
    [botFilter, hydratePosts, isCloudReady, tagFilter, typeFilter, user, youtubeFilter]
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

  // Publish or fetch Primary Admin user IDs via existing app_settings table (zero SQL migration)
  const syncPrimaryAdminIdentity = useCallback(async () => {
    if (!user) return;
    if (checkIsAdmin(user.email)) {
      const mergeIds = (existingIds: string[]): string[] =>
        Array.from(new Set([...existingIds, user.id].filter(Boolean)));

      setPrimaryAdminUserIds((prev) => {
        const next = mergeIds(prev);
        saveLocal(LOCAL_PRIMARY_ADMIN_UID_KEY, next);
        return next;
      });

      if (isCloudReady && supabase) {
        try {
          const { data: existingRow } = await supabase
            .from('app_settings')
            .select('value')
            .eq('key', APP_SETTINGS_PRIMARY_ADMIN_KEY)
            .maybeSingle();

          const val = existingRow?.value as { userId?: string; userIds?: string[] } | null;
          const prevCloudIds = [
            ...(Array.isArray(val?.userIds) ? val.userIds : []),
            ...(val?.userId ? [val.userId] : []),
          ].filter((id): id is string => typeof id === 'string' && Boolean(id));
          const mergedIds = mergeIds(prevCloudIds);

          setPrimaryAdminUserIds(mergedIds);
          saveLocal(LOCAL_PRIMARY_ADMIN_UID_KEY, mergedIds);

          await supabase.from('app_settings').upsert(
            {
              key: APP_SETTINGS_PRIMARY_ADMIN_KEY,
              value: { userId: user.id, userIds: mergedIds },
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

        const val = data?.value as { userId?: string; userIds?: string[] } | null;
        const resolvedUids = Array.from(
          new Set(
            [
              ...(Array.isArray(val?.userIds) ? val.userIds : []),
              ...(val?.userId ? [val.userId] : []),
            ].filter((id): id is string => typeof id === 'string' && Boolean(id))
          )
        );
        if (resolvedUids.length > 0) {
          setPrimaryAdminUserIds(resolvedUids);
          saveLocal(LOCAL_PRIMARY_ADMIN_UID_KEY, resolvedUids);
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
      return;
    }

    if (key === APP_SETTINGS_BOT_SUBSCRIBERS_KEY) {
      const normalized = normalizeBotSubscriberIds(rawValue);
      botNotifySubscribersRef.current = normalized;
      setBotNotifySubscribers(normalized);
      saveLocal(LOCAL_BOT_NOTIFY_SUBSCRIBERS_KEY, normalized);
    }
  }, []);

  const syncGovernanceSettings = useCallback(async () => {
    if (!isCloudReady || !supabase) {
      const localOverrides = loadLocal<Record<string, QuotaOverrideRecord>>(LOCAL_QUOTA_OVERRIDES_KEY, {});
      const localModerated = loadLocal<Record<string, ModeratedPostRecord>>(LOCAL_MODERATED_POSTS_KEY, {});
      const localNotices = loadLocal<AdminNoticeRecord[]>(LOCAL_ADMIN_NOTICES_KEY, []);
      const localBotSubs = normalizeBotSubscriberIds(
        loadLocal<unknown>(LOCAL_BOT_NOTIFY_SUBSCRIBERS_KEY, [])
      );
      quotaOverridesRef.current = localOverrides;
      moderatedPostsRef.current = localModerated;
      botNotifySubscribersRef.current = localBotSubs;
      setQuotaOverrides(localOverrides);
      setModeratedPostsMap(localModerated);
      setAdminNotices(localNotices);
      setBotNotifySubscribers(localBotSubs);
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
          APP_SETTINGS_BOT_SUBSCRIBERS_KEY,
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
            .select('*')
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
                  .select('*')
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
          if (c.moderation_status === 'quarantined') return;
          commentMap.set(String(c.id), c);
        });

        // Include replies directed at my comment ID or @username (even on others' posts)
        const extraPostIds = new Set<string>();
        (replyCommentsRes.data || []).forEach((c: any) => {
          if (isPollVoteContent(String(c.content ?? ''))) return;
          if (c.moderation_status === 'quarantined') return;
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
        const rowStatus = normalizeModerationStatus(data.moderation_status);
        const isOwnerRow = String(data.user_id) === user.id;
        if (
          (rowStatus === 'pending' && !isOwnerRow) ||
          (rowStatus === 'quarantined' && !isOwnerRow && !checkIsAdmin(user.email))
        ) {
          return false;
        }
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

  // Compute accurate real-time metrics for the Achievement system (Notomedia + Notoplay)
  const fetchAchievementMetrics = useCallback(
    async (targetUserId: string): Promise<SocialAchievementMetrics> => {
      if (!targetUserId) return getDefaultAchievementMetrics();
      setLoadingAchievementsForUser(targetUserId);

      const localWallets = loadLocal<Record<string, any>>('notoplay_wallets_v1', {});
      const localNotoplayMetrics = extractNotoplayAchievementMetrics(localWallets[targetUserId]);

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
            ...localNotoplayMetrics,
          };
          setAchievementMetricsByUser((prev) => ({ ...prev, [targetUserId]: metrics }));
          return metrics;
        }

        const client = supabase;

        const [ownPostRowsRes, walletRes] = await Promise.all([
          client
            .from('social_posts')
            .select('id')
            .eq('user_id', targetUserId)
            .limit(2000),
          client
            .from('notoplay_wallets')
            .select('unlocked_items, game_stats')
            .eq('user_id', targetUserId)
            .maybeSingle(),
        ]);

        const ownPostRows = ownPostRowsRes.data;
        const cloudNotoplayMetrics =
          !walletRes.error && walletRes.data
            ? extractNotoplayAchievementMetrics(walletRes.data)
            : localNotoplayMetrics;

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
          ...cloudNotoplayMetrics,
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

  // Load directory of Notomedia member profiles (used for @mention autocomplete & clickable profile links)
  const loadProfilesDirectory = useCallback(async () => {
    if (!user) return;
    if (!isCloudReady || !supabase) {
      const localProfiles = loadLocal<Record<string, SocialProfile>>(LOCAL_SOCIAL_PROFILES_KEY, {});
      const list = Object.values(localProfiles).map((p) => ({
        ...p,
        bio: parseProfileBioAndBadges(p.bio).cleanBio,
      }));
      mergeKnownProfiles(list);
      return;
    }

    try {
      const { data } = await supabase
        .from('social_profiles')
        .select('*')
        .order('updated_at', { ascending: false })
        .limit(300);

      if (data && data.length > 0) {
        mergeKnownProfiles(data.map(mapProfileRow));
      }
    } catch (err) {
      console.warn('Failed to load Notomedia profiles directory:', err);
    }
  }, [isCloudReady, mergeKnownProfiles, user]);

  // Load follow edges from public.social_follows (with app_settings + localStorage fallback)
  const loadFollows = useCallback(async () => {
    if (!user) return;
    if (!isCloudReady || !supabase) {
      setFollowEdges(loadLocal<FollowEdge[]>(LOCAL_SOCIAL_FOLLOWS_KEY, []));
      return;
    }

    try {
      const { data, error: followErr } = await supabase
        .from('social_follows')
        .select('follower_id, following_id, created_at')
        .limit(2000);

      if (followErr) {
        if (isMissingSchemaError(followErr, 'social_follows')) {
          const { data: settingsRow } = await supabase
            .from('app_settings')
            .select('value')
            .eq('key', APP_SETTINGS_FOLLOWS_KEY)
            .maybeSingle();
          const items = Array.isArray((settingsRow?.value as { edges?: FollowEdge[] } | null)?.edges)
            ? ((settingsRow?.value as { edges: FollowEdge[] }).edges)
            : [];
          setFollowEdges(items);
          saveLocal(LOCAL_SOCIAL_FOLLOWS_KEY, items);
          return;
        }
        throw followErr;
      }

      const mapped: FollowEdge[] = (data || []).map((row: any) => ({
        followerId: String(row.follower_id),
        followingId: String(row.following_id),
        createdAt: String(row.created_at || new Date().toISOString()),
      }));
      setFollowEdges(mapped);
      saveLocal(LOCAL_SOCIAL_FOLLOWS_KEY, mapped);
    } catch (err) {
      console.warn('Note loading social_follows:', err);
    }
  }, [isCloudReady, user]);

  // Load incoming Notomedia notifications from public.notomedia_notifications
  const loadNotifications = useCallback(async () => {
    if (!user) return;
    if (!isCloudReady || !supabase) {
      const localList = loadLocal<NotomediaNotification[]>(LOCAL_NOTOMEDIA_NOTIFICATIONS_KEY, [])
        .filter((n) => n.recipientId === user.id && n.actorId !== user.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setNotifications(localList);
      return;
    }

    setLoadingNotifications(true);
    try {
      const { data, error: notifErr } = await supabase
        .from('notomedia_notifications')
        .select('*')
        .eq('recipient_id', user.id)
        .order('created_at', { ascending: false })
        .limit(80);

      if (notifErr) {
        if (!isMissingSchemaError(notifErr, 'notomedia_notifications')) {
          console.warn('Failed to fetch notomedia_notifications:', notifErr.message);
        }
        return;
      }

      const rows = (data || []).filter(
        (r: any) => String(r.recipient_id) === user.id && String(r.actor_id) !== user.id
      );

      const missingActorIds = new Set<string>();
      rows.forEach((r: any) => {
        const aid = String(r.actor_id || '');
        if (aid && !profilesByIdRef.current[aid]) {
          missingActorIds.add(aid);
        }
      });

      const fetchedActors = new Map<string, SocialProfile>();
      if (missingActorIds.size > 0) {
        const { data: actorProfiles } = await supabase
          .from('social_profiles')
          .select('*')
          .in('id', Array.from(missingActorIds));
        if (actorProfiles && actorProfiles.length > 0) {
          const mappedActors = actorProfiles.map(mapProfileRow);
          mappedActors.forEach((prof) => fetchedActors.set(prof.id, prof));
          mergeKnownProfiles(mappedActors);
        }
      }

      const mapped: NotomediaNotification[] = rows.map((r: any) => {
        const actorId = String(r.actor_id);
        const actorProfile = profilesByIdRef.current[actorId] || fetchedActors.get(actorId);
        const notifType: NotomediaNotificationType =
          r.type === 'like' || r.type === 'comment' || r.type === 'mention' || r.type === 'follow'
            ? r.type
            : 'comment';
        return {
          id: String(r.id),
          recipientId: String(r.recipient_id),
          actorId,
          actorName: String(r.actor_name || actorProfile?.displayName || 'Anggota'),
          actorProfile,
          type: notifType,
          postId: r.post_id ? String(r.post_id) : null,
          contentPreview: String(r.content_preview ?? ''),
          isRead: Boolean(r.is_read),
          createdAt: String(r.created_at || new Date().toISOString()),
        };
      });

      setNotifications(mapped);
    } catch (err) {
      console.warn('Note loading notomedia_notifications:', err);
    } finally {
      setLoadingNotifications(false);
    }
  }, [isCloudReady, mergeKnownProfiles, user]);

  // Insert 1 notification row into public.notomedia_notifications (never notify self)
  const sendNotomediaNotification = useCallback(
    async (input: {
      recipientId: string;
      type: NotomediaNotificationType;
      postId?: string | null;
      contentPreview?: string;
    }) => {
      if (!user || !input.recipientId || input.recipientId === user.id) return;

      const actorProf = myProfileRef.current;
      const actorName =
        actorProf?.displayName?.trim() ||
        (actorProf?.username ? `@${actorProf.username}` : '') ||
        user.fullName?.trim() ||
        user.email?.split('@')[0] ||
        'Anggota';
      const cleanPreview = (input.contentPreview || '').replace(/\s+/g, ' ').trim().slice(0, 160);

      if (!isCloudReady || !supabase) {
        const existing = loadLocal<NotomediaNotification[]>(LOCAL_NOTOMEDIA_NOTIFICATIONS_KEY, []);
        const localItem: NotomediaNotification = {
          id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          recipientId: input.recipientId,
          actorId: user.id,
          actorName,
          actorProfile: actorProf || undefined,
          type: input.type,
          postId: input.postId ?? null,
          contentPreview: cleanPreview,
          isRead: false,
          createdAt: new Date().toISOString(),
        };
        saveLocal(LOCAL_NOTOMEDIA_NOTIFICATIONS_KEY, [localItem, ...existing].slice(0, 200));
        return;
      }

      try {
        const { error: insErr } = await supabase.from('notomedia_notifications').insert([
          {
            recipient_id: input.recipientId,
            actor_id: user.id,
            actor_name: actorName,
            type: input.type,
            post_id: input.postId ?? null,
            content_preview: cleanPreview,
            is_read: false,
          },
        ]);
        if (insErr && !isMissingSchemaError(insErr, 'notomedia_notifications')) {
          console.warn('Note inserting notomedia_notifications:', insErr.message);
        }
      } catch (err) {
        console.warn('Note sending notomedia notification:', err);
      }
    },
    [isCloudReady, user]
  );

  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      if (!user || !notificationId) return;
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n))
      );

      if (!isCloudReady || !supabase) {
        const existing = loadLocal<NotomediaNotification[]>(LOCAL_NOTOMEDIA_NOTIFICATIONS_KEY, []);
        saveLocal(
          LOCAL_NOTOMEDIA_NOTIFICATIONS_KEY,
          existing.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n))
        );
        return;
      }

      try {
        await supabase
          .from('notomedia_notifications')
          .update({ is_read: true })
          .eq('id', notificationId)
          .eq('recipient_id', user.id);
      } catch (err) {
        console.warn('Note marking notomedia notification read:', err);
      }
    },
    [isCloudReady, user]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!user) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));

    if (!isCloudReady || !supabase) {
      const existing = loadLocal<NotomediaNotification[]>(LOCAL_NOTOMEDIA_NOTIFICATIONS_KEY, []);
      saveLocal(
        LOCAL_NOTOMEDIA_NOTIFICATIONS_KEY,
        existing.map((n) => (n.recipientId === user.id ? { ...n, isRead: true } : n))
      );
      return;
    }

    try {
      await supabase
        .from('notomedia_notifications')
        .update({ is_read: true })
        .eq('recipient_id', user.id)
        .eq('is_read', false);
    } catch (err) {
      console.warn('Note marking all notomedia notifications read:', err);
    }
  }, [isCloudReady, user]);

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const followingIds = useMemo(() => {
    const set = new Set<string>();
    if (!user) return set;
    followEdges.forEach((edge) => {
      if (edge.followerId === user.id) {
        set.add(edge.followingId);
      }
    });
    return set;
  }, [followEdges, user]);

  const getFollowStats = useCallback(
    (targetUserId: string) => {
      let followersCount = 0;
      let followingCount = 0;
      let isFollowing = false;
      followEdges.forEach((edge) => {
        if (edge.followingId === targetUserId) followersCount += 1;
        if (edge.followerId === targetUserId) followingCount += 1;
        if (user && edge.followerId === user.id && edge.followingId === targetUserId) {
          isFollowing = true;
        }
      });
      return { followersCount, followingCount, isFollowing };
    },
    [followEdges, user]
  );

  const toggleFollow = useCallback(
    async (targetUserId: string): Promise<{ success: boolean; isFollowing?: boolean }> => {
      if (!user || !targetUserId || targetUserId === user.id) {
        return { success: false };
      }

      const currentlyFollowing = followEdges.some(
        (e) => e.followerId === user.id && e.followingId === targetUserId
      );
      const nextFollowing = !currentlyFollowing;
      const nowIso = new Date().toISOString();

      const applyFollowEdge = (edges: FollowEdge[], follow: boolean): FollowEdge[] => {
        const filtered = edges.filter(
          (e) => !(e.followerId === user.id && e.followingId === targetUserId)
        );
        return follow
          ? [{ followerId: user.id, followingId: targetUserId, createdAt: nowIso }, ...filtered]
          : filtered;
      };

      const optimisticEdges = applyFollowEdge(followEdges, nextFollowing);
      setFollowEdges(optimisticEdges);
      saveLocal(LOCAL_SOCIAL_FOLLOWS_KEY, optimisticEdges);

      if (isCloudReady && supabase) {
        try {
          let useSettingsFallback = false;
          if (currentlyFollowing) {
            const { error: delErr } = await supabase
              .from('social_follows')
              .delete()
              .eq('follower_id', user.id)
              .eq('following_id', targetUserId);
            if (delErr) {
              if (isMissingSchemaError(delErr, 'social_follows')) useSettingsFallback = true;
              else throw delErr;
            }
          } else {
            const { error: insErr } = await supabase
              .from('social_follows')
              .insert([{ follower_id: user.id, following_id: targetUserId }]);
            if (insErr && insErr.code !== '23505') {
              if (isMissingSchemaError(insErr, 'social_follows')) useSettingsFallback = true;
              else throw insErr;
            }
          }

          if (useSettingsFallback) {
            await supabase.from('app_settings').upsert(
              {
                key: APP_SETTINGS_FOLLOWS_KEY,
                value: { edges: optimisticEdges },
                updated_at: nowIso,
                updated_by: user.email,
              },
              { onConflict: 'key' }
            );
          }
        } catch (err) {
          console.warn('Failed to sync follow edge:', err);
          setFollowEdges(followEdges);
          saveLocal(LOCAL_SOCIAL_FOLLOWS_KEY, followEdges);
          return { success: false };
        }
      }

      if (nextFollowing) {
        void sendNotomediaNotification({
          recipientId: targetUserId,
          type: 'follow',
          postId: null,
          contentPreview: 'Mulai mengikuti Anda di Notomedia',
        });
      }

      return { success: true, isFollowing: nextFollowing };
    },
    [followEdges, isCloudReady, sendNotomediaNotification, user]
  );

  const botNotifySubscribed = useMemo(
    () => Boolean(user?.id && botNotifySubscribers.includes(user.id)),
    [botNotifySubscribers, user?.id]
  );

  const toggleBotNotifySubscription = useCallback(async (): Promise<{
    success: boolean;
    subscribed: boolean;
  }> => {
    if (!user?.id) {
      return { success: false, subscribed: false };
    }

    const currentlySubscribed = botNotifySubscribersRef.current.includes(user.id);
    const nextSubscribed = !currentlySubscribed;
    const applyToggle = (list: string[]): string[] => {
      const base = list.filter((id) => id !== user.id);
      return nextSubscribed ? [...base, user.id] : base;
    };

    const optimisticList = applyToggle(botNotifySubscribersRef.current);
    botNotifySubscribersRef.current = optimisticList;
    setBotNotifySubscribers(optimisticList);
    saveLocal(LOCAL_BOT_NOTIFY_SUBSCRIBERS_KEY, optimisticList);

    if (isCloudReady && supabase) {
      try {
        const { data: existingRow } = await supabase
          .from('app_settings')
          .select('value')
          .eq('key', APP_SETTINGS_BOT_SUBSCRIBERS_KEY)
          .maybeSingle();

        const cloudBase = normalizeBotSubscriberIds(existingRow?.value, true);
        const mergedCloudList = normalizeBotSubscriberIds(applyToggle(cloudBase), true);

        const { error: upErr } = await supabase.from('app_settings').upsert(
          {
            key: APP_SETTINGS_BOT_SUBSCRIBERS_KEY,
            value: mergedCloudList,
            updated_at: new Date().toISOString(),
            updated_by: user.email || user.id,
          },
          { onConflict: 'key' }
        );

        if (upErr) {
          console.warn('Note syncing bot notification subscribers to app_settings:', upErr.message);
        } else {
          botNotifySubscribersRef.current = mergedCloudList;
          setBotNotifySubscribers(mergedCloudList);
          saveLocal(LOCAL_BOT_NOTIFY_SUBSCRIBERS_KEY, mergedCloudList);
        }
      } catch (err) {
        console.warn('Note syncing bot notification subscribers:', err);
      }
    }

    return { success: true, subscribed: nextSubscribed };
  }, [isCloudReady, user]);

  useEffect(() => {
    if (!enabled || !user) return;
    let cancelled = false;
    if (user.provider !== 'guest' && user.email) {
      rememberUidEmailMapping(user.id, user.email);
    }
    void syncPrimaryAdminIdentity();
    void loadProfilesDirectory();
    void loadFollows();
    void loadNotifications();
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
    loadProfilesDirectory,
    loadFollows,
    loadNotifications,
    syncGovernanceSettings,
    ensureMyProfile,
    loadFeed,
    loadInboxActivity,
    refreshQuota,
    fetchAchievementMetrics,
  ]);

  // Realtime + polling sync on app_settings & notomedia_notifications
  useEffect(() => {
    if (!enabled || !user) return;

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'hidden') return;
      void syncGovernanceSettings();
      void loadNotifications();
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    const pollInterval = window.setInterval(() => {
      void syncGovernanceSettings();
      void loadNotifications();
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
            .on(
              'postgres_changes',
              {
                event: 'INSERT',
                schema: 'public',
                table: 'notomedia_notifications',
                filter: `recipient_id=eq.${user.id}`,
              },
              () => {
                void loadNotifications();
              }
            )
            .on(
              'postgres_changes',
              {
                event: 'UPDATE',
                schema: 'public',
                table: 'social_posts',
              },
              (payload) => {
                const row = payload.new as Record<string, any> | undefined;
                if (!row?.id) return;
                const postId = String(row.id);
                if (moderatedPostsRef.current[postId]) return;

                const ownerId = String(row.user_id || '');
                const nextStatus = normalizeModerationStatus(row.moderation_status);
                const nextReason =
                  typeof row.moderation_reason === 'string' && row.moderation_reason.trim()
                    ? row.moderation_reason.trim()
                    : null;
                const nextReportCount =
                  typeof row.report_count === 'number' && Number.isFinite(row.report_count)
                    ? Math.max(0, row.report_count)
                    : undefined;
                const nextUpdatedAt =
                  typeof row.updated_at === 'string' ? row.updated_at : undefined;

                const existsInFeed = postsRef.current.some((p) => p.id === postId);
                if (existsInFeed) {
                  setPosts((prev) => {
                    if (
                      (nextStatus === 'pending' || nextStatus === 'quarantined') &&
                      ownerId !== user.id
                    ) {
                      return prev.filter((p) => p.id !== postId);
                    }
                    return prev.map((p) =>
                      p.id === postId
                        ? {
                            ...p,
                            moderationStatus: nextStatus,
                            moderationReason: nextReason,
                            reportCount: nextReportCount ?? p.reportCount,
                            updatedAt: nextUpdatedAt || p.updatedAt,
                          }
                        : p
                    );
                  });
                  return;
                }

                // If another member's newly submitted post just transitioned from 'pending' -> 'approved',
                // hydrate and surface it in the feed automatically without requiring a manual refresh.
                const createdMs = Date.parse(String(row.created_at || ''));
                const isRecentPost = !Number.isNaN(createdMs) && Date.now() - createdMs < 10 * 60_000;
                if (nextStatus === 'approved' && ownerId !== user.id && isRecentPost) {
                  void hydratePosts([row], user.id).then((hydrated) => {
                    if (hydrated.length === 0) return;
                    const newItem = hydrated[0];
                    setPosts((prev) => {
                      if (prev.some((p) => p.id === newItem.id) || moderatedPostsRef.current[newItem.id]) {
                        return prev;
                      }
                      return [newItem, ...prev];
                    });
                  });
                }
              }
            )
            .on(
              'postgres_changes',
              {
                event: 'UPDATE',
                schema: 'public',
                table: 'social_comments',
              },
              (payload) => {
                const row = payload.new as Record<string, any> | undefined;
                if (!row?.id || !row?.post_id) return;
                const commentId = String(row.id);
                const postId = String(row.post_id);
                const commentOwnerId = String(row.user_id || '');
                const nextStatus = normalizeModerationStatus(row.moderation_status);
                const nextReason =
                  typeof row.moderation_reason === 'string' && row.moderation_reason.trim()
                    ? row.moderation_reason.trim()
                    : null;

                setPosts((prev) =>
                  prev.map((p) => {
                    if (p.id !== postId) return p;
                    if (nextStatus === 'quarantined' && commentOwnerId !== user.id) {
                      return {
                        ...p,
                        comments: p.comments.filter((c) => c.id !== commentId),
                      };
                    }
                    return {
                      ...p,
                      comments: p.comments.map((c) =>
                        c.id === commentId
                          ? {
                              ...c,
                              moderationStatus: nextStatus,
                              moderationReason: nextReason,
                            }
                          : c
                      ),
                    };
                  })
                );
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
  }, [applyGovernanceRow, enabled, hydratePosts, isCloudReady, loadNotifications, syncGovernanceSettings, user]);

  // Lightweight fallback sync while any of the current user's own posts are still 'pending' moderation
  const pendingOwnPostIds = useMemo(
    () =>
      user
        ? posts
            .filter((p) => p.userId === user.id && p.moderationStatus === 'pending')
            .map((p) => p.id)
        : [],
    [posts, user]
  );

  useEffect(() => {
    if (!enabled || !isCloudReady || !supabase || !user || pendingOwnPostIds.length === 0) {
      return;
    }

    let active = true;
    const client = supabase;

    const syncPendingPosts = async () => {
      try {
        const { data, error: pollErr } = await client
          .from('social_posts')
          .select('id, moderation_status, moderation_reason, report_count, updated_at')
          .in('id', pendingOwnPostIds);

        if (!active || pollErr || !Array.isArray(data)) return;

        const byId = new Map<string, any>();
        data.forEach((row: any) => {
          if (row?.id) byId.set(String(row.id), row);
        });

        setPosts((prev) => {
          let changed = false;
          const next = prev.map((p) => {
            const row = byId.get(p.id);
            if (!row) return p;
            const nextStatus = normalizeModerationStatus(row.moderation_status);
            const nextReason =
              typeof row.moderation_reason === 'string' && row.moderation_reason.trim()
                ? row.moderation_reason.trim()
                : null;
            const nextReportCount =
              typeof row.report_count === 'number' && Number.isFinite(row.report_count)
                ? Math.max(0, row.report_count)
                : p.reportCount;
            const nextUpdatedAt =
              typeof row.updated_at === 'string' ? row.updated_at : p.updatedAt;

            if (
              p.moderationStatus !== nextStatus ||
              (p.moderationReason ?? null) !== nextReason ||
              p.reportCount !== nextReportCount
            ) {
              changed = true;
              return {
                ...p,
                moderationStatus: nextStatus,
                moderationReason: nextReason,
                reportCount: nextReportCount,
                updatedAt: nextUpdatedAt,
              };
            }
            return p;
          });
          return changed ? next : prev;
        });
      } catch {
        // Silent fallback when Realtime isn't triggered yet
      }
    };

    const intervalId = window.setInterval(() => {
      void syncPendingPosts();
    }, 2000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [enabled, isCloudReady, pendingOwnPostIds, user]);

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
      const isViewingSelf = Boolean(user && targetUserId === user.id);

      if (!isCloudReady || !supabase) {
        const localProfiles = loadLocal<Record<string, SocialProfile>>(LOCAL_SOCIAL_PROFILES_KEY, {});
        const localPosts = loadLocal<SocialPost[]>(LOCAL_SOCIAL_POSTS_KEY, [])
          .filter(
            (p) =>
              p.userId === targetUserId &&
              !moderatedPostsRef.current[p.id] &&
              (isViewingSelf ||
                (p.moderationStatus !== 'quarantined' && p.moderationStatus !== 'pending'))
          )
          .map((p) => {
            const parsed = parseNotomediaContent(p.content, p.postType);
            return {
              ...p,
              commentsDisabled: parsed.commentsDisabled || Boolean(p.commentsDisabled),
              likesDisabled: parsed.likesDisabled || Boolean(p.likesDisabled),
              comments: (p.comments || []).filter(
                (c) => c.moderationStatus !== 'quarantined' || c.userId === user?.id
              ),
            };
          });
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
        (row: any) =>
          !moderatedPostsRef.current[String(row.id)] &&
          (isViewingSelf ||
            (row.moderation_status !== 'quarantined' && row.moderation_status !== 'pending'))
      );
      const hydrated = await hydratePosts(visibleRows, user?.id);
      return { profile, posts: hydrated };
    },
    [fetchAchievementMetrics, hydratePosts, isCloudReady, user?.id]
  );

  // Create a new photo (1-3 carousel or YouTube video) or note post (with Layer 1 moderation, rolling 24h quota, @mentions, optional musicTrack)
  const createPost = useCallback(
    async (input: {
      postType: SocialPostType;
      content: string;
      noteTag?: SocialNoteTag;
      imageFile?: File | null;
      imageFiles?: File[];
      youtubeVideoId?: string | null;
      musicTrack?: SocialMusicTrack | null;
      moderationStatus?: SocialModerationStatus;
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
      const normalizedTrack = normalizeMusicTrack(input.musicTrack);
      const normalizedYoutubeId = isValidYoutubeVideoId(input.youtubeVideoId)
        ? input.youtubeVideoId.trim()
        : null;
      const filesToUpload = (
        input.imageFiles && input.imageFiles.length > 0
          ? input.imageFiles
          : input.imageFile
          ? [input.imageFile]
          : []
      ).slice(0, 3);

      if (filesToUpload.length > 0 && normalizedYoutubeId) {
        return {
          success: false,
          error: 'Pilih foto atau tautan YouTube saja (tidak dapat digabungkan bersamaan).',
        };
      }

      if (input.postType === 'note' && !trimmedContent) {
        return { success: false, error: 'Isi catatan tidak boleh kosong.' };
      }
      if (input.postType === 'photo' && filesToUpload.length === 0 && !normalizedYoutubeId) {
        return {
          success: false,
          error: 'Pilih minimal 1 gambar atau masukkan tautan YouTube untuk postingan Media.',
        };
      }

      // Layer 1 Text Gatekeeper (body, MORE, and optional poll text)
      const parsedForGatekeeper = parseNotomediaContent(trimmedContent, input.postType);
      const plainTextToCheck = [
        stripNotomediaHtmlToPlainText(trimmedContent),
        parsedForGatekeeper.poll?.question || '',
        ...(parsedForGatekeeper.poll?.options || []),
      ]
        .filter(Boolean)
        .join(' ');
      const textGatekeeper = checkTextModeration(plainTextToCheck);
      if (!textGatekeeper.allowed) {
        return {
          success: false,
          error:
            textGatekeeper.reason ||
            'Konten teks ditolak oleh filter keamanan komunitas.',
        };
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

      const notifyMentionedUsers = async (postId: string, rawBody: string) => {
        const plain = stripNotomediaHtmlToPlainText(rawBody);
        const mentionedUsernames = extractMentionUsernames(plain);
        if (mentionedUsernames.length === 0) return;

        const notifiedIds = new Set<string>();
        for (const uname of mentionedUsernames) {
          const targetProf = profilesByUsernameRef.current[uname.toLowerCase()];
          if (!targetProf || targetProf.id === user.id || notifiedIds.has(targetProf.id)) continue;
          notifiedIds.add(targetProf.id);
          await sendNotomediaNotification({
            recipientId: targetProf.id,
            type: 'mention',
            postId,
            contentPreview: plain.slice(0, 140) || 'Menyebut Anda dalam sebuah postingan',
          });
        }
      };

      if (!isCloudReady || !supabase) {
        const localUrls: string[] = [];
        if (input.postType === 'photo' && filesToUpload.length > 0 && !normalizedYoutubeId) {
          for (const file of filesToUpload) {
            const compressed = await compressFeedPhotoToWebP(file, 1080, 0.8);
            localUrls.push(compressed.previewUrl);
          }
        }
        const now = new Date().toISOString();
        const parsedCreated = parseNotomediaContent(trimmedContent, input.postType);
        const newPost: SocialPost = {
          id: `local-${Date.now()}`,
          userId: user.id,
          postType: input.postType,
          content: trimmedContent,
          imageUrl: localUrls[0],
          mediaUrls: localUrls.length > 0 ? localUrls : undefined,
          youtubeVideoId: normalizedYoutubeId,
          musicTrack: normalizedTrack,
          noteTag: input.noteTag || (input.postType === 'note' ? 'Catatan' : undefined),
          moderationStatus: 'approved',
          moderationReason: null,
          reportCount: 0,
          createdAt: now,
          updatedAt: now,
          author,
          likesCount: 0,
          likedByMe: false,
          comments: [],
          commentsDisabled: parsedCreated.commentsDisabled,
          likesDisabled: parsedCreated.likesDisabled,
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
        void notifyMentionedUsers(newPost.id, trimmedContent);
        void fetchAchievementMetrics(user.id);
        return { success: true, post: newPost };
      }

      const uploadedPaths: string[] = [];
      const publicUrls: string[] = [];

      try {
        if (input.postType === 'photo' && filesToUpload.length > 0 && !normalizedYoutubeId) {
          const baseTs = Date.now();
          for (let idx = 0; idx < filesToUpload.length; idx += 1) {
            const file = filesToUpload[idx];
            const compressed = await compressFeedPhotoToWebP(file, 1080, 0.8);
            const ext = compressed.mimeType === 'image/jpeg' ? 'jpg' : 'webp';
            const path = `${user.id}/${baseTs}-${idx}.${ext}`;

            const { error: uploadErr } = await supabase.storage
              .from('social-uploads')
              .upload(path, compressed.blob, {
                contentType: compressed.mimeType,
                upsert: false,
              });

            URL.revokeObjectURL(compressed.previewUrl);

            if (uploadErr) {
              if (uploadedPaths.length > 0) {
                await supabase.storage.from('social-uploads').remove(uploadedPaths);
              }
              throw new Error(`Gagal mengunggah foto ke-${idx + 1}: ${uploadErr.message}`);
            }

            uploadedPaths.push(path);
            const urlRes = supabase.storage.from('social-uploads').getPublicUrl(path);
            publicUrls.push(urlRes.data.publicUrl);
          }
        }

        const basePayload: Record<string, unknown> = {
          user_id: user.id,
          post_type: input.postType,
          content: trimmedContent,
          image_url: publicUrls[0] || null,
          image_path: uploadedPaths[0] || null,
          note_tag: input.noteTag || (input.postType === 'note' ? 'Catatan' : null),
        };

        let includeMediaUrls = true;
        let includeMusicTrack = Boolean(normalizedTrack);
        let includeYoutubeVideoId = Boolean(normalizedYoutubeId);
        let includeModerationStatus = true;

        const buildInsertPayload = (): Record<string, unknown> => {
          const extraMarkers: string[] = [];
          if (!includeMediaUrls && publicUrls.length > 0) {
            const mediaMarker = encodeMediaUrlsMarker(publicUrls);
            if (mediaMarker) extraMarkers.push(mediaMarker);
          }
          if (!includeMusicTrack && normalizedTrack) {
            const musicMarker = encodeMusicTrackMarker(normalizedTrack);
            if (musicMarker) extraMarkers.push(musicMarker);
          }
          if (!includeYoutubeVideoId && normalizedYoutubeId) {
            const ytMarker = encodeYoutubeMarker(normalizedYoutubeId);
            if (ytMarker) extraMarkers.push(ytMarker);
          }
          const finalContent = [trimmedContent, ...extraMarkers].filter(Boolean).join('\n');
          const payload: Record<string, unknown> = {
            ...basePayload,
            content: finalContent,
          };
          if (includeMediaUrls) {
            payload.media_urls = publicUrls;
          }
          if (includeMusicTrack && normalizedTrack) {
            payload.music_track = normalizedTrack;
          }
          if (includeYoutubeVideoId && normalizedYoutubeId) {
            payload.youtube_video_id = normalizedYoutubeId;
          }
          if (includeModerationStatus) {
            payload.moderation_status = input.moderationStatus ?? 'pending';
          }
          return payload;
        };

        let insertRes = await supabase
          .from('social_posts')
          .insert([buildInsertPayload()])
          .select('*')
          .single();

        // Retry gracefully if any optional/new columns haven't been migrated yet
        for (let attempt = 0; attempt < 4 && insertRes.error; attempt += 1) {
          const missingMedia =
            includeMediaUrls && isMissingSchemaError(insertRes.error, 'media_urls');
          const missingMusic =
            includeMusicTrack && isMissingSchemaError(insertRes.error, 'music_track');
          const missingYoutube =
            includeYoutubeVideoId && isMissingSchemaError(insertRes.error, 'youtube_video_id');
          const missingModeration =
            includeModerationStatus && isMissingSchemaError(insertRes.error, 'moderation_status');

          if (!missingMedia && !missingMusic && !missingYoutube && !missingModeration) break;
          if (missingMedia) includeMediaUrls = false;
          if (missingMusic) includeMusicTrack = false;
          if (missingYoutube) includeYoutubeVideoId = false;
          if (missingModeration) includeModerationStatus = false;

          insertRes = await supabase
            .from('social_posts')
            .insert([buildInsertPayload()])
            .select('*')
            .single();
        }

        if (insertRes.error) {
          if (uploadedPaths.length > 0) {
            await supabase.storage.from('social-uploads').remove(uploadedPaths);
          }
          throw insertRes.error;
        }

        const inserted = insertRes.data;
        const pType: SocialPostType = inserted.post_type === 'photo' ? 'photo' : 'note';
        const storedContent = String(inserted.content ?? '');
        const parsedCreated = parseNotomediaContent(storedContent, pType);
        const resolvedMedia =
          pType === 'photo'
            ? resolveRowMediaUrls(inserted, parsedCreated.embeddedMediaUrls)
            : [];
        const resolvedTrack =
          normalizeMusicTrack(inserted.music_track) ||
          parsedCreated.embeddedMusicTrack ||
          normalizedTrack ||
          null;
        const resolvedYoutubeId =
          (isValidYoutubeVideoId(inserted.youtube_video_id)
            ? String(inserted.youtube_video_id).trim()
            : null) ||
          parsedCreated.embeddedYoutubeVideoId ||
          normalizedYoutubeId ||
          null;

        const newPost: SocialPost = {
          id: String(inserted.id),
          userId: String(inserted.user_id),
          postType: pType,
          content: storedContent,
          imageUrl: resolvedMedia[0] ?? (inserted.image_url ?? undefined),
          imagePath: inserted.image_path ?? uploadedPaths[0] ?? undefined,
          mediaUrls:
            resolvedMedia.length > 0
              ? resolvedMedia
              : publicUrls.length > 0
              ? publicUrls
              : undefined,
          mediaPaths: uploadedPaths.length > 0 ? uploadedPaths : undefined,
          youtubeVideoId: resolvedYoutubeId,
          musicTrack: resolvedTrack,
          noteTag: inserted.note_tag ?? undefined,
          moderationStatus: normalizeModerationStatus(
            inserted.moderation_status ??
              (includeModerationStatus ? input.moderationStatus ?? 'pending' : 'approved')
          ),
          moderationReason:
            typeof inserted.moderation_reason === 'string' && inserted.moderation_reason.trim()
              ? inserted.moderation_reason.trim()
              : null,
          reportCount:
            typeof inserted.report_count === 'number' ? Math.max(0, inserted.report_count) : 0,
          createdAt: inserted.created_at || new Date().toISOString(),
          updatedAt: inserted.updated_at || inserted.created_at || new Date().toISOString(),
          author,
          likesCount: 0,
          likedByMe: false,
          comments: [],
          commentsDisabled: parsedCreated.commentsDisabled,
          likesDisabled: parsedCreated.likesDisabled,
          poll: parsedCreated.poll,
          pollVotes: parsedCreated.poll ? {} : undefined,
          totalPollVotes: parsedCreated.poll ? 0 : undefined,
          myPollVote: parsedCreated.poll ? null : undefined,
        };

        setPosts((prev) => [newPost, ...prev]);
        recordActionLog('log_post_created', newPost.postType, trimmedContent, newPost.id);
        recordQuotaUpload(newPost.id, newPost.createdAt);
        void notifyMentionedUsers(newPost.id, trimmedContent);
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
      sendNotomediaNotification,
      user,
    ]
  );

  // Delete own post (and clean up all uploaded WebP/JPEG objects from Storage)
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

        const pathsToDelete = new Set<string>();
        if (post.imagePath) pathsToDelete.add(post.imagePath);
        (post.mediaPaths || []).forEach((p) => {
          if (p) pathsToDelete.add(p);
        });
        (post.mediaUrls || []).forEach((url) => {
          const extracted = extractStoragePathFromPublicUrl(url);
          if (extracted) pathsToDelete.add(extracted);
        });

        if (pathsToDelete.size > 0) {
          await supabase.storage.from('social-uploads').remove(Array.from(pathsToDelete));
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

  // Toggle Apresiasi (Like) with optimistic update + 'like' notification trigger
  const toggleLike = useCallback(
    async (postId: string, currentlyLikedOverride?: boolean) => {
      if (!user) return;

      const target =
        postsRef.current.find((p) => p.id === postId) || posts.find((p) => p.id === postId);
      if (
        target &&
        (target.likesDisabled || parseNotomediaContent(target.content, target.postType).likesDisabled)
      ) {
        return;
      }

      if (!target) {
        if (!isCloudReady || !supabase) {
          const localPosts = loadLocal<SocialPost[]>(LOCAL_SOCIAL_POSTS_KEY, []);
          const localTarget = localPosts.find((p) => p.id === postId);
          if (
            localTarget &&
            (localTarget.likesDisabled ||
              parseNotomediaContent(localTarget.content, localTarget.postType).likesDisabled)
          ) {
            return;
          }
        } else {
          const { data: postCheck } = await supabase
            .from('social_posts')
            .select('post_type, content')
            .eq('id', postId)
            .maybeSingle();
          if (postCheck) {
            const pType: SocialPostType = postCheck.post_type === 'photo' ? 'photo' : 'note';
            if (parseNotomediaContent(String(postCheck.content ?? ''), pType).likesDisabled) {
              return;
            }
          }
        }
      }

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

      const resolvePostPreview = (p?: SocialPost): string => {
        if (!p) return 'Menyukai postingan Anda';
        const plain = stripNotomediaHtmlToPlainText(p.content).trim();
        return (
          plain.slice(0, 90) ||
          p.poll?.question.slice(0, 90) ||
          (p.postType === 'photo' ? 'Postingan foto Anda' : 'Catatan Anda')
        );
      };

      if (!isCloudReady || !supabase) {
        if (!currentlyLiked && target && target.userId !== user.id) {
          void sendNotomediaNotification({
            recipientId: target.userId,
            type: 'like',
            postId,
            contentPreview: resolvePostPreview(target),
          });
        }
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

          let recipientId = target?.userId;
          let preview = resolvePostPreview(target);
          if (!recipientId) {
            const { data: postRow } = await supabase
              .from('social_posts')
              .select('user_id, post_type, content')
              .eq('id', postId)
              .maybeSingle();
            if (postRow?.user_id) {
              recipientId = String(postRow.user_id);
              const plain = stripNotomediaHtmlToPlainText(String(postRow.content ?? '')).trim();
              preview =
                plain.slice(0, 90) ||
                (postRow.post_type === 'photo' ? 'Postingan foto Anda' : 'Catatan Anda');
            }
          }
          if (recipientId && recipientId !== user.id) {
            void sendNotomediaNotification({
              recipientId,
              type: 'like',
              postId,
              contentPreview: preview,
            });
          }
        }
        void fetchAchievementMetrics(user.id);
      } catch (err) {
        console.error('Failed to toggle like:', err);
        // Rollback on failure
        setPosts((prev) => applyToggle(prev));
      }
    },
    [fetchAchievementMetrics, isCloudReady, posts, sendNotomediaNotification, user]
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

  // Add comment + trigger 'mention' / 'comment' notifications
  const addComment = useCallback(
    async (
      postId: string,
      rawContent: string
    ): Promise<{ success: boolean; comment?: SocialComment; error?: string }> => {
      if (!user) return { success: false, error: 'Anda belum masuk.' };
      const content = rawContent.trim();
      if (!content) return { success: false, error: 'Komentar tidak boleh kosong.' };

      const targetPost = postsRef.current.find((p) => p.id === postId);
      if (
        targetPost &&
        (targetPost.commentsDisabled ||
          parseNotomediaContent(targetPost.content, targetPost.postType).commentsDisabled)
      ) {
        return { success: false, error: 'Komentar dinonaktifkan untuk kiriman ini.' };
      }
      if (!targetPost) {
        if (!isCloudReady || !supabase) {
          const localPosts = loadLocal<SocialPost[]>(LOCAL_SOCIAL_POSTS_KEY, []);
          const localTarget = localPosts.find((p) => p.id === postId);
          if (
            localTarget &&
            (localTarget.commentsDisabled ||
              parseNotomediaContent(localTarget.content, localTarget.postType).commentsDisabled)
          ) {
            return { success: false, error: 'Komentar dinonaktifkan untuk kiriman ini.' };
          }
        } else {
          const { data: postCheck } = await supabase
            .from('social_posts')
            .select('post_type, content')
            .eq('id', postId)
            .maybeSingle();
          if (postCheck) {
            const pType: SocialPostType = postCheck.post_type === 'photo' ? 'photo' : 'note';
            if (parseNotomediaContent(String(postCheck.content ?? ''), pType).commentsDisabled) {
              return { success: false, error: 'Komentar dinonaktifkan untuk kiriman ini.' };
            }
          }
        }
      }

      const parsedCommentBody = parseReplyMarker(content).cleanContent || content;
      const commentGatekeeper = checkTextModeration(parsedCommentBody);
      if (!commentGatekeeper.allowed) {
        return {
          success: false,
          error:
            commentGatekeeper.reason ||
            'Komentar ditolak oleh filter keamanan komunitas.',
        };
      }

      const author = myProfileRef.current || (await ensureMyProfile()) || fallbackProfile(user.id);

      const dispatchCommentNotifications = async () => {
        const parsedReply = parseReplyMarker(content);
        const cleanCommentBody = parsedReply.cleanContent || content;
        const mentionedSet = new Set<string>(extractMentionUsernames(cleanCommentBody));
        if (parsedReply.replyToUsername) {
          mentionedSet.add(parsedReply.replyToUsername.toLowerCase());
        }

        const notifiedRecipients = new Set<string>();
        for (const uname of mentionedSet) {
          const targetProf = profilesByUsernameRef.current[uname];
          if (!targetProf || targetProf.id === user.id || notifiedRecipients.has(targetProf.id)) {
            continue;
          }
          notifiedRecipients.add(targetProf.id);
          await sendNotomediaNotification({
            recipientId: targetProf.id,
            type: 'mention',
            postId,
            contentPreview: cleanCommentBody.slice(0, 120),
          });
        }

        let postOwnerId = postsRef.current.find((p) => p.id === postId)?.userId;
        if (!postOwnerId && isCloudReady && supabase) {
          const { data: postRow } = await supabase
            .from('social_posts')
            .select('user_id')
            .eq('id', postId)
            .maybeSingle();
          if (postRow?.user_id) {
            postOwnerId = String(postRow.user_id);
          }
        }

        if (postOwnerId && postOwnerId !== user.id && !notifiedRecipients.has(postOwnerId)) {
          await sendNotomediaNotification({
            recipientId: postOwnerId,
            type: 'comment',
            postId,
            contentPreview: cleanCommentBody.slice(0, 120),
          });
        }
      };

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
        void dispatchCommentNotifications();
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
          moderationStatus: normalizeModerationStatus(data.moderation_status),
          moderationReason:
            typeof data.moderation_reason === 'string' && data.moderation_reason.trim()
              ? data.moderation_reason.trim()
              : null,
          createdAt: data.created_at || new Date().toISOString(),
          author,
        };

        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, comments: [...p.comments, newComment] } : p))
        );
        void dispatchCommentNotifications();
        void fetchAchievementMetrics(user.id);
        return { success: true, comment: newComment };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Gagal mengirim komentar.' };
      }
    },
    [ensureMyProfile, fetchAchievementMetrics, isCloudReady, sendNotomediaNotification, user]
  );

  // Lightweight sync for a single comment's moderation_status & moderation_reason
  const syncCommentById = useCallback(
    async (commentId: string, postId: string): Promise<SocialComment | null> => {
      if (!isCloudReady || !supabase || !user) return null;
      try {
        const { data, error: fetchErr } = await supabase
          .from('social_comments')
          .select('*')
          .eq('id', commentId)
          .maybeSingle();

        if (fetchErr || !data) return null;

        const commentOwnerId = String(data.user_id || '');
        const nextStatus = normalizeModerationStatus(data.moderation_status);
        const nextReason =
          typeof data.moderation_reason === 'string' && data.moderation_reason.trim()
            ? data.moderation_reason.trim()
            : null;

        const existingPost = postsRef.current.find((p) => p.id === postId);
        const existingComment = existingPost?.comments.find((c) => c.id === commentId);
        const updatedComment: SocialComment = {
          ...(existingComment || {
            id: String(data.id),
            postId: String(data.post_id),
            userId: commentOwnerId,
            content: String(data.content ?? ''),
            createdAt: data.created_at || new Date().toISOString(),
          }),
          moderationStatus: nextStatus,
          moderationReason: nextReason,
        };

        setPosts((prev) =>
          prev.map((p) => {
            if (p.id !== postId) return p;
            if (nextStatus === 'quarantined' && commentOwnerId !== user.id) {
              return {
                ...p,
                comments: p.comments.filter((c) => c.id !== commentId),
              };
            }
            return {
              ...p,
              comments: p.comments.map((c) => (c.id === commentId ? updatedComment : c)),
            };
          })
        );

        return updatedComment;
      } catch {
        return null;
      }
    },
    [isCloudReady, user]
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
        mergeKnownProfiles([updated]);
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
        mergeKnownProfiles([updated]);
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
    [isCloudReady, mergeKnownProfiles, user]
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

      const baseMetrics =
        achievementMetricsRef.current[user.id] || (await fetchAchievementMetrics(user.id));

      const localWallets = loadLocal<Record<string, any>>('notoplay_wallets_v1', {});
      let latestNotoplayMetrics = extractNotoplayAchievementMetrics(localWallets[user.id]);

      if (isCloudReady && supabase) {
        try {
          const { data: walletRow, error: walletErr } = await supabase
            .from('notoplay_wallets')
            .select('unlocked_items, game_stats')
            .eq('user_id', user.id)
            .maybeSingle();
          if (!walletErr && walletRow) {
            latestNotoplayMetrics = extractNotoplayAchievementMetrics(walletRow);
          }
        } catch {
          // fallback cleanly to local cache
        }
      }

      const metrics: SocialAchievementMetrics = {
        ...baseMetrics,
        notoplayTotalPlayed: Math.max(
          baseMetrics.notoplayTotalPlayed ?? 0,
          latestNotoplayMetrics.notoplayTotalPlayed
        ),
        wordieWins: Math.max(baseMetrics.wordieWins ?? 0, latestNotoplayMetrics.wordieWins),
        gachaSpins: Math.max(baseMetrics.gachaSpins ?? 0, latestNotoplayMetrics.gachaSpins),
        memoryWins: Math.max(baseMetrics.memoryWins ?? 0, latestNotoplayMetrics.memoryWins),
        mathHighScore: Math.max(
          baseMetrics.mathHighScore ?? 0,
          latestNotoplayMetrics.mathHighScore
        ),
        gachaUnlockedCount: Math.max(
          baseMetrics.gachaUnlockedCount ?? 0,
          latestNotoplayMetrics.gachaUnlockedCount
        ),
        arenaTotalWins: Math.max(
          baseMetrics.arenaTotalWins ?? 0,
          latestNotoplayMetrics.arenaTotalWins
        ),
      };

      setAchievementMetricsByUser((prev) => ({ ...prev, [user.id]: metrics }));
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

  // Client-side search filter applied cleanly over loaded posts (excluding moderated-deleted posts & non-owner pending/quarantined posts)
  const filteredPosts = posts.filter((post) => {
    if (moderatedPostsMap[post.id]) return false;
    if (
      (post.moderationStatus === 'quarantined' || post.moderationStatus === 'pending') &&
      post.userId !== user?.id
    ) {
      return false;
    }
    if (typeFilter !== 'all' && post.postType !== typeFilter) return false;
    if (tagFilter && post.noteTag !== tagFilter) return false;
    if (youtubeFilter) {
      const hasYt = Boolean(
        post.youtubeVideoId || parseNotomediaContent(post.content, post.postType).embeddedYoutubeVideoId
      );
      if (!hasYt) return false;
    }
    if (botFilter) {
      const authorUsername = (post.author.username || '').trim().toLowerCase();
      if (authorUsername !== 'notobot' && !authorUsername.endsWith('_bot')) {
        return false;
      }
    }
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

  // Resolve whether a user/profile is one of the permanent Primary Admins
  const isAuthorAdmin = useCallback(
    (targetUserId?: string | null, username?: string | null): boolean => {
      if (user && targetUserId && targetUserId === user.id && checkIsAdmin(user.email)) {
        return true;
      }
      if (targetUserId && primaryAdminUserIds.includes(targetUserId)) {
        return true;
      }
      if (targetUserId) {
        const mappedEmail = loadUidEmailMap()[targetUserId];
        if (mappedEmail && checkIsAdmin(mappedEmail)) {
          return true;
        }
      }
      const cleanUsername = username ? username.toLowerCase().trim() : '';
      if (cleanUsername === 'mike777rafael' || cleanUsername === 'michael777rafael') {
        return true;
      }
      return false;
    },
    [primaryAdminUserIds, user]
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
        fullName:
          user.fullName ||
          (sessionEmailLower === SECOND_ADMIN_EMAIL ? 'Michael Rafael' : 'Mike Rafael'),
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

  // Layer 3: Community Report a Post (inserts into public.notomedia_reports, handles 23505 duplicates)
  const reportPost = useCallback(
    async (
      postId: string,
      reason: string
    ): Promise<{ success: boolean; alreadyReported?: boolean; error?: string }> => {
      if (!user) return { success: false, error: 'Anda belum masuk.' };
      const cleanReason = reason.trim();
      if (!cleanReason) {
        return { success: false, error: 'Pilih alasan laporan terlebih dahulu.' };
      }

      if (!isCloudReady || !supabase) {
        const localReports = loadLocal<NotomediaReportRecord[]>(LOCAL_NOTOMEDIA_REPORTS_KEY, []);
        const duplicate = localReports.some(
          (r) => r.postId === postId && r.reporterId === user.id
        );
        if (duplicate) {
          return {
            success: false,
            alreadyReported: true,
            error: 'Laporan Anda untuk postingan ini sudah tercatat sebelumnya.',
          };
        }
        const created: NotomediaReportRecord = {
          id: `rep-${Date.now()}`,
          postId,
          reporterId: user.id,
          reason: cleanReason,
          createdAt: new Date().toISOString(),
        };
        const nextReports = [created, ...localReports];
        saveLocal(LOCAL_NOTOMEDIA_REPORTS_KEY, nextReports);

        const totalForPost = nextReports.filter((r) => r.postId === postId).length;
        setPosts((prev) => {
          const next = prev.map((p) => {
            if (p.id !== postId) return p;
            const shouldQuarantine = totalForPost >= 3 || p.moderationStatus === 'quarantined';
            const nextStatus: SocialModerationStatus = shouldQuarantine
              ? 'quarantined'
              : 'approved';
            return {
              ...p,
              reportCount: totalForPost,
              moderationStatus: nextStatus,
              moderationReason: shouldQuarantine
                ? p.moderationReason ||
                  'Ditahan sementara setelah menerima beberapa laporan komunitas untuk ditinjau admin.'
                : p.moderationReason,
            };
          });
          saveLocal(LOCAL_SOCIAL_POSTS_KEY, next);
          return next;
        });
        return { success: true };
      }

      try {
        const { error: repErr } = await supabase
          .from('notomedia_reports')
          .insert([{ post_id: postId, reporter_id: user.id, reason: cleanReason }]);

        if (repErr) {
          if (repErr.code === '23505') {
            return {
              success: false,
              alreadyReported: true,
              error: 'Laporan Anda untuk postingan ini sudah tercatat sebelumnya.',
            };
          }
          if (isMissingSchemaError(repErr, 'notomedia_reports')) {
            return {
              success: false,
              error:
                'Tabel notomedia_reports belum tersedia di Supabase. Hubungi Admin untuk menjalankan skrip migrasi.',
            };
          }
          throw repErr;
        }

        setPosts((prev) =>
          prev.map((p) =>
            p.id === postId ? { ...p, reportCount: (p.reportCount || 0) + 1 } : p
          )
        );
        return { success: true };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Gagal mengirim laporan postingan.' };
      }
    },
    [isCloudReady, user]
  );

  // Admin: Fetch posts that are quarantined or have report_count > 0 along with report details
  const fetchQuarantinedAndReportedPosts = useCallback(async (): Promise<SocialPost[]> => {
    if (!user || !checkIsAdmin(user.email)) return [];

    if (!isCloudReady || !supabase) {
      const localPosts = loadLocal<SocialPost[]>(LOCAL_SOCIAL_POSTS_KEY, []);
      const localReports = loadLocal<NotomediaReportRecord[]>(LOCAL_NOTOMEDIA_REPORTS_KEY, []);
      return localPosts
        .filter((p) => p.moderationStatus === 'quarantined' || (p.reportCount || 0) > 0)
        .map((p) => {
          const postReports = localReports.filter((r) => r.postId === p.id);
          return {
            ...p,
            reportCount: Math.max(p.reportCount || 0, postReports.length),
            reports: postReports,
          };
        })
        .sort((a, b) => (b.reportCount || 0) - (a.reportCount || 0));
    }

    try {
      const { data: postRows, error: postErr } = await supabase
        .from('social_posts')
        .select('*')
        .or('moderation_status.eq.quarantined,report_count.gt.0')
        .order('report_count', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(100);

      if (postErr) {
        if (
          isMissingSchemaError(postErr, 'moderation_status') ||
          isMissingSchemaError(postErr, 'report_count')
        ) {
          return [];
        }
        throw postErr;
      }

      const rows = postRows || [];
      if (rows.length === 0) return [];

      const hydrated = await hydratePosts(rows, user.id);
      const postIds = hydrated.map((p) => p.id);

      const reportsByPost = new Map<string, NotomediaReportRecord[]>();
      const { data: reportRows, error: reportErr } = await supabase
        .from('notomedia_reports')
        .select('id, post_id, reporter_id, reason, created_at')
        .in('post_id', postIds)
        .order('created_at', { ascending: false });

      if (!reportErr && Array.isArray(reportRows)) {
        reportRows.forEach((r: any) => {
          const pid = String(r.post_id);
          const list = reportsByPost.get(pid) || [];
          list.push({
            id: String(r.id),
            postId: pid,
            reporterId: String(r.reporter_id),
            reason: String(r.reason ?? ''),
            createdAt: r.created_at || new Date().toISOString(),
          });
          reportsByPost.set(pid, list);
        });
      }

      return hydrated.map((p) => {
        const postReports = reportsByPost.get(p.id) || [];
        return {
          ...p,
          reportCount: Math.max(p.reportCount || 0, postReports.length),
          reports: postReports,
        };
      });
    } catch (err) {
      console.warn('Failed to load quarantined/reported posts:', err);
      return [];
    }
  }, [hydratePosts, isCloudReady, user]);

  // Admin: Restore a quarantined/reported post ("Pulihkan")
  const restoreQuarantinedPost = useCallback(
    async (postId: string): Promise<{ success: boolean; error?: string }> => {
      if (!user || !checkIsAdmin(user.email)) {
        return { success: false, error: 'Akses ditolak: hanya Primary Admin.' };
      }

      if (!isCloudReady || !supabase) {
        const localReports = loadLocal<NotomediaReportRecord[]>(LOCAL_NOTOMEDIA_REPORTS_KEY, []);
        saveLocal(
          LOCAL_NOTOMEDIA_REPORTS_KEY,
          localReports.filter((r) => r.postId !== postId)
        );
        setPosts((prev) => {
          const next = prev.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  moderationStatus: 'approved' as const,
                  moderationReason: null,
                  reportCount: 0,
                  reports: [],
                }
              : p
          );
          saveLocal(LOCAL_SOCIAL_POSTS_KEY, next);
          return next;
        });
        return { success: true };
      }

      try {
        const { error: repDelErr } = await supabase
          .from('notomedia_reports')
          .delete()
          .eq('post_id', postId);

        if (repDelErr && !isMissingSchemaError(repDelErr, 'notomedia_reports')) {
          throw repDelErr;
        }

        const { error: upErr } = await supabase
          .from('social_posts')
          .update({
            moderation_status: 'approved',
            moderation_reason: null,
            report_count: 0,
          })
          .eq('id', postId);

        if (upErr) throw upErr;

        setPosts((prev) =>
          prev.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  moderationStatus: 'approved',
                  moderationReason: null,
                  reportCount: 0,
                  reports: [],
                }
              : p
          )
        );
        return { success: true };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Gagal memulihkan postingan.' };
      }
    },
    [isCloudReady, user]
  );

  // Admin: Permanently delete a reported/quarantined post + its report rows + storage files ("Hapus Permanen")
  const permanentlyDeleteReportedPost = useCallback(
    async (post: SocialPost): Promise<{ success: boolean; error?: string }> => {
      if (!user || !checkIsAdmin(user.email)) {
        return { success: false, error: 'Akses ditolak: hanya Primary Admin.' };
      }

      if (!isCloudReady || !supabase) {
        const localReports = loadLocal<NotomediaReportRecord[]>(LOCAL_NOTOMEDIA_REPORTS_KEY, []);
        saveLocal(
          LOCAL_NOTOMEDIA_REPORTS_KEY,
          localReports.filter((r) => r.postId !== post.id)
        );
        setPosts((prev) => {
          const next = prev.filter((p) => p.id !== post.id);
          saveLocal(LOCAL_SOCIAL_POSTS_KEY, next);
          return next;
        });
        return { success: true };
      }

      try {
        const { error: repDelErr } = await supabase
          .from('notomedia_reports')
          .delete()
          .eq('post_id', post.id);
        if (repDelErr && !isMissingSchemaError(repDelErr, 'notomedia_reports')) {
          throw repDelErr;
        }

        const { error: postDelErr } = await supabase
          .from('social_posts')
          .delete()
          .eq('id', post.id);
        if (postDelErr) throw postDelErr;

        const pathsToDelete = new Set<string>();
        if (post.imagePath) pathsToDelete.add(post.imagePath);
        (post.mediaPaths || []).forEach((p) => {
          if (p) pathsToDelete.add(p);
        });
        (post.mediaUrls || []).forEach((url) => {
          const extracted = extractStoragePathFromPublicUrl(url);
          if (extracted) pathsToDelete.add(extracted);
        });
        if (post.imageUrl) {
          const extracted = extractStoragePathFromPublicUrl(post.imageUrl);
          if (extracted) pathsToDelete.add(extracted);
        }

        if (pathsToDelete.size > 0) {
          await supabase.storage.from('social-uploads').remove(Array.from(pathsToDelete));
        }

        setPosts((prev) => prev.filter((p) => p.id !== post.id));
        void fetchAchievementMetrics(post.userId);
        return { success: true };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Gagal menghapus permanen postingan.' };
      }
    },
    [fetchAchievementMetrics, isCloudReady, user]
  );

  // Admin: Fetch quarantined comments (moderation_status = 'quarantined') with author profile & parent post preview
  const fetchQuarantinedComments = useCallback(async (): Promise<AdminQuarantinedComment[]> => {
    if (!user || !checkIsAdmin(user.email)) return [];

    const buildPostPreview = (postRow: {
      post_type?: string | null;
      content?: string | null;
      youtube_video_id?: string | null;
      note_tag?: string | null;
    } | null): string => {
      if (!postRow) return 'Postingan tidak ditemukan';
      const pType: SocialPostType = postRow.post_type === 'photo' ? 'photo' : 'note';
      const rawContent = String(postRow.content ?? '');
      const parsed = parseNotomediaContent(rawContent, pType);
      const plain = stripNotomediaHtmlToPlainText(rawContent).trim();
      if (plain) {
        return plain.length > 140 ? `${plain.slice(0, 140)}...` : plain;
      }
      if (parsed.poll?.question) {
        return `Polling: ${parsed.poll.question}`.slice(0, 140);
      }
      if (postRow.youtube_video_id || parsed.embeddedYoutubeVideoId) {
        return 'Postingan Video YouTube';
      }
      return pType === 'photo'
        ? 'Postingan Foto'
        : `Kartu Catatan${postRow.note_tag ? ` (${postRow.note_tag})` : ''}`;
    };

    const formatCommentText = (rawText: string): string => {
      const parsed = parseReplyMarker(rawText);
      const clean = parsed.cleanContent || rawText;
      return parsed.replyToUsername ? `@${parsed.replyToUsername} ${clean}`.trim() : clean;
    };

    if (!isCloudReady || !supabase) {
      const localPosts = loadLocal<SocialPost[]>(LOCAL_SOCIAL_POSTS_KEY, []);
      const results: AdminQuarantinedComment[] = [];
      localPosts.forEach((post) => {
        const preview = buildPostPreview({
          post_type: post.postType,
          content: post.content,
          youtube_video_id: post.youtubeVideoId ?? null,
          note_tag: post.noteTag ?? null,
        });
        (post.comments || []).forEach((comment) => {
          if (comment.moderationStatus !== 'quarantined') return;
          const fb = fallbackProfile(comment.userId);
          results.push({
            id: comment.id,
            postId: post.id,
            userId: comment.userId,
            authorName: comment.author?.displayName || fb.displayName,
            authorUsername: comment.author?.username || fb.username,
            content: formatCommentText(comment.content),
            moderationReason: comment.moderationReason ?? null,
            createdAt: comment.createdAt,
            postPreview: preview,
          });
        });
      });
      return results
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 100);
    }

    try {
      const { data: commentRows, error: commentErr } = await supabase
        .from('social_comments')
        .select('*')
        .eq('moderation_status', 'quarantined')
        .order('created_at', { ascending: false })
        .limit(100);

      if (commentErr) {
        if (isMissingSchemaError(commentErr, 'moderation_status')) {
          return [];
        }
        throw commentErr;
      }

      const rows = commentRows || [];
      if (rows.length === 0) return [];

      const userIds = Array.from(new Set(rows.map((r: any) => String(r.user_id))));
      const postIds = Array.from(new Set(rows.map((r: any) => String(r.post_id))));

      const [profilesRes, postsRes] = await Promise.all([
        supabase
          .from('social_profiles')
          .select('id, display_name, username')
          .in('id', userIds),
        supabase
          .from('social_posts')
          .select('id, post_type, content, youtube_video_id, note_tag')
          .in('id', postIds),
      ]);

      const profileById = new Map<string, { displayName: string; username: string }>();
      (profilesRes.data || []).forEach((p: any) => {
        const pid = String(p.id);
        const fb = fallbackProfile(pid);
        profileById.set(pid, {
          displayName: String(p.display_name || fb.displayName),
          username: String(p.username || fb.username),
        });
      });

      const postById = new Map<string, any>();
      (postsRes.data || []).forEach((p: any) => {
        postById.set(String(p.id), p);
      });

      return rows.map((row: any) => {
        const uid = String(row.user_id);
        const pid = String(row.post_id);
        const prof = profileById.get(uid) || fallbackProfile(uid);
        const parentPost = postById.get(pid) || null;
        return {
          id: String(row.id),
          postId: pid,
          userId: uid,
          authorName: prof.displayName,
          authorUsername: prof.username,
          content: formatCommentText(String(row.content ?? '')),
          moderationReason:
            typeof row.moderation_reason === 'string' && row.moderation_reason.trim()
              ? row.moderation_reason.trim()
              : null,
          createdAt: row.created_at || new Date().toISOString(),
          postPreview: buildPostPreview(parentPost),
        };
      });
    } catch (err) {
      console.warn('Failed to load quarantined comments:', err);
      return [];
    }
  }, [isCloudReady, user]);

  // Admin: Restore a quarantined comment ("Pulihkan")
  const restoreQuarantinedComment = useCallback(
    async (commentId: string): Promise<{ success: boolean; error?: string }> => {
      if (!user || !checkIsAdmin(user.email)) {
        return { success: false, error: 'Akses ditolak: hanya Primary Admin.' };
      }

      if (!isCloudReady || !supabase) {
        setPosts((prev) => {
          const next = prev.map((p) => ({
            ...p,
            comments: p.comments.map((c) =>
              c.id === commentId
                ? { ...c, moderationStatus: 'approved' as const, moderationReason: null }
                : c
            ),
          }));
          saveLocal(LOCAL_SOCIAL_POSTS_KEY, next);
          return next;
        });
        return { success: true };
      }

      try {
        const { error: upErr } = await supabase
          .from('social_comments')
          .update({
            moderation_status: 'approved',
            moderation_reason: null,
          })
          .eq('id', commentId);

        if (upErr) throw upErr;

        setPosts((prev) =>
          prev.map((p) => ({
            ...p,
            comments: p.comments.map((c) =>
              c.id === commentId
                ? { ...c, moderationStatus: 'approved', moderationReason: null }
                : c
            ),
          }))
        );
        return { success: true };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Gagal memulihkan komentar.' };
      }
    },
    [isCloudReady, user]
  );

  // Admin: Permanently delete a quarantined comment from social_comments and update posts state
  const permanentlyDeleteQuarantinedComment = useCallback(
    async (commentId: string): Promise<{ success: boolean; error?: string }> => {
      if (!user || !checkIsAdmin(user.email)) {
        return { success: false, error: 'Akses ditolak: hanya Primary Admin.' };
      }

      if (!isCloudReady || !supabase) {
        setPosts((prev) => {
          const next = prev.map((p) => ({
            ...p,
            comments: p.comments.filter((c) => c.id !== commentId),
          }));
          saveLocal(LOCAL_SOCIAL_POSTS_KEY, next);
          return next;
        });
        return { success: true };
      }

      try {
        const { error: delErr } = await supabase
          .from('social_comments')
          .delete()
          .eq('id', commentId);

        if (delErr) throw delErr;

        setPosts((prev) =>
          prev.map((p) => ({
            ...p,
            comments: p.comments.filter((c) => c.id !== commentId),
          }))
        );
        return { success: true };
      } catch (err: any) {
        return {
          success: false,
          error: err?.message || 'Gagal menghapus komentar secara permanen.',
        };
      }
    },
    [isCloudReady, user]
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

  const refreshAllProfiles = useCallback(async () => {
    if (!user) return;
    setAchievementMetricsByUser({});

    if (!isCloudReady || !supabase) {
      const localProfiles = loadLocal<Record<string, SocialProfile>>(LOCAL_SOCIAL_PROFILES_KEY, {});
      const list = Object.values(localProfiles).map((p) => {
        const parsed = parseProfileBioAndBadges(p.bio);
        return {
          ...p,
          bio: parsed.cleanBio,
          equippedBadges: p.equippedBadges ?? parsed.equippedBadges,
        };
      });
      setAllProfiles(list);
      const byId = new Map(list.map((p) => [p.id, p]));
      const mine = byId.get(user.id);
      if (mine) setMyProfile(mine);
      setPosts((prev) =>
        prev.map((post) => ({
          ...post,
          author: byId.get(post.userId) || post.author,
          comments: post.comments.map((c) => ({
            ...c,
            author: byId.get(c.userId) || c.author,
          })),
        }))
      );
      await fetchAchievementMetrics(user.id);
      return;
    }

    try {
      const { data } = await supabase
        .from('social_profiles')
        .select('*')
        .order('updated_at', { ascending: false })
        .limit(300);

      if (Array.isArray(data)) {
        const mapped = data.map(mapProfileRow);
        setAllProfiles(mapped);
        const byId = new Map(mapped.map((p) => [p.id, p]));
        const mine = byId.get(user.id);
        if (mine) setMyProfile(mine);
        setPosts((prev) =>
          prev.map((post) => ({
            ...post,
            author: byId.get(post.userId) || post.author,
            comments: post.comments.map((c) => ({
              ...c,
              author: byId.get(c.userId) || c.author,
            })),
          }))
        );
      }

      await Promise.all([loadFeed(true), fetchAchievementMetrics(user.id)]);
    } catch (err) {
      console.warn('Failed to refresh all Notomedia profiles:', err);
    }
  }, [fetchAchievementMetrics, isCloudReady, loadFeed, user]);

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
    youtubeFilter,
    setYoutubeFilter,
    botFilter,
    setBotFilter,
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
    refreshAllProfiles,
    fetchMemberProfileAndPosts,
    ensurePostLoaded,
    createPost,
    deletePost,
    toggleLike,
    votePoll,
    addComment,
    syncCommentById,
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
    reportPost,
    fetchQuarantinedAndReportedPosts,
    restoreQuarantinedPost,
    permanentlyDeleteReportedPost,
    fetchQuarantinedComments,
    restoreQuarantinedComment,
    permanentlyDeleteQuarantinedComment,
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
    allProfiles,
    profilesByUsername,
    profilesById,
    notifications,
    unreadNotificationCount,
    loadingNotifications,
    refreshNotifications: loadNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    followingIds,
    toggleFollow,
    getFollowStats,
    botNotifySubscribed,
    toggleBotNotifySubscription,
  };
}
