/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { AlertOctagon, Trash2, X, CheckCircle2 } from 'lucide-react';

interface MassiveResetModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExecuteReset: () => void;
}

export const MassiveResetModal: React.FC<MassiveResetModalProps> = ({
  isOpen,
  onClose,
  onExecuteReset,
}) => {
  const [confirmInput, setConfirmInput] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);

  const targetKeyword = 'HAPUS';
  const isKeywordMatched = confirmInput.trim().toUpperCase() === targetKeyword;

  useEffect(() => {
    if (isOpen) {
      setConfirmInput('');
      setIsSuccess(false);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleConfirm = () => {
    if (!isKeywordMatched) return;
    setIsSuccess(true);
    setTimeout(() => {
      onExecuteReset();
      onClose();
    }, 500);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-fade-in overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl bg-[#FFFDF9] dark:bg-[#1C1815] rounded-[2px] border border-rose-400 dark:border-rose-900/70 shadow-2xl p-5 sm:p-7 max-h-[90vh] overflow-y-auto transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-[2px] bg-rose-100 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <AlertOctagon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-bold text-rose-700 dark:text-rose-400">
                Hapus Seluruh Data Hingga Kosong Bersih
              </h3>
              <p className="text-xs text-[#8F8275] font-mono mt-0.5">
                Tindakan Destruktif Permanen
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[2px] border border-transparent hover:border-[#D8CEC1] dark:hover:border-[#38312B] text-[#8F8275] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#F4ECE3] dark:hover:bg-[#28221D] transition-colors cursor-pointer shrink-0"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Warning Body */}
        <div className="space-y-4 text-sm">
          <div className="p-4 rounded-[2px] bg-rose-50/80 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-900/50 text-rose-800 dark:text-rose-300 leading-relaxed">
            <strong>Perhatian:</strong> Tindakan ini akan menghapus <strong>seluruh data lokal dan cloud</strong> Anda hingga kosong bersih tanpa mengisi ulang data contoh apa pun, meliputi: seluruh catatan & footnotes, agenda kalender, daftar film/serial, log nutrisi & makanan, rekam medis hewan, jurnal mimpi, serta koleksi Music Vault.
          </div>

          {/* Verification Keyword Input */}
          <div className="p-4 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] space-y-2.5">
            <label className="block text-sm font-semibold text-[#2B241E] dark:text-[#EFE9E2]">
              Ketik kata konfirmasi{' '}
              <strong className="font-mono text-rose-600 dark:text-rose-400">{targetKeyword}</strong>{' '}
              di bawah untuk membuka proteksi:
            </label>
            <input
              type="text"
              value={confirmInput}
              onChange={(e) => setConfirmInput(e.target.value)}
              placeholder={targetKeyword}
              className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#3A332C] bg-[#FFFDF9] dark:bg-[#1C1815] text-[#2B241E] dark:text-[#EFE9E2] font-mono font-bold tracking-wider uppercase text-center focus:outline-hidden focus:border-rose-500 text-base"
              autoComplete="off"
            />
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-5 mt-5 border-t border-[#EAE2D8] dark:border-[#2E2823]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] text-sm font-medium text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#F4ECE3] dark:hover:bg-[#25201C] transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!isKeywordMatched || isSuccess}
            onClick={handleConfirm}
            className={`min-h-[44px] flex items-center justify-center gap-2 px-5 py-2.5 rounded-[2px] border text-sm font-semibold transition-all cursor-pointer ${
              isKeywordMatched && !isSuccess
                ? 'bg-rose-600 border-rose-700 hover:bg-rose-700 text-white active:scale-95'
                : 'bg-rose-300 dark:bg-rose-950/40 border-rose-300 dark:border-rose-900/40 text-white/60 cursor-not-allowed opacity-60'
            }`}
          >
            {isSuccess ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-white animate-spin" />
                <span>Mengosongkan Data...</span>
              </>
            ) : (
              <>
                <Trash2 className="w-4 h-4" />
                <span>Hapus Semua Data Sekarang</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
