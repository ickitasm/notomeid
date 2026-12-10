/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { ArrowLeft, Edit3, Camera, Loader2, Feather } from 'lucide-react';
import { SocialNoteTag, SocialPost, SocialProfile } from '../../types';
import { AdaptiveModalShell } from '../Common/AdaptiveModalShell';
import {
  compressAvatarToWebP,
  isSafeImageUrl,
  validateImageFile,
} from '../../lib/imageCompression';
import { PostCard } from './PostCard';
import { StatusEmblemBadge } from '../Common/StatusEmblemBadge';

interface SocialProfileViewProps {
  profile: SocialProfile;
  posts: SocialPost[];
  isOwnProfile: boolean;
  currentUserId?: string;
  loading?: boolean;
  isAuthorAdmin: (userId?: string | null, username?: string | null) => boolean;
  onBackToFeed: () => void;
  onUpdateProfile: (input: {
    displayName: string;
    username: string;
    bio: string;
    avatarFile?: File | null;
  }) => Promise<{ success: boolean; profile?: SocialProfile; error?: string }>;
  onToggleLike: (postId: string) => void;
  onAddComment: (postId: string, content: string) => Promise<{ success: boolean; error?: string }>;
  onDeleteComment: (commentId: string, postId: string) => Promise<{ success: boolean; error?: string }>;
  onDeletePost: (post: SocialPost) => Promise<{ success: boolean; error?: string }>;
  onSaveToNotes: (post: SocialPost) => void;
  onSelectAuthor: (userId: string) => void;
  onSelectTag?: (tag: SocialNoteTag) => void;
  onOpenComposer?: () => void;
}

