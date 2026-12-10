/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  SocialProfile,
  SocialPost,
  SocialComment,
  SocialPostType,
  SocialNoteTag,
} from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { AppUser } from './useAuth';
import {
  compressFeedPhotoToWebP,
  compressAvatarToWebP,
} from '../lib/imageCompression';

const PAGE_SIZE = 10;
const USERNAME_REGEX = /^[a-z0-9_]{3,24}$/;
const LOCAL_SOCIAL_PROFILES_KEY = 'notomedia_profiles_v1';
const LOCAL_SOCIAL_POSTS_KEY = 'notomedia_posts_v1';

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

  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [typeFilter, setTypeFilter] = useState<'all' | SocialPostType>('all');
  const [tagFilter, setTagFilter] = useState<SocialNoteTag | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const offsetRef = useRef(0);
  const myProfileRef = useRef<SocialProfile | null>(null);
  myProfileRef.current = myProfile;

  const isCloudReady = Boolean(isSupabaseConfigured && supabase && user && user.provider !== 'guest');

  // Helper: Enrich raw social_posts rows with profiles, likes, and comments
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
      commentsRows.forEach((c: any) => authorIds.add(String(c.user_id)));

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
      commentsRows.forEach((c: any) => {
        const pid = String(c.post_id);
        const uid = String(c.user_id);
        const list = commentsMap.get(pid) || [];
        list.push({
          id: String(c.id),
          postId: pid,
          userId: uid,
          content: String(c.content ?? ''),
          createdAt: c.created_at || new Date().toISOString(),
          author: profileMap.get(uid) || fallbackProfile(uid),
        });
        commentsMap.set(pid, list);
      });

      return rawRows.map((row) => {
        const pid = String(row.id);
        const uid = String(row.user_id);
        return {
          id: pid,
          userId: uid,
          postType: row.post_type === 'photo' ? 'photo' : 'note',
          content: String(row.content ?? ''),
          imageUrl: row.image_url ?? undefined,
          imagePath: row.image_path ?? undefined,
          noteTag: row.note_tag ?? undefined,
          createdAt: row.created_at || new Date().toISOString(),
          updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
          author: profileMap.get(uid) || fallbackProfile(uid),
          likesCount: likesCountMap.get(pid) || 0,
          likedByMe: likedByMeSet.has(pid),
          comments: commentsMap.get(pid) || [],
        };
      });
    },
    []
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
        setPosts(localPosts);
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

  useEffect(() => {
    if (!enabled || !user) return;
    void ensureMyProfile();
    void loadFeed(true);
  }, [enabled, user, ensureMyProfile, loadFeed]);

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
        };
        setPosts((prev) => {
          const next = [newPost, ...prev];
          saveLocal(LOCAL_SOCIAL_POSTS_KEY, next);
          return next;
        });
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

        const newPost: SocialPost = {
          id: String(inserted.id),
          userId: String(inserted.user_id),
          postType: inserted.post_type === 'photo' ? 'photo' : 'note',
          content: String(inserted.content ?? ''),
          imageUrl: inserted.image_url ?? undefined,
          imagePath: inserted.image_path ?? undefined,
          noteTag: inserted.note_tag ?? undefined,
          createdAt: inserted.created_at || new Date().toISOString(),
          updatedAt: inserted.updated_at || inserted.created_at || new Date().toISOString(),
          author,
          likesCount: 0,
          likedByMe: false,
          comments: [],
        };

        setPosts((prev) => [newPost, ...prev]);
        return { success: true, post: newPost };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Gagal menerbitkan postingan.' };
      }
    },
    [ensureMyProfile, isCloudReady, user]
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
        return { success: true };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Gagal menghapus postingan.' };
      }
    },
    [isCloudReady, user]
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

  // Client-side search filter applied cleanly over loaded posts
  const filteredPosts = posts.filter((post) => {
    if (typeFilter !== 'all' && post.postType !== typeFilter) return false;
    if (tagFilter && post.noteTag !== tagFilter) return false;
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      post.content.toLowerCase().includes(q) ||
      post.author.displayName.toLowerCase().includes(q) ||
      post.author.username.toLowerCase().includes(q) ||
      (post.noteTag && post.noteTag.toLowerCase().includes(q))
    );
  });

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
    refreshFeed: () => loadFeed(true),
    fetchMemberProfileAndPosts,
    createPost,
    deletePost,
    toggleLike,
    addComment,
    deleteComment,
    updateProfile,
  };
}
