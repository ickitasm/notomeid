/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Heart,
  MessageSquare,
  BookmarkPlus,
  Trash2,
  Send,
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
  onToggleLike: (postId: string) => void;
  onAddComment: (postId: string, content: string) => Promise<{ success: boolean; error?: string }>;
  onDeleteComment: (commentId: string, postId: string) => Promise<{ success: boolean; error?: string }>;
  onDeletePost: (post: SocialPost) => Promise<{ success: boolean; error?: string }>;
  onSaveToNotes: (post: SocialPost) => void;
  onSelectAuthor: (userId: string) => void;
  onSelectTag?: (tag: SocialNoteTag) => void;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  currentUserId,
  onToggleLike,
  onAddComment,
  onDeleteComment,
  onDeletePost,
  onSaveToNotes,
  onSelectAuthor,
  onSelectTag,
}) => {
  const [commentsExpanded, setCommentsExpanded] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [savedJustNow, setSavedJustNow] = useState(false);
  const [imageBroken, setImageBroken] = useState(false);

  const isOwner = Boolean(currentUserId && post.userId === currentUserId);
  const hasSafePhoto = post.postType === 'photo' && isSafeImageUrl(post.imageUrl) && !imageBroken;

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed || submittingComment) return;

    setSubmittingComment(true);
    setCommentError(null);
    const res = await onAddComment(post.id, trimmed);
    setSubmittingComment(false);

    if (res.success) {
      setCommentText('');
    } else {
      setCommentError(res.error || 'Gagal mengirim balasan.');
    }
  };

  const handleSaveClick = () => {
    onSaveToNotes(post);
    setSavedJustNow(true);
    window.setTimeout(() => setSavedJustNow(false), 2200);
  };

  const initials = (post.author.displayName || post.author.username || 'N')
    .charAt(0)
    .toUpperCase();

  return (
    <article className="bg-[#FFFDF9] border border-[#E0D7CB] rounded-[2px] transition-colors">
      {/* Header: Avatar + Unboxed Dot-Separated Author Metadata + Owner Delete */}
      <div className="px-4 sm:px-5 pt-4 pb-3 flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={() => onSelectAuthor(post.userId)}
          className="flex items-center gap-3 min-w-0 text-left group cursor-pointer touch-manipulation"
        >
          <div className="w-10 h-10 rounded-[2px] overflow-hidden border border-[#D9CEBF] bg-[#C85A32] text-white flex items-center justify-center font-bold text-sm shrink-0">
            {isSafeImageUrl(post.author.avatarUrl) ? (
              <img
                src={post.author.avatarUrl}
                alt={post.author.displayName}
                className="w-full h-full object-cover"
                loading="lazy"
                decoding="async"
              />
            ) : (
              initials
            )}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-sm">
              <span className="font-bold text-[#2B241E] group-hover:text-[#C85A32] transition-colors truncate">
                {post.author.displayName}
              </span>
              <span className="text-[#8F8275]">·</span>
              <span className="font-mono text-xs text-[#7B6F63] truncate">
                @{post.author.username}
              </span>
              <span className="text-[#8F8275]">·</span>
              <time
                dateTime={post.createdAt}
                className="font-mono text-xs text-[#8F8275] tabular-nums"
              >
                {formatRelativeTimeId(post.createdAt)}
              </time>
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {post.noteTag && (
            <button
              type="button"
              onClick={() => onSelectTag?.(post.noteTag!)}
              className="px-2 py-0.5 rounded-[2px] border border-[#D9CEBF] bg-[#FAF7F2] hover:border-[#C85A32]/60 hover:text-[#C85A32] text-[11px] font-mono font-semibold uppercase tracking-wider text-[#6F645A] transition-colors cursor-pointer"
              title={`Filter tag ${post.noteTag}`}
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
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[2px] border border-transparent hover:border-rose-300 text-[#8F8275] hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Photo Media (Natural Aspect Ratio, Lazy Loaded) */}
      {post.postType === 'photo' && (
        <div className="border-y border-[#EAE2D8] bg-[#F4ECE3]/70">
          {hasSafePhoto ? (
            <img
              src={post.imageUrl}
              alt={post.content ? post.content.slice(0, 80) : `Foto oleh ${post.author.displayName}`}
              className="w-full max-h-[72vh] object-contain mx-auto block"
              loading="lazy"
              decoding="async"
              onError={() => setImageBroken(true)}
            />
          ) : (
            <div className="py-12 px-4 flex flex-col items-center justify-center text-[#8F8275] gap-2 text-sm">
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
            className={`text-[#2B241E] whitespace-pre-wrap break-words leading-relaxed ${
              post.postType === 'note' ? 'text-[16px] sm:text-[17px]' : 'text-[15px]'
            }`}
          >
            {post.content}
          </p>
        </div>
      )}

      {/* Action Footer */}
      <div className="px-3 sm:px-4 py-2 border-t border-[#EAE2D8] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => onToggleLike(post.id)}
            aria-pressed={post.likedByMe}
            className={`min-h-[44px] px-3 flex items-center gap-1.5 rounded-[2px] text-sm font-medium transition-colors cursor-pointer touch-manipulation ${
              post.likedByMe
                ? 'text-[#C85A32] bg-[#C85A32]/10 font-semibold'
                : 'text-[#6F645A] hover:text-[#2B241E] hover:bg-[#FAF7F2]'
            }`}
          >
            <Heart
              className={`w-4 h-4 shrink-0 ${post.likedByMe ? 'fill-[#C85A32] text-[#C85A32]' : ''}`}
            />
            <span>Apresiasi</span>
            <span className="font-mono text-xs tabular-nums">({post.likesCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setCommentsExpanded((v) => !v)}
            aria-expanded={commentsExpanded}
            className={`min-h-[44px] px-3 flex items-center gap-1.5 rounded-[2px] text-sm font-medium transition-colors cursor-pointer touch-manipulation ${
              commentsExpanded
                ? 'text-[#2B241E] bg-[#FAF7F2] font-semibold'
                : 'text-[#6F645A] hover:text-[#2B241E] hover:bg-[#FAF7F2]'
            }`}
          >
            <MessageSquare className="w-4 h-4 shrink-0" />
            <span className="hidden xs:inline">Balasan</span>
            <span className="font-mono text-xs tabular-nums">({post.comments.length})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleSaveClick}
          className={`min-h-[44px] px-3 flex items-center gap-1.5 rounded-[2px] text-sm font-medium transition-colors cursor-pointer touch-manipulation ${
            savedJustNow
              ? 'text-[#5B7A58] bg-[#5B7A58]/10 font-semibold'
              : 'text-[#6F645A] hover:text-[#C85A32] hover:bg-[#FAF7F2]'
          }`}
          title="Salin konten ke modul Catatan pribadi Notomee"
        >
          {savedJustNow ? (
            <>
              <Check className="w-4 h-4 shrink-0" />
              <span>Tersimpan</span>
            </>
          ) : (
            <>
              <BookmarkPlus className="w-4 h-4 shrink-0" />
              <span>Simpan ke Catatan</span>
            </>
          )}
        </button>
      </div>

      {/* Collapsible Inline Comment Thread */}
      {commentsExpanded && (
        <div className="px-4 sm:px-5 py-3.5 border-t border-[#EAE2D8] bg-[#FAF7F2]/75 space-y-3">
          {post.comments.length === 0 ? (
            <p className="text-xs text-[#8F8275] italic">
              Belum ada catatan balasan. Mulai diskusi singkat di bawah.
            </p>
          ) : (
            <div className="space-y-2.5">
              {post.comments.map((comment) => {
                const isCommentOwner = Boolean(currentUserId && comment.userId === currentUserId);
                return (
                  <div
                    key={comment.id}
                    className="flex items-start justify-between gap-2.5 text-sm bg-[#FFFDF9] border border-[#EAE2D8] rounded-[2px] px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-1.5 text-xs mb-0.5">
                        <button
                          type="button"
                          onClick={() => onSelectAuthor(comment.userId)}
                          className="font-bold text-[#2B241E] hover:text-[#C85A32] transition-colors cursor-pointer"
                        >
                          {comment.author?.displayName || 'Anggota'}
                        </button>
                        <span className="text-[#8F8275]">·</span>
                        <span className="font-mono text-[#7B6F63]">
                          @{comment.author?.username || 'anggota'}
                        </span>
                        <span className="text-[#8F8275]">·</span>
                        <span className="font-mono text-[#8F8275] tabular-nums">
                          {formatRelativeTimeId(comment.createdAt)}
                        </span>
                      </div>
                      <p className="text-[#2B241E] whitespace-pre-wrap break-words leading-snug">
                        {comment.content}
                      </p>
                    </div>

                    {isCommentOwner && (
                      <button
                        type="button"
                        onClick={() => void onDeleteComment(comment.id, post.id)}
                        aria-label="Hapus komentar"
                        title="Hapus komentar"
                        className="p-1.5 text-[#8F8275] hover:text-rose-600 rounded-[2px] transition-colors shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <form onSubmit={handleCommentSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Tulis catatan balasan..."
              maxLength={400}
              className="flex-1 min-h-[44px] px-3 py-2 rounded-[2px] border border-[#D9CEBF] bg-[#FFFDF9] text-sm text-[#2B241E] placeholder-[#8F8275] focus:outline-hidden focus:border-[#C85A32]"
            />
            <button
              type="submit"
              disabled={submittingComment || !commentText.trim()}
              className="min-h-[44px] px-3.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">{submittingComment ? 'Mengirim...' : 'Kirim'}</span>
            </button>
          </form>

          {commentError && <p className="text-xs text-rose-600">{commentError}</p>}
        </div>
      )}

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
      />
    </article>
  );
};
