/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Heart,
  MessageSquare,
  Bookmark,
  Trash2,
  Check,
  BarChart2,
  Settings,
  Music,
  Volume2,
  VolumeX,
  ExternalLink,
  MoreVertical,
  Flag,
  ShieldAlert,
  Loader2,
  HeartOff,
  MessageSquareOff,
} from 'lucide-react';
import {
  NotomediaReportReason,
  NotoplayPublicCosmetics,
  SocialNoteTag,
  SocialPost,
  SocialProfile,
  ThemeMode,
} from '../../types';
import { formatRelativeTimeId } from '../../hooks/useNotomedia';
import { isSafeImageUrl } from '../../lib/imageCompression';
import {
  getNoteBackgroundOption,
  isNotomediaBotUsername,
  parseNotomediaContent,
  stripNotomediaHtmlToPlainText,
} from '../../lib/notomediaContent';
import { buildYoutubeNoCookieEmbedUrl } from '../../lib/notomediaModeration';
import { useNotomediaPostAudio } from '../../lib/notomediaAudioManager';
import { ConfirmDeleteModal } from '../Common/ConfirmDeleteModal';
import { AdaptiveModalShell } from '../Common/AdaptiveModalShell';
import { NoteRichTextRenderer } from './NoteRichTextRenderer';
import { PostMediaCarousel } from './PostMediaCarousel';
import { MentionText } from './MentionText';
import { NotoplayAvatarFrame, NotoplayMiniBadge } from './NotoplayCosmetics';

const REPORT_REASONS: NotomediaReportReason[] = [
  'Konten Tidak Senonoh',
  'Spam / Penipuan',
  'Perundungan / Ujaran Kebencian',
  'Video Bermasalah',
];

