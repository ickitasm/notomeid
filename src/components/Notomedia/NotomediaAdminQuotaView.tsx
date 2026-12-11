/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Shield,
  Search,
  X,
  RefreshCw,
  Minus,
  Plus,
  Loader2,
  Check,
  Clock,
  Mail,
} from 'lucide-react';
import { AdminQuotaMember, QuotaOverrideRecord } from '../../types';
import {
  DAILY_UPLOAD_QUOTA,
  MAX_ADMIN_UPLOAD_QUOTA,
  QUOTA_WINDOW_MS,
  clampUploadQuotaLimit,
  formatQuotaCountdownId,
} from '../../lib/notomediaAchievements';
import { isSafeImageUrl } from '../../lib/imageCompression';
import { resolveQuotaOverrideForMember } from '../../hooks/useNotomedia';
import { AdaptiveModalShell } from '../Common/AdaptiveModalShell';

interface NotomediaAdminQuotaViewProps {
  currentUserId?: string;
  currentUserEmail?: string;
  isDark: boolean;
  quotaOverrides: Record<string, QuotaOverrideRecord>;
  fetchMembers: () => Promise<AdminQuotaMember[]>;
  onUpdateQuota: (
    targetMember: AdminQuotaMember,
    newLimit: number
  ) => Promise<{ success: boolean; limit?: number; error?: string }>;
  onShowToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

function getNextCycleResetHint(override?: QuotaOverrideRecord | null): string | null {
  if (!override?.cycleStartedAt) return null;
  const startMs = Date.parse(override.cycleStartedAt);
  if (!Number.isFinite(startMs)) return null;
  const now = Date.now();
  const elapsed = Math.max(0, now - startMs);
  const cyclesCompleted = Math.floor(elapsed / QUOTA_WINDOW_MS);
  const nextResetMs = startMs + (cyclesCompleted + 1) * QUOTA_WINDOW_MS;
  return `Reset dalam ${formatQuotaCountdownId(Math.max(0, nextResetMs - now))}`;
}

function formatMemberTargetLabel(member: AdminQuotaMember): string {
  if (member.hasSocialProfile && member.username) {
    return `@${member.username}`;
  }
  return member.email || member.displayName;
}

export const NotomediaAdminQuotaView: React.FC<NotomediaAdminQuotaViewProps> = ({
  currentUserId,
  currentUserEmail,
  isDark,
  quotaOverrides,
  fetchMembers,
  onUpdateQuota,
  onShowToast,
}) => {
  const [members, setMembers] = useState<AdminQuotaMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [draftLimits, setDraftLimits] = useState<Record<string, number>>({});
  const [pendingConfirm, setPendingConfirm] = useState<{
    member: AdminQuotaMember;
    currentLimit: number;
    nextLimit: number;
  } | null>(null);
  const [savingMemberKey, setSavingMemberKey] = useState<string | null>(null);

  const normalizedAdminEmail = currentUserEmail?.toLowerCase().trim() || '';

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchMembers();
      setMembers(list);
    } finally {
      setLoading(false);
    }
  }, [fetchMembers]);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  useEffect(() => {
    if (members.length === 0) return;
    setDraftLimits((prev) => {
      const next: Record<string, number> = { ...prev };
      members.forEach((m) => {
        const resolved = resolveQuotaOverrideForMember(quotaOverrides, m.userId, m.email);
        const active = clampUploadQuotaLimit(resolved?.limit ?? DAILY_UPLOAD_QUOTA);
        if (next[m.key] === undefined) {
          next[m.key] = active;
        }
      });
      return next;
    });
  }, [members, quotaOverrides]);

  const filteredMembers = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.displayName.toLowerCase().includes(q) ||
        (m.username && m.username.toLowerCase().includes(q)) ||
        (m.email && m.email.toLowerCase().includes(q))
    );
  }, [members, search]);

  const setMemberDraft = (memberKey: string, nextVal: number) => {
    setDraftLimits((prev) => ({
      ...prev,
      [memberKey]: clampUploadQuotaLimit(nextVal),
    }));
  };

  const handleConfirmSave = async () => {
    if (!pendingConfirm || savingMemberKey) return;
    const { member, nextLimit } = pendingConfirm;
    setSavingMemberKey(member.key);
    const res = await onUpdateQuota(member, nextLimit);
    setSavingMemberKey(null);

    if (res.success) {
      const savedLimit = res.limit ?? nextLimit;
      setDraftLimits((prev) => ({ ...prev, [member.key]: savedLimit }));
      setPendingConfirm(null);
      onShowToast(
        'success',
        `Kuota ${formatMemberTargetLabel(member)} diperbarui menjadi ${savedLimit} postingan/24 jam`
      );
    } else {
      onShowToast('error', res.error || 'Gagal memperbarui kuota anggota.');
    }
  };

  return (
    <div className="font-sans pb-16">
      {/* Flush Header */}
      <section
        className={`border-b px-4 sm:px-5 py-4 space-y-3 ${
          isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-[2px] border flex items-center justify-center shrink-0 mt-0.5 ${
                isDark
                  ? 'border-[#C85A32]/50 bg-[#C85A32]/15 text-[#C85A32]'
                  : 'border-[#C85A32]/40 bg-[#C85A32]/10 text-[#C85A32]'
              }`}
            >
              <Shield className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1
                className={`text-base sm:text-lg font-bold tracking-tight ${
                  isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                }`}
              >
                Panel Admin · Kuota Harian
              </h1>
              <p className={`text-xs leading-relaxed ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                Atur batas postingan {DAILY_UPLOAD_QUOTA}–{MAX_ADMIN_UPLOAD_QUOTA}x per 24 jam untuk seluruh anggota aktif maupun akun terdaftar yang belum aktif di Notomedia.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadMembers()}
            disabled={loading}
            aria-label="Muat ulang daftar anggota"
            title="Muat ulang daftar anggota"
            className={`min-w-[40px] min-h-[40px] rounded-[2px] border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              isDark
                ? 'border-[#262626] bg-[#0A0A0A] text-[#A8A8A8] hover:text-[#F5F5F5] hover:border-[#C85A32]'
                : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#6F645A] hover:text-[#2B241E] hover:border-[#C85A32]'
            }`}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#C85A32]' : ''}`} />
          </button>
        </div>

        {/* Member Search */}
        <div className="relative">
          <Search
            className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
              isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'
            }`}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, @username, atau email anggota..."
            className={`w-full min-h-[44px] pl-9 pr-9 py-2 rounded-[2px] border text-sm focus:outline-hidden focus:border-[#C85A32] ${
              isDark
                ? 'border-[#262626] bg-[#0A0A0A] text-[#F5F5F5] placeholder-[#A8A8A8]'
                : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E] placeholder-[#8F8275]'
            }`}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Hapus pencarian anggota"
              className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer ${
                isDark ? 'text-[#A8A8A8] hover:text-[#F5F5F5]' : 'text-[#8F8275] hover:text-[#2B241E]'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </section>

      {/* Member Quota Rows */}
      {loading && members.length === 0 ? (
        <div
          className={`border-b p-10 text-center text-sm ${
            isDark
              ? 'bg-[#000000] border-[#262626] text-[#A8A8A8]'
              : 'bg-[#FAF7F2] border-[#D9CEBF] text-[#7B6F63]'
          }`}
        >
          Memuat daftar anggota Notomedia...
        </div>
      ) : filteredMembers.length === 0 ? (
        <div
          className={`border-b p-10 text-center text-sm ${
            isDark
              ? 'bg-[#000000] border-[#262626] text-[#A8A8A8]'
              : 'bg-[#FAF7F2] border-[#D9CEBF] text-[#7B6F63]'
          }`}
        >
          Tidak ada anggota yang cocok dengan pencarian “{search}”.
        </div>
      ) : (
        <div className="pb-32">
          <div
            className={`divide-y border-b ${
              isDark
                ? 'divide-[#262626] border-[#262626] bg-[#000000]'
                : 'divide-[#D9CEBF] border-[#D9CEBF] bg-[#FAF7F2]'
            }`}
          >
          {filteredMembers.map((member) => {
            const override = resolveQuotaOverrideForMember(
              quotaOverrides,
              member.userId,
              member.email
            );
            const activeLimit = clampUploadQuotaLimit(override?.limit ?? DAILY_UPLOAD_QUOTA);
            const draftLimit = draftLimits[member.key] ?? activeLimit;
            const isSelf = Boolean(
              (currentUserId && member.userId === currentUserId) ||
                (normalizedAdminEmail && member.email === normalizedAdminEmail)
            );
            const resetHint = getNextCycleResetHint(override);
            const hasPendingChange = draftLimit !== activeLimit;
            const initial = (member.displayName || member.username || member.email || 'N')
              .charAt(0)
              .toUpperCase();
            const targetLabel = formatMemberTargetLabel(member);

            return (
              <div
                key={member.key}
                className="px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-[2px] overflow-hidden border flex items-center justify-center font-bold text-sm shrink-0 ${
                      member.hasSocialProfile
                        ? `bg-[#C85A32] text-white ${isDark ? 'border-[#262626]' : 'border-[#D9CEBF]'}`
                        : isDark
                        ? 'bg-[#0A0A0A] text-[#A8A8A8] border-[#262626]'
                        : 'bg-[#F2ECE3] text-[#6F645A] border-[#D9CEBF]'
                    }`}
                  >
                    {member.hasSocialProfile && isSafeImageUrl(member.avatarUrl) ? (
                      <img
                        src={member.avatarUrl}
                        alt={targetLabel}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : member.hasSocialProfile ? (
                      initial
                    ) : (
                      <Mail className="w-4 h-4 opacity-80" />
                    )}
                  </div>

                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span
                        className={`text-sm font-bold truncate ${
                          isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                        }`}
                      >
                        {member.hasSocialProfile
                          ? member.displayName
                          : member.email || member.displayName}
                      </span>
                      {!member.hasSocialProfile &&
                        member.email &&
                        member.displayName &&
                        member.displayName !== member.email && (
                          <span className={`text-xs truncate ${isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'}`}>
                            · {member.displayName}
                          </span>
                        )}
                      {isSelf && (
                        <span className="text-xs font-semibold text-[#C85A32]">
                          · Anda (Admin)
                        </span>
                      )}
                    </div>

                    {member.hasSocialProfile ? (
                      <p className={`text-xs truncate ${isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'}`}>
                        @{member.username}
                        {member.email ? ` · ${member.email}` : ''}
                      </p>
                    ) : (
                      <p
                        className={`text-xs font-medium ${
                          isDark ? 'text-amber-400/90' : 'text-amber-700'
                        }`}
                      >
                        Belum aktif di Notomedia
                        {member.inviteStatus === 'revoked' ? ' · Akses dicabut' : ''}
                      </p>
                    )}

                    <p
                      className={`text-xs tabular-nums flex flex-wrap items-center gap-x-1.5 ${
                        activeLimit > DAILY_UPLOAD_QUOTA
                          ? 'text-[#C85A32] font-semibold'
                          : isDark
                          ? 'text-[#A8A8A8]'
                          : 'text-[#6F645A]'
                      }`}
                    >
                      <span>Kuota aktif: {activeLimit}/24 jam</span>
                      {resetHint && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 font-normal">
                            <Clock className="w-3 h-3" />
                            <span>{resetHint}</span>
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                {/* Numeric Adjuster (10–25) + Confirm Trigger */}
                <div className="flex items-center justify-end gap-2 shrink-0">
                  <div
                    className={`inline-flex items-center rounded-[2px] border overflow-hidden ${
                      isDark
                        ? 'border-[#262626] bg-[#0A0A0A]'
                        : 'border-[#D9CEBF] bg-[#FFFDF9]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setMemberDraft(member.key, draftLimit - 1)}
                      disabled={draftLimit <= DAILY_UPLOAD_QUOTA}
                      aria-label={`Kurangi batas kuota ${targetLabel}`}
                      className={`w-11 h-11 flex items-center justify-center border-r transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed touch-manipulation ${
                        isDark
                          ? 'border-[#262626] text-[#F5F5F5] hover:bg-[#1A1A1A]'
                          : 'border-[#D9CEBF] text-[#2B241E] hover:bg-[#F2ECE3]'
                      }`}
                    >
                      <Minus className="w-4 h-4" />
                    </button>

                    <input
                      type="number"
                      min={DAILY_UPLOAD_QUOTA}
                      max={MAX_ADMIN_UPLOAD_QUOTA}
                      value={draftLimit}
                      onChange={(e) => {
                        const parsed = Number(e.target.value);
                        if (!Number.isNaN(parsed)) {
                          setMemberDraft(member.key, parsed);
                        }
                      }}
                      aria-label={`Batas kuota harian untuk ${targetLabel}`}
                      className={`w-14 h-11 text-center text-sm font-bold tabular-nums bg-transparent focus:outline-hidden ${
                        isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                      }`}
                    />

                    <button
                      type="button"
                      onClick={() => setMemberDraft(member.key, draftLimit + 1)}
                      disabled={draftLimit >= MAX_ADMIN_UPLOAD_QUOTA}
                      aria-label={`Tambah batas kuota ${targetLabel}`}
                      className={`w-11 h-11 flex items-center justify-center border-l transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed touch-manipulation ${
                        isDark
                          ? 'border-[#262626] text-[#F5F5F5] hover:bg-[#1A1A1A]'
                          : 'border-[#D9CEBF] text-[#2B241E] hover:bg-[#F2ECE3]'
                      }`}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setPendingConfirm({
                        member,
                        currentLimit: activeLimit,
                        nextLimit: clampUploadQuotaLimit(draftLimit),
                      })
                    }
                    className={`min-h-[44px] px-4 rounded-[2px] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer touch-manipulation ${
                      hasPendingChange
                        ? 'bg-[#C85A32] hover:bg-[#B24E29] text-white'
                        : isDark
                        ? 'border border-[#262626] bg-[#0A0A0A] text-[#A8A8A8] hover:text-[#F5F5F5] hover:border-[#C85A32]'
                        : 'border border-[#D9CEBF] bg-[#FFFDF9] text-[#6F645A] hover:text-[#2B241E] hover:border-[#C85A32]'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Simpan</span>
                  </button>
                </div>
              </div>
            );
          })}
          </div>
        </div>
      )}

      {/* Confirmation Step Before Saving Quota Override */}
      <AdaptiveModalShell
        isOpen={Boolean(pendingConfirm)}
        onClose={() => !savingMemberKey && setPendingConfirm(null)}
        title="Konfirmasi Pembaruan Kuota"
        subtitle={pendingConfirm ? formatMemberTargetLabel(pendingConfirm.member) : undefined}
        icon={<Shield className="w-5 h-5 text-[#C85A32]" />}
        maxWidthClass="md:max-w-md"
        forceDark={isDark}
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setPendingConfirm(null)}
              disabled={Boolean(savingMemberKey)}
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
              onClick={() => void handleConfirmSave()}
              disabled={Boolean(savingMemberKey)}
              className="min-h-[44px] px-5 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              {savingMemberKey && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{savingMemberKey ? 'Menyimpan...' : 'Ya, Terapkan Kuota'}</span>
            </button>
          </div>
        }
      >
        {pendingConfirm && (
          <div className="space-y-3 text-sm leading-relaxed">
            <p className={isDark ? 'text-[#E0E0E0]' : 'text-[#594E44]'}>
              Anda akan mengatur batas kuota postingan harian untuk{' '}
              <strong className={isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'}>
                {pendingConfirm.member.hasSocialProfile
                  ? `${pendingConfirm.member.displayName} (@${pendingConfirm.member.username})`
                  : pendingConfirm.member.email || pendingConfirm.member.displayName}
              </strong>
              :
            </p>

            <div
              className={`p-3.5 rounded-[2px] border flex items-center justify-between tabular-nums ${
                isDark
                  ? 'border-[#262626] bg-[#000000] text-[#F5F5F5]'
                  : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
              }`}
            >
              <span className={isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}>
                {pendingConfirm.currentLimit}x / 24 jam
              </span>
              <span className="text-[#C85A32] font-bold">→</span>
              <span className="font-bold text-[#C85A32]">
                {pendingConfirm.nextLimit}x / 24 jam
              </span>
            </div>

            <p className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'}`}>
              {pendingConfirm.member.hasSocialProfile
                ? `Siklus 24 jam baru akan dimulai saat ini, direset otomatis setiap 24 jam dengan batas ${pendingConfirm.nextLimit}x, dan pemberitahuan singkat akan dikirim ke Inbox anggota tersebut.`
                : `Batas ${pendingConfirm.nextLimit}x/24 jam akan tersimpan berdasarkan email dan langsung berlaku otomatis ketika akun ini pertama kali masuk dan membuka Notomedia.`}
            </p>
          </div>
        )}
      </AdaptiveModalShell>
    </div>
  );
};
