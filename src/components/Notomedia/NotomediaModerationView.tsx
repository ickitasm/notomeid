/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  ShieldAlert,
  AlertTriangle,
  Trash2,
  Loader2,
  Image as ImageIcon,
  BarChart2,
} from 'lucide-react';
import { SocialPost } from '../../types';
import { formatRelativeTimeId } from '../../hooks/useNotomedia';
import { isSafeImageUrl } from '../../lib/imageCompression';
import {
  getNoteBackgroundOption,
  parseNotomediaContent,
  stripNotomediaHtmlToPlainText,
} from '../../lib/notomediaContent';
import { buildYoutubeNoCookieEmbedUrl } from '../../lib/notomediaModeration';
import { NoteRichTextRenderer } from './NoteRichTextRenderer';
import { AdaptiveModalShell } from '../Common/AdaptiveModalShell';

interface NotomediaModerationViewProps {
  post: SocialPost;
  isDark: boolean;
  onWarnOwner: (
    post: SocialPost,
    category: string,
    reason: string
  ) => Promise<{ success: boolean; error?: string }>;
  onDeleteWithReason: (
    post: SocialPost,
    category: string,
    reason: string
  ) => Promise<{ success: boolean; error?: string }>;
  onDone: (action: 'warn' | 'delete') => void;
}

const VIOLATION_CATEGORIES = [
  'Spam / Promosi',
  'Konten Tidak Pantas',
  'Bahasa Kasar / Menyinggung',
  'Informasi Menyesatkan',
  'Di Luar Topik',
] as const;

const MAX_REASON_CHARS = 400;

