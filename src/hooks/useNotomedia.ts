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
} from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { AppUser, checkIsAdmin } from './useAuth';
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

const PAGE_SIZE = 10;
const USERNAME_REGEX = /^[a-z0-9_]{3,24}$/;
const LOCAL_SOCIAL_PROFILES_KEY = 'notomedia_profiles_v1';
const LOCAL_SOCIAL_POSTS_KEY = 'notomedia_posts_v1';
const LOCAL_POLL_VOTES_KEY = 'notomedia_poll_votes_v1';
const LOCAL_PRIMARY_ADMIN_UID_KEY = 'notomedia_primary_admin_uid_v1';
const APP_SETTINGS_PRIMARY_ADMIN_KEY = 'notomedia_primary_admin_id';
const MAX_ACTION_LOGS = 80;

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

function mapProfileRow(row: any): SocialProfile {
  return {
    id: String(row.id),
    username: String(row.username ?? 'anggota'),
    displayName: String(row.display_name ?? 'Anggota Notomee'),
    avatarUrl: row.avatar_url ?? undefined,
    bio: String(row.bio ?? ''),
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

  const [actionLogs, setActionLogs] = useState<Omit<NotomediaInboxItem, 'isRead'>[]>(() =>
    actionLogsKey ? loadLocal(actionLogsKey, []) : []
  );
  const [readInboxIds, setReadInboxIds] = useState<string[]>(() =>
    readInboxKey ? loadLocal(readInboxKey, []) : []
  );

  const offsetRef = useRef(0);
  const myProfileRef = useRef<SocialProfile | null>(null);
  myProfileRef.current = myProfile;

  const isCloudReady = Boolean(isSupabaseConfigured && supabase && user && user.provider !== 'guest');

  // Re-sync local action logs & read IDs when user switches
  useEffect(() => {
    setActionLogs(actionLogsKey ? loadLocal(actionLogsKey, []) : []);
    setReadInboxIds(readInboxKey ? loadLocal(readInboxKey, []) : []);
  }, [actionLogsKey, readInboxKey]);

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
        setMyProfile(localProfiles[user.id]);
        return localProfiles[user.id];
      }
      const now = new Date().toISOString();
      const baseName = user.fullName?.trim() || user.email.split('@')[0] || 'Anggota Notomee';
      const created: SocialProfile = {
        id: user.id,
        username: sanitizeUsernameCandidate(user.email.split('@')[0] || baseName),
        displayName: baseName,
        avatarUrl: user.avatarUrl,
        bio: '',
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

      let insertRes = await supabase
        .from('social_profiles')
        .insert([
          {
            id: user.id,
            username: candidateUsername,
            display_name: displayName,
            avatar_url: user.avatarUrl || null,
            bio: '',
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
              bio: '',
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
        const localPosts = loadLocal<SocialPost[]>(LOCAL_SOCIAL_POSTS_KEY, []);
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
        const hydrated = await hydratePosts(rows, user.id);

        if (reset) {
          setPosts(hydrated);
          offsetRef.current = rows.length;
        } else {
          setPosts((prev) => {
            const existingIds = new Set(prev.map((p) => p.id));
            const uniqueNew = hydrated.filter((p) => !existingIds.has(p.id));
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

  useEffect(() => {
    if (!enabled || !user) return;
    let cancelled = false;
    void syncPrimaryAdminIdentity();
    void ensureMyProfile().then((prof) => {
      if (!cancelled) {
        void loadInboxActivity(prof);
      }
    });
    void loadFeed(true);
    return () => {
      cancelled = true;
    };
  }, [enabled, user, syncPrimaryAdminIdentity, ensureMyProfile, loadFeed, loadInboxActivity]);

  // Fetch another member's profile + their posts
  const fetchMemberProfileAndPosts = useCallback(
    async (targetUserId: string): Promise<{ profile: SocialProfile | null; posts: SocialPost[] }> => {
      if (!isCloudReady || !supabase) {
        const localProfiles = loadLocal<Record<string, SocialProfile>>(LOCAL_SOCIAL_PROFILES_KEY, {});
        const localPosts = loadLocal<SocialPost[]>(LOCAL_SOCIAL_POSTS_KEY, []).filter(
          (p) => p.userId === targetUserId
        );
        return {
          profile: localProfiles[targetUserId] || fallbackProfile(targetUserId),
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
      ]);

      const profile = profRes.data ? mapProfileRow(profRes.data) : fallbackProfile(targetUserId);
      const hydrated = await hydratePosts(postsRes.data || [], user?.id);
      return { profile, posts: hydrated };
    },
    [hydratePosts, isCloudReady, user?.id]
  );

  // Create a new photo or note post
  const createPost = useCallback(
    async (input: {
      postType: SocialPostType;
      content: string;
      noteTag?: SocialNoteTag;
      imageFile?: File | null;
    }): Promise<{ success: boolean; post?: SocialPost; error?: string }> => {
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
        return { success: true, post: newPost };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Gagal menerbitkan postingan.' };
      }
    },
    [ensureMyProfile, isCloudReady, recordActionLog, user]
  );

  // Delete own post (and clean up uploaded WebP from Storage)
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
        return { success: true };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Gagal menghapus postingan.' };
      }
    },
    [isCloudReady, recordActionLog, user]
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

      if (!isCloudReady || !supabase) return;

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
      } catch (err) {
        console.error('Failed to toggle like:', err);
        // Rollback on failure
        setPosts((prev) => applyToggle(prev));
      }
    },
    [isCloudReady, posts, user]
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
        return { success: true, comment: newComment };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Gagal mengirim komentar.' };
      }
    },
    [ensureMyProfile, isCloudReady, user]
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
        return { success: true };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Gagal menghapus komentar.' };
      }
    },
    [isCloudReady, user]
  );

  // Update own profile (Display Name, Username, Bio, 256x256 WebP Avatar)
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
      const cleanBio = input.bio.trim().slice(0, 140);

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

        const { data, error: upErr } = await supabase
          .from('social_profiles')
          .upsert(
            [
              {
                id: user.id,
                display_name: cleanDisplayName,
                username: cleanUsername,
                bio: cleanBio,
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

  // Client-side search filter applied cleanly over loaded posts (plain text + poll + author)
  const filteredPosts = posts.filter((post) => {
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

  // Unified chronological Inbox list (social interactions + personal action logs)
  const inboxItems: NotomediaInboxItem[] = useMemo(() => {
    const readSet = new Set(readInboxIds);
    return [...socialActivityItems, ...actionLogs]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 120)
      .map((item) => ({
        ...item,
        isRead: readSet.has(item.id),
      }));
  }, [actionLogs, readInboxIds, socialActivityItems]);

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
      void loadInboxActivity();
      return loadFeed(true);
    },
    refreshingProfile,
    refreshMyProfile: async () => {
      if (!user) return;
      setRefreshingProfile(true);
      try {
        await Promise.all([ensureMyProfile(), loadFeed(true), loadInboxActivity()]);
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
    isAuthorAdmin,
    inboxItems,
    unreadInboxCount,
    loadingInbox,
    refreshInbox: () => loadInboxActivity(),
    markInboxItemRead,
    markAllInboxRead,
  };
}
