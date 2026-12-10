/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useMemo, useEffect } from 'react';
import { X, Send, Trash2, MessageSquare } from 'lucide-react';
import { SocialComment, SocialPost } from '../../types';
import { formatRelativeTimeId, parseReplyMarker } from '../../hooks/useNotomedia';
import { isSafeImageUrl } from '../../lib/imageCompression';

interface CommentBottomSheetModalProps {
  post: SocialPost | null;
  isOpen: boolean;
  currentUserId?: string;
  onClose: () => void;
  onAddComment: (postId: string, content: string) => Promise<{ success: boolean; error?: string }>;
  onDeleteComment: (commentId: string, postId: string) => Promise<{ success: boolean; error?: string }>;
  onSelectAuthor: (userId: string) => void;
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

export const CommentBottomSheetModal: React.FC<CommentBottomSheetModalProps> = ({
  post,
  isOpen,
  currentUserId,
  onClose,
  onAddComment,
  onDeleteComment,
  onSelectAuthor,
}) => {
  const [commentText, setCommentText] = useState('');
  const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(null);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [sheetHeightPx, setSheetHeightPx] = useState<number | null>(null);

  const commentInputRef = useRef<HTMLInputElement>(null);

  // Reset draft state when closing or switching posts
  useEffect(() => {
    if (!isOpen) {
      setCommentText('');
      setReplyTarget(null);
      setCommentError(null);
      setSubmittingComment(false);
    }
  }, [isOpen, post?.id]);

  // Body scroll lock, Escape dismissal, and mobile visualViewport adaptation
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const updateHeight = () => {
      const vv = window.visualViewport;
      const vh = vv ? vv.height : window.innerHeight;
      setSheetHeightPx(Math.round(vh * 0.82));
    };

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    updateHeight();
    window.visualViewport?.addEventListener('resize', updateHeight);
    window.addEventListener('resize', updateHeight);
    document.addEventListener('keydown', handleEsc);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.visualViewport?.removeEventListener('resize', updateHeight);
      window.removeEventListener('resize', updateHeight);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen, onClose]);

  const { rootComments, repliesByRootId } = useMemo(() => {
    if (!post) {
      return { rootComments: [] as ParsedComment[], repliesByRootId: new Map<string, ParsedComment[]>() };
    }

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
  }, [post]);

  if (!isOpen || !post) return null;

  const handleStartReply = (rootCommentId: string, targetUsername: string) => {
    setReplyTarget({ rootCommentId, targetUsername });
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

  const handleNavigateToProfile = (userId: string) => {
    onClose();
    onSelectAuthor(userId);
  };

  const renderCommentItem = (item: ParsedComment, rootCommentId: string, isNested: boolean) => {
    const { comment, replyToUsername, cleanContent } = item;
    const isCommentOwner = Boolean(currentUserId && comment.userId === currentUserId);
    const authorDisplayName = comment.author?.displayName || 'Anggota';
    const authorUsername = comment.author?.username || 'anggota';
    const avatarInitial = authorDisplayName.charAt(0).toUpperCase() || 'A';
    const hasSafeAvatar = isSafeImageUrl(comment.author?.avatarUrl);

    return (
      <div
        key={comment.id}
        className={`flex items-start gap-2.5 text-sm py-2 ${
          isNested ? 'pl-0.5' : ''
        }`}
      >
        {/* 28x28px Circular Avatar (Instagram-style, clickable to member profile) */}
        <button
          type="button"
          onClick={() => handleNavigateToProfile(comment.userId)}
          aria-label={`Lihat profil ${authorDisplayName}`}
          className="w-7 h-7 rounded-full overflow-hidden border border-[#D9CEBF] bg-[#C85A32] text-white flex items-center justify-center text-xs font-bold shrink-0 cursor-pointer hover:opacity-90 active:scale-95 transition-transform touch-manipulation mt-0.5"
        >
          {hasSafeAvatar ? (
            <img
              src={comment.author?.avatarUrl}
              alt={authorDisplayName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
              loading="lazy"
              decoding="async"
            />
          ) : (
            avatarInitial
          )}
        </button>

        {/* Comment Identity + CSS Elbow Connector + Body */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
            <button
              type="button"
              onClick={() => handleNavigateToProfile(comment.userId)}
              className="font-bold text-[#2B241E] hover:text-[#C85A32] transition-colors cursor-pointer text-left"
            >
              {authorDisplayName}
            </button>
            <span className="text-[#8F8275]">·</span>
            <span className="font-mono text-[#7B6F63]">@{authorUsername}</span>
            <span className="text-[#8F8275]">·</span>
            <span className="font-mono text-[#8F8275] tabular-nums">
              {formatRelativeTimeId(comment.createdAt)}
            </span>
          </div>

          {/* Seamless CSS Elbow Connector -> Comment Text */}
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

        {/* Balas & Delete Controls */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => handleStartReply(rootCommentId, authorUsername)}
            className="px-2 py-1 min-h-[32px] rounded-[2px] text-xs font-semibold text-[#7B6F63] hover:text-[#C85A32] hover:bg-[#FAF7F2] transition-colors cursor-pointer"
          >
            Balas
          </button>

          {isCommentOwner && (
            <button
              type="button"
              onClick={() => void onDeleteComment(comment.id, post.id)}
              aria-label="Hapus komentar"
              title="Hapus komentar"
              className="p-1.5 min-h-[32px] min-w-[32px] flex items-center justify-center text-[#8F8275] hover:text-rose-600 rounded-[2px] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Komentar"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-xs md:p-6 animate-in fade-in duration-150"
    >
      {/* Bottom Sheet on Mobile (~82% viewport, rounded top), Centered Modal on Desktop */}
      <div
        style={
          typeof window !== 'undefined' && window.innerWidth < 768 && sheetHeightPx
            ? { height: `${sheetHeightPx}px` }
            : undefined
        }
        className="w-full h-[82dvh] max-h-[85dvh] md:h-[75vh] md:max-h-[680px] md:max-w-xl bg-[#FFFDF9] text-[#2B241E] rounded-t-2xl md:rounded-[2px] border-t border-x md:border border-[#D9CEBF] shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-4 md:slide-in-from-bottom-0 md:zoom-in-95 duration-200"
      >
        {/* Mobile Drag Handle Bar */}
        <div className="md:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <span aria-hidden="true" className="w-10 h-1 rounded-full bg-[#D9CEBF]" />
        </div>

        {/* Minimalist Header: Title "Komentar" + Count + Close Button */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-[#EAE2D8] bg-[#FFFDF9]">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-[#2B241E] truncate">Komentar</h3>
            <span className="font-mono text-xs text-[#7B6F63] tabular-nums">
              ({post.comments.length})
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel komentar"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-[2px] text-[#7B6F63] hover:text-[#2B241E] hover:bg-[#FAF7F2] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Comment List */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-3 space-y-2.5">
          {rootComments.length === 0 ? (
            <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center py-10 px-4 space-y-2">
              <MessageSquare className="w-9 h-9 text-[#C85A32]/40" />
              <p className="text-sm font-semibold text-[#2B241E]">Belum ada komentar</p>
              <p className="text-xs text-[#8F8275]">
                Mulai percakapan dengan menulis komentar di bawah.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#F0E8DE]">
              {rootComments.map((rootItem) => {
                const nestedReplies = repliesByRootId.get(rootItem.comment.id) || [];
                return (
                  <div key={rootItem.comment.id} className="py-1.5 space-y-1">
                    {renderCommentItem(rootItem, rootItem.comment.id, false)}

                    {nestedReplies.length > 0 && (
                      <div className="ml-6 sm:ml-8 pl-3 border-l border-[#D9CEBF] space-y-1">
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
        </div>

        {/* Sticky Bottom Input Area */}
        <div className="shrink-0 border-t border-[#EAE2D8] bg-[#FAF7F2] px-4 sm:px-5 py-3 space-y-2 safe-area-pb">
          {replyTarget && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-[2px] border border-[#C85A32]/35 bg-[#FFFDF9] text-xs text-[#2B241E]">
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
                replyTarget ? `Balas @${replyTarget.targetUsername}...` : 'Tulis komentar...'
              }
              maxLength={400}
              className="flex-1 min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#D9CEBF] bg-[#FFFDF9] text-sm text-[#2B241E] placeholder-[#8F8275] focus:outline-hidden focus:border-[#C85A32]"
            />
            <button
              type="submit"
              disabled={submittingComment || !commentText.trim()}
              aria-label="Kirim komentar"
              className="min-h-[44px] px-4 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">{submittingComment ? 'Mengirim...' : 'Kirim'}</span>
            </button>
          </form>

          {commentError && <p className="text-xs text-rose-600">{commentError}</p>}
        </div>
      </div>
    </div>
  );
};