export const NotomediaModerationView: React.FC<NotomediaModerationViewProps> = ({
  post,
  isDark,
  onWarnOwner,
  onDeleteWithReason,
  onDone,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [reason, setReason] = useState('');
  const [submittingAction, setSubmittingAction] = useState<'warn' | 'delete' | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedContent = parseNotomediaContent(post.content, post.postType);
  const noteBgOption =
    post.postType === 'note' ? getNoteBackgroundOption(parsedContent.noteBackground) : null;
  const poll = post.poll || parsedContent.poll;
  const username = post.author.username || 'anggota';
  const youtubeEmbedUrl = buildYoutubeNoCookieEmbedUrl(
    post.youtubeVideoId || parsedContent.embeddedYoutubeVideoId
  );
  const hasSafePhoto = post.postType === 'photo' && isSafeImageUrl(post.imageUrl);

  const validateInputs = (): boolean => {
    if (!selectedCategory.trim() && !reason.trim()) {
      setError('Pilih kategori pelanggaran atau tuliskan alasan moderasi terlebih dahulu.');
      return false;
    }
    setError(null);
    return true;
  };

  const handleWarn = async () => {
    if (submittingAction || !validateInputs()) return;
    setSubmittingAction('warn');
    const res = await onWarnOwner(post, selectedCategory, reason);
    setSubmittingAction(null);
    if (res.success) {
      onDone('warn');
    } else {
      setError(res.error || 'Gagal mengirim peringatan ke pemilik postingan.');
    }
  };

  const handleOpenDeleteConfirm = () => {
    if (submittingAction || !validateInputs()) return;
    setConfirmDeleteOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (submittingAction) return;
    setSubmittingAction('delete');
    const res = await onDeleteWithReason(post, selectedCategory, reason);
    setSubmittingAction(null);
    if (res.success) {
      setConfirmDeleteOpen(false);
      onDone('delete');
    } else {
      setConfirmDeleteOpen(false);
      setError(res.error || 'Gagal menghapus postingan melalui moderasi.');
    }
  };

  return (
    <div className="font-sans pb-44">
      {/* Flush Header */}
      <section
        className={`border-b px-4 sm:px-5 py-4 space-y-1 ${
          isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
        }`}
      >
        <div className="flex items-start gap-2.5">
          <div
            className={`w-9 h-9 rounded-[2px] border flex items-center justify-center shrink-0 mt-0.5 ${
              isDark
                ? 'border-[#C85A32]/50 bg-[#C85A32]/15 text-[#C85A32]'
                : 'border-[#C85A32]/40 bg-[#C85A32]/10 text-[#C85A32]'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1
              className={`text-base sm:text-lg font-bold tracking-tight ${
                isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
              }`}
            >
              Moderasi Postingan
            </h1>
            <p className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
              Karya @{username} · {formatRelativeTimeId(post.createdAt)}
              {post.noteTag ? ` · ${post.noteTag}` : ''}
            </p>
          </div>
        </div>
      </section>

      {/* Target Post Preview */}
      <section
        className={`border-b ${
          isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
        }`}
      >
        <div className="px-4 sm:px-5 pt-3.5 pb-2 flex items-center justify-between text-xs">
          <span
            className={`font-semibold uppercase tracking-wider ${
              isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
            }`}
          >
            Pratinjau Konten
          </span>
          <span className={isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'}>
            {youtubeEmbedUrl
              ? 'Video YouTube'
              : post.postType === 'photo'
              ? 'Media Foto'
              : 'Kartu Note'}
          </span>
        </div>

        {youtubeEmbedUrl ? (
          <div className="px-4 sm:px-5 pb-3">
            <div
              className={`w-full aspect-video rounded-[2px] overflow-hidden border ${
                isDark ? 'border-[#262626] bg-[#0A0A0A]' : 'border-[#D9CEBF] bg-black'
              }`}
            >
              <iframe
                src={youtubeEmbedUrl}
                title={`Pratinjau Video YouTube @${username}`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                className="w-full h-full border-0"
              />
            </div>
          </div>
        ) : (
          post.postType === 'photo' && (
            <div
              className={`border-y ${
                isDark ? 'border-[#262626] bg-[#000000]' : 'border-[#EAE2D8] bg-[#F4ECE3]/60'
              }`}
            >
              {hasSafePhoto ? (
                <img
                  src={post.imageUrl}
                  alt={`Foto oleh @${username}`}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-64 object-contain mx-auto block"
                />
              ) : (
                <div
                  className={`py-8 px-4 flex items-center justify-center gap-2 text-xs ${
                    isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'
                  }`}
                >
                  <ImageIcon className="w-4 h-4" />
                  <span>Pratinjau foto tidak tersedia</span>
                </div>
              )}
            </div>
          )
        )}

        {(parsedContent.bodyContent || parsedContent.moreText) && (
          <div
            className={
              noteBgOption
                ? `${noteBgOption.bgClass} aspect-square w-full flex flex-col justify-center px-6 sm:px-10 py-8 border-t ${
                    isDark ? 'border-[#262626]' : 'border-[#EAE2D8]'
                  }`
                : 'px-4 sm:px-5 py-3.5 space-y-2'
            }
          >
            {parsedContent.bodyContent &&
              (post.postType === 'note' ? (
                <NoteRichTextRenderer
                  content={parsedContent.bodyContent}
                  isDark={isDark}
                  forceLightSurface={Boolean(noteBgOption && !noteBgOption.isDarkSurface)}
                  forceDarkSurface={Boolean(noteBgOption?.isDarkSurface)}
                />
              ) : (
                <p
                  className={`whitespace-pre-wrap break-words text-sm leading-relaxed ${
                    isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                  }`}
                >
                  {parsedContent.bodyContent}
                </p>
              ))}
          </div>
        )}

        {poll && (
          <div
            className={`px-4 sm:px-5 py-3 border-t flex items-center gap-2 text-xs ${
              isDark ? 'border-[#262626] text-[#A8A8A8]' : 'border-[#EAE2D8] text-[#6F645A]'
            }`}
          >
            <BarChart2 className="w-4 h-4 text-[#C85A32] shrink-0" />
            <span className="truncate">Polling: {poll.question}</span>
          </div>
        )}
      </section>

      {/* Moderation Reason Form */}
      <section className="px-4 sm:px-5 py-5 space-y-5">
        {/* Quick Violation Category Chips */}
        <div className="space-y-2">
          <span
            className={`block text-xs font-semibold uppercase tracking-wider ${
              isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
            }`}
          >
            Kategori Pelanggaran (Pilihan Cepat)
          </span>
          <div className="flex flex-wrap gap-2">
            {VIOLATION_CATEGORIES.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => {
                    setSelectedCategory((prev) => (prev === category ? '' : category));
                    setError(null);
                  }}
                  aria-pressed={active}
                  className={`min-h-[40px] px-3 py-1.5 rounded-[2px] border text-xs font-semibold transition-colors cursor-pointer touch-manipulation ${
                    active
                      ? 'border-[#C85A32] bg-[#C85A32] text-white'
                      : isDark
                      ? 'border-[#262626] bg-[#0A0A0A] text-[#A8A8A8] hover:border-[#C85A32]/60 hover:text-[#F5F5F5]'
                      : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#6F645A] hover:border-[#C85A32]/60 hover:text-[#2B241E]'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Explanation */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label
              htmlFor="notomedia-moderation-reason"
              className={`font-semibold uppercase tracking-wider ${
                isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
              }`}
            >
              Alasan & Penjelasan Tambahan
            </label>
            <span className={`tabular-nums ${isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'}`}>
              {reason.length}/{MAX_REASON_CHARS}
            </span>
          </div>
          <textarea
            id="notomedia-moderation-reason"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value.slice(0, MAX_REASON_CHARS));
              setError(null);
            }}
            maxLength={MAX_REASON_CHARS}
            rows={4}
            placeholder="Tuliskan penjelasan spesifik yang akan diterima oleh pemilik postingan di Inbox mereka..."
            className={`w-full px-3.5 py-3 rounded-[2px] border text-sm leading-relaxed focus:outline-hidden focus:border-[#C85A32] resize-y ${
              isDark
                ? 'border-[#262626] bg-[#0A0A0A] text-[#F5F5F5] placeholder-[#A8A8A8]'
                : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E] placeholder-[#8F8275]'
            }`}
          />
        </div>

        {error && (
          <div
            className={`p-3 rounded-[2px] border text-xs font-medium ${
              isDark
                ? 'border-rose-900/60 bg-rose-950/40 text-rose-300'
                : 'border-rose-300 bg-rose-50 text-rose-700'
            }`}
          >
            {error}
          </div>
        )}

        {/* Moderation Actions */}
        <div
          className={`pt-4 border-t grid grid-cols-1 sm:grid-cols-2 gap-3 ${
            isDark ? 'border-[#262626]' : 'border-[#D9CEBF]'
          }`}
        >
          <button
            type="button"
            onClick={() => void handleWarn()}
            disabled={Boolean(submittingAction)}
            className={`min-h-[46px] px-4 py-2.5 rounded-[2px] border text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 touch-manipulation ${
              isDark
                ? 'border-amber-700/70 bg-amber-950/30 text-amber-300 hover:bg-amber-950/50'
                : 'border-amber-400 bg-amber-50 text-amber-800 hover:bg-amber-100'
            }`}
          >
            {submittingAction === 'warn' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>
              {submittingAction === 'warn' ? 'Mengirim Peringatan...' : 'Beri Peringatan (Warn)'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleOpenDeleteConfirm}
            disabled={Boolean(submittingAction)}
            className="min-h-[46px] px-4 py-2.5 rounded-[2px] bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer touch-manipulation"
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span>Hapus Postingan dengan Alasan</span>
          </button>
        </div>
      </section>

      {/* Confirmation Dialog Before Deleting Post */}
      <AdaptiveModalShell
        isOpen={confirmDeleteOpen}
        onClose={() => submittingAction !== 'delete' && setConfirmDeleteOpen(false)}
        title="Konfirmasi Hapus Postingan"
        subtitle={`@${username}`}
        icon={<ShieldAlert className="w-5 h-5 text-rose-500" />}
        maxWidthClass="md:max-w-md"
        forceDark={isDark}
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(false)}
              disabled={submittingAction === 'delete'}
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
              onClick={() => void handleConfirmDelete()}
              disabled={submittingAction === 'delete'}
              className="min-h-[44px] px-5 py-2 rounded-[2px] bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              {submittingAction === 'delete' && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{submittingAction === 'delete' ? 'Menghapus...' : 'Ya, Hapus & Beri Tahu'}</span>
            </button>
          </div>
        }
      >
        <div className="space-y-3 text-sm leading-relaxed">
          <p className={isDark ? 'text-[#E0E0E0]' : 'text-[#594E44]'}>
            Postingan milik <strong className={isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'}>@{username}</strong> akan dihapus dari Feed, Profil, dan seluruh perangkat anggota, lalu alasan penghapusan dikirim ke Inbox pemiliknya.
          </p>

          <div
            className={`p-3 rounded-[2px] border text-xs space-y-1 ${
              isDark
                ? 'border-[#262626] bg-[#000000] text-[#E0E0E0]'
                : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
            }`}
          >
            {selectedCategory && (
              <p className="font-semibold text-[#C85A32]">Kategori: {selectedCategory}</p>
            )}
            {reason.trim() && <p>Alasan: {reason.trim()}</p>}
            {!selectedCategory && !reason.trim() && (
              <p>{stripNotomediaHtmlToPlainText(post.content).slice(0, 80)}</p>
            )}
          </div>
        </div>
      </AdaptiveModalShell>
    </div>
  );
};
