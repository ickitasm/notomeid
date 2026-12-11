/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Image as ImageIcon,
  FileText,
  Upload,
  X,
  Loader2,
  ArrowLeft,
  BarChart2,
  Plus,
  Trash2,
  Check,
} from 'lucide-react';
import { NoteBackgroundId, SocialNoteTag, SocialPollData, SocialPostType } from '../../types';
import {
  compressFeedPhotoToWebP,
  formatBytesCompact,
  validateImageFile,
} from '../../lib/imageCompression';
import {
  NOTE_BACKGROUNDS,
  composeNotomediaContent,
  getNoteBackgroundOption,
  hasRichContentText,
  stripNotomediaHtmlToPlainText,
} from '../../lib/notomediaContent';
import { NoteRichEditor } from './NoteRichEditor';

interface PostComposerViewProps {
  isDark?: boolean;
  onCancel: () => void;
  onCreatePost: (input: {
    postType: SocialPostType;
    content: string;
    noteTag?: SocialNoteTag;
    imageFile?: File | null;
  }) => Promise<{ success: boolean; error?: string }>;
}

const NOTE_TAGS: SocialNoteTag[] = ['Catatan', 'Kutipan', 'Momen', 'Ulasan'];
const MAX_NOTE_PLAIN_CHARS = 1500;
const MAX_MORE_CHARS = 800;

