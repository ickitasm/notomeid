/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Heart,
  MessageSquare,
  Bookmark,
  Trash2,
  Check,
  Image as ImageIcon,
} from 'lucide-react';
import { SocialNoteTag, SocialPost } from '../../types';
import { formatRelativeTimeId } from '../../hooks/useNotomedia';
import { isSafeImageUrl } from '../../lib/imageCompression';
import { ConfirmDeleteModal } from '../Common/ConfirmDeleteModal';

interface PostCardProps {
  post: SocialPost;
  currentUserId?: string;
  isHighlighted?: boolean;
  isDark?: boolean;
  flush?: boolean;
  onToggleLike: (postId: string) => void;
  onOpenComments: (post: SocialPost) => void;
  onDeletePost: (post: SocialPost) => Promise<{ success: boolean; error?: string }>;
  onSaveToNotes: (post: SocialPost) => void;
  onSelectAuthor: (userId: string) => void;
  onSelectTag?: (tag: SocialNoteTag) => void;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  currentUserId,
  isHighlighted = false,
  isDark = false,
  flush = false,
  onToggleLike,
  onOpenComments,
  onDeletePost,
  onSaveToNotes,
  onSelectAuthor,
  onSelectTag,
}) => {
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [savedJustNow, setSavedJustNow] = useState(false);
  const [imageBroken, setImageBroken] = useState(false);

  const isOwner = Boolean(currentUserId && post.userId === currentUserId);
  const hasSafePhoto = post.postType === 'photo' && isSafeImageUrl(post.imageUrl) && !imageBroken;

  const handleSaveClick = () => {
    onSaveToNotes(post);
    setSavedJustNow(true);
    window.setTimeout(() => setSavedJustNow(false), 2200);
  };

  const username = post.author.username || 'anggota';
  const initials = username.charAt(0).toUpperCase();

  return (
    <article
      id={`notomedia-post-${post.id}`}
      className={`font-sans transition-all duration-300 ${
        isDark ? 'bg-[#121212]' : 'bg-[#FFFDF9]'
      } ${
        flush
          ? isHighlighted
            ? 'ring-2 ring-inset ring-[#C85A32]'
            : ''
          : `border rounded-[2px] ${
              isHighlighted
                ? 'border-[#C85A32] ring-2 ring-[#C85A32]/25'
                : isDark
                ? 'border-[#262626]'
                : 'border-[#E0D7CB]'
            }`
      }`}
    >
      {/* Header: Avatar + @username & Time Only (DM Sans) */}
      <div className="px-4 sm:px-5 pt-4 pb-3 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onSelectAuthor(post.userId)}
            aria-label={`Lihat profil @${username}`}
            className={`w-10 h-10 rounded-[2px] overflow-hidden border bg-[#C85A32] text-white flex items-center justify-center font-bold text-sm shrink-0 cursor-pointer touch-manipulation ${
              isDark ? 'border-[#262626]' : 'border-[#D9CEBF]'
            }`}
          >
            {isSafeImageUrl(post.author.avatarUrl) ? (
              <img
                src={post.author.avatarUrl}
                alt={`@${username}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
                loading="lazy"
                decoding="async"
              />
            ) : (
              initials
            )}
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm">
              <button
                type="button"
                onClick={() => onSelectAuthor(post.userId)}
                className={`font-bold hover:text-[#C85A32] transition-colors truncate cursor-pointer text-left ${
                  isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                }`}
              >
                @{username}
              </button>
              <span className={isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'}>·</span>
              <time
                dateTime={post.createdAt}
                className={`text-xs tabular-nums ${
                  isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'
                }`}
              >
                {formatRelativeTimeId(post.createdAt)}
              </time>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {post.noteTag && (
            <button
              type="button"
              onClick={() => onSelectTag?.(post.noteTag!)}
              className={`px-2 py-0.5 rounded-[2px] border text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                isDark
                  ? 'border-[#262626] bg-[#000000] hover:border-[#C85A32]/60 hover:text-[#C85A32] text-[#A8A8A8]'
                  : 'border-[#D9CEBF] bg-[#FAF7F2] hover:border-[#C85A32]/60 hover:text-[#C85A32] text-[#6F645A]'
              }`}
              title={`Filter ${post.noteTag}`}
            >
              {post.noteTag}
            </button>
          )}

          {isOwner && (
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              aria-label="Hapus postingan"
              title="Hapus postingan"
              className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[2px] border border-transparent transition-colors cursor-pointer ${
                isDark
                  ? 'hover:border-rose-900/60 text-[#A8A8A8] hover:text-rose-400 hover:bg-rose-950/30'
                  : 'hover:border-rose-300 text-[#8F8275] hover:text-rose-600 hover:bg-rose-50'
              }`}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Photo Media (Natural Aspect Ratio, Lazy Loaded) */}
      {post.postType === 'photo' && (
        <div
          className={`border-y ${
            isDark ? 'border-[#262626] bg-[#000000]' : 'border-[#EAE2D8] bg-[#F4ECE3]/70'
          }`}
        >
          {hasSafePhoto ? (
            <img
              src={post.imageUrl}
              alt={post.content ? post.content.slice(0, 80) : `Foto oleh @${username}`}
              referrerPolicy="no-referrer"
              className="w-full max-h-[72vh] object-contain mx-auto block"
              loading="lazy"
              decoding="async"
              onError={() => setImageBroken(true)}
            />
          ) : (
            <div
              className={`py-12 px-4 flex flex-col items-center justify-center gap-2 text-sm ${
                isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'
              }`}
            >
              <ImageIcon className="w-6 h-6 opacity-60" />
              <span>Gambar tidak dapat dimuat</span>
            </div>
          )}
        </div>
      )}

      {/* Editorial Body Copy */}
      {post.content && (
        <div className="px-4 sm:px-5 py-3.5">
          <p
            className={`whitespace-pre-wrap break-words leading-relaxed ${
              isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
            } ${post.postType === 'note' ? 'text-[16px] sm:text-[17px]' : 'text-[15px]'}`}
          >
            {post.content}
          </p>
        </div>
      )}

      {/* 3 Equal Horizontal Action Buttons (Icon + Pure Tabular Number / Icon Only Bookmark) */}
      <div
        className={`grid grid-cols-3 divide-x border-t ${
          isDark ? 'divide-[#262626] border-[#262626]' : 'divide-[#EAE2D8] border-[#EAE2D8]'
        }`}
      >
        <button
          type="button"
          onClick={() => onToggleLike(post.id)}
          aria-pressed={post.likedByMe}
          aria-label={`Apresiasi (${post.likesCount})`}
          title="Apresiasi"
          className={`min-h-[44px] flex items-center justify-center gap-2 transition-colors cursor-pointer touch-manipulation ${
            post.likedByMe
              ? 'text-[#C85A32] bg-[#C85A32]/12 font-semibold'
              : isDark
              ? 'text-[#A8A8A8] hover:text-[#F5F5F5] hover:bg-[#1A1A1A]'
              : 'text-[#6F645A] hover:text-[#2B241E] hover:bg-[#FAF7F2]'
          }`}
        >
          <Heart
            className={`w-4 h-4 shrink-0 ${post.likedByMe ? 'fill-[#C85A32] text-[#C85A32]' : ''}`}
          />
          <span className="text-xs font-semibold tabular-nums">{post.likesCount}</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenComments(post)}
          aria-label={`Buka komentar (${post.comments.length})`}
          title="Komentar"
          className={`min-h-[44px] flex items-center justify-center gap-2 transition-colors cursor-pointer touch-manipulation ${
            isDark
              ? 'text-[#A8A8A8] hover:text-[#F5F5F5] hover:bg-[#1A1A1A]'
              : 'text-[#6F645A] hover:text-[#2B241E] hover:bg-[#FAF7F2]'
          }`}
        >
          <MessageSquare className="w-4 h-4 shrink-0" />
          <span className="text-xs font-semibold tabular-nums">{post.comments.length}</span>
        </button>

        <button
          type="button"
          onClick={handleSaveClick}
          aria-label={savedJustNow ? 'Tersimpan ke Catatan' : 'Simpan ke Catatan'}
          title="Simpan ke Catatan"
          className={`min-h-[44px] flex items-center justify-center transition-colors cursor-pointer touch-manipulation ${
            savedJustNow
              ? 'text-[#5B7A58] bg-[#5B7A58]/15'
              : isDark
              ? 'text-[#A8A8A8] hover:text-[#C85A32] hover:bg-[#1A1A1A]'
              : 'text-[#6F645A] hover:text-[#C85A32] hover:bg-[#FAF7F2]'
          }`}
        >
          {savedJustNow ? (
            <Check className="w-4 h-4 shrink-0" />
          ) : (
            <Bookmark className="w-4 h-4 shrink-0" />
          )}
        </button>
      </div>

      <ConfirmDeleteModal
        isOpen={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          void onDeletePost(post);
        }}
        title="Hapus Postingan Notomedia"
        itemName={
          post.content
            ? post.content.slice(0, 60)
            : `Postingan ${post.postType === 'photo' ? 'Foto' : 'Catatan'}`
        }
        description="Postingan ini beserta foto dan komentar di dalamnya akan dihapus permanen."
        forceDark={isDark}
      />
    </article>
  );
};
