/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { Image as ImageIcon, FileText, Upload, X, Loader2 } from 'lucide-react';
import { SocialNoteTag, SocialPostType } from '../../types';
import { AdaptiveModalShell } from '../Common/AdaptiveModalShell';
import {
  compressFeedPhotoToWebP,
  formatBytesCompact,
  validateImageFile,
} from '../../lib/imageCompression';

interface PostComposerModalProps {
  isOpen: boolean;
  isDark?: boolean;
  onClose: () => void;
  onCreatePost: (input: {
    postType: SocialPostType;
    content: string;
    noteTag?: SocialNoteTag;
    imageFile?: File | null;
  }) => Promise<{ success: boolean; error?: string }>;
}

const NOTE_TAGS: SocialNoteTag[] = ['Catatan', 'Kutipan', 'Momen', 'Ulasan'];

export const PostComposerModal: React.FC<PostComposerModalProps> = ({
  isOpen,
  isDark = false,
  onClose,
  onCreatePost,
}) => {
  const [postType, setPostType] = useState<SocialPostType>('photo');
  const [content, setContent] = useState('');
  const [noteTag, setNoteTag] = useState<SocialNoteTag>('Catatan');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [compressedInfo, setCompressedInfo] = useState<{
    width: number;
    height: number;
    sizeBytes: number;
  } | null>(null);
  const [compressingPreview, setCompressingPreview] = useState(false);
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

  const resetForm = () => {
    setPostType('photo');
    setContent('');
    setNoteTag('Catatan');
    setSelectedFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setCompressedInfo(null);
    setError(null);
    setSubmitting(false);
    setCompressingPreview(false);
  };

  const handleClose = () => {
    if (submitting) return;
    resetForm();
    onClose();
  };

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (postType === 'photo' && !selectedFile) {
      setError('Pilih foto terlebih dahulu untuk postingan foto.');
      return;
    }
    if (postType === 'note' && !content.trim()) {
      setError('Tulis catatan terlebih dahulu sebelum menerbitkan.');
      return;
    }

    setSubmitting(true);
    setError(null);
    const res = await onCreatePost({
      postType,
      content,
      noteTag,
      imageFile: selectedFile,
    });
    setSubmitting(false);

    if (res.success) {
      resetForm();
      onClose();
    } else {
      setError(res.error || 'Gagal menerbitkan postingan.');
    }
  };

  const footer = (
    <div className="flex items-center justify-end gap-2.5 font-sans">
      <button
        type="button"
        onClick={handleClose}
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
  );

  return (
    <AdaptiveModalShell
      isOpen={isOpen}
      onClose={handleClose}
      title="Buat Postingan Notomedia"
      subtitle="Bagikan foto terkompresi ringan atau kartu catatan ke seluruh anggota"
      closeLabel="Tutup pembuat postingan"
      onSubmit={handleSubmit}
      footer={footer}
      maxWidthClass="md:max-w-xl"
      forceDark={isDark}
    >
      <div className="notomedia-portal font-sans space-y-5">
        {/* Segmented Mode Selector */}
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
            <span>Foto + Catatan</span>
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
            <span>Kartu Catatan Teks</span>
          </button>
        </div>

        {/* Image Uploader for Photo Mode */}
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
                  className="w-full max-h-72 object-contain mx-auto block"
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
                className={`w-full py-8 px-4 rounded-[2px] border border-dashed text-center flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer ${
                  isDark
                    ? 'border-[#333333] hover:border-[#C85A32] bg-[#000000] hover:bg-[#1A1A1A]'
                    : 'border-[#CBBFAE] hover:border-[#C85A32] bg-[#FAF7F2] hover:bg-[#F5EFE6]'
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

        {/* Editorial Tag Selector */}
        <div className="space-y-1.5">
          <label
            className={`block text-xs font-semibold uppercase tracking-wider ${
              isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
            }`}
          >
            Kategori Label
          </label>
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
                      ? 'border-[#262626] bg-[#000000] text-[#A8A8A8] hover:text-[#F5F5F5]'
                      : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#6F645A] hover:text-[#2B241E]'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>

        {/* Caption / Note Content */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label
              htmlFor="notomedia-post-content"
              className={`font-semibold uppercase tracking-wider ${
                isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
              }`}
            >
              {postType === 'photo' ? 'Keterangan Foto (Opsional)' : 'Isi Catatan'}
            </label>
            <span className={`tabular-nums ${isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'}`}>
              {content.length}/1500
            </span>
          </div>
          <textarea
            id="notomedia-post-content"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            maxLength={1500}
            rows={postType === 'note' ? 6 : 3}
            placeholder={
              postType === 'photo'
                ? 'Ceritakan konteks singkat di balik foto ini...'
                : 'Tulis gagasan, kutipan, atau ulasan ringkas untuk dibagikan...'
            }
            className={`w-full px-3.5 py-3 rounded-[2px] border text-[15px] leading-relaxed focus:outline-hidden focus:border-[#C85A32] resize-y ${
              isDark
                ? 'border-[#262626] bg-[#000000] text-[#F5F5F5] placeholder-[#A8A8A8]'
                : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E] placeholder-[#8F8275]'
            }`}
          />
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
      </div>
    </AdaptiveModalShell>
  );
};
