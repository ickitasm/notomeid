/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  Heart,
  MessageSquare,
  Bookmark,
  Trash2,
  Send,
  Check,
  X,
  Image as ImageIcon,
} from 'lucide-react';
import { SocialComment, SocialNoteTag, SocialPost } from '../../types';
import { formatRelativeTimeId, parseReplyMarker } from '../../hooks/useNotomedia';
import { isSafeImageUrl } from '../../lib/imageCompression';
import { ConfirmDeleteModal } from '../Common/ConfirmDeleteModal';
import { StatusEmblemBadge } from '../Common/StatusEmblemBadge';

interface PostCardProps {
  post: SocialPost;
  currentUserId?: string;
  isAuthorAdmin: (userId?: string | null, username?: string | null) => boolean;
  isHighlighted?: boolean;
  expandCommentsToken?: number;
  onToggleLike: (postId: string) => void;
  onAddComment: (postId: string, content: string) => Promise<{ success: boolean; error?: string }>;
  onDeleteComment: (commentId: string, postId: string) => Promise<{ success: boolean; error?: string }>;
  onDeletePost: (post: SocialPost) => Promise<{ success: boolean; error?: string }>;
  onSaveToNotes: (post: SocialPost) => void;
  onSelectAuthor: (userId: string) => void;
  onSelectTag?: (tag: SocialNoteTag) => void;
}

interface ParsedComment {
  comment: SocialComment;
  parentId: string | null;
  replyToUsername: string | null;
  cleanContent: string;
}

interface ReplyTarget {
  rootCommentId: string;
  targetUsername: string;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  currentUserId,
  isAuthorAdmin,
  isHighlighted = false,
  expandCommentsToken,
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
  const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(null);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [savedJustNow, setSavedJustNow] = useState(false);
  const [imageBroken, setImageBroken] = useState(false);

