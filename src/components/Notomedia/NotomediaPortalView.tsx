/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useCallback, useEffect } from 'react';
import {
  Feather,
  Search,
  Home,
  User as UserIcon,
  ArrowLeft,
  RefreshCw,
  X,
  Plus,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { AppUser } from '../../hooks/useAuth';
import { SocialNoteTag, SocialPost, SocialProfile } from '../../types';
import { BrandLogo } from '../Brand/BrandLogo';
import { ProfileMenu } from '../Navigation';
import { useNotomedia } from '../../hooks/useNotomedia';
import { PostCard } from './PostCard';
import { PostComposerModal } from './PostComposerModal';
import { SocialProfileView } from './SocialProfileView';

interface NotomediaPortalViewProps {
  user: AppUser | null;
  isPrimaryAdmin: boolean;
  unreadEventCount: number;
  onReturnToNotomee: () => void;
  onOpenSettings: () => void;
  onOpenAdminPanel?: () => void;
  onOpenUpdateLogs?: () => void;
  onOpenEventInbox?: () => void;
  onSignOut?: () => void;
  onSavePostToNotes: (post: SocialPost) => void;
}

const EDITORIAL_TAGS: SocialNoteTag[] = ['Catatan', 'Kutipan', 'Momen', 'Ulasan'];

export const NotomediaPortalView: React.FC<NotomediaPortalViewProps> = ({
  user,
  isPrimaryAdmin,
  unreadEventCount,
  onReturnToNotomee,
  onOpenSettings,
  onOpenAdminPanel,
  onOpenUpdateLogs,
  onOpenEventInbox,
  onSignOut,
  onSavePostToNotes,
}) => {
  const notomedia = useNotomedia(user, true);

  const [portalTab, setPortalTab] = useState<'feed' | 'profile'>('feed');
  const [composerOpen, setComposerOpen] = useState(false);

  // Member profile drill-down when clicking another member's name/avatar
  const [viewedProfile, setViewedProfile] = useState<SocialProfile | null>(null);
  const [viewedPosts, setViewedPosts] = useState<SocialPost[]>([]);
  const [loadingMemberProfile, setLoadingMemberProfile] = useState(false);

  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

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

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#2B241E]">
      {/* Desktop & Tablet Standalone Portal Header (>= 768px) */}
      <header className="hidden md:flex sticky top-0 z-30 h-16 border-b border-[#D9CEBF] bg-[#FAF7F2]/95 backdrop-blur-md">
        <div className="max-w-5xl mx-auto w-full px-6 flex items-center justify-between gap-4">
          {/* Left: BrandLogo Notomedia + Return Cue to Notomee */}
          <button
            type="button"
            onClick={onReturnToNotomee}
            title="Klik untuk kembali ke ruang pribadi Notomee"
            aria-label="Kembali ke Notomee"
            className="flex items-center gap-2 group text-left cursor-pointer active:scale-95 transition-transform shrink-0"
          >
            <BrandLogo size="sm" brandName="Notomedia" showSubtitle subtitleText="← Kembali ke Notomee" />
          </button>

          {/* Center: Focused Feed / Profil Saya Navigation */}
          <nav
            aria-label="Navigasi Portal Notomedia"
            className="flex items-center gap-1 p-1 rounded-[2px] border border-[#D9CEBF] bg-[#FFFDF9]"
          >
            <button
              type="button"
              onClick={() => {
                setViewedProfile(null);
                setPortalTab('feed');
              }}
              className={`min-h-[38px] px-4 rounded-[2px] text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                portalTab === 'feed'
                  ? 'bg-[#C85A32]/12 text-[#C85A32] border border-[#C85A32]/40'
                  : 'text-[#6F645A] hover:text-[#2B241E] border border-transparent'
              }`}
            >
              <Home className="w-4 h-4" />
              <span>Beranda Feed</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setViewedProfile(null);
                setPortalTab('profile');
              }}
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

          {/* Right: Quick Return + Shared ProfileMenu (No Theme Toggle inside Notomedia) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onReturnToNotomee}
              className="hidden lg:inline-flex items-center gap-1.5 h-9 px-3 rounded-[2px] border border-[#D9CEBF] bg-[#FFFDF9] hover:border-[#C85A32]/60 text-xs font-semibold text-[#6F645A] hover:text-[#2B241E] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#C85A32]" />
              <span>Ke Notomee</span>
            </button>

            <ProfileMenu
              user={user}
              isPrimaryAdmin={isPrimaryAdmin}
              onOpenAdminPanel={onOpenAdminPanel}
              onOpenUpdateLogs={onOpenUpdateLogs}
              onOpenEventInbox={onOpenEventInbox}
              unreadEventCount={unreadEventCount}
              onOpenSettings={onOpenSettings}
              onSignOut={onSignOut}
            />
          </div>
        </div>
      </header>

      {/* Mobile Top Bar (< 768px) */}
      <header className="md:hidden sticky top-0 z-30 h-16 border-b border-[#D9CEBF] bg-[#FAF7F2]/95 backdrop-blur-md">
        <div className="px-4 h-full flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onReturnToNotomee}
            aria-label="Kembali ke Notomee"
            className="flex items-center text-left group cursor-pointer active:scale-95 transition-transform shrink-0"
          >
            <BrandLogo size="sm" brandName="Notomedia" showSubtitle subtitleText="← Kembali ke Notomee" />
          </button>

          <ProfileMenu
            user={user}
            isPrimaryAdmin={isPrimaryAdmin}
            onOpenAdminPanel={onOpenAdminPanel}
            onOpenUpdateLogs={onOpenUpdateLogs}
            onOpenEventInbox={onOpenEventInbox}
            unreadEventCount={unreadEventCount}
            onOpenSettings={onOpenSettings}
            onSignOut={onSignOut}
          />
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-8 pb-28 md:pb-16">
        {portalTab === 'feed' ? (
          <div className="space-y-5">
            {/* Editorial Feed Header + Header Create Button */}
            <section className="bg-[#FFFDF9] border border-[#E0D7CB] rounded-[2px] p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold text-[#2B241E] tracking-tight">
                    Notomedia Feed
                  </h1>
                  <p className="text-sm text-[#7B6F63]">
                    Ruang berbagi foto ringan, kutipan, dan catatan singkat sesama anggota
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void notomedia.refreshFeed()}
                    disabled={notomedia.loadingPosts}
                    aria-label="Muat ulang feed"
                    title="Muat ulang feed"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[2px] border border-[#D9CEBF] bg-[#FAF7F2] hover:border-[#C85A32]/60 text-[#6F645A] hover:text-[#2B241E] transition-colors cursor-pointer"
                  >
                    <RefreshCw className={`w-4 h-4 ${notomedia.loadingPosts ? 'animate-spin' : ''}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => setComposerOpen(true)}
                    className="min-h-[44px] px-4 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Feather className="w-4 h-4" />
                    <span>Buat Postingan</span>
                  </button>
                </div>
              </div>

              {/* Filter Bar: Segmented Type + Search + Tag Filters */}
              <div className="space-y-3 pt-1 border-t border-[#EAE2D8]">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2">
                  {/* Segmented Type Filter */}
                  <div className="grid grid-cols-3 p-1 rounded-[2px] border border-[#D9CEBF] bg-[#FAF7F2] shrink-0">
                    {(
                      [
                        { id: 'all', label: 'Semua' },
                        { id: 'photo', label: 'Foto' },
                        { id: 'note', label: 'Catatan' },
                      ] as const
                    ).map((item) => {
                      const active = notomedia.typeFilter === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => notomedia.setTypeFilter(item.id)}
                          className={`min-h-[36px] px-3 rounded-[2px] text-xs font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#FFFDF9] text-[#C85A32] border border-[#C85A32]/40'
                              : 'text-[#6F645A] hover:text-[#2B241E] border border-transparent'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Search Input */}
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[#8F8275] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={notomedia.searchQuery}
                      onChange={(e) => notomedia.setSearchQuery(e.target.value)}
                      placeholder="Cari isi postingan, nama, atau @username..."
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
                </div>

                {/* Clickable Category Tags */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-[#8F8275] mr-1">
                    Label:
                  </span>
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
                      Reset label
                    </button>
                  )}
                </div>
              </div>
            </section>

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
                  {notomedia.searchQuery || notomedia.tagFilter || notomedia.typeFilter !== 'all'
                    ? 'Ubah filter atau kata kunci pencarian untuk melihat postingan lain.'
                    : 'Jadilah yang pertama membagikan momen foto atau kartu catatan di ruang Notomedia.'}
                </p>
                <div className="pt-1 flex items-center justify-center gap-2">
                  {(notomedia.searchQuery || notomedia.tagFilter || notomedia.typeFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        notomedia.setSearchQuery('');
                        notomedia.setTagFilter(null);
                        notomedia.setTypeFilter('all');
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
        ) : activeProfileData ? (
          <SocialProfileView
            profile={activeProfileData}
            posts={activeProfilePosts}
            isOwnProfile={Boolean(isViewingOwnProfile)}
            currentUserId={user?.id}
            loading={loadingMemberProfile}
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

      {/* Bottom-Right Floating Create Post Action Button */}
      <button
        type="button"
        onClick={() => setComposerOpen(true)}
        aria-label="Buat postingan baru"
        title="Buat postingan baru"
        className="fixed bottom-24 md:bottom-8 right-4 sm:right-6 md:right-8 z-30 w-14 h-14 rounded-full bg-[#C85A32] hover:bg-[#B24E29] active:scale-95 text-white shadow-lg border border-[#A84824] flex items-center justify-center transition-all cursor-pointer touch-manipulation"
      >
        <Plus className="w-6 h-6 stroke-[2.5]" />
      </button>

      {/* Compact Mobile Bottom Navigation (< 768px) */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FAF7F2]/95 backdrop-blur-xl border-t border-[#D9CEBF] safe-area-pb select-none shadow-lg">
        <nav className="grid grid-cols-3 items-center h-18 max-w-md mx-auto px-2">
          <button
            type="button"
            onClick={handleBackToFeed}
            className={`flex flex-col items-center justify-center min-h-[54px] py-1 transition-all cursor-pointer ${
              portalTab === 'feed' ? 'text-[#C85A32] font-bold' : 'text-[#594E44] font-semibold'
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[11px] mt-1">Beranda Feed</span>
          </button>

          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="flex flex-col items-center justify-center min-h-[54px] py-1 text-[#C85A32] font-bold cursor-pointer active:scale-95 transition-transform"
          >
            <div className="w-9 h-9 rounded-[2px] bg-[#C85A32] text-white flex items-center justify-center">
              <Feather className="w-4 h-4" />
            </div>
            <span className="text-[11px] mt-0.5">Buat</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setViewedProfile(null);
              setPortalTab('profile');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`flex flex-col items-center justify-center min-h-[54px] py-1 transition-all cursor-pointer ${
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