export const PostComposerView: React.FC<PostComposerViewProps> = ({
  isDark = false,
  onCancel,
  onCreatePost,
}) => {
  const [postType, setPostType] = useState<SocialPostType>('photo');
  const [noteHtml, setNoteHtml] = useState('');
  const [moreText, setMoreText] = useState('');
  const [noteTag, setNoteTag] = useState<SocialNoteTag>('Catatan');
  const [noteBackground, setNoteBackground] = useState<NoteBackgroundId>('default');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [compressedInfo, setCompressedInfo] = useState<{
    width: number;
    height: number;
    sizeBytes: number;
  } | null>(null);
  const [compressingPreview, setCompressingPreview] = useState(false);

  // Optional Poll state (off by default for both Media & Note)
  const [pollEnabled, setPollEnabled] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validationError = validateImageFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    setCompressingPreview(true);
    try {
      const result = await compressFeedPhotoToWebP(file);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setSelectedFile(file);
      setPreviewUrl(result.previewUrl);
      setCompressedInfo({
        width: result.width,
        height: result.height,
        sizeBytes: result.sizeBytes,
      });
    } catch (err: any) {
      setError(err?.message || 'Gagal memproses pratinjau gambar.');
    } finally {
      setCompressingPreview(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleClearImage = () => {
    setSelectedFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setCompressedInfo(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAddPollOption = () => {
    if (pollOptions.length >= 4) return;
    setPollOptions((prev) => [...prev, '']);
  };

  const handleRemovePollOption = (index: number) => {
    if (pollOptions.length <= 2) return;
    setPollOptions((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handlePollOptionChange = (index: number, nextValue: string) => {
    setPollOptions((prev) => prev.map((opt, idx) => (idx === index ? nextValue : opt)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (postType === 'photo' && !selectedFile) {
      setError('Pilih foto terlebih dahulu untuk postingan Media.');
      return;
    }

    if (postType === 'note') {
      if (!hasRichContentText(noteHtml)) {
        setError('Tulis isi catatan terlebih dahulu sebelum menerbitkan.');
        return;
      }
      if (stripNotomediaHtmlToPlainText(noteHtml).length > MAX_NOTE_PLAIN_CHARS) {
        setError(`Isi catatan melebihi batas ${MAX_NOTE_PLAIN_CHARS} karakter.`);
        return;
      }
    }

    let resolvedPoll: SocialPollData | null = null;
    if (pollEnabled) {
      const cleanQuestion = pollQuestion.trim();
      const cleanOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
      if (!cleanQuestion || cleanOptions.length < 2) {
        setError('Lengkapi pertanyaan dan minimal 2 pilihan jawaban polling.');
        return;
      }
      resolvedPoll = {
        question: cleanQuestion.slice(0, 200),
        options: cleanOptions.slice(0, 4),
      };
    }

    const composedContent = composeNotomediaContent({
      postType,
      body: noteHtml,
      moreText,
      poll: resolvedPoll,
      noteBackground,
    });

    setSubmitting(true);
    setError(null);
    const res = await onCreatePost({
      postType,
      content: composedContent,
      noteTag,
      imageFile: postType === 'photo' ? selectedFile : null,
    });
    setSubmitting(false);

    if (res.success) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      onCancel();
    } else {
      setError(res.error || 'Gagal menerbitkan postingan.');
    }
  };

  const labelClass = `block text-xs font-semibold uppercase tracking-wider ${
    isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
  }`;

  return (
    <div className="notomedia-portal font-sans pb-28">
      {/* Dedicated Top Bar: Back Button + Clean "Buat Media" Title */}
      <div
        className={`border-b px-4 sm:px-5 py-3 flex items-center gap-3 ${
          isDark ? 'bg-[#121212] border-[#262626]' : 'bg-[#FFFDF9] border-[#D9CEBF]'
        }`}
      >
        <button
          type="button"
          onClick={() => !submitting && onCancel()}
          disabled={submitting}
          aria-label="Kembali"
          title="Kembali"
          className={`w-10 h-10 -ml-1.5 rounded-[2px] flex items-center justify-center transition-colors cursor-pointer touch-manipulation ${
            isDark
              ? 'text-[#F5F5F5] hover:bg-[#1E1E1E]'
              : 'text-[#2B241E] hover:bg-[#F4ECE3]'
          }`}
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <h1
          className={`text-base sm:text-lg font-bold tracking-tight ${
            isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
          }`}
        >
          Buat Media
        </h1>
      </div>

      {/* Full-Page Form inside Centered Column */}
      <form onSubmit={handleSubmit} className="px-4 sm:px-5 py-5 space-y-5">
        {/* Segmented Mode Selector: Media | Note */}
        <div
          className={`grid grid-cols-2 gap-1 p-1 rounded-[2px] border ${
            isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setPostType('photo');
              setError(null);
            }}
            className={`min-h-[44px] px-3 rounded-[2px] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              postType === 'photo'
                ? isDark
                  ? 'bg-[#121212] text-[#C85A32] border border-[#C85A32]/50'
                  : 'bg-[#FFFDF9] text-[#C85A32] border border-[#C85A32]/40'
                : isDark
                ? 'text-[#A8A8A8] hover:text-[#F5F5F5]'
                : 'text-[#6F645A] hover:text-[#2B241E]'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            <span>Media</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPostType('note');
              setError(null);
            }}
            className={`min-h-[44px] px-3 rounded-[2px] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              postType === 'note'
                ? isDark
                  ? 'bg-[#121212] text-[#C85A32] border border-[#C85A32]/50'
                  : 'bg-[#FFFDF9] text-[#C85A32] border border-[#C85A32]/40'
                : isDark
                ? 'text-[#A8A8A8] hover:text-[#F5F5F5]'
                : 'text-[#6F645A] hover:text-[#2B241E]'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Note</span>
          </button>
        </div>

        {/* Media Uploader */}
        {postType === 'photo' && (
          <div className="space-y-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
              onChange={handleFileChange}
              className="hidden"
            />

            {previewUrl ? (
              <div
                className={`relative rounded-[2px] border overflow-hidden ${
                  isDark ? 'border-[#262626] bg-[#000000]' : 'border-[#D9CEBF] bg-[#FAF7F2]'
                }`}
              >
                <img
                  src={previewUrl}
                  alt="Pratinjau foto unggahan"
                  className="w-full max-h-80 object-contain mx-auto block"
                />
                <div
                  className={`px-3 py-2 border-t flex items-center justify-between gap-2 text-xs ${
                    isDark
                      ? 'border-[#262626] bg-[#121212] text-[#A8A8A8]'
                      : 'border-[#EAE2D8] bg-[#FFFDF9] text-[#6F645A]'
                  }`}
                >
                  <span className="tabular-nums">
                    {compressedInfo
                      ? `WebP ${compressedInfo.width}×${compressedInfo.height} · ${formatBytesCompact(compressedInfo.sizeBytes)}`
                      : 'Siap diunggah'}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-[#C85A32] hover:underline font-semibold cursor-pointer"
                    >
                      Ganti Foto
                    </button>
                    <button
                      type="button"
                      onClick={handleClearImage}
                      aria-label="Hapus foto pilihan"
                      className={`p-1 cursor-pointer ${
                        isDark
                          ? 'text-[#A8A8A8] hover:text-rose-400'
                          : 'text-[#7B6F63] hover:text-rose-600'
                      }`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={compressingPreview}
                className={`w-full py-10 px-4 rounded-[2px] border border-dashed text-center flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer ${
                  isDark
                    ? 'border-[#333333] hover:border-[#C85A32] bg-[#121212] hover:bg-[#1A1A1A]'
                    : 'border-[#CBBFAE] hover:border-[#C85A32] bg-[#FFFDF9] hover:bg-[#F5EFE6]'
                }`}
              >
                {compressingPreview ? (
                  <>
                    <Loader2 className="w-6 h-6 text-[#C85A32] animate-spin" />
                    <span
                      className={`text-sm font-medium ${
                        isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                      }`}
                    >
                      Mengompresi gambar ke WebP...
                    </span>
                  </>
                ) : (
                  <>
                    <Upload className="w-6 h-6 text-[#C85A32]" />
                    <span
                      className={`text-sm font-semibold ${
                        isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                      }`}
                    >
                      Pilih Foto dari Perangkat
                    </span>
                    <span className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'}`}>
                      Otomatis diubah ke WebP (maks. 1080px) agar ringan dan tetap tajam
                    </span>
                  </>
                )}
              </button>
            )}
          </div>
        )}

        {/* LABELS Selector */}
        <div className="space-y-1.5">
          <label className={labelClass}>LABELS</label>
          <div className="flex flex-wrap gap-2">
            {NOTE_TAGS.map((tag) => {
              const active = noteTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setNoteTag(tag)}
                  className={`min-h-[38px] px-3 rounded-[2px] border text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                    active
                      ? 'border-[#C85A32] bg-[#C85A32]/15 text-[#C85A32]'
                      : isDark
                      ? 'border-[#262626] bg-[#121212] text-[#A8A8A8] hover:text-[#F5F5F5]'
                      : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#6F645A] hover:text-[#2B241E]'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>

        {/* Note Background Color Selector + Live Rich Text Editor (Note Mode) */}
        {postType === 'note' && (
          <>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className={labelClass}>WARNA LATAR</span>
                <span className={isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}>
                  {getNoteBackgroundOption(noteBackground)?.label || 'Default'}
                </span>
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                {NOTE_BACKGROUNDS.map((opt) => {
                  const active = noteBackground === opt.id;
                  const swatchBgClass =
                    opt.id === 'default'
                      ? isDark
                        ? 'bg-[#121212]'
                        : 'bg-[#FFFDF9]'
                      : opt.bgClass;

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setNoteBackground(opt.id)}
                      aria-label={`Warna latar ${opt.label}${opt.kind === 'gradient' ? ' (Gradasi)' : ''}`}
                      aria-pressed={active}
                      title={opt.label}
                      className={`group relative h-11 rounded-[2px] border flex items-center justify-center transition-all cursor-pointer touch-manipulation ${swatchBgClass} ${
                        active
                          ? 'border-[#C85A32] ring-2 ring-[#C85A32]/40'
                          : isDark
                          ? 'border-[#262626] hover:border-[#C85A32]/70'
                          : 'border-[#D9CEBF] hover:border-[#C85A32]/70'
                      }`}
                    >
                      {opt.id === 'default' && !active ? (
                        <span
                          className={`text-[10px] font-semibold uppercase tracking-wider ${
                            isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
                          }`}
                        >
                          Polos
                        </span>
                      ) : active ? (
                        <Check
                          className={`w-4 h-4 stroke-[2.5] ${
                            opt.id === 'default' && isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                          }`}
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="notomedia-note-editor" className={labelClass}>
                ISI CATATAN
              </label>
              <NoteRichEditor
                value={noteHtml}
                onChange={setNoteHtml}
                isDark={isDark}
                noteBackground={noteBackground}
                maxPlainLength={MAX_NOTE_PLAIN_CHARS}
              />
            </div>
          </>
        )}

        {/* MORE Input (Consistent Across Both Media & Note Modes) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="notomedia-post-more" className={labelClass}>
              MORE
            </label>
            <span className={`tabular-nums ${isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'}`}>
              {moreText.length}/{MAX_MORE_CHARS}
            </span>
          </div>
          <textarea
            id="notomedia-post-more"
            value={moreText}
            onChange={(e) => setMoreText(e.target.value.slice(0, MAX_MORE_CHARS))}
            maxLength={MAX_MORE_CHARS}
            rows={postType === 'photo' ? 3 : 2}
            placeholder={
              postType === 'photo'
                ? 'Ceritakan konteks singkat di balik foto ini (opsional)...'
                : 'Tambahkan keterangan atau catatan tambahan (opsional)...'
            }
            className={`w-full px-3.5 py-3 rounded-[2px] border text-[15px] leading-relaxed focus:outline-hidden focus:border-[#C85A32] resize-y ${
              isDark
                ? 'border-[#262626] bg-[#000000] text-[#F5F5F5] placeholder-[#A8A8A8]'
                : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E] placeholder-[#8F8275]'
            }`}
          />
        </div>

        {/* Optional Poll Toggle & Builder (Both Media & Note) */}
        <div
          className={`rounded-[2px] border overflow-hidden ${
            isDark ? 'border-[#262626] bg-[#121212]' : 'border-[#D9CEBF] bg-[#FFFDF9]'
          }`}
        >
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <BarChart2 className="w-4 h-4 text-[#C85A32] shrink-0" />
              <div className="min-w-0">
                <p
                  className={`text-sm font-semibold ${
                    isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                  }`}
                >
                  Tambah Polling
                </p>
                <p className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'}`}>
                  Opsional · Sertakan 2 hingga 4 pilihan jawaban
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={pollEnabled}
              aria-label="Tambah Polling"
              onClick={() => {
                setPollEnabled((prev) => !prev);
                setError(null);
              }}
              className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                pollEnabled
                  ? 'bg-[#C85A32]'
                  : isDark
                  ? 'bg-[#262626]'
                  : 'bg-[#D9CEBF]'
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                  pollEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {pollEnabled && (
            <div
              className={`px-4 py-4 border-t space-y-3.5 ${
                isDark ? 'border-[#262626] bg-[#0A0A0A]' : 'border-[#EAE2D8] bg-[#FAF7F2]/60'
              }`}
            >
              <div className="space-y-1.5">
                <label htmlFor="notomedia-poll-question" className={labelClass}>
                  Pertanyaan Polling
                </label>
                <input
                  id="notomedia-poll-question"
                  type="text"
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  maxLength={200}
                  placeholder="Tulis pertanyaan jajak pendapat..."
                  className={`w-full min-h-[42px] px-3.5 py-2 rounded-[2px] border text-sm focus:outline-hidden focus:border-[#C85A32] ${
                    isDark
                      ? 'border-[#262626] bg-[#000000] text-[#F5F5F5] placeholder-[#A8A8A8]'
                      : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E] placeholder-[#8F8275]'
                  }`}
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className={labelClass}>Pilihan Jawaban ({pollOptions.length}/4)</span>
                </div>

                {pollOptions.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) => handlePollOptionChange(idx, e.target.value)}
                      maxLength={80}
                      placeholder={`Pilihan ${idx + 1}`}
                      aria-label={`Pilihan polling ${idx + 1}`}
                      className={`flex-1 min-h-[40px] px-3 py-1.5 rounded-[2px] border text-sm focus:outline-hidden focus:border-[#C85A32] ${
                        isDark
                          ? 'border-[#262626] bg-[#000000] text-[#F5F5F5] placeholder-[#A8A8A8]'
                          : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E] placeholder-[#8F8275]'
                      }`}
                    />

                    {pollOptions.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemovePollOption(idx)}
                        aria-label={`Hapus pilihan ${idx + 1}`}
                        title="Hapus pilihan"
                        className={`min-w-[40px] min-h-[40px] rounded-[2px] border flex items-center justify-center transition-colors cursor-pointer ${
                          isDark
                            ? 'border-[#262626] bg-[#121212] text-[#A8A8A8] hover:text-rose-400 hover:border-rose-900'
                            : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#7B6F63] hover:text-rose-600 hover:border-rose-300'
                        }`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}

                {pollOptions.length < 4 && (
                  <button
                    type="button"
                    onClick={handleAddPollOption}
                    className={`min-h-[38px] px-3 py-1.5 rounded-[2px] border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      isDark
                        ? 'border-[#262626] bg-[#121212] text-[#F5F5F5] hover:border-[#C85A32]'
                        : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E] hover:border-[#C85A32]'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5 text-[#C85A32]" />
                    <span>Tambah Pilihan</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {error && (
          <div
            className={`p-3 rounded-[2px] border text-xs font-medium ${
              isDark
                ? 'border-rose-900/50 bg-rose-950/40 text-rose-300'
                : 'border-rose-300 bg-rose-50 text-rose-700'
            }`}
          >
            {error}
          </div>
        )}

        {/* Bottom Form Actions (Following Natural Reading Flow) */}
        <div
          className={`pt-4 border-t flex items-center justify-end gap-2.5 ${
            isDark ? 'border-[#262626]' : 'border-[#D9CEBF]'
          }`}
        >
          <button
            type="button"
            onClick={() => !submitting && onCancel()}
            disabled={submitting}
            className={`min-h-[44px] px-4 py-2 rounded-[2px] border text-sm font-medium transition-colors cursor-pointer ${
              isDark
                ? 'border-[#262626] text-[#A8A8A8] hover:text-[#F5F5F5] hover:bg-[#1E1E1E]'
                : 'border-[#D8CEC1] text-[#7B6F63] hover:text-[#2B241E] hover:bg-[#F4ECE3]'
            }`}
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting || compressingPreview}
            className="min-h-[44px] px-5 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{submitting ? 'Menerbitkan...' : 'Terbitkan'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