  const commentInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (expandCommentsToken) {
      setCommentsExpanded(true);
    }
  }, [expandCommentsToken]);

  const isOwner = Boolean(currentUserId && post.userId === currentUserId);
  const hasSafePhoto = post.postType === 'photo' && isSafeImageUrl(post.imageUrl) && !imageBroken;
  const postAuthorIsAdmin = isAuthorAdmin(post.userId, post.author.username);

  // Group flat social_comments into 2-level thread (roots + 1-level replies) without DB changes
  const { rootComments, repliesByRootId } = useMemo(() => {
    const parsedList: ParsedComment[] = post.comments.map((comment) => {
      const parsed = parseReplyMarker(comment.content);
      return {
        comment,
        parentId: parsed.parentId,
        replyToUsername: parsed.replyToUsername,
        cleanContent: parsed.cleanContent,
      };
    });
    const commentIdSet = new Set(parsedList.map((item) => item.comment.id));

    const roots: ParsedComment[] = [];
    const repliesMap = new Map<string, ParsedComment[]>();

    parsedList.forEach((item) => {
      if (item.parentId && commentIdSet.has(item.parentId)) {
        const list = repliesMap.get(item.parentId) || [];
        list.push(item);
        repliesMap.set(item.parentId, list);
      } else {
        roots.push(item);
      }
    });

    return { rootComments: roots, repliesByRootId: repliesMap };
  }, [post.comments]);

  const handleStartReply = (rootCommentId: string, targetUsername: string) => {
    setReplyTarget({ rootCommentId, targetUsername });
    setCommentsExpanded(true);
    setCommentError(null);
    window.setTimeout(() => {
      commentInputRef.current?.focus();
    }, 30);
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed || submittingComment) return;

    const payload = replyTarget
      ? `[[reply:${replyTarget.rootCommentId}:@${replyTarget.targetUsername}]] ${trimmed}`
      : trimmed;

    setSubmittingComment(true);
    setCommentError(null);
    const res = await onAddComment(post.id, payload);
    setSubmittingComment(false);

    if (res.success) {
      setCommentText('');
      setReplyTarget(null);
    } else {
      setCommentError(res.error || 'Gagal mengirim komentar.');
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

  const renderCommentItem = (item: ParsedComment, rootCommentId: string, isNested: boolean) => {
    const { comment, replyToUsername, cleanContent } = item;
    const isCommentOwner = Boolean(currentUserId && comment.userId === currentUserId);
    const authorUsername = comment.author?.username || 'anggota';
    const commenterIsAdmin = isAuthorAdmin(comment.userId, authorUsername);

    return (
      <div
        key={comment.id}
        className={`flex items-start justify-between gap-2 text-sm bg-[#FFFDF9] border border-[#EAE2D8] rounded-[2px] px-3 py-2.5 ${
          isNested ? 'bg-[#FFFDF9]/90' : ''
        }`}
      >
        <div className="min-w-0 flex-1">
          {/* Commenter Identity Line + Floating Status Emblem */}
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
            <button
              type="button"
              onClick={() => onSelectAuthor(comment.userId)}
              className="font-bold text-[#2B241E] hover:text-[#C85A32] transition-colors cursor-pointer"
            >
              {comment.author?.displayName || 'Anggota'}
            </button>
            <StatusEmblemBadge
              variant={commenterIsAdmin ? 'admin' : 'verified'}
              size="xs"
              forceWarmPaper
            />
            <span className="text-[#8F8275]">·</span>
            <span className="font-mono text-[#7B6F63]">@{authorUsername}</span>
            <span className="text-[#8F8275]">·</span>
            <span className="font-mono text-[#8F8275] tabular-nums">
              {formatRelativeTimeId(comment.createdAt)}
            </span>
          </div>

          {/* Seamless CSS Elbow Connector -> Comment Body */}
          <div className="flex items-start gap-2 mt-1">
            <span
              aria-hidden="true"
              className="w-3 h-3 shrink-0 mt-0.5 border-l-[1.5px] border-b-[1.5px] rounded-bl-[3px] border-[#D9CEBF]"
            />
            <p className="text-[#2B241E] whitespace-pre-wrap break-words leading-snug text-sm min-w-0 flex-1">
              {replyToUsername && (
                <span className="font-mono text-xs font-semibold text-[#C85A32] mr-1.5">
                  @{replyToUsername}
                </span>
              )}
              {cleanContent}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => handleStartReply(rootCommentId, authorUsername)}
            className="px-2 py-1 min-h-[30px] rounded-[2px] text-xs font-semibold text-[#7B6F63] hover:text-[#C85A32] hover:bg-[#FAF7F2] transition-colors cursor-pointer"
          >
            Balas
          </button>

          {isCommentOwner && (
            <button
              type="button"
              onClick={() => void onDeleteComment(comment.id, post.id)}
              aria-label="Hapus komentar"
              title="Hapus komentar"
              className="p-1.5 min-h-[30px] min-w-[30px] flex items-center justify-center text-[#8F8275] hover:text-rose-600 rounded-[2px] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <article
      id={`notomedia-post-${post.id}`}
      className={`bg-[#FFFDF9] border rounded-[2px] transition-all duration-300 ${
        isHighlighted
          ? 'border-[#C85A32] ring-2 ring-[#C85A32]/25'
          : 'border-[#E0D7CB]'
      }`}
    >
      {/* Header: Avatar + Unboxed Dot-Separated Author Metadata + Floating Status Emblem */}
      <div className="px-4 sm:px-5 pt-4 pb-3 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onSelectAuthor(post.userId)}
            aria-label={`Lihat profil ${post.author.displayName}`}
            className="w-10 h-10 rounded-[2px] overflow-hidden border border-[#D9CEBF] bg-[#C85A32] text-white flex items-center justify-center font-bold text-sm shrink-0 cursor-pointer touch-manipulation"
          >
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
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm">
              <button
                type="button"
                onClick={() => onSelectAuthor(post.userId)}
                className="font-bold text-[#2B241E] hover:text-[#C85A32] transition-colors truncate cursor-pointer text-left"
              >
                {post.author.displayName}
              </button>
              <StatusEmblemBadge
                variant={postAuthorIsAdmin ? 'admin' : 'verified'}
                size="xs"
                forceWarmPaper
              />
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
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {post.noteTag && (
            <button
              type="button"
              onClick={() => onSelectTag?.(post.noteTag!)}
              className="px-2 py-0.5 rounded-[2px] border border-[#D9CEBF] bg-[#FAF7F2] hover:border-[#C85A32]/60 hover:text-[#C85A32] text-[11px] font-mono font-semibold uppercase tracking-wider text-[#6F645A] transition-colors cursor-pointer"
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

      {/* 3 Equal Horizontal Action Buttons (Icon + Pure Tabular Number / Icon Only Bookmark) */}
      <div className="grid grid-cols-3 divide-x divide-[#EAE2D8] border-t border-[#EAE2D8]">
        <button
          type="button"
          onClick={() => onToggleLike(post.id)}
          aria-pressed={post.likedByMe}
          aria-label={`Apresiasi (${post.likesCount})`}
          title="Apresiasi"
          className={`min-h-[44px] flex items-center justify-center gap-2 transition-colors cursor-pointer touch-manipulation ${
            post.likedByMe
              ? 'text-[#C85A32] bg-[#C85A32]/10 font-semibold'
              : 'text-[#6F645A] hover:text-[#2B241E] hover:bg-[#FAF7F2]'
          }`}
        >
          <Heart
            className={`w-4 h-4 shrink-0 ${post.likedByMe ? 'fill-[#C85A32] text-[#C85A32]' : ''}`}
          />
          <span className="font-mono text-xs tabular-nums">{post.likesCount}</span>
        </button>

        <button
          type="button"
          onClick={() => setCommentsExpanded((v) => !v)}
          aria-expanded={commentsExpanded}
          aria-label={`Komentar (${post.comments.length})`}
          title="Komentar"
          className={`min-h-[44px] flex items-center justify-center gap-2 transition-colors cursor-pointer touch-manipulation ${
            commentsExpanded
              ? 'text-[#2B241E] bg-[#FAF7F2] font-semibold'
              : 'text-[#6F645A] hover:text-[#2B241E] hover:bg-[#FAF7F2]'
          }`}
        >
          <MessageSquare className="w-4 h-4 shrink-0" />
          <span className="font-mono text-xs tabular-nums">{post.comments.length}</span>
        </button>

        <button
          type="button"
          onClick={handleSaveClick}
          aria-label={savedJustNow ? 'Tersimpan ke Catatan' : 'Simpan ke Catatan'}
          title="Simpan ke Catatan"
          className={`min-h-[44px] flex items-center justify-center transition-colors cursor-pointer touch-manipulation ${
            savedJustNow
              ? 'text-[#5B7A58] bg-[#5B7A58]/10'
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

      {/* Collapsible Inline Comment Thread + 1-Level Nested Replies */}
      {commentsExpanded && (
        <div className="px-4 sm:px-5 py-3.5 border-t border-[#EAE2D8] bg-[#FAF7F2]/75 space-y-3">
          {rootComments.length === 0 ? (
            <p className="text-xs text-[#8F8275] italic">
              Belum ada komentar. Mulai percakapan singkat di bawah.
            </p>
          ) : (
            <div className="space-y-2.5">
              {rootComments.map((rootItem) => {
                const nestedReplies = repliesByRootId.get(rootItem.comment.id) || [];
                return (
                  <div key={rootItem.comment.id} className="space-y-2">
                    {renderCommentItem(rootItem, rootItem.comment.id, false)}

                    {nestedReplies.length > 0 && (
                      <div className="ml-4 sm:ml-6 pl-3 border-l border-[#D9CEBF] space-y-2">
                        {nestedReplies.map((replyItem) =>
                          renderCommentItem(replyItem, rootItem.comment.id, true)
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Active Reply Context Banner */}
          {replyTarget && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-[2px] border border-[#C85A32]/35 bg-[#C85A32]/8 text-xs text-[#2B241E]">
              <span>
                Membalas{' '}
                <strong className="font-mono text-[#C85A32]">
                  @{replyTarget.targetUsername}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                aria-label="Batalkan balasan"
                className="p-0.5 text-[#7B6F63] hover:text-[#2B241E] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <form onSubmit={handleCommentSubmit} className="flex items-center gap-2">
            <input
              ref={commentInputRef}
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={
                replyTarget
                  ? `Balas @${replyTarget.targetUsername}...`
                  : 'Tulis komentar...'
              }
              maxLength={400}
              className="flex-1 min-h-[44px] px-3 py-2 rounded-[2px] border border-[#D9CEBF] bg-[#FFFDF9] text-sm text-[#2B241E] placeholder-[#8F8275] focus:outline-hidden focus:border-[#C85A32]"
            />
            <button
              type="submit"
              disabled={submittingComment || !commentText.trim()}
              aria-label="Kirim komentar"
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