export const SocialProfileView: React.FC<SocialProfileViewProps> = ({
  profile,
  posts,
  isOwnProfile,
  currentUserId,
  loading = false,
  isAuthorAdmin,
  onBackToFeed,
  onUpdateProfile,
  onToggleLike,
  onAddComment,
  onDeleteComment,
  onDeletePost,
  onSaveToNotes,
  onSelectAuthor,
  onSelectTag,
  onOpenComposer,
}) => {
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setUsername(profile.username);
    setBio(profile.bio);
  }, [profile]);

  useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    };
  }, [avatarPreview]);

  const totalAppreciation = posts.reduce((acc, p) => acc + p.likesCount, 0);
  const initials = (profile.displayName || profile.username || 'N').charAt(0).toUpperCase();

  const openEditModal = () => {
    setDisplayName(profile.displayName);
    setUsername(profile.username);
    setBio(profile.bio);
    setAvatarFile(null);
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarPreview(null);
    setEditError(null);
    setIsEditOpen(true);
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const errMsg = validateImageFile(file);
    if (errMsg) {
      setEditError(errMsg);
      return;
    }

    setEditError(null);
    try {
      const compressed = await compressAvatarToWebP(file);
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
      setAvatarFile(file);
      setAvatarPreview(compressed.previewUrl);
    } catch (err: any) {
      setEditError(err?.message || 'Gagal memproses foto profil.');
    } finally {
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    setSaving(true);
    setEditError(null);

    const res = await onUpdateProfile({
      displayName,
      username,
      bio,
      avatarFile,
    });

    setSaving(false);
    if (res.success) {
      setIsEditOpen(false);
    } else {
      setEditError(res.error || 'Gagal menyimpan profil.');
    }
  };

  const modalFooter = (
    <div className="flex items-center justify-end gap-2.5">
      <button
        type="button"
        onClick={() => !saving && setIsEditOpen(false)}
        className="min-h-[44px] px-4 py-2 rounded-[2px] border border-[#D8CEC1] text-sm font-medium text-[#7B6F63] hover:text-[#2B241E] hover:bg-[#F4ECE3] transition-colors cursor-pointer"
      >
        Batal
      </button>
      <button
        type="submit"
        disabled={saving}
        className="min-h-[44px] px-5 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
      >
        {saving && <Loader2 className="w-4 h-4 animate-spin" />}
        <span>{saving ? 'Menyimpan...' : 'Simpan Profil'}</span>
      </button>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Return Bar */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToFeed}
          className="min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#D9CEBF] bg-[#FFFDF9] hover:border-[#C85A32]/60 text-sm font-medium text-[#2B241E] inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-[#C85A32]" />
          <span>Kembali ke Feed</span>
        </button>

        {isOwnProfile && onOpenComposer && (
          <button
            type="button"
            onClick={onOpenComposer}
            className="min-h-[44px] px-4 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Feather className="w-4 h-4" />
            <span>Buat Postingan</span>
          </button>
        )}
      </div>

      {/* Editorial Profile Header Card */}
      <section className="bg-[#FFFDF9] border border-[#E0D7CB] rounded-[2px] p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-20 h-20 rounded-[2px] overflow-hidden border border-[#D9CEBF] bg-[#C85A32] text-white flex items-center justify-center text-2xl font-bold shrink-0">
              {isSafeImageUrl(profile.avatarUrl) ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                initials
              )}
            </div>

            <div className="min-w-0 space-y-1.5">
              <div>
                <div className="flex items-center gap-1.5 min-w-0">
                  <h2 className="text-xl sm:text-2xl font-bold text-[#2B241E] truncate">
                    {profile.displayName}
                  </h2>
                  <StatusEmblemBadge
                    variant={isAuthorAdmin(profile.id, profile.username) ? 'admin' : 'verified'}
                    size="sm"
                    forceWarmPaper
                  />
                </div>
                <p className="font-mono text-sm text-[#7B6F63]">@{profile.username}</p>
              </div>

              {profile.bio ? (
                <p className="text-sm sm:text-[15px] text-[#594E44] leading-relaxed max-w-xl whitespace-pre-wrap break-words">
                  {profile.bio}
                </p>
              ) : (
                <p className="text-sm text-[#8F8275] italic">
                  {isOwnProfile
                    ? 'Tambahkan bio singkat untuk memperkenalkan dirimu di Notomedia.'
                    : 'Anggota ini belum menambahkan bio.'}
                </p>
              )}

              <div className="pt-1 flex flex-wrap items-center gap-x-2 text-xs font-mono text-[#7B6F63] tabular-nums">
                <span>
                  <strong className="text-[#2B241E]">{posts.length}</strong> Postingan
                </span>
                <span>·</span>
                <span>
                  <strong className="text-[#2B241E]">{totalAppreciation}</strong> Apresiasi diterima
                </span>
              </div>
            </div>
          </div>

          {isOwnProfile && (
            <button
              type="button"
              onClick={openEditModal}
              className="min-h-[44px] px-4 py-2 rounded-[2px] border border-[#D9CEBF] bg-[#FAF7F2] hover:border-[#C85A32] text-sm font-semibold text-[#2B241E] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
            >
              <Edit3 className="w-4 h-4 text-[#C85A32]" />
              <span>Edit Profil</span>
            </button>
          )}
        </div>
      </section>

      {/* Member Posts Stream */}
      <section className="space-y-4">
        <div className="flex items-center justify-between border-b border-[#D9CEBF] pb-2.5">
          <h3 className="text-sm font-mono font-bold uppercase tracking-wider text-[#6F645A]">
            Arsip Publikasi ({posts.length})
          </h3>
        </div>

        {loading ? (
          <div className="bg-[#FFFDF9] border border-[#E0D7CB] rounded-[2px] p-10 text-center text-sm text-[#7B6F63]">
            Memuat publikasi anggota...
          </div>
        ) : posts.length === 0 ? (
          <div className="bg-[#FFFDF9] border border-[#E0D7CB] rounded-[2px] p-10 text-center space-y-3">
            <p className="text-sm text-[#7B6F63]">
              {isOwnProfile
                ? 'Kamu belum menerbitkan foto atau catatan di Notomedia.'
                : 'Anggota ini belum memiliki postingan.'}
            </p>
            {isOwnProfile && onOpenComposer && (
              <button
                type="button"
                onClick={onOpenComposer}
                className="min-h-[44px] px-4 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Feather className="w-4 h-4" />
                <span>Buat Postingan Pertama</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUserId={currentUserId}
                isAuthorAdmin={isAuthorAdmin}
                onToggleLike={onToggleLike}
                onAddComment={onAddComment}
                onDeleteComment={onDeleteComment}
                onDeletePost={onDeletePost}
                onSaveToNotes={onSaveToNotes}
                onSelectAuthor={onSelectAuthor}
                onSelectTag={onSelectTag}
              />
            ))}
          </div>
        )}
      </section>

      {/* Edit Profile Adaptive Modal */}
      <AdaptiveModalShell
        isOpen={isEditOpen}
        onClose={() => !saving && setIsEditOpen(false)}
        title="Edit Profil Notomedia"
        subtitle="Atur identitas tampilan publikmu di ruang Notomedia"
        closeLabel="Tutup edit profil"
        onSubmit={handleSaveProfile}
        footer={modalFooter}
        maxWidthClass="md:max-w-lg"
      >
        <div className="space-y-5">
          {/* Avatar 256x256 WebP Picker */}
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-[2px] overflow-hidden border border-[#D9CEBF] bg-[#C85A32] text-white flex items-center justify-center text-2xl font-bold shrink-0">
              {avatarPreview || isSafeImageUrl(profile.avatarUrl) ? (
                <img
                  src={avatarPreview || profile.avatarUrl}
                  alt="Pratinjau foto profil"
                  className="w-full h-full object-cover"
                />
              ) : (
                initials
              )}
            </div>

            <div className="space-y-1.5">
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleAvatarChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="min-h-[40px] px-3.5 py-2 rounded-[2px] border border-[#D9CEBF] bg-[#FAF7F2] hover:border-[#C85A32] text-xs font-semibold text-[#2B241E] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Camera className="w-4 h-4 text-[#C85A32]" />
                <span>Ganti Foto Profil</span>
              </button>
              <p className="text-xs text-[#7B6F63]">
                Otomatis dipotong persegi 256×256 WebP.
              </p>
            </div>
          </div>

          {/* Display Name */}
          <div className="space-y-1.5">
            <label
              htmlFor="notomedia-display-name"
              className="block text-xs font-mono font-semibold uppercase tracking-wider text-[#6F645A]"
            >
              Nama Tampilan
            </label>
            <input
              id="notomedia-display-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={60}
              required
              className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#D9CEBF] bg-[#FFFDF9] text-sm text-[#2B241E] focus:outline-hidden focus:border-[#C85A32]"
            />
          </div>

          {/* Username */}
          <div className="space-y-1.5">
            <label
              htmlFor="notomedia-username"
              className="block text-xs font-mono font-semibold uppercase tracking-wider text-[#6F645A]"
            >
              Username Unik
            </label>
            <div className="flex items-center rounded-[2px] border border-[#D9CEBF] bg-[#FFFDF9] focus-within:border-[#C85A32]">
              <span className="pl-3.5 pr-1 font-mono text-sm text-[#8F8275] select-none">@</span>
              <input
                id="notomedia-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase())}
                maxLength={24}
                required
                className="flex-1 min-h-[44px] pr-3.5 py-2 bg-transparent font-mono text-sm text-[#2B241E] focus:outline-hidden"
                placeholder="nama_pengguna"
              />
            </div>
            <p className="text-xs text-[#7B6F63]">
              3–24 karakter: huruf kecil, angka, atau garis bawah (_).
            </p>
          </div>

          {/* Bio */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="notomedia-bio"
                className="font-mono font-semibold uppercase tracking-wider text-[#6F645A]"
              >
                Bio Singkat
              </label>
              <span className="font-mono text-[#8F8275] tabular-nums">{bio.length}/140</span>
            </div>
            <textarea
              id="notomedia-bio"
              value={bio}
              onChange={(e) => setBio(e.target.value.slice(0, 140))}
              maxLength={140}
              rows={3}
              placeholder="Tulis kutipan singkat atau hal yang sedang kamu minati..."
              className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#D9CEBF] bg-[#FFFDF9] text-sm text-[#2B241E] placeholder-[#8F8275] focus:outline-hidden focus:border-[#C85A32] resize-none"
            />
          </div>

          {editError && (
            <div className="p-3 rounded-[2px] border border-rose-300 bg-rose-50 text-xs font-medium text-rose-700">
              {editError}
            </div>
          )}
        </div>
      </AdaptiveModalShell>
    </div>
  );
};