interface PostCardProps {
  post: SocialPost;
  currentUserId?: string;
  isHighlighted?: boolean;
  isDark?: boolean;
  appTheme?: ThemeMode;
  enableAutoAudio?: boolean;
  flush?: boolean;
  profilesByUsername?: Record<string, SocialProfile>;
  cosmeticsByUserId?: Record<string, NotoplayPublicCosmetics>;
  onToggleLike: (postId: string) => void;
  onVotePoll?: (postId: string, optionIndex: number) => void;
  onOpenComments: (post: SocialPost) => void;
  onDeletePost: (post: SocialPost) => Promise<{ success: boolean; error?: string }>;
  onSaveToNotes: (post: SocialPost) => void;
  onSelectAuthor: (userId: string) => void;
  onSelectTag?: (tag: SocialNoteTag) => void;
  showModerationAction?: boolean;
  onModeratePost?: (post: SocialPost) => void;
  onReportPost?: (
    postId: string,
    reason: string
  ) => Promise<{ success: boolean; alreadyReported?: boolean; error?: string }>;
  onShowToast?: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  currentUserId,
  isHighlighted = false,
  isDark = false,
  appTheme = 'light',
  enableAutoAudio = true,
  flush = false,
  profilesByUsername,
  cosmeticsByUserId,
  onToggleLike,
  onVotePoll,
  onOpenComments,
  onDeletePost,
  onSaveToNotes,
  onSelectAuthor,
  onSelectTag,
  showModerationAction = false,
  onModeratePost,
  onReportPost,
  onShowToast,
}) => {
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [savedJustNow, setSavedJustNow] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [selectedReportReason, setSelectedReportReason] = useState<NotomediaReportReason>(
    REPORT_REASONS[0]
  );
  const [submittingReport, setSubmittingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const isOwner = Boolean(currentUserId && post.userId === currentUserId);
  const canModerate = Boolean(showModerationAction && onModeratePost && !isOwner);
  const canReport = Boolean(!isOwner && onReportPost);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  const handleSubmitReport = async () => {
    if (!onReportPost || submittingReport) return;
    setSubmittingReport(true);
    setReportError(null);
    const res = await onReportPost(post.id, selectedReportReason);
    setSubmittingReport(false);
    if (res.success) {
      setReportModalOpen(false);
      onShowToast?.('success', 'Laporan dikirim. Terima kasih telah menjaga keamanan komunitas.');
    } else {
      const msg = res.error || 'Gagal mengirim laporan.';
      setReportError(msg);
      if (res.alreadyReported) {
        onShowToast?.('info', msg);
      }
    }
  };

  const handleSaveClick = () => {
    onSaveToNotes(post);
    setSavedJustNow(true);
    window.setTimeout(() => setSavedJustNow(false), 2200);
  };

  const username = post.author.username || 'anggota';
  const isBotAuthor = isNotomediaBotUsername(post.author.username);
  const initials = username.charAt(0).toUpperCase();

  const parsedContent = parseNotomediaContent(post.content, post.postType);
  const likesDisabled = Boolean(post.likesDisabled || parsedContent.likesDisabled);
  const commentsDisabled = Boolean(post.commentsDisabled || parsedContent.commentsDisabled);
  const visibleCommentsCount = post.comments.filter(
    (c) =>
      c.moderationStatus !== 'quarantined' ||
      Boolean(currentUserId && c.userId === currentUserId)
  ).length;
  const commentButtonDisabled = commentsDisabled && visibleCommentsCount === 0;
  const bodyContent = parsedContent.bodyContent;
  const moreText = parsedContent.moreText;
  const poll = post.poll || parsedContent.poll;
  const musicTrack = post.musicTrack || parsedContent.embeddedMusicTrack || null;
  const youtubeVideoId = post.youtubeVideoId || parsedContent.embeddedYoutubeVideoId || null;
  const youtubeEmbedUrl = buildYoutubeNoCookieEmbedUrl(youtubeVideoId);
  const resolvedMediaUrls =
    post.mediaUrls && post.mediaUrls.length > 0
      ? post.mediaUrls
      : parsedContent.embeddedMediaUrls.length > 0
      ? parsedContent.embeddedMediaUrls
      : post.imageUrl
      ? [post.imageUrl]
      : [];
  const noteBgOption =
    post.postType === 'note' ? getNoteBackgroundOption(parsedContent.noteBackground) : null;

  const {
    targetRef: audioTargetRef,
    isMuted,
    isThisPostPlaying: isPlaying,
    toggleMute,
  } = useNotomediaPostAudio(
    post.id,
    musicTrack?.previewUrl,
    Boolean(enableAutoAudio && musicTrack?.previewUrl)
  );

  const hasBodyOrMore = Boolean(bodyContent || moreText);
  const plainBodyText = stripNotomediaHtmlToPlainText(bodyContent);
  const bodyLineCount = plainBodyText ? plainBodyText.split('\n').length : 0;
  const combinedPlainText =
    post.postType === 'note' && moreText
      ? [plainBodyText, moreText].filter(Boolean).join('\n')
      : plainBodyText;
  const combinedLineCount = combinedPlainText ? combinedPlainText.split('\n').length : 0;
  const isLongText =
    plainBodyText.length > 260 ||
    bodyLineCount > 5 ||
    (post.postType === 'note' &&
      Boolean(moreText) &&
      (combinedPlainText.length > 260 || combinedLineCount > 5));
  const shouldClampText = isLongText && !isExpanded;
  const myPollVote = post.myPollVote ?? null;
  const hasVoted = myPollVote !== null && myPollVote !== undefined;
  const totalPollVotes = post.totalPollVotes ?? 0;

  const cleanSnippetForDelete =
    stripNotomediaHtmlToPlainText(post.content).slice(0, 60) ||
    poll?.question.slice(0, 60) ||
    (youtubeEmbedUrl
      ? 'Postingan Video YouTube'
      : `Postingan ${post.postType === 'photo' ? 'Foto' : 'Catatan'}`);

  const pendingBannerPalette = isDark
    ? 'border-[#2D2620] bg-[#14110E] text-[#C9BEB2]'
    : 'border-[#DFD5C8] bg-[#F5EFE6] text-[#6B5D51]';

  const quarantineBannerPalette =
    appTheme === 'christmas'
      ? isDark
        ? 'border-[#7F1D1D] bg-[#241010] text-[#FECACA]'
        : 'border-[#DC2626]/40 bg-[#FEF2F2] text-[#991B1B]'
      : appTheme === 'dark-coffee' || isDark
      ? isDark
        ? 'border-amber-800/70 bg-[#1F150C] text-amber-200'
        : 'border-amber-600/40 bg-[#FBF2E4] text-amber-900'
      : 'border-amber-400 bg-amber-50 text-amber-900';

  const musicBarPalette =
    appTheme === 'christmas'
      ? isDark
        ? {
            container: 'bg-[#0C1F17] border-[#1E4735]',
            coverBorder: 'border-[#255741] bg-[#122D21]',
            title: 'text-[#F2FAF5]',
            artist: 'text-[#A3CDB6]',
            accentIcon: 'text-[#DC2626]',
            muteBtnActive: 'border-[#DC2626]/60 bg-[#DC2626]/15 text-[#FCA5A5]',
            muteBtnMuted: 'border-[#1E4735] bg-[#122D21] text-[#A3CDB6] hover:text-[#F2FAF5]',
          }
        : {
            container: 'bg-[#EEF6F1] border-[#C4DECD]',
            coverBorder: 'border-[#B3D2BE] bg-[#E3EFE8]',
            title: 'text-[#143326]',
            artist: 'text-[#3F6B54]',
            accentIcon: 'text-[#B91C1C]',
            muteBtnActive: 'border-[#B91C1C]/45 bg-[#B91C1C]/12 text-[#B91C1C]',
            muteBtnMuted: 'border-[#C4DECD] bg-[#FAFDFB] text-[#3F6B54] hover:text-[#143326]',
          }
      : isDark || appTheme === 'dark-coffee'
      ? isDark
        ? {
            container: 'bg-[#15110E] border-[#332922]',
            coverBorder: 'border-[#3D3128] bg-[#211A15]',
            title: 'text-[#F3ECE4]',
            artist: 'text-[#B5A596]',
            accentIcon: 'text-[#C88A52]',
            muteBtnActive: 'border-[#C88A52]/65 bg-[#C88A52]/18 text-[#E4AF7D]',
            muteBtnMuted: 'border-[#332922] bg-[#1F1915] text-[#B5A596] hover:text-[#F3ECE4]',
          }
        : {
            container: 'bg-[#EFE5D8] border-[#CDBEA9]',
            coverBorder: 'border-[#C5B49D] bg-[#E5D7C6]',
            title: 'text-[#2B2017]',
            artist: 'text-[#6A5849]',
            accentIcon: 'text-[#8C5327]',
            muteBtnActive: 'border-[#8C5327]/50 bg-[#8C5327]/12 text-[#8C5327]',
            muteBtnMuted: 'border-[#CDBEA9] bg-[#FAF5EE] text-[#6A5849] hover:text-[#2B2017]',
          }
      : {
          container: 'bg-[#F4ECE1] border-[#D9CEBF]',
          coverBorder: 'border-[#D9CEBF] bg-[#FAF7F2]',
          title: 'text-[#2B241E]',
          artist: 'text-[#6F645A]',
          accentIcon: 'text-[#C85A32]',
          muteBtnActive: 'border-[#C85A32]/50 bg-[#C85A32]/12 text-[#C85A32]',
          muteBtnMuted: 'border-[#D9CEBF] bg-[#FFFDF9] text-[#6F645A] hover:text-[#2B241E]',
        };

  return (
    <article
      ref={audioTargetRef}
      id={`notomedia-post-${post.id}`}
      className={`font-sans transition-all duration-300 ${
        isDark ? 'bg-[#000000]' : 'bg-[#FAF7F2]'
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
        {(() => {
          const authorCosmetics = cosmeticsByUserId?.[post.userId];
          return (
            <div className="flex items-center gap-3 min-w-0">
              <NotoplayAvatarFrame
                frameId={authorCosmetics?.equipped_frame}
                shape={isBotAuthor ? 'circle' : 'square'}
                size="sm"
              >
                <button
                  type="button"
                  onClick={() => onSelectAuthor(post.userId)}
                  aria-label={`Lihat profil @${username}`}
                  className={`w-10 h-10 ${
                    isBotAuthor ? 'rounded-full' : 'rounded-[2px]'
                  } overflow-hidden border bg-[#C85A32] text-white flex items-center justify-center font-bold text-sm shrink-0 cursor-pointer touch-manipulation ${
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
              </NotoplayAvatarFrame>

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
                  {isBotAuthor && (
                    <span className="rounded-[2px] border border-[#C85A32]/50 bg-[#C85A32]/15 text-[#C85A32] text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5">
                      BOT
                    </span>
                  )}
                  <NotoplayMiniBadge badgeId={authorCosmetics?.equipped_mini_badge} size="xs" />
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
          );
        })()}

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

          {canReport && (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label="Opsi postingan"
                aria-expanded={menuOpen}
                title="Opsi postingan"
                className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[2px] border border-transparent transition-colors cursor-pointer touch-manipulation ${
                  menuOpen
                    ? isDark
                      ? 'border-[#262626] bg-[#141414] text-[#F5F5F5]'
                      : 'border-[#D9CEBF] bg-[#F2ECE3] text-[#2B241E]'
                    : isDark
                    ? 'text-[#A8A8A8] hover:text-[#F5F5F5] hover:bg-[#141414]'
                    : 'text-[#8F8275] hover:text-[#2B241E] hover:bg-[#F2ECE3]'
                }`}
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className={`absolute right-0 top-full mt-1 w-48 rounded-[2px] border shadow-lg z-20 overflow-hidden ${
                    isDark
                      ? 'border-[#262626] bg-[#0A0A0A] text-[#F5F5F5]'
                      : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E]'
                  }`}
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setReportError(null);
                      setSelectedReportReason(REPORT_REASONS[0]);
                      setReportModalOpen(true);
                    }}
                    className={`w-full min-h-[42px] px-3.5 py-2 text-xs font-semibold flex items-center gap-2 text-left transition-colors cursor-pointer ${
                      isDark
                        ? 'text-rose-300 hover:bg-rose-950/40'
                        : 'text-rose-700 hover:bg-rose-50'
                    }`}
                  >
                    <Flag className="w-3.5 h-3.5 shrink-0" />
                    <span>Laporkan Postingan</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Layer 2: Owner Pending Security Verification Strip (Only visible to post owner) */}
      {isOwner && post.moderationStatus === 'pending' && (
        <div
          role="status"
          aria-live="polite"
          className={`mx-4 sm:mx-5 mb-3 px-3 py-2 rounded-[2px] border flex items-center gap-2 text-xs ${pendingBannerPalette}`}
        >
          <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-[#C85A32]" />
          <span className="font-medium">Sedang diverifikasi keamanan...</span>
        </div>
      )}

      {/* Layer 2: Owner Quarantine Status Banner (Only visible to post owner) */}
      {isOwner && post.moderationStatus === 'quarantined' && (
        <div
          role="status"
          className={`mx-4 sm:mx-5 mb-3 px-3.5 py-2.5 rounded-[2px] border flex items-start gap-2.5 text-xs ${quarantineBannerPalette}`}
        >
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#C85A32]" />
          <div className="min-w-0 space-y-0.5">
            <p className="font-bold">Postingan Ditahan Sistem (Karantina)</p>
            <p className="leading-relaxed opacity-90">
              {post.moderationReason ||
                'Postingan ini sementara hanya tampil untuk Anda karena sedang ditinjau oleh Admin.'}
            </p>
          </div>
        </div>
      )}

      {/* Privacy-Friendly 16:9 YouTube Public Embed OR 1-3 Photo Carousel */}
      {youtubeEmbedUrl ? (
        <div className="px-4 sm:px-5 pb-3">
          <div
            className={`w-full aspect-video rounded-[2px] overflow-hidden border ${
              isDark ? 'border-[#262626] bg-[#0A0A0A]' : 'border-[#D9CEBF] bg-black'
            }`}
          >
            <iframe
              src={youtubeEmbedUrl}
              title={`Video YouTube oleh @${username}`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
              className="w-full h-full border-0"
            />
          </div>
        </div>
      ) : (
        post.postType === 'photo' &&
        resolvedMediaUrls.length > 0 && (
          <div
            className={`border-y ${
              isDark ? 'border-[#262626] bg-[#000000]' : 'border-[#EAE2D8] bg-[#F4ECE3]/70'
            }`}
          >
            <PostMediaCarousel
              mediaUrls={resolvedMediaUrls}
              altBase={
                bodyContent
                  ? stripNotomediaHtmlToPlainText(bodyContent).slice(0, 80)
                  : `Foto oleh @${username}`
              }
              isDark={isDark}
            />
          </div>
        )
      )}

      {/* Editorial Body Copy + Optional MORE Note (1:1 minimum square for colored Notes, vertically centered) */}
      {hasBodyOrMore && (
        <div
          className={`${
            noteBgOption
              ? `${noteBgOption.bgClass} ${
                  isExpanded ? 'min-h-[320px]' : 'aspect-square'
                } w-full flex flex-col justify-center px-6 sm:px-10 py-8 border-t ${
                  isDark ? 'border-[#262626]' : 'border-[#EAE2D8]'
                }`
              : 'px-4 sm:px-5 py-3.5'
          }`}
        >
          <div className={shouldClampText ? 'line-clamp-5 overflow-hidden' : 'space-y-2.5'}>
            {bodyContent &&
              (post.postType === 'note' ? (
                <NoteRichTextRenderer
                  content={bodyContent}
                  isDark={isDark}
                  forceLightSurface={Boolean(noteBgOption && !noteBgOption.isDarkSurface)}
                  forceDarkSurface={Boolean(noteBgOption?.isDarkSurface)}
                  profilesByUsername={profilesByUsername}
                  onSelectAuthor={onSelectAuthor}
                />
              ) : (
                <p
                  className={`whitespace-pre-wrap break-words leading-relaxed text-[15px] ${
                    isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                  }`}
                >
                  <MentionText
                    text={bodyContent}
                    profilesByUsername={profilesByUsername}
                    onSelectAuthor={onSelectAuthor}
                  />
                </p>
              ))}

            {post.postType === 'note' && moreText && (
              <p
                className={`pt-2 border-t whitespace-pre-wrap break-words text-sm leading-relaxed ${
                  shouldClampText ? 'mt-2.5 ' : ''
                }${
                  noteBgOption?.isDarkSurface
                    ? 'border-[#FAF7F2]/15 text-[#E5DDD2]'
                    : noteBgOption
                    ? 'border-[#2B241E]/15 text-[#594E44]'
                    : isDark
                    ? 'border-[#262626] text-[#A8A8A8]'
                    : 'border-[#EAE2D8] text-[#594E44]'
                }`}
              >
                <MentionText
                  text={moreText}
                  profilesByUsername={profilesByUsername}
                  onSelectAuthor={onSelectAuthor}
                />
              </p>
            )}
          </div>

          {isLongText && (
            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              aria-expanded={isExpanded}
              className={`text-xs font-semibold hover:underline cursor-pointer mt-1.5 inline-block self-start ${
                noteBgOption?.isDarkSurface
                  ? 'text-[#F29C76]'
                  : noteBgOption
                  ? 'text-[#9E3F1C]'
                  : 'text-[#C85A32]'
              }`}
            >
              {isExpanded ? 'Sembunyikan' : 'Baca selengkapnya'}
            </button>
          )}
        </div>
      )}

      {/* Integrated Interactive Poll (Directly Below Description/Note Inside Same Post Container) */}
      {poll && (
        <div
          className={`px-4 sm:px-5 pb-4 space-y-2.5 ${
            hasBodyOrMore ? 'pt-1' : 'pt-3.5'
          }`}
        >
          <div
            className={`pt-3 ${
              hasBodyOrMore
                ? `border-t ${isDark ? 'border-[#262626]' : 'border-[#EAE2D8]'}`
                : ''
            } space-y-2.5`}
          >
            <div className="flex items-start gap-2">
              <BarChart2 className="w-4 h-4 text-[#C85A32] shrink-0 mt-0.5" />
              <p
                className={`text-sm font-bold leading-snug ${
                  isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                }`}
              >
                {poll.question}
              </p>
            </div>

            <div className="space-y-1.5">
              {poll.options.map((optionText, idx) => {
                const isChosen = myPollVote === idx;
                const optionCount = post.pollVotes?.[idx] || 0;
                const pct =
                  hasVoted && totalPollVotes > 0
                    ? Math.round((optionCount / totalPollVotes) * 100)
                    : 0;

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onVotePoll?.(post.id, idx)}
                    aria-pressed={isChosen}
                    className={`relative w-full min-h-[42px] px-3 py-2 rounded-[2px] border overflow-hidden text-left transition-colors cursor-pointer touch-manipulation ${
                      isChosen
                        ? 'border-[#C85A32]'
                        : isDark
                        ? 'border-[#262626] bg-[#000000] hover:border-[#C85A32]/60'
                        : 'border-[#D9CEBF] bg-[#FAF7F2] hover:border-[#C85A32]/60'
                    }`}
                  >
                    {/* Visual Percentage Bar Fill (Shown Only After User Votes) */}
                    {hasVoted && (
                      <span
                        aria-hidden="true"
                        style={{ width: `${pct}%` }}
                        className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                          isChosen
                            ? 'bg-[#C85A32]/20'
                            : isDark
                            ? 'bg-[#262626]/70'
                            : 'bg-[#EAE2D8]/75'
                        }`}
                      />
                    )}

                    <div className="relative flex items-center justify-between gap-3 text-sm">
                      <span
                        className={`flex items-center gap-2 min-w-0 ${
                          isChosen
                            ? 'font-bold text-[#C85A32]'
                            : isDark
                            ? 'font-medium text-[#F5F5F5]'
                            : 'font-medium text-[#2B241E]'
                        }`}
                      >
                        {isChosen && <Check className="w-3.5 h-3.5 shrink-0 text-[#C85A32]" />}
                        <span className="break-words">{optionText}</span>
                      </span>

                      {hasVoted && (
                        <span
                          className={`text-xs font-semibold tabular-nums shrink-0 ${
                            isChosen
                              ? 'text-[#C85A32]'
                              : isDark
                              ? 'text-[#A8A8A8]'
                              : 'text-[#6F645A]'
                          }`}
                        >
                          {pct}% ({optionCount})
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <p
              className={`text-xs tabular-nums ${
                isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'
              }`}
            >
              {hasVoted
                ? `${totalPollVotes} suara · Ketuk opsi lain untuk ubah pilihan`
                : 'Pilih salah satu opsi untuk melihat hasil suara'}
            </p>
          </div>
        </div>
      )}

      {/* Minimalist Song Attachment Bar (Auto-plays when centered & unmuted) */}
      {musicTrack && (
        <div
          className={`mx-4 sm:mx-5 mb-3 mt-1 px-2.5 py-2 rounded-[2px] border flex items-center gap-2.5 transition-colors ${musicBarPalette.container}`}
        >
          {isSafeImageUrl(musicTrack.artworkUrl) ? (
            <img
              src={musicTrack.artworkUrl}
              alt={musicTrack.title}
              referrerPolicy="no-referrer"
              loading="lazy"
              className={`w-9 h-9 rounded-[2px] object-cover border shrink-0 ${musicBarPalette.coverBorder}`}
            />
          ) : (
            <div
              className={`w-9 h-9 rounded-[2px] border flex items-center justify-center shrink-0 ${musicBarPalette.coverBorder}`}
            >
              <Music className={`w-4 h-4 ${musicBarPalette.accentIcon}`} />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <p className={`text-xs font-bold truncate ${musicBarPalette.title}`}>
                {musicTrack.title}
              </p>
              {isPlaying && (
                <span
                  aria-label="Sedang diputar"
                  className="inline-flex items-end gap-[2px] h-2.5 shrink-0"
                >
                  <span className="w-[2px] h-2.5 bg-[#C85A32] animate-pulse" />
                  <span className="w-[2px] h-1.5 bg-[#C85A32] animate-pulse" />
                  <span className="w-[2px] h-2 bg-[#C85A32] animate-pulse" />
                </span>
              )}
            </div>
            <p className={`text-[11px] truncate ${musicBarPalette.artist}`}>
              {musicTrack.artist}
            </p>
          </div>

          {musicTrack.trackViewUrl && isSafeImageUrl(musicTrack.trackViewUrl) && (
            <a
              href={musicTrack.trackViewUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Buka ${musicTrack.title} di Apple Music`}
              title="Buka di Apple Music"
              className={`min-w-[32px] min-h-[32px] rounded-[2px] flex items-center justify-center opacity-70 hover:opacity-100 transition-opacity shrink-0 ${musicBarPalette.artist}`}
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}

          <button
            type="button"
            onClick={toggleMute}
            aria-pressed={!isMuted}
            aria-label={isMuted ? 'Bunyikan lagu' : 'Bisukan lagu'}
            title={isMuted ? 'Bunyikan lagu' : 'Bisukan lagu'}
            className={`min-w-[36px] min-h-[36px] px-2 rounded-[2px] border flex items-center justify-center gap-1.5 text-[11px] font-semibold transition-colors cursor-pointer touch-manipulation shrink-0 ${
              isMuted ? musicBarPalette.muteBtnMuted : musicBarPalette.muteBtnActive
            }`}
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4 shrink-0" />
            ) : (
              <Volume2 className="w-4 h-4 shrink-0" />
            )}
          </button>
        </div>
      )}

      {/* Action Buttons: 3 Columns (or 4 Columns with Admin Moderation Gear on Other Members' Posts) */}
      <div
        className={`grid ${canModerate ? 'grid-cols-4' : 'grid-cols-3'} divide-x border-t ${
          isDark ? 'divide-[#262626] border-[#262626]' : 'divide-[#EAE2D8] border-[#EAE2D8]'
        }`}
      >
        <button
          type="button"
          disabled={likesDisabled}
          onClick={() => {
            if (likesDisabled) return;
            onToggleLike(post.id);
          }}
          aria-pressed={likesDisabled ? undefined : post.likedByMe}
          aria-label={likesDisabled ? 'Like nonaktif' : `Apresiasi (${post.likesCount})`}
          title={likesDisabled ? 'Like dinonaktifkan' : 'Apresiasi'}
          className={`min-h-[44px] px-2 flex items-center justify-center gap-1.5 transition-colors touch-manipulation ${
            likesDisabled
              ? isDark
                ? 'text-[#6E6E6E] bg-[#0A0A0A]/60 cursor-not-allowed opacity-75'
                : 'text-[#9B8F83] bg-[#F5EFE7]/70 cursor-not-allowed opacity-75'
              : post.likedByMe
              ? 'text-[#C85A32] bg-[#C85A32]/12 font-semibold cursor-pointer'
              : isDark
              ? 'text-[#A8A8A8] hover:text-[#F5F5F5] hover:bg-[#121212] cursor-pointer'
              : 'text-[#6F645A] hover:text-[#2B241E] hover:bg-[#F2ECE3] cursor-pointer'
          }`}
        >
          {likesDisabled ? (
            <>
              <HeartOff className="w-4 h-4 shrink-0" />
              <span className="text-[11px] font-medium truncate">Like nonaktif</span>
            </>
          ) : (
            <>
              <Heart
                className={`w-4 h-4 shrink-0 ${post.likedByMe ? 'fill-[#C85A32] text-[#C85A32]' : ''}`}
              />
              <span className="text-xs font-semibold tabular-nums">{post.likesCount}</span>
            </>
          )}
        </button>

        <button
          type="button"
          disabled={commentButtonDisabled}
          onClick={() => {
            if (commentButtonDisabled) return;
            onOpenComments(post);
          }}
          aria-label={
            commentsDisabled
              ? visibleCommentsCount > 0
                ? `Komentar nonaktif (${visibleCommentsCount} komentar)`
                : 'Komentar nonaktif'
              : `Buka komentar (${visibleCommentsCount})`
          }
          title={
            commentsDisabled
              ? visibleCommentsCount > 0
                ? `Komentar dinonaktifkan (${visibleCommentsCount} komentar)`
                : 'Komentar dinonaktifkan'
              : 'Komentar'
          }
          className={`min-h-[44px] px-2 flex items-center justify-center gap-1.5 transition-colors touch-manipulation ${
            commentButtonDisabled
              ? isDark
                ? 'text-[#6E6E6E] bg-[#0A0A0A]/60 cursor-not-allowed opacity-75'
                : 'text-[#9B8F83] bg-[#F5EFE7]/70 cursor-not-allowed opacity-75'
              : commentsDisabled
              ? isDark
                ? 'text-[#8F8F8F] hover:text-[#C9C9C9] hover:bg-[#121212] cursor-pointer'
                : 'text-[#8A7E72] hover:text-[#2B241E] hover:bg-[#F2ECE3] cursor-pointer'
              : isDark
              ? 'text-[#A8A8A8] hover:text-[#F5F5F5] hover:bg-[#121212] cursor-pointer'
              : 'text-[#6F645A] hover:text-[#2B241E] hover:bg-[#F2ECE3] cursor-pointer'
          }`}
        >
          {commentsDisabled ? (
            <>
              <MessageSquareOff className="w-4 h-4 shrink-0" />
              <span className="text-[11px] font-medium truncate">Komentar nonaktif</span>
            </>
          ) : (
            <>
              <MessageSquare className="w-4 h-4 shrink-0" />
              <span className="text-xs font-semibold tabular-nums">{visibleCommentsCount}</span>
            </>
          )}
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
              ? 'text-[#A8A8A8] hover:text-[#C85A32] hover:bg-[#121212]'
              : 'text-[#6F645A] hover:text-[#C85A32] hover:bg-[#F2ECE3]'
          }`}
        >
          {savedJustNow ? (
            <Check className="w-4 h-4 shrink-0" />
          ) : (
            <Bookmark className="w-4 h-4 shrink-0" />
          )}
        </button>

        {canModerate && (
          <button
            type="button"
            onClick={() => onModeratePost?.(post)}
            aria-label="Moderasi postingan"
            title="Moderasi postingan"
            className={`min-h-[44px] flex items-center justify-center transition-colors cursor-pointer touch-manipulation ${
              isDark
                ? 'text-[#A8A8A8] hover:text-[#C85A32] hover:bg-[#121212]'
                : 'text-[#6F645A] hover:text-[#C85A32] hover:bg-[#F2ECE3]'
            }`}
          >
            <Settings className="w-4 h-4 shrink-0" />
          </button>
        )}
      </div>

      <ConfirmDeleteModal
        isOpen={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          void onDeletePost(post);
        }}
        title="Hapus Postingan Notomedia"
        itemName={cleanSnippetForDelete}
        description="Postingan ini beserta media dan komentar di dalamnya akan dihapus permanen."
        forceDark={isDark}
      />

      {/* Community Report Reason Dialog */}
      <AdaptiveModalShell
        isOpen={reportModalOpen}
        onClose={() => !submittingReport && setReportModalOpen(false)}
        title="Laporkan Postingan"
        subtitle={`Karya @${username}`}
        icon={<Flag className="w-5 h-5 text-[#C85A32]" />}
        maxWidthClass="md:max-w-md"
        forceDark={isDark}
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setReportModalOpen(false)}
              disabled={submittingReport}
              className={`min-h-[44px] px-4 py-2 rounded-[2px] border text-sm font-medium transition-colors cursor-pointer ${
                isDark
                  ? 'border-[#262626] text-[#A8A8A8] hover:text-[#F5F5F5] hover:bg-[#1E1E1E]'
                  : 'border-[#D8CEC1] text-[#7B6F63] hover:text-[#2B241E] hover:bg-[#F4ECE3]'
              }`}
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => void handleSubmitReport()}
              disabled={submittingReport}
              className="min-h-[44px] px-5 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              {submittingReport && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{submittingReport ? 'Mengirim...' : 'Kirim Laporan'}</span>
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          <p className={`text-xs leading-relaxed ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
            Pilih alasan pelanggaran yang paling sesuai. Laporan Anda bersifat rahasia dan akan ditinjau oleh Admin.
          </p>

          <div className="space-y-2">
            {REPORT_REASONS.map((reason) => {
              const active = selectedReportReason === reason;
              return (
                <button
                  key={reason}
                  type="button"
                  onClick={() => {
                    setSelectedReportReason(reason);
                    setReportError(null);
                  }}
                  aria-pressed={active}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-[2px] border text-sm font-semibold flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#C85A32] bg-[#C85A32]/12 text-[#C85A32]'
                      : isDark
                      ? 'border-[#262626] bg-[#0A0A0A] text-[#F5F5F5] hover:border-[#C85A32]/50'
                      : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E] hover:border-[#C85A32]/50'
                  }`}
                >
                  <span>{reason}</span>
                  {active && <Check className="w-4 h-4 shrink-0 text-[#C85A32]" />}
                </button>
              );
            })}
          </div>

          {reportError && (
            <div
              className={`p-3 rounded-[2px] border text-xs font-medium ${
                isDark
                  ? 'border-amber-800/70 bg-amber-950/40 text-amber-200'
                  : 'border-amber-300 bg-amber-50 text-amber-800'
              }`}
            >
              {reportError}
            </div>
          )}
        </div>
      </AdaptiveModalShell>
    </article>
  );
};
