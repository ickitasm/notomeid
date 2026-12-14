/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useMemo, useEffect } from 'react';
import { X, Send, Trash2, MessageSquare, MessageSquareOff, ShieldAlert } from 'lucide-react';
import { NotoplayPublicCosmetics, SocialComment, SocialPost, SocialProfile } from '../../types';
import { formatRelativeTimeId, parseReplyMarker } from '../../hooks/useNotomedia';
import { isSafeImageUrl } from '../../lib/imageCompression';
import { isNotomediaBotUsername, parseNotomediaContent } from '../../lib/notomediaContent';
import { checkTextModeration } from '../../lib/notomediaModeration';
import {
  MentionAutocompleteDropdown,
  MentionMatchCandidate,
  applyMentionSelection,
  detectMentionAtCaret,
  filterMentionProfiles,
} from './MentionAutocompleteDropdown';
import { MentionText } from './MentionText';
import { NotoplayAvatarFrame, NotoplayMiniBadge } from './NotoplayCosmetics';

interface CommentBottomSheetModalProps {
  post: SocialPost | null;
  isOpen: boolean;
  currentUserId?: string;
  isDark?: boolean;
  profiles?: SocialProfile[];
  profilesByUsername?: Record<string, SocialProfile>;
  cosmeticsByUserId?: Record<string, NotoplayPublicCosmetics>;
  onClose: () => void;
  onAddComment: (
    postId: string,
    content: string
  ) => Promise<{ success: boolean; comment?: SocialComment; error?: string }>;
  onRefreshComment?: (postId: string, commentId: string) => Promise<void> | void;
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
  isDark = false,
  profiles = [],
  profilesByUsername,
  cosmeticsByUserId,
  onClose,
  onAddComment,
  onRefreshComment,
  onDeleteComment,
  onSelectAuthor,
}) => {
  const [commentText, setCommentText] = useState('');
  const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(null);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [sheetHeightPx, setSheetHeightPx] = useState<number | null>(null);
  const [mentionCandidate, setMentionCandidate] = useState<MentionMatchCandidate | null>(null);
  const [mentionActiveIdx, setMentionActiveIdx] = useState(0);

  const commentInputRef = useRef<HTMLInputElement>(null);
  const refreshTimersRef = useRef<number[]>([]);

  const mentionMatches = useMemo(
    () =>
      mentionCandidate
        ? filterMentionProfiles(profiles, mentionCandidate.query, 5)
        : [],
    [mentionCandidate, profiles]
  );

  // Reset draft state and clear pending moderation refresh timers when closing or switching posts
  useEffect(() => {
    if (!isOpen) {
      setCommentText('');
      setReplyTarget(null);
      setCommentError(null);
      setSubmittingComment(false);
      setMentionCandidate(null);
      setMentionActiveIdx(0);
    }
    return () => {
      refreshTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      refreshTimersRef.current = [];
    };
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

  const visibleComments = useMemo(() => {
    if (!post) return [] as SocialComment[];
    return post.comments.filter(
      (comment) =>
        comment.moderationStatus !== 'quarantined' ||
        Boolean(currentUserId && comment.userId === currentUserId)
    );
  }, [currentUserId, post]);

  const { rootComments, repliesByRootId } = useMemo(() => {
    if (!post) {
      return { rootComments: [] as ParsedComment[], repliesByRootId: new Map<string, ParsedComment[]>() };
    }

    const parsedList: ParsedComment[] = visibleComments.map((comment) => {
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
  }, [post, visibleComments]);

  if (!isOpen || !post) return null;

  const isCommentsDisabled = Boolean(
    post.commentsDisabled || parseNotomediaContent(post.content, post.postType).commentsDisabled
  );

  const handleStartReply = (rootCommentId: string, targetUsername: string) => {
    if (isCommentsDisabled) return;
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

    const textCheck = checkTextModeration(trimmed);
    if (!textCheck.allowed) {
      setCommentError(
        textCheck.reason || 'Komentar mengandung bahasa atau tautan yang tidak diizinkan.'
      );
      return;
    }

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
      setMentionCandidate(null);
      if (res.comment?.id && onRefreshComment) {
        const targetPostId = post.id;
        const targetCommentId = res.comment.id;
        const timerId = window.setTimeout(() => {
          refreshTimersRef.current = refreshTimersRef.current.filter((id) => id !== timerId);
          void onRefreshComment(targetPostId, targetCommentId);
        }, 2000);
        refreshTimersRef.current.push(timerId);
      }
    } else {
      setCommentError(res.error || 'Gagal mengirim komentar.');
    }
  };

  const handleNavigateToProfile = (userId: string) => {
    onClose();
    onSelectAuthor(userId);
  };

  const syncCommentMention = (value: string, caret: number | null) => {
    const candidate = caret !== null ? detectMentionAtCaret(value, caret) : null;
    setMentionCandidate(candidate);
    setMentionActiveIdx(0);
  };

  const handleSelectCommentMention = (prof: SocialProfile) => {
    if (!mentionCandidate) return;
    const { nextText, nextCaretIndex } = applyMentionSelection(
      commentText,
      mentionCandidate,
      prof.username
    );
    const clamped = nextText.slice(0, 400);
    setCommentText(clamped);
    setMentionCandidate(null);
    window.setTimeout(() => {
      const el = commentInputRef.current;
      if (el) {
        el.focus();
        const pos = Math.min(nextCaretIndex, clamped.length);
        el.setSelectionRange(pos, pos);
      }
    }, 0);
  };

  const handleCommentKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (mentionMatches.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setMentionActiveIdx((prev) => (prev + 1) % mentionMatches.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setMentionActiveIdx((prev) => (prev - 1 + mentionMatches.length) % mentionMatches.length);
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      const target = mentionMatches[mentionActiveIdx] || mentionMatches[0];
      if (target) handleSelectCommentMention(target);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setMentionCandidate(null);
    }
  };

  const renderCommentItem = (item: ParsedComment, rootCommentId: string, isNested: boolean) => {
    const { comment, replyToUsername, cleanContent } = item;
    const isCommentOwner = Boolean(currentUserId && comment.userId === currentUserId);
    const authorUsername = comment.author?.username || 'anggota';
    const isBotCommenter = isNotomediaBotUsername(comment.author?.username);
    const avatarInitial = authorUsername.charAt(0).toUpperCase() || 'A';
    const hasSafeAvatar = isSafeImageUrl(comment.author?.avatarUrl);
    const authorCosmetics = cosmeticsByUserId?.[comment.userId];

    return (
      <div
        key={comment.id}
        className={`flex items-start gap-2.5 text-sm py-2 ${isNested ? 'pl-0.5' : ''}`}
      >
        {/* 28x28px Avatar (Circular for Bots, Square for Members, clickable to profile) */}
        <NotoplayAvatarFrame
          frameId={authorCosmetics?.equipped_frame}
          shape={isBotCommenter ? 'circle' : 'square'}
          size="xs"
        >
          <button
            type="button"
            onClick={() => handleNavigateToProfile(comment.userId)}
            aria-label={`Lihat profil @${authorUsername}`}
            className={`w-7 h-7 ${
              isBotCommenter ? 'rounded-full' : 'rounded-[2px]'
            } overflow-hidden border bg-[#C85A32] text-white flex items-center justify-center text-xs font-bold shrink-0 cursor-pointer hover:opacity-90 active:scale-95 transition-transform touch-manipulation ${
              isDark ? 'border-[#262626]' : 'border-[#D9CEBF]'
            }`}
          >
            {hasSafeAvatar ? (
              <img
                src={comment.author?.avatarUrl}
                alt={`@${authorUsername}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
                loading="lazy"
                decoding="async"
              />
            ) : (
              avatarInitial
            )}
          </button>
        </NotoplayAvatarFrame>

        {/* Comment Identity (@username only) + CSS Elbow Connector + Body */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
            <button
              type="button"
              onClick={() => handleNavigateToProfile(comment.userId)}
              className={`font-bold hover:text-[#C85A32] transition-colors cursor-pointer text-left ${
                isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
              }`}
            >
              @{authorUsername}
            </button>
            <NotoplayMiniBadge badgeId={authorCosmetics?.equipped_mini_badge} size="xs" />
            <span className={isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'}>·</span>
            <span className={`tabular-nums ${isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'}`}>
              {formatRelativeTimeId(comment.createdAt)}
            </span>
          </div>

          {isCommentOwner && comment.moderationStatus === 'quarantined' && (
            <div
              role="status"
              className={`mt-1.5 mb-1.5 px-2.5 py-2 rounded-[2px] border flex items-start gap-2 text-xs ${
                isDark
                  ? 'border-amber-800/70 bg-[#1F150C] text-amber-200'
                  : 'border-amber-400 bg-amber-50 text-amber-900'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#C85A32]" />
              <div className="min-w-0 space-y-0.5">
                <p className="font-bold leading-snug">Komentar Ditahan Sistem (Karantina)</p>
                <p className="leading-relaxed opacity-90">
                  {comment.moderationReason ||
                    'Komentar ini sementara hanya tampil untuk Anda karena sedang ditinjau oleh Admin dan tidak tayang ke publik.'}
                </p>
              </div>
            </div>
          )}

          {/* Seamless CSS Elbow Connector -> Comment Text */}
          <div className="flex items-start gap-2 mt-1">
            <span
              aria-hidden="true"
              className={`w-3 h-3 shrink-0 mt-0.5 border-l-[1.5px] border-b-[1.5px] rounded-bl-[3px] ${
                isDark ? 'border-[#333333]' : 'border-[#D9CEBF]'
              }`}
            />
            <p
              className={`whitespace-pre-wrap break-words leading-snug text-sm min-w-0 flex-1 ${
                isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
              }`}
            >
              {replyToUsername && (
                (() => {
                  const replyProf = profilesByUsername?.[replyToUsername.toLowerCase()];
                  return replyProf ? (
                    <button
                      type="button"
                      onClick={() => handleNavigateToProfile(replyProf.id)}
                      className="text-xs font-bold text-[#C85A32] hover:underline mr-1.5 cursor-pointer"
                    >
                      @{replyToUsername}
                    </button>
                  ) : (
                    <span className="text-xs font-semibold text-[#C85A32] mr-1.5">
                      @{replyToUsername}
                    </span>
                  );
                })()
              )}
              <MentionText
                text={cleanContent}
                profilesByUsername={profilesByUsername}
                onSelectAuthor={handleNavigateToProfile}
              />
            </p>
          </div>
        </div>

        {/* Balas & Delete Controls */}
        <div className="flex items-center gap-0.5 shrink-0">
          {!isCommentsDisabled && (
            <button
              type="button"
              onClick={() => handleStartReply(rootCommentId, authorUsername)}
              className={`px-2 py-1 min-h-[32px] rounded-[2px] text-xs font-semibold transition-colors cursor-pointer ${
                isDark
                  ? 'text-[#A8A8A8] hover:text-[#C85A32] hover:bg-[#1E1E1E]'
                  : 'text-[#7B6F63] hover:text-[#C85A32] hover:bg-[#FAF7F2]'
              }`}
            >
              Balas
            </button>
          )}

          {isCommentOwner && (
            <button
              type="button"
              onClick={() => void onDeleteComment(comment.id, post.id)}
              aria-label="Hapus komentar"
              title="Hapus komentar"
              className={`p-1.5 min-h-[32px] min-w-[32px] flex items-center justify-center rounded-[2px] transition-colors cursor-pointer ${
                isDark
                  ? 'text-[#A8A8A8] hover:text-rose-400'
                  : 'text-[#8F8275] hover:text-rose-600'
              }`}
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
      className="notomedia-portal font-sans fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/65 backdrop-blur-xs md:p-6 animate-in fade-in duration-150"
    >
      {/* Bottom Sheet on Mobile (~82% viewport, rounded top), Centered Modal on Desktop */}
      <div
        style={
          typeof window !== 'undefined' && window.innerWidth < 768 && sheetHeightPx
            ? { height: `${sheetHeightPx}px` }
            : undefined
        }
        className={`w-full h-[82dvh] max-h-[85dvh] md:h-[75vh] md:max-h-[680px] md:max-w-xl rounded-t-2xl md:rounded-[2px] border-t border-x md:border shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-4 md:slide-in-from-bottom-0 md:zoom-in-95 duration-200 ${
          isDark
            ? 'bg-[#121212] text-[#F5F5F5] border-[#262626]'
            : 'bg-[#FFFDF9] text-[#2B241E] border-[#D9CEBF]'
        }`}
      >
        {/* Mobile Drag Handle Bar */}
        <div className="md:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <span
            aria-hidden="true"
            className={`w-10 h-1 rounded-full ${isDark ? 'bg-[#333333]' : 'bg-[#D9CEBF]'}`}
          />
        </div>

        {/* Minimalist Header: Title "Komentar" + Count + Close Button */}
        <div
          className={`shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b ${
            isDark ? 'border-[#262626] bg-[#121212]' : 'border-[#EAE2D8] bg-[#FFFDF9]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <h3
              className={`text-base sm:text-lg font-bold truncate ${
                isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
              }`}
            >
              Komentar
            </h3>
            <span
              className={`text-xs tabular-nums ${isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'}`}
            >
              ({visibleComments.length})
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel komentar"
            className={`min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-[2px] transition-colors cursor-pointer ${
              isDark
                ? 'text-[#A8A8A8] hover:text-[#F5F5F5] hover:bg-[#1E1E1E]'
                : 'text-[#7B6F63] hover:text-[#2B241E] hover:bg-[#FAF7F2]'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Comment List */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-3 space-y-2.5">
          {rootComments.length === 0 ? (
            <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center py-10 px-4 space-y-2">
              {isCommentsDisabled ? (
                <MessageSquareOff className="w-9 h-9 text-[#C85A32]/40" />
              ) : (
                <MessageSquare className="w-9 h-9 text-[#C85A32]/40" />
              )}
              <p
                className={`text-sm font-semibold ${
                  isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                }`}
              >
                {isCommentsDisabled ? 'Komentar dinonaktifkan' : 'Belum ada komentar'}
              </p>
              <p className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'}`}>
                {isCommentsDisabled
                  ? 'Penulis menonaktifkan komentar untuk kiriman ini.'
                  : 'Mulai percakapan dengan menulis komentar di bawah.'}
              </p>
            </div>
          ) : (
            <div className={`divide-y ${isDark ? 'divide-[#262626]' : 'divide-[#F0E8DE]'}`}>
              {rootComments.map((rootItem) => {
                const nestedReplies = repliesByRootId.get(rootItem.comment.id) || [];
                return (
                  <div key={rootItem.comment.id} className="py-1.5 space-y-1">
                    {renderCommentItem(rootItem, rootItem.comment.id, false)}

                    {nestedReplies.length > 0 && (
                      <div
                        className={`ml-6 sm:ml-8 pl-3 border-l space-y-1 ${
                          isDark ? 'border-[#262626]' : 'border-[#D9CEBF]'
                        }`}
                      >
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
        <div
          className={`relative shrink-0 border-t px-4 sm:px-5 py-3 space-y-2 safe-area-pb ${
            isDark ? 'border-[#262626] bg-[#121212]' : 'border-[#EAE2D8] bg-[#FAF7F2]'
          }`}
        >
          {isCommentsDisabled ? (
            <div
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-[2px] border text-xs font-medium text-center ${
                isDark
                  ? 'border-[#262626] bg-[#0A0A0A] text-[#A8A8A8]'
                  : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#6F645A]'
              }`}
            >
              <MessageSquareOff className="w-4 h-4 text-[#C85A32] shrink-0" />
              <span>Penulis menonaktifkan komentar untuk kiriman ini</span>
            </div>
          ) : (
            <>
              {mentionMatches.length > 0 && (
                <div className="relative">
                  <MentionAutocompleteDropdown
                    profiles={mentionMatches}
                    activeIndex={mentionActiveIdx}
                    isDark={isDark}
                    placement="above"
                    onSelect={handleSelectCommentMention}
                  />
                </div>
              )}

              {replyTarget && (
                <div
                  className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-[2px] border text-xs ${
                    isDark
                      ? 'border-[#C85A32]/40 bg-[#000000] text-[#F5F5F5]'
                      : 'border-[#C85A32]/35 bg-[#FFFDF9] text-[#2B241E]'
                  }`}
                >
                  <span>
                    Membalas{' '}
                    <strong className="font-semibold text-[#C85A32]">
                      @{replyTarget.targetUsername}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyTarget(null)}
                    aria-label="Batalkan balasan"
                    className={`p-0.5 cursor-pointer ${
                      isDark
                        ? 'text-[#A8A8A8] hover:text-[#F5F5F5]'
                        : 'text-[#7B6F63] hover:text-[#2B241E]'
                    }`}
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
                  onChange={(e) => {
                    const val = e.target.value;
                    setCommentText(val);
                    syncCommentMention(val, e.target.selectionStart);
                  }}
                  onClick={(e) =>
                    syncCommentMention(e.currentTarget.value, e.currentTarget.selectionStart)
                  }
                  onKeyDown={handleCommentKeyDown}
                  onBlur={() => window.setTimeout(() => setMentionCandidate(null), 150)}
                  placeholder={
                    replyTarget
                      ? `Balas @${replyTarget.targetUsername}... (ketik @ untuk mention)`
                      : 'Tulis komentar... (ketik @ untuk mention)'
                  }
                  maxLength={400}
                  className={`flex-1 min-h-[44px] px-3.5 py-2 rounded-[2px] border text-sm focus:outline-hidden focus:border-[#C85A32] ${
                    isDark
                      ? 'border-[#262626] bg-[#000000] text-[#F5F5F5] placeholder-[#A8A8A8]'
                      : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E] placeholder-[#8F8275]'
                  }`}
                />
                <button
                  type="submit"
                  disabled={submittingComment || !commentText.trim()}
                  aria-label="Kirim komentar"
                  className="min-h-[44px] px-4 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">
                    {submittingComment ? 'Mengirim...' : 'Kirim'}
                  </span>
                </button>
              </form>

              {commentError && <p className="text-xs text-rose-500">{commentError}</p>}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
