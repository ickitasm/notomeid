/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  Feather,
  Search,
  Home,
  Inbox,
  User as UserIcon,
  RefreshCw,
  X,
  Plus,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { AppUser } from '../../hooks/useAuth';
import { NotomediaInboxItem, SocialNoteTag, SocialPost, SocialProfile } from '../../types';
import { BrandLogo } from '../Brand/BrandLogo';
import { useNotomedia } from '../../hooks/useNotomedia';
import { PostCard } from './PostCard';
import { PostComposerModal } from './PostComposerModal';
import { SocialProfileView } from './SocialProfileView';
import { NotomediaInboxView } from './NotomediaInboxView';

interface NotomediaPortalViewProps {
  user: AppUser | null;
  onReturnToNotomee: () => void;
  onSavePostToNotes: (post: SocialPost) => void;
}

const EDITORIAL_TAGS: SocialNoteTag[] = ['Catatan', 'Kutipan', 'Momen', 'Ulasan'];

export const NotomediaPortalView: React.FC<NotomediaPortalViewProps> = ({
  user,
  onReturnToNotomee,
  onSavePostToNotes,
}) => {
  const notomedia = useNotomedia(user, true);

  const [portalTab, setPortalTab] = useState<'feed' | 'inbox' | 'profile'>('feed');
  const [composerOpen, setComposerOpen] = useState(false);

  // Member profile drill-down when clicking another member's name/avatar
  const [viewedProfile, setViewedProfile] = useState<SocialProfile | null>(null);
  const [viewedPosts, setViewedPosts] = useState<SocialPost[]>([]);
  const [loadingMemberProfile, setLoadingMemberProfile] = useState(false);

  // Jump-to-post highlight & auto-expanded comments when navigating from Inbox
  const [highlightedPostId, setHighlightedPostId] = useState<string | null>(null);
  const [expandCommentsState, setExpandCommentsState] = useState<{
    postId: string;
    token: number;
  } | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
  }, []);

  const handleSelectAuthor = useCallback(
    async (targetUserId: string) => {
      if (user && targetUserId === user.id) {
        setViewedProfile(null);
        setPortalTab('profile');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      setPortalTab('profile');
      setLoadingMemberProfile(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });

      try {
        const res = await notomedia.fetchMemberProfileAndPosts(targetUserId);
        setViewedProfile(res.profile);
        setViewedPosts(res.posts);
      } finally {
        setLoadingMemberProfile(false);
      }
    },
    [notomedia, user]
  );

  // Clicking Feed tab switches to Feed, or refreshes + scrolls to top when already on Feed
  const handleFeedTabClick = useCallback(() => {
    const alreadyOnFeed = portalTab === 'feed' && !viewedProfile;
    setViewedProfile(null);
    setPortalTab('feed');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (alreadyOnFeed) {
      void notomedia.refreshFeed();
    }
  }, [notomedia, portalTab, viewedProfile]);

  const handleInboxTabClick = useCallback(() => {
    setViewedProfile(null);
    setPortalTab('inbox');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    void notomedia.refreshInbox();
  }, [notomedia]);

  const handleProfileTabClick = useCallback(() => {
    setViewedProfile(null);
    setPortalTab('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleBackToFeed = () => {
    setViewedProfile(null);
    setPortalTab('feed');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveToNotes = (post: SocialPost) => {
    onSavePostToNotes(post);
    showToast('success', 'Tersimpan ke Catatan');
  };

  const handleTagFilterClick = (tag: SocialNoteTag) => {
    notomedia.setTagFilter((prev) => (prev === tag ? null : tag));
    if (portalTab !== 'feed') {
      setViewedProfile(null);
      setPortalTab('feed');
    }
  };

  const handleSelectInboxItem = useCallback(
    async (item: NotomediaInboxItem) => {
      notomedia.markInboxItemRead(item.id);

      if (!item.postId || item.kind === 'log_post_deleted') {
        return;
      }

      notomedia.setSearchQuery('');
      notomedia.setTagFilter(null);

      const loadedPost = await notomedia.ensurePostLoaded(item.postId);
      if (!loadedPost) {
        showToast('error', 'Postingan tersebut sudah dihapus atau tidak tersedia.');
        return;
      }

      setViewedProfile(null);
      setPortalTab('feed');
      setHighlightedPostId(item.postId);

      if (item.kind === 'social_comment' || item.kind === 'social_reply') {
        setExpandCommentsState({ postId: item.postId, token: Date.now() });
      }

      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedPostId(null);
      }, 2400);

      const targetId = item.postId;
      window.setTimeout(() => {
        const el = document.getElementById(`notomedia-post-${targetId}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
    },
    [notomedia, showToast]
  );

  const handleUpdateProfileWithToast = async (input: {
    displayName: string;
    username: string;
    bio: string;
    avatarFile?: File | null;
  }) => {
    const res = await notomedia.updateProfile(input);
    if (res.success) {
      showToast('success', 'Profil Notomedia diperbarui');
    }
    return res;
  };

  const handleDeletePostWithToast = async (post: SocialPost) => {
    const res = await notomedia.deletePost(post);
    if (res.success) {
      setViewedPosts((prev) => prev.filter((p) => p.id !== post.id));
      showToast('success', 'Postingan dihapus');
    } else if (res.error) {
      showToast('error', res.error);
    }
    return res;
  };

  const handleToggleLike = (postId: string) => {
    const target = viewedPosts.find((p) => p.id === postId);
    setViewedPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              likedByMe: !p.likedByMe,
              likesCount: Math.max(0, p.likesCount + (p.likedByMe ? -1 : 1)),
            }
          : p
      )
    );
    void notomedia.toggleLike(postId, target?.likedByMe);
  };

  const handleAddComment = async (postId: string, content: string) => {
    const res = await notomedia.addComment(postId, content);
    if (res.success && res.comment) {
      const created = res.comment;
      setViewedPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                comments: [...p.comments, created],
              }
            : p
        )
      );
    }
    return res;
  };

  const handleDeleteComment = async (commentId: string, postId: string) => {
    const res = await notomedia.deleteComment(commentId, postId);
    if (res.success) {
      setViewedPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, comments: p.comments.filter((c) => c.id !== commentId) }
            : p
        )
      );
    }
    return res;
  };

  const isViewingOwnProfile =
    portalTab === 'profile' && (!viewedProfile || (user && viewedProfile.id === user.id));

  const activeProfileData: SocialProfile | null = isViewingOwnProfile
    ? notomedia.myProfile
    : viewedProfile;

  const activeProfilePosts: SocialPost[] = isViewingOwnProfile
    ? notomedia.posts.filter((p) => user && p.userId === user.id)
    : viewedPosts;

  const unreadCount = notomedia.unreadInboxCount;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#2B241E]">
      {/* Desktop & Tablet Standalone Portal Header (>= 768px) — Top-Left BrandLogo + Center 3-Tab Nav Only */}
      <header className="hidden md:flex sticky top-0 z-30 h-16 border-b border-[#D9CEBF] bg-[#FAF7F2]/95 backdrop-blur-md">
        <div className="max-w-5xl mx-auto w-full px-6 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
          {/* Left: Clean BrandLogo Notomedia (click returns to Notomee) */}
          <button
            type="button"
            onClick={onReturnToNotomee}
            title="Klik untuk kembali ke Notomee"
            aria-label="Kembali ke Notomee"
            className="justify-self-start flex items-center group text-left cursor-pointer active:scale-95 transition-transform shrink-0"
          >
            <BrandLogo size="sm" brandName="Notomedia" />
          </button>

          {/* Center: 3-Tab Navigation (Feed | Inbox | Profil Saya) */}
          <nav
            aria-label="Navigasi Portal Notomedia"
            className="justify-self-center flex items-center gap-1 p-1 rounded-[2px] border border-[#D9CEBF] bg-[#FFFDF9]"
          >
            <button
              type="button"
              onClick={handleFeedTabClick}
              title={portalTab === 'feed' ? 'Klik untuk menyegarkan Feed' : 'Buka Feed'}
              className={`min-h-[38px] px-4 rounded-[2px] text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                portalTab === 'feed'
                  ? 'bg-[#C85A32]/12 text-[#C85A32] border border-[#C85A32]/40'
                  : 'text-[#6F645A] hover:text-[#2B241E] border border-transparent'
              }`}
            >
              {portalTab === 'feed' && notomedia.loadingPosts ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Home className="w-4 h-4" />
              )}
              <span>Feed</span>
            </button>

            <button
              type="button"
              onClick={handleInboxTabClick}
              className={`min-h-[38px] px-4 rounded-[2px] text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                portalTab === 'inbox'
                  ? 'bg-[#C85A32]/12 text-[#C85A32] border border-[#C85A32]/40'
                  : 'text-[#6F645A] hover:text-[#2B241E] border border-transparent'
              }`}
            >
              <Inbox className="w-4 h-4" />
              <span>Inbox</span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 min-w-[20px] rounded-[2px] bg-[#C85A32] text-white text-[10px] font-mono font-bold tabular-nums leading-none text-center">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleProfileTabClick}
              className={`min-h-[38px] px-4 rounded-[2px] text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                portalTab === 'profile'
                  ? 'bg-[#C85A32]/12 text-[#C85A32] border border-[#C85A32]/40'
                  : 'text-[#6F645A] hover:text-[#2B241E] border border-transparent'
              }`}
            >
              <UserIcon className="w-4 h-4" />
              <span>Profil Saya</span>
            </button>
          </nav>

          {/* Right Spacer (No Profile Menu inside Notomedia) */}
          <div aria-hidden="true" />
        </div>
      </header>

      {/* Mobile Top Bar (< 768px) — Clean BrandLogo Only (No Profile Menu) */}
      <header className="md:hidden sticky top-0 z-30 h-16 border-b border-[#D9CEBF] bg-[#FAF7F2]/95 backdrop-blur-md">
        <div className="px-4 h-full flex items-center justify-start">
          <button
            type="button"
            onClick={onReturnToNotomee}
            aria-label="Kembali ke Notomee"
            className="flex items-center text-left group cursor-pointer active:scale-95 transition-transform shrink-0"
          >
            <BrandLogo size="sm" brandName="Notomedia" />
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-7 pb-32 md:pb-16">
        {portalTab === 'feed' ? (
          <div className="space-y-4">
            {/* Minimalist Feed Filter Card (Search Input + Tag Chips Only) */}
            <section className="bg-[#FFFDF9] border border-[#E0D7CB] rounded-[2px] p-3.5 sm:p-4 space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-[#8F8275] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={notomedia.searchQuery}
                  onChange={(e) => notomedia.setSearchQuery(e.target.value)}
                  placeholder="Cari isi postingan, nama, atau @username"
                  className="w-full min-h-[44px] pl-9 pr-9 py-2 rounded-[2px] border border-[#D9CEBF] bg-[#FAF7F2] text-sm text-[#2B241E] placeholder-[#8F8275] focus:outline-hidden focus:border-[#C85A32] focus:bg-[#FFFDF9]"
                />
                {notomedia.searchQuery && (
                  <button
                    type="button"
                    onClick={() => notomedia.setSearchQuery('')}
                    aria-label="Hapus pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#8F8275] hover:text-[#2B241E] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {EDITORIAL_TAGS.map((tag) => {
                  const active = notomedia.tagFilter === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleTagFilterClick(tag)}
                      className={`px-2.5 py-1 rounded-[2px] border text-[11px] font-mono font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                        active
                          ? 'border-[#C85A32] bg-[#C85A32] text-white'
                          : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#6F645A] hover:border-[#C85A32]/60 hover:text-[#2B241E]'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}

                {notomedia.tagFilter && (
                  <button
                    type="button"
                    onClick={() => notomedia.setTagFilter(null)}
                    className="px-2 py-1 text-xs font-medium text-[#C85A32] hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
            </section>

            {/* Subtle Top Sync Indicator when Refreshing Existing Feed */}
            {notomedia.loadingPosts && notomedia.posts.length > 0 && (
              <div className="flex items-center justify-center gap-2 py-1 text-xs font-mono text-[#7B6F63]">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#C85A32]" />
                <span>Menyegarkan Feed...</span>
              </div>
            )}

            {/* Error State */}
            {notomedia.error && (
              <div className="p-4 rounded-[2px] border border-rose-300 bg-rose-50 flex items-center justify-between gap-3 text-sm text-rose-800">
                <div className="flex items-center gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{notomedia.error}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void notomedia.refreshFeed()}
                  className="px-3 py-1.5 rounded-[2px] border border-rose-300 bg-white text-xs font-semibold hover:bg-rose-100 cursor-pointer shrink-0"
                >
                  Coba Lagi
                </button>
              </div>
            )}

            {/* Feed Stream */}
            {notomedia.loadingPosts && notomedia.posts.length === 0 ? (
              <div className="space-y-4">
                {[1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="bg-[#FFFDF9] border border-[#E0D7CB] rounded-[2px] p-5 space-y-3 animate-pulse"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-[2px] bg-[#EAE2D8]" />
                      <div className="space-y-1.5 flex-1">
                        <div className="h-3.5 w-40 bg-[#EAE2D8] rounded-[2px]" />
                        <div className="h-3 w-24 bg-[#F2ECE3] rounded-[2px]" />
                      </div>
                    </div>
                    <div className="h-16 bg-[#F4ECE3] rounded-[2px]" />
                  </div>
                ))}
              </div>
            ) : notomedia.posts.length === 0 ? (
              <div className="bg-[#FFFDF9] border border-[#E0D7CB] rounded-[2px] p-10 text-center space-y-3">
                <p className="text-base font-bold text-[#2B241E]">
                  Belum ada postingan yang cocok
                </p>
                <p className="text-sm text-[#7B6F63] max-w-md mx-auto">
                  {notomedia.searchQuery || notomedia.tagFilter
                    ? 'Ubah filter atau kata kunci pencarian untuk melihat postingan lain.'
                    : 'Jadilah yang pertama membagikan momen foto atau kartu catatan di ruang Notomedia.'}
                </p>
                <div className="pt-1 flex items-center justify-center gap-2">
                  {(notomedia.searchQuery || notomedia.tagFilter) && (
                    <button
                      type="button"
                      onClick={() => {
                        notomedia.setSearchQuery('');
                        notomedia.setTagFilter(null);
                      }}
                      className="min-h-[44px] px-4 py-2 rounded-[2px] border border-[#D9CEBF] bg-[#FAF7F2] text-sm font-medium text-[#2B241E] cursor-pointer"
                    >
                      Reset Filter
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setComposerOpen(true)}
                    className="min-h-[44px] px-4 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Feather className="w-4 h-4" />
                    <span>Buat Postingan</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {notomedia.posts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    currentUserId={user?.id}
                    isAuthorAdmin={notomedia.isAuthorAdmin}
                    isHighlighted={highlightedPostId === post.id}
                    expandCommentsToken={
                      expandCommentsState?.postId === post.id
                        ? expandCommentsState.token
                        : undefined
                    }
                    onToggleLike={notomedia.toggleLike}
                    onAddComment={notomedia.addComment}
                    onDeleteComment={notomedia.deleteComment}
                    onDeletePost={handleDeletePostWithToast}
                    onSaveToNotes={handleSaveToNotes}
                    onSelectAuthor={handleSelectAuthor}
                    onSelectTag={handleTagFilterClick}
                  />
                ))}

                {notomedia.hasMore && (
                  <div className="pt-2 flex justify-center">
                    <button
                      type="button"
                      onClick={() => void notomedia.loadMore()}
                      disabled={notomedia.loadingMore}
                      className="min-h-[44px] px-6 py-2.5 rounded-[2px] border border-[#D9CEBF] bg-[#FFFDF9] hover:border-[#C85A32] text-sm font-semibold text-[#2B241E] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {notomedia.loadingMore ? 'Memuat postingan...' : 'Muat lebih banyak'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : portalTab === 'inbox' ? (
          <NotomediaInboxView
            items={notomedia.inboxItems}
            unreadCount={notomedia.unreadInboxCount}
            loading={notomedia.loadingInbox}
            isAuthorAdmin={notomedia.isAuthorAdmin}
            onRefresh={() => void notomedia.refreshInbox()}
            onMarkAllRead={notomedia.markAllInboxRead}
            onSelectItem={(item) => void handleSelectInboxItem(item)}
          />
        ) : activeProfileData ? (
          <SocialProfileView
            profile={activeProfileData}
            posts={activeProfilePosts}
            isOwnProfile={Boolean(isViewingOwnProfile)}
            currentUserId={user?.id}
            loading={loadingMemberProfile}
            isAuthorAdmin={notomedia.isAuthorAdmin}
            onBackToFeed={handleBackToFeed}
            onUpdateProfile={handleUpdateProfileWithToast}
            onToggleLike={handleToggleLike}
            onAddComment={handleAddComment}
            onDeleteComment={handleDeleteComment}
            onDeletePost={handleDeletePostWithToast}
            onSaveToNotes={handleSaveToNotes}
            onSelectAuthor={handleSelectAuthor}
            onSelectTag={handleTagFilterClick}
            onOpenComposer={() => setComposerOpen(true)}
          />
        ) : (
          <div className="bg-[#FFFDF9] border border-[#E0D7CB] rounded-[2px] p-10 text-center text-sm text-[#7B6F63]">
            {notomedia.initializingProfile || loadingMemberProfile
              ? 'Menyiapkan profil Notomedia...'
              : 'Profil belum tersedia.'}
          </div>
        )}
      </main>

      {/* Bottom-Right Floating Create Post Action Button (Raised at bottom-20 on mobile) */}
      <button
        type="button"
        onClick={() => setComposerOpen(true)}
        aria-label="Buat postingan baru"
        title="Buat postingan baru"
        className="fixed bottom-20 md:bottom-8 right-4 sm:right-6 md:right-8 z-30 w-14 h-14 rounded-full bg-[#C85A32] hover:bg-[#B24E29] active:scale-95 text-white shadow-lg border border-[#A84824] flex items-center justify-center transition-all cursor-pointer touch-manipulation"
      >
        <Plus className="w-6 h-6 stroke-[2.5]" />
      </button>

      {/* Mobile Bottom Navigation (< 768px): 3 Tabs (Feed | Inbox | Profil Saya) */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FAF7F2]/95 backdrop-blur-xl border-t border-[#D9CEBF] safe-area-pb select-none shadow-lg">
        <nav className="grid grid-cols-3 items-center h-16 max-w-md mx-auto px-2">
          <button
            type="button"
            onClick={handleFeedTabClick}
            className={`flex flex-col items-center justify-center min-h-[48px] py-1 transition-all cursor-pointer ${
              portalTab === 'feed' ? 'text-[#C85A32] font-bold' : 'text-[#594E44] font-semibold'
            }`}
          >
            {portalTab === 'feed' && notomedia.loadingPosts ? (
              <RefreshCw className="w-5 h-5 animate-spin" />
            ) : (
              <Home className="w-5 h-5" />
            )}
            <span className="text-[11px] mt-1">Feed</span>
          </button>

          <button
            type="button"
            onClick={handleInboxTabClick}
            className={`relative flex flex-col items-center justify-center min-h-[48px] py-1 transition-all cursor-pointer ${
              portalTab === 'inbox' ? 'text-[#C85A32] font-bold' : 'text-[#594E44] font-semibold'
            }`}
          >
            <div className="relative">
              <Inbox className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-[2px] bg-[#C85A32] text-white text-[9px] font-mono font-bold tabular-nums flex items-center justify-center leading-none border border-[#FAF7F2]">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </div>
            <span className="text-[11px] mt-1">Inbox</span>
          </button>

          <button
            type="button"
            onClick={handleProfileTabClick}
            className={`flex flex-col items-center justify-center min-h-[48px] py-1 transition-all cursor-pointer ${
              portalTab === 'profile' ? 'text-[#C85A32] font-bold' : 'text-[#594E44] font-semibold'
            }`}
          >
            <UserIcon className="w-5 h-5" />
            <span className="text-[11px] mt-1">Profil Saya</span>
          </button>
        </nav>
      </div>

      {/* Post Composer Modal */}
      <PostComposerModal
        isOpen={composerOpen}
        onClose={() => setComposerOpen(false)}
        onCreatePost={notomedia.createPost}
      />

      {/* Non-blocking Feedback Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed top-20 right-4 sm:right-6 z-50 px-4 py-3 rounded-[2px] border shadow-lg flex items-center gap-2.5 text-sm font-medium animate-in fade-in duration-150 ${
            toast.type === 'success'
              ? 'bg-[#FFFDF9] border-[#5B7A58] text-[#2B241E]'
              : 'bg-rose-50 border-rose-300 text-rose-800'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#5B7A58] shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
};
