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
  ShieldAlert,
  RotateCcw,
  Trash2,
  Flag,
  BarChart2,
  MessageSquare,
  Gamepad2,
  Coins,
} from 'lucide-react';
import {
  AdminQuarantinedComment,
  AdminQuotaMember,
  NotoplayConfig,
  NotoplayDropRates,
  NotoplayOverrideMode,
  QuotaOverrideRecord,
  SocialPost,
  ThemeMode,
} from '../../types';
import {
  DAILY_UPLOAD_QUOTA,
  MAX_ADMIN_UPLOAD_QUOTA,
  QUOTA_WINDOW_MS,
  clampUploadQuotaLimit,
  formatQuotaCountdownId,
} from '../../lib/notomediaAchievements';
import {
  DEFAULT_NOTOPLAY_CONFIG,
  NOTOPLAY_GAMES,
  NOTOPLAY_RARITY_META,
  NOTOPLAY_ZONK_META,
  evaluateGameAvailability,
} from '../../lib/notoplayCatalog';
import { isSafeImageUrl } from '../../lib/imageCompression';
import {
  getNoteBackgroundOption,
  parseNotomediaContent,
  stripNotomediaHtmlToPlainText,
} from '../../lib/notomediaContent';
import { buildYoutubeNoCookieEmbedUrl } from '../../lib/notomediaModeration';
import {
  formatRelativeTimeId,
  resolveQuotaOverrideForMember,
} from '../../hooks/useNotomedia';
import { AdaptiveModalShell } from '../Common/AdaptiveModalShell';
import { PostMediaCarousel } from './PostMediaCarousel';
import { NoteRichTextRenderer } from './NoteRichTextRenderer';

interface NotomediaAdminQuotaViewProps {
  currentUserId?: string;
  currentUserEmail?: string;
  isDark: boolean;
  appTheme?: ThemeMode;
  quotaOverrides: Record<string, QuotaOverrideRecord>;
  fetchMembers: () => Promise<AdminQuotaMember[]>;
  onUpdateQuota: (
    targetMember: AdminQuotaMember,
    newLimit: number
  ) => Promise<{ success: boolean; limit?: number; error?: string }>;
  fetchQuarantinedPosts?: () => Promise<SocialPost[]>;
  onRestorePost?: (postId: string) => Promise<{ success: boolean; error?: string }>;
  onDeletePostPermanently?: (post: SocialPost) => Promise<{ success: boolean; error?: string }>;
  fetchQuarantinedComments?: () => Promise<AdminQuarantinedComment[]>;
  onRestoreComment?: (commentId: string) => Promise<{ success: boolean; error?: string }>;
  onDeleteCommentPermanently?: (commentId: string) => Promise<{ success: boolean; error?: string }>;
  notoplayConfig?: NotoplayConfig;
  savingNotoplayConfig?: boolean;
  onUpdateNotoplayConfig?: (input: {
    wordie_override: NotoplayOverrideMode;
    memory_override: NotoplayOverrideMode;
    math_override: NotoplayOverrideMode;
    crossword_override: NotoplayOverrideMode;
    gacha_cost_single: number;
    gacha_cost_multi: number;
    drop_rates: NotoplayDropRates;
  }) => Promise<{ success: boolean; error?: string }>;
  onRefreshNotoplay?: () => Promise<void>;
  playCoinsByUserId?: Record<string, number>;
  grantingPlayCoins?: boolean;
  onGrantPlayCoins?: (
    targetUserId: string,
    amount: number
  ) => Promise<{ success: boolean; newBalance?: number; error?: string }>;
  resettingNotoplayData?: boolean;
  onResetNotoplayData?: (target: 'all' | string) => Promise<{ success: boolean; error?: string }>;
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
  appTheme = 'light',
  quotaOverrides,
  fetchMembers,
  onUpdateQuota,
  fetchQuarantinedPosts,
  onRestorePost,
  onDeletePostPermanently,
  fetchQuarantinedComments,
  onRestoreComment,
  onDeleteCommentPermanently,
  notoplayConfig = DEFAULT_NOTOPLAY_CONFIG,
  savingNotoplayConfig = false,
  onUpdateNotoplayConfig,
  onRefreshNotoplay,
  playCoinsByUserId = {},
  grantingPlayCoins = false,
  onGrantPlayCoins,
  resettingNotoplayData = false,
  onResetNotoplayData,
  onShowToast,
}) => {
  const [activeTab, setActiveTab] = useState<'quota' | 'quarantine' | 'notoplay'>('quota');
  const [pcTargetUserId, setPcTargetUserId] = useState<string>(currentUserId || '');
  const [customPcAmount, setCustomPcAmount] = useState<string>('250');
  const [resetTarget, setResetTarget] = useState<string>('all');
  const [pendingResetConfirm, setPendingResetConfirm] = useState<{
    target: string;
    label: string;
  } | null>(null);
  const [wordieOverride, setWordieOverride] = useState<NotoplayOverrideMode>(
    notoplayConfig.wordie_override
  );
  const [memoryOverride, setMemoryOverride] = useState<NotoplayOverrideMode>(
    notoplayConfig.memory_override
  );
  const [mathOverride, setMathOverride] = useState<NotoplayOverrideMode>(
    notoplayConfig.math_override
  );
  const [crosswordOverride, setCrosswordOverride] = useState<NotoplayOverrideMode>(
    notoplayConfig.crossword_override
  );
  const [gachaCostSingle, setGachaCostSingle] = useState<number>(
    notoplayConfig.gacha_cost_single
  );
  const [gachaCostMulti, setGachaCostMulti] = useState<number>(
    notoplayConfig.gacha_cost_multi
  );
  const [dropRatesDraft, setDropRatesDraft] = useState<NotoplayDropRates>({
    zonk: notoplayConfig.drop_rates.zonk ?? 0,
    common: notoplayConfig.drop_rates.common ?? 0,
    uncommon: notoplayConfig.drop_rates.uncommon ?? 0,
    rare: notoplayConfig.drop_rates.rare ?? 0,
    very_rare: notoplayConfig.drop_rates.very_rare ?? 0,
  });

  const [savingOverrides, setSavingOverrides] = useState(false);
  const [savingDropRates, setSavingDropRates] = useState(false);

  useEffect(() => {
    setWordieOverride(notoplayConfig.wordie_override);
    setMemoryOverride(notoplayConfig.memory_override);
    setMathOverride(notoplayConfig.math_override);
    setCrosswordOverride(notoplayConfig.crossword_override);
  }, [
    notoplayConfig.wordie_override,
    notoplayConfig.memory_override,
    notoplayConfig.math_override,
    notoplayConfig.crossword_override,
  ]);

  useEffect(() => {
    setGachaCostSingle(notoplayConfig.gacha_cost_single);
    setGachaCostMulti(notoplayConfig.gacha_cost_multi);
    setDropRatesDraft({
      zonk: notoplayConfig.drop_rates.zonk ?? 0,
      common: notoplayConfig.drop_rates.common ?? 0,
      uncommon: notoplayConfig.drop_rates.uncommon ?? 0,
      rare: notoplayConfig.drop_rates.rare ?? 0,
      very_rare: notoplayConfig.drop_rates.very_rare ?? 0,
    });
  }, [
    notoplayConfig.gacha_cost_single,
    notoplayConfig.gacha_cost_multi,
    notoplayConfig.drop_rates.zonk,
    notoplayConfig.drop_rates.common,
    notoplayConfig.drop_rates.uncommon,
    notoplayConfig.drop_rates.rare,
    notoplayConfig.drop_rates.very_rare,
  ]);

  const dropRateSum =
    Math.round(dropRatesDraft.zonk ?? 0) +
    Math.round(dropRatesDraft.common ?? 0) +
    Math.round(dropRatesDraft.uncommon ?? 0) +
    Math.round(dropRatesDraft.rare ?? 0) +
    Math.round(dropRatesDraft.very_rare ?? 0);

  useEffect(() => {
    if (!pcTargetUserId && currentUserId) {
      setPcTargetUserId(currentUserId);
    }
  }, [currentUserId, pcTargetUserId]);

  const handleSaveGameOverrides = async () => {
    if (!onUpdateNotoplayConfig || savingOverrides || savingDropRates || savingNotoplayConfig) {
      return;
    }
    setSavingOverrides(true);
    try {
      const res = await onUpdateNotoplayConfig({
        wordie_override: wordieOverride,
        memory_override: memoryOverride,
        math_override: mathOverride,
        crossword_override: crosswordOverride,
        gacha_cost_single: notoplayConfig.gacha_cost_single,
        gacha_cost_multi: notoplayConfig.gacha_cost_multi,
        drop_rates: notoplayConfig.drop_rates,
      });
      if (res.success) {
        onShowToast('success', 'Status & override 4 game Notoplay berhasil disimpan.');
      } else {
        onShowToast('error', res.error || 'Gagal menyimpan status game.');
      }
    } finally {
      setSavingOverrides(false);
    }
  };

  const handleSaveDropRates = async () => {
    if (
      !onUpdateNotoplayConfig ||
      dropRateSum !== 100 ||
      savingDropRates ||
      savingOverrides ||
      savingNotoplayConfig
    ) {
      return;
    }
    setSavingDropRates(true);
    try {
      const res = await onUpdateNotoplayConfig({
        wordie_override: notoplayConfig.wordie_override,
        memory_override: notoplayConfig.memory_override,
        math_override: notoplayConfig.math_override,
        crossword_override: notoplayConfig.crossword_override,
        gacha_cost_single: gachaCostSingle,
        gacha_cost_multi: gachaCostMulti,
        drop_rates: dropRatesDraft,
      });
      if (res.success) {
        onShowToast('success', 'Drop rate & biaya Gachapon berhasil disimpan.');
      } else {
        onShowToast('error', res.error || 'Gagal menyimpan drop rate & biaya Gachapon.');
      }
    } finally {
      setSavingDropRates(false);
    }
  };

  const handleGrantCoins = async (amount: number) => {
    if (!onGrantPlayCoins || grantingPlayCoins) return;
    const targetId = pcTargetUserId || currentUserId || '';
    if (!targetId) {
      onShowToast('error', 'Akun tujuan belum tersedia.');
      return;
    }
    const cleanAmount = Math.round(Number(amount));
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      onShowToast('error', 'Masukkan nominal Play Coins yang valid (> 0).');
      return;
    }
    const res = await onGrantPlayCoins(targetId, cleanAmount);
    if (res.success) {
      const targetLabel =
        targetId === currentUserId
          ? 'akun Admin Anda'
          : (() => {
              const found = members.find((m) => m.userId === targetId);
              return found ? formatMemberTargetLabel(found) : 'anggota terpilih';
            })();
      onShowToast(
        'success',
        `+${cleanAmount.toLocaleString('id-ID')} PC ditambahkan ke ${targetLabel} (total: ${(res.newBalance ?? 0).toLocaleString('id-ID')} PC).`
      );
    } else {
      onShowToast('error', res.error || 'Gagal menambahkan Play Coins.');
    }
  };

  const resolveResetTargetLabel = (target: string): string => {
    if (target === 'all') return 'Semua Anggota (Reset Total)';
    if (target === currentUserId) return 'Akun Admin Saya';
    const found = members.find((m) => m.userId === target);
    return found ? `${found.displayName} (${formatMemberTargetLabel(found)})` : 'Anggota Terpilih';
  };

  const handleConfirmResetNotoplay = async () => {
    if (!onResetNotoplayData || !pendingResetConfirm || resettingNotoplayData) return;
    const res = await onResetNotoplayData(pendingResetConfirm.target);
    if (res.success) {
      onShowToast(
        'success',
        `Data Notoplay untuk ${pendingResetConfirm.label} berhasil direset.`
      );
      setPendingResetConfirm(null);
    } else {
      onShowToast('error', res.error || 'Gagal mereset data Notoplay.');
    }
  };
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

  const [quarantinedPosts, setQuarantinedPosts] = useState<SocialPost[]>([]);
  const [quarantinedComments, setQuarantinedComments] = useState<AdminQuarantinedComment[]>([]);
  const [loadingQuarantine, setLoadingQuarantine] = useState(false);
  const [restoringPostId, setRestoringPostId] = useState<string | null>(null);
  const [pendingPermanentDelete, setPendingPermanentDelete] = useState<SocialPost | null>(null);
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);
  const [restoringCommentId, setRestoringCommentId] = useState<string | null>(null);
  const [pendingPermanentDeleteComment, setPendingPermanentDeleteComment] =
    useState<AdminQuarantinedComment | null>(null);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);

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

  const loadQuarantinedData = useCallback(async () => {
    if (!fetchQuarantinedPosts && !fetchQuarantinedComments) return;
    setLoadingQuarantine(true);
    try {
      const [postList, commentList] = await Promise.all([
        fetchQuarantinedPosts ? fetchQuarantinedPosts() : Promise.resolve([]),
        fetchQuarantinedComments ? fetchQuarantinedComments() : Promise.resolve([]),
      ]);
      setQuarantinedPosts(postList);
      setQuarantinedComments(commentList);
    } finally {
      setLoadingQuarantine(false);
    }
  }, [fetchQuarantinedComments, fetchQuarantinedPosts]);

  useEffect(() => {
    void loadMembers();
    void loadQuarantinedData();
  }, [loadMembers, loadQuarantinedData]);

  useEffect(() => {
    if (activeTab === 'quarantine') {
      void loadQuarantinedData();
    }
  }, [activeTab, loadQuarantinedData]);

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

  const handleRestoreQuarantinedPost = async (post: SocialPost) => {
    if (!onRestorePost || restoringPostId || deletingPostId) return;
    setRestoringPostId(post.id);
    const res = await onRestorePost(post.id);
    setRestoringPostId(null);

    if (res.success) {
      setQuarantinedPosts((prev) => prev.filter((item) => item.id !== post.id));
      onShowToast('success', 'Postingan dipulihkan ke feed dan daftar laporan dibersihkan.');
    } else {
      onShowToast('error', res.error || 'Gagal memulihkan postingan.');
    }
  };

  const handleConfirmPermanentDelete = async () => {
    if (!onDeletePostPermanently || !pendingPermanentDelete || deletingPostId) return;
    const target = pendingPermanentDelete;
    setDeletingPostId(target.id);
    const res = await onDeletePostPermanently(target);
    setDeletingPostId(null);

    if (res.success) {
      setQuarantinedPosts((prev) => prev.filter((item) => item.id !== target.id));
      setPendingPermanentDelete(null);
      onShowToast('success', 'Postingan beserta file medianya dihapus permanen.');
    } else {
      onShowToast('error', res.error || 'Gagal menghapus postingan secara permanen.');
    }
  };

  const handleRestoreQuarantinedComment = async (comment: AdminQuarantinedComment) => {
    if (!onRestoreComment || restoringCommentId || deletingCommentId) return;
    setRestoringCommentId(comment.id);
    const res = await onRestoreComment(comment.id);
    setRestoringCommentId(null);

    if (res.success) {
      setQuarantinedComments((prev) => prev.filter((item) => item.id !== comment.id));
      onShowToast('success', 'Komentar dipulihkan dan kembali tampil di postingan.');
    } else {
      onShowToast('error', res.error || 'Gagal memulihkan komentar.');
    }
  };

  const handleConfirmPermanentDeleteComment = async () => {
    if (!onDeleteCommentPermanently || !pendingPermanentDeleteComment || deletingCommentId) {
      return;
    }
    const target = pendingPermanentDeleteComment;
    setDeletingCommentId(target.id);
    const res = await onDeleteCommentPermanently(target.id);
    setDeletingCommentId(null);

    if (res.success) {
      setQuarantinedComments((prev) => prev.filter((item) => item.id !== target.id));
      setPendingPermanentDeleteComment(null);
      onShowToast('success', 'Komentar dihapus permanen.');
    } else {
      onShowToast('error', res.error || 'Gagal menghapus komentar secara permanen.');
    }
  };

  const quarantineAlertClass =
    appTheme === 'christmas'
      ? isDark
        ? 'border-[#7F1D1D] bg-[#241010] text-[#FECACA]'
        : 'border-[#DC2626]/40 bg-[#FEF2F2] text-[#991B1B]'
      : appTheme === 'dark-coffee' || isDark
      ? isDark
        ? 'border-amber-800/70 bg-[#1F150C] text-amber-200'
        : 'border-amber-600/40 bg-[#FBF2E4] text-amber-900'
      : 'border-amber-400 bg-amber-50 text-amber-900';

  const totalQuarantineCount = quarantinedPosts.length + quarantinedComments.length;
  const isRefreshLoading =
    activeTab === 'quota'
      ? loading
      : activeTab === 'quarantine'
      ? loadingQuarantine
      : savingNotoplayConfig || savingOverrides || savingDropRates;

  return (
    <div className="font-sans pb-16">
      {/* Flush Header & Top Tabs */}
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
              {activeTab === 'quota' ? (
                <Shield className="w-4 h-4" />
              ) : activeTab === 'notoplay' ? (
                <Gamepad2 className="w-4 h-4" />
              ) : (
                <ShieldAlert className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <h1
                className={`text-base sm:text-lg font-bold tracking-tight ${
                  isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                }`}
              >
                {activeTab === 'quota'
                  ? 'Panel Admin · Kuota Harian'
                  : activeTab === 'notoplay'
                  ? 'Panel Admin · Notoplay & Gachapon'
                  : 'Panel Admin · Karantina & Laporan'}
              </h1>
              <p className={`text-xs leading-relaxed ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                {activeTab === 'quota'
                  ? `Atur batas postingan ${DAILY_UPLOAD_QUOTA}–${MAX_ADMIN_UPLOAD_QUOTA}x per 24 jam untuk seluruh anggota aktif maupun akun terdaftar yang belum aktif di Notomedia.`
                  : activeTab === 'notoplay'
                  ? 'Kendalikan status buka/tutup setiap game Notoplay (Override jadwal WIB) serta atur persentase drop rate Gachapon.'
                  : 'Tinjau postingan maupun komentar yang dikarantina otomatis atau dilaporkan komunitas. Pulihkan ke feed atau hapus permanen.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              void (activeTab === 'quota'
                ? loadMembers()
                : activeTab === 'notoplay'
                ? onRefreshNotoplay?.()
                : loadQuarantinedData())
            }
            disabled={isRefreshLoading}
            aria-label={
              activeTab === 'quota'
                ? 'Muat ulang daftar anggota'
                : activeTab === 'notoplay'
                ? 'Muat ulang konfigurasi Notoplay'
                : 'Muat ulang daftar karantina dan laporan'
            }
            title="Muat ulang data"
            className={`min-w-[40px] min-h-[40px] rounded-[2px] border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              isDark
                ? 'border-[#262626] bg-[#0A0A0A] text-[#A8A8A8] hover:text-[#F5F5F5] hover:border-[#C85A32]'
                : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#6F645A] hover:text-[#2B241E] hover:border-[#C85A32]'
            }`}
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshLoading ? 'animate-spin text-[#C85A32]' : ''}`} />
          </button>
        </div>

        {/* Crisp 3-Column Top Tab Switcher */}
        <div
          role="tablist"
          aria-label="Menu Panel Admin"
          className={`grid grid-cols-3 rounded-[2px] border overflow-hidden ${
            isDark ? 'border-[#262626] bg-[#0A0A0A]' : 'border-[#D9CEBF] bg-[#F2ECE3]'
          }`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'quota'}
            onClick={() => setActiveTab('quota')}
            className={`min-h-[42px] px-2 py-2 text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 border-r transition-colors cursor-pointer ${
              isDark ? 'border-[#262626]' : 'border-[#D9CEBF]'
            } ${
              activeTab === 'quota'
                ? 'bg-[#C85A32] text-white'
                : isDark
                ? 'text-[#A8A8A8] hover:text-[#F5F5F5]'
                : 'text-[#6F645A] hover:text-[#2B241E]'
            }`}
          >
            <Shield className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Kuota Harian</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'quarantine'}
            onClick={() => setActiveTab('quarantine')}
            className={`min-h-[42px] px-2 py-2 text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 border-r transition-colors cursor-pointer ${
              isDark ? 'border-[#262626]' : 'border-[#D9CEBF]'
            } ${
              activeTab === 'quarantine'
                ? 'bg-[#C85A32] text-white'
                : isDark
                ? 'text-[#A8A8A8] hover:text-[#F5F5F5]'
                : 'text-[#6F645A] hover:text-[#2B241E]'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Karantina</span>
            {totalQuarantineCount > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-[2px] text-[10px] font-bold tabular-nums leading-none ${
                  activeTab === 'quarantine'
                    ? 'bg-white text-[#C85A32]'
                    : 'bg-[#C85A32] text-white'
                }`}
              >
                {totalQuarantineCount}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'notoplay'}
            onClick={() => setActiveTab('notoplay')}
            className={`min-h-[42px] px-2 py-2 text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
              activeTab === 'notoplay'
                ? 'bg-[#C85A32] text-white'
                : isDark
                ? 'text-[#A8A8A8] hover:text-[#F5F5F5]'
                : 'text-[#6F645A] hover:text-[#2B241E]'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Notoplay</span>
          </button>
        </div>

        {/* Member Search (only on Kuota Harian tab) */}
        {activeTab === 'quota' && (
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
        )}
      </section>

      {activeTab === 'notoplay' ? (
        <div className="px-4 sm:px-5 py-5 pb-32 space-y-6">
          {/* 1. Game Schedule Overrides */}
          <section className="space-y-3">
            <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider">
              Status &amp; Override 4 Game Notoplay
            </h2>

            <div className="space-y-2.5">
              {NOTOPLAY_GAMES.map((game) => {
                const value: NotoplayOverrideMode =
                  game.id === 'wordie'
                    ? wordieOverride
                    : game.id === 'memory'
                    ? memoryOverride
                    : game.id === 'math'
                    ? mathOverride
                    : crosswordOverride;
                const setValue =
                  game.id === 'wordie'
                    ? setWordieOverride
                    : game.id === 'memory'
                    ? setMemoryOverride
                    : game.id === 'math'
                    ? setMathOverride
                    : setCrosswordOverride;

                const previewEval = evaluateGameAvailability(game.id, {
                  ...notoplayConfig,
                  wordie_override: wordieOverride,
                  memory_override: memoryOverride,
                  math_override: mathOverride,
                  crossword_override: crosswordOverride,
                });

                return (
                  <div
                    key={game.id}
                    className={`p-3.5 rounded-[2px] border space-y-2.5 ${
                      isDark
                        ? 'border-[#262626] bg-[#0A0A0A]'
                        : 'border-[#D9CEBF] bg-[#FFFDF9]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold">{game.title}</p>
                        <p className={`text-[11px] ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                          Jadwal WIB: {game.scheduleLabel}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-[2px] border text-[10px] font-bold ${
                          previewEval.isOpen
                            ? isDark
                              ? 'border-emerald-800 bg-emerald-950/60 text-emerald-300'
                              : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                            : isDark
                            ? 'border-[#333333] bg-[#171717] text-[#A8A8A8]'
                            : 'border-[#D9CEBF] bg-[#F2ECE3] text-[#7B6F63]'
                        }`}
                      >
                        {previewEval.statusLabel}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'schedule', label: 'Ikuti Jadwal' },
                          { id: 'force_open', label: 'Paksa Buka' },
                          { id: 'force_closed', label: 'Paksa Tutup' },
                        ] as const
                      ).map((opt) => {
                        const active = value === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setValue(opt.id)}
                            className={`min-h-[38px] px-2 py-1.5 rounded-[2px] border text-xs font-semibold transition-colors cursor-pointer ${
                              active
                                ? 'border-[#C85A32] bg-[#C85A32] text-white'
                                : isDark
                                ? 'border-[#262626] bg-[#121212] text-[#A8A8A8] hover:text-[#F5F5F5]'
                                : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#594E44] hover:text-[#2B241E]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div
              className={`p-3.5 rounded-[2px] border flex flex-wrap items-center justify-between gap-3 ${
                isDark ? 'border-[#262626] bg-[#0A0A0A]' : 'border-[#D9CEBF] bg-[#FFFDF9]'
              }`}
            >
              <p className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                Simpan perubahan status buka/tutup untuk seluruh game Notoplay ke notoplay_config.
              </p>
              <button
                type="button"
                disabled={savingOverrides || savingDropRates || savingNotoplayConfig}
                onClick={() => void handleSaveGameOverrides()}
                className="min-h-[44px] px-5 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-45 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer shrink-0"
              >
                {savingOverrides ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>{savingOverrides ? 'Menyimpan...' : 'Simpan Status Game'}</span>
              </button>
            </div>
          </section>

          {/* 2. Gachapon Drop Rate & Cost Editor */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider">
                Drop Rate Gachapon (%)
              </h2>
              <span
                className={`px-2 py-0.5 rounded-[2px] border text-xs font-bold tabular-nums ${
                  dropRateSum === 100
                    ? isDark
                      ? 'border-emerald-800 bg-emerald-950/60 text-emerald-300'
                      : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : isDark
                    ? 'border-rose-900 bg-rose-950/60 text-rose-300'
                    : 'border-rose-300 bg-rose-50 text-rose-700'
                }`}
              >
                Total: {dropRateSum}% {dropRateSum === 100 ? '· Sah' : '· Harus 100%'}
              </span>
            </div>

            <div
              className={`p-4 rounded-[2px] border space-y-4 ${
                isDark ? 'border-[#262626] bg-[#0A0A0A]' : 'border-[#D9CEBF] bg-[#FFFDF9]'
              }`}
            >
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="admin-drop-rate-zonk"
                    className="block text-xs font-bold"
                    style={{ color: NOTOPLAY_ZONK_META.colorHex }}
                  >
                    Zonk (Batu) (%)
                  </label>
                  <input
                    id="admin-drop-rate-zonk"
                    type="number"
                    min={0}
                    max={100}
                    value={dropRatesDraft.zonk ?? 0}
                    onChange={(e) => {
                      const val = Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0)));
                      setDropRatesDraft((prev) => ({ ...prev, zonk: val }));
                    }}
                    className={`w-full min-h-[42px] px-3 py-1.5 rounded-[2px] border text-sm font-bold tabular-nums focus:outline-hidden focus:border-[#C85A32] ${
                      isDark
                        ? 'border-[#262626] bg-[#121212] text-[#F5F5F5]'
                        : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
                    }`}
                  />
                </div>
                {(['common', 'uncommon', 'rare', 'very_rare'] as const).map((rarity) => {
                  const meta = NOTOPLAY_RARITY_META[rarity];
                  return (
                    <div key={rarity} className="space-y-1">
                      <label
                        htmlFor={`admin-drop-rate-${rarity}`}
                        className="block text-xs font-bold"
                        style={{ color: meta.colorHex }}
                      >
                        {meta.label} (%)
                      </label>
                      <input
                        id={`admin-drop-rate-${rarity}`}
                        type="number"
                        min={0}
                        max={100}
                        value={dropRatesDraft[rarity] ?? 0}
                        onChange={(e) => {
                          const val = Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0)));
                          setDropRatesDraft((prev) => ({ ...prev, [rarity]: val }));
                        }}
                        className={`w-full min-h-[42px] px-3 py-1.5 rounded-[2px] border text-sm font-bold tabular-nums focus:outline-hidden focus:border-[#C85A32] ${
                          isDark
                            ? 'border-[#262626] bg-[#121212] text-[#F5F5F5]'
                            : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1 border-t border-dashed border-[#D9CEBF]/40">
                <div className="space-y-1">
                  <label
                    htmlFor="admin-gacha-cost-single"
                    className={`block text-xs font-semibold ${
                      isDark ? 'text-[#A8A8A8]' : 'text-[#594E44]'
                    }`}
                  >
                    Biaya Putar 1× (PC)
                  </label>
                  <input
                    id="admin-gacha-cost-single"
                    type="number"
                    min={1}
                    max={500}
                    value={gachaCostSingle}
                    onChange={(e) =>
                      setGachaCostSingle(Math.max(1, Math.round(Number(e.target.value) || 25)))
                    }
                    className={`w-full min-h-[42px] px-3 py-1.5 rounded-[2px] border text-sm font-bold tabular-nums focus:outline-hidden focus:border-[#C85A32] ${
                      isDark
                        ? 'border-[#262626] bg-[#121212] text-[#F5F5F5]'
                        : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
                    }`}
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="admin-gacha-cost-multi"
                    className={`block text-xs font-semibold ${
                      isDark ? 'text-[#A8A8A8]' : 'text-[#594E44]'
                    }`}
                  >
                    Biaya Putar 5× (PC)
                  </label>
                  <input
                    id="admin-gacha-cost-multi"
                    type="number"
                    min={1}
                    max={2500}
                    value={gachaCostMulti}
                    onChange={(e) =>
                      setGachaCostMulti(Math.max(1, Math.round(Number(e.target.value) || 100)))
                    }
                    className={`w-full min-h-[42px] px-3 py-1.5 rounded-[2px] border text-sm font-bold tabular-nums focus:outline-hidden focus:border-[#C85A32] ${
                      isDark
                        ? 'border-[#262626] bg-[#121212] text-[#F5F5F5]'
                        : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
                    }`}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <p className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                  {dropRateSum === 100
                    ? 'Semua probabilitas siap disimpan ke notoplay_config.'
                    : 'Sesuaikan persentase hingga total bernilai tepat 100%.'}
                </p>
                <button
                  type="button"
                  disabled={
                    dropRateSum !== 100 ||
                    savingDropRates ||
                    savingOverrides ||
                    savingNotoplayConfig
                  }
                  onClick={() => void handleSaveDropRates()}
                  className="min-h-[44px] px-5 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-45 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer shrink-0"
                >
                  {savingDropRates ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  <span>{savingDropRates ? 'Menyimpan...' : 'Simpan Drop Rate & Biaya'}</span>
                </button>
              </div>
            </div>
          </section>

          {/* 3. Kelola Play Coins (PC) Admin & Bonus Anggota */}
          {onGrantPlayCoins && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider">
                  Kelola Play Coins (PC) Admin
                </h2>
                <span className={`text-xs font-semibold tabular-nums ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                  Saat ini:{' '}
                  <strong className="text-[#C85A32]">
                    {(playCoinsByUserId[pcTargetUserId || currentUserId || ''] ?? 0).toLocaleString('id-ID')}{' '}
                    PC
                  </strong>
                </span>
              </div>

              <div
                className={`p-4 rounded-[2px] border space-y-4 ${
                  isDark ? 'border-[#262626] bg-[#0A0A0A]' : 'border-[#D9CEBF] bg-[#FFFDF9]'
                }`}
              >
                <div className="space-y-1.5">
                  <label
                    htmlFor="admin-pc-target-select"
                    className={`block text-xs font-semibold ${
                      isDark ? 'text-[#A8A8A8]' : 'text-[#594E44]'
                    }`}
                  >
                    Akun Tujuan Top-Up / Bonus PC
                  </label>
                  <select
                    id="admin-pc-target-select"
                    value={pcTargetUserId || currentUserId || ''}
                    onChange={(e) => setPcTargetUserId(e.target.value)}
                    className={`w-full min-h-[42px] px-3 py-2 rounded-[2px] border text-sm font-medium focus:outline-hidden focus:border-[#C85A32] ${
                      isDark
                        ? 'border-[#262626] bg-[#121212] text-[#F5F5F5]'
                        : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
                    }`}
                  >
                    {currentUserId && (
                      <option value={currentUserId}>
                        Akun Admin Saya ({(playCoinsByUserId[currentUserId] ?? 0).toLocaleString('id-ID')} PC)
                      </option>
                    )}
                    {members
                      .filter((m) => Boolean(m.userId) && m.userId !== currentUserId)
                      .map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {m.displayName} ({formatMemberTargetLabel(m)}) ·{' '}
                          {(playCoinsByUserId[m.userId!] ?? 0).toLocaleString('id-ID')} PC
                        </option>
                      ))}
                  </select>
                </div>

                {/* Quick Top-Up Buttons */}
                <div className="space-y-1.5">
                  <p className={`text-xs font-semibold ${isDark ? 'text-[#A8A8A8]' : 'text-[#594E44]'}`}>
                    Tambah Cepat
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {[100, 500, 1000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        disabled={grantingPlayCoins}
                        onClick={() => void handleGrantCoins(preset)}
                        className={`min-h-[42px] px-3 py-2 rounded-[2px] border text-xs sm:text-sm font-bold tabular-nums inline-flex items-center justify-center gap-1 transition-colors cursor-pointer disabled:opacity-50 ${
                          isDark
                            ? 'border-[#C85A32]/50 bg-[#C85A32]/15 text-[#F5F5F5] hover:bg-[#C85A32]/25'
                            : 'border-[#C85A32]/50 bg-[#FAF7F2] text-[#C85A32] hover:bg-[#C85A32] hover:text-white'
                        }`}
                      >
                        <Coins className="w-3.5 h-3.5 shrink-0" />
                        <span>+{preset} PC</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom Nominal Input */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="admin-pc-custom-input"
                    className={`block text-xs font-semibold ${
                      isDark ? 'text-[#A8A8A8]' : 'text-[#594E44]'
                    }`}
                  >
                    Nominal Kustom (PC)
                  </label>
                  <div className="flex items-stretch gap-2">
                    <input
                      id="admin-pc-custom-input"
                      type="number"
                      min={1}
                      max={100000}
                      value={customPcAmount}
                      onChange={(e) => setCustomPcAmount(e.target.value)}
                      placeholder="Contoh: 250"
                      className={`flex-1 min-w-0 min-h-[42px] px-3 py-2 rounded-[2px] border text-sm font-bold tabular-nums focus:outline-hidden focus:border-[#C85A32] ${
                        isDark
                          ? 'border-[#262626] bg-[#121212] text-[#F5F5F5]'
                          : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
                      }`}
                    />
                    <button
                      type="button"
                      disabled={grantingPlayCoins}
                      onClick={() => void handleGrantCoins(Number(customPcAmount))}
                      className="min-h-[42px] px-4 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                    >
                      {grantingPlayCoins ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Plus className="w-4 h-4" />
                      )}
                      <span>Tambah PC</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* 4. Reset Data Notoplay (Dengan Konfirmasi) */}
          {onResetNotoplayData && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                  Reset Data Notoplay
                </h2>
              </div>

              <div
                className={`p-4 rounded-[2px] border space-y-4 ${
                  isDark
                    ? 'border-rose-900/60 bg-[#0A0A0A]'
                    : 'border-rose-200 bg-[#FFFDF9]'
                }`}
              >
                <p className={`text-xs leading-relaxed ${isDark ? 'text-[#A8A8A8]' : 'text-[#594E44]'}`}>
                  Mereset saldo Play Coins menjadi 0 PC, mengosongkan koleksi item &amp; kosmetik terpasang, mengatur ulang statistik game, dan menghapus riwayat sesi harian Notoplay.
                </p>

                <div className="space-y-1.5">
                  <label
                    htmlFor="admin-notoplay-reset-target"
                    className={`block text-xs font-semibold ${
                      isDark ? 'text-[#A8A8A8]' : 'text-[#594E44]'
                    }`}
                  >
                    Target Reset
                  </label>
                  <select
                    id="admin-notoplay-reset-target"
                    value={resetTarget}
                    onChange={(e) => setResetTarget(e.target.value)}
                    className={`w-full min-h-[42px] px-3 py-2 rounded-[2px] border text-sm font-medium focus:outline-hidden focus:border-rose-500 ${
                      isDark
                        ? 'border-[#262626] bg-[#121212] text-[#F5F5F5]'
                        : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
                    }`}
                  >
                    <option value="all">Semua Anggota (Reset Total)</option>
                    {currentUserId && (
                      <option value={currentUserId}>
                        Akun Admin Saya ({(playCoinsByUserId[currentUserId] ?? 0).toLocaleString('id-ID')} PC)
                      </option>
                    )}
                    {members
                      .filter((m) => Boolean(m.userId) && m.userId !== currentUserId)
                      .map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {m.displayName} ({formatMemberTargetLabel(m)}) ·{' '}
                          {(playCoinsByUserId[m.userId!] ?? 0).toLocaleString('id-ID')} PC
                        </option>
                      ))}
                  </select>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={resettingNotoplayData}
                    onClick={() =>
                      setPendingResetConfirm({
                        target: resetTarget,
                        label: resolveResetTargetLabel(resetTarget),
                      })
                    }
                    className="min-h-[42px] px-4 py-2 rounded-[2px] bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Reset Data Notoplay</span>
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      ) : activeTab === 'quarantine' ? (
        loadingQuarantine && totalQuarantineCount === 0 ? (
          <div
            className={`border-b p-10 text-center text-sm ${
              isDark
                ? 'bg-[#000000] border-[#262626] text-[#A8A8A8]'
                : 'bg-[#FAF7F2] border-[#D9CEBF] text-[#7B6F63]'
            }`}
          >
            Memuat antrean karantina & laporan...
          </div>
        ) : totalQuarantineCount === 0 ? (
          <div
            className={`border-b p-10 text-center space-y-2 ${
              isDark
                ? 'bg-[#000000] border-[#262626] text-[#A8A8A8]'
                : 'bg-[#FAF7F2] border-[#D9CEBF] text-[#7B6F63]'
            }`}
          >
            <p className={`text-sm font-bold ${isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'}`}>
              Antrean Karantina & Laporan Bersih
            </p>
            <p className="text-xs max-w-md mx-auto">
              Belum ada postingan maupun komentar yang dikarantina atau dilaporkan oleh anggota komunitas saat ini.
            </p>
          </div>
        ) : (
          <div className="pb-32 space-y-6">
            {/* Section 1: Postingan Dikarantina & Dilaporkan */}
            <section>
              <div
                className={`px-4 sm:px-5 py-2.5 border-b flex items-center justify-between gap-2 ${
                  isDark
                    ? 'bg-[#0A0A0A] border-[#262626]'
                    : 'bg-[#F2ECE3] border-[#D9CEBF]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldAlert className="w-4 h-4 text-[#C85A32] shrink-0" />
                  <h2
                    className={`text-xs sm:text-sm font-bold uppercase tracking-wider truncate ${
                      isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                    }`}
                  >
                    Postingan Dikarantina & Dilaporkan
                  </h2>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-[2px] border text-[11px] font-bold tabular-nums shrink-0 ${
                    isDark
                      ? 'border-[#262626] bg-[#000000] text-[#F5F5F5]'
                      : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E]'
                  }`}
                >
                  {quarantinedPosts.length}
                </span>
              </div>

              {quarantinedPosts.length === 0 ? (
                <div
                  className={`border-b px-4 sm:px-5 py-6 text-xs text-center ${
                    isDark
                      ? 'bg-[#000000] border-[#262626] text-[#A8A8A8]'
                      : 'bg-[#FAF7F2] border-[#D9CEBF] text-[#7B6F63]'
                  }`}
                >
                  Tidak ada postingan yang dikarantina atau dilaporkan saat ini.
                </div>
              ) : (
                <div
                  className={`divide-y border-b ${
                    isDark
                      ? 'divide-[#262626] border-[#262626] bg-[#000000]'
                      : 'divide-[#D9CEBF] border-[#D9CEBF] bg-[#FAF7F2]'
                  }`}
                >
                  {quarantinedPosts.map((post) => {
                const username = post.author.username || 'anggota';
                const initial = username.charAt(0).toUpperCase();
                const parsedContent = parseNotomediaContent(post.content, post.postType);
                const noteBgOption =
                  post.postType === 'note'
                    ? getNoteBackgroundOption(parsedContent.noteBackground)
                    : null;
                const poll = post.poll || parsedContent.poll;
                const youtubeEmbedUrl = buildYoutubeNoCookieEmbedUrl(
                  post.youtubeVideoId || parsedContent.embeddedYoutubeVideoId
                );
                const resolvedMediaUrls =
                  post.mediaUrls && post.mediaUrls.length > 0
                    ? post.mediaUrls
                    : parsedContent.embeddedMediaUrls.length > 0
                    ? parsedContent.embeddedMediaUrls
                    : post.imageUrl
                    ? [post.imageUrl]
                    : [];
                const reportCount = post.reportCount ?? post.reports?.length ?? 0;
                const isQuarantined = post.moderationStatus === 'quarantined';
                const isProcessing =
                  restoringPostId === post.id || deletingPostId === post.id;

                const reasonCounts = (post.reports || []).reduce<Record<string, number>>(
                  (acc, item) => {
                    const key = item.reason || 'Lainnya';
                    acc[key] = (acc[key] || 0) + 1;
                    return acc;
                  },
                  {}
                );

                return (
                  <article key={post.id} className="px-4 sm:px-5 py-4 space-y-3.5">
                    {/* Top Row: Author + Status + Report Count */}
                    <div className="flex flex-wrap items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-[2px] overflow-hidden border bg-[#C85A32] text-white flex items-center justify-center font-bold text-xs shrink-0 ${
                            isDark ? 'border-[#262626]' : 'border-[#D9CEBF]'
                          }`}
                        >
                          {isSafeImageUrl(post.author.avatarUrl) ? (
                            <img
                              src={post.author.avatarUrl}
                              alt={username}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            initial
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-sm font-bold truncate ${
                                isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                              }`}
                            >
                              {post.author.displayName || `@${username}`}
                            </span>
                            <span
                              className={`text-xs truncate ${
                                isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'
                              }`}
                            >
                              @{username}
                            </span>
                          </div>
                          <p className={`text-xs ${isDark ? 'text-[#8C8C8C]' : 'text-[#8F8275]'}`}>
                            {formatRelativeTimeId(post.createdAt)}
                            {post.noteTag ? ` · ${post.noteTag}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-[2px] border text-[11px] font-semibold ${
                            isQuarantined
                              ? quarantineAlertClass
                              : isDark
                              ? 'border-[#262626] bg-[#0A0A0A] text-[#A8A8A8]'
                              : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#6F645A]'
                          }`}
                        >
                          {isQuarantined ? 'Karantina Sistem' : 'Dalam Pantauan'}
                        </span>

                        <span
                          className={`px-2 py-0.5 rounded-[2px] border text-[11px] font-bold tabular-nums inline-flex items-center gap-1 ${
                            reportCount >= 3
                              ? isDark
                                ? 'border-rose-900 bg-rose-950/60 text-rose-300'
                                : 'border-rose-300 bg-rose-50 text-rose-700'
                              : isDark
                              ? 'border-[#262626] bg-[#0A0A0A] text-[#F5F5F5]'
                              : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E]'
                          }`}
                        >
                          <Flag className="w-3 h-3 text-[#C85A32]" />
                          <span>{reportCount} Laporan</span>
                        </span>
                      </div>
                    </div>

                    {/* Moderation Reason Box */}
                    {post.moderationReason && (
                      <div
                        className={`p-3 rounded-[2px] border text-xs leading-relaxed flex items-start gap-2 ${quarantineAlertClass}`}
                      >
                        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="font-bold">Alasan Karantina: </span>
                          <span>{post.moderationReason}</span>
                        </div>
                      </div>
                    )}

                    {/* Breakdown of User Report Reasons */}
                    {Object.keys(reasonCounts).length > 0 && (
                      <div
                        className={`p-3 rounded-[2px] border space-y-1.5 ${
                          isDark
                            ? 'border-[#262626] bg-[#0A0A0A]'
                            : 'border-[#D9CEBF] bg-[#FFFDF9]'
                        }`}
                      >
                        <p
                          className={`text-[11px] font-semibold uppercase tracking-wider ${
                            isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
                          }`}
                        >
                          Rincian Laporan Anggota
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {Object.entries(reasonCounts).map(([reasonLabel, count]) => (
                            <span
                              key={reasonLabel}
                              className={`px-2 py-1 rounded-[2px] border text-xs tabular-nums ${
                                isDark
                                  ? 'border-[#262626] bg-[#000000] text-[#E0E0E0]'
                                  : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
                              }`}
                            >
                              {reasonLabel}: <strong>{count}</strong>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Post Content & Media Preview */}
                    <div
                      className={`rounded-[2px] border overflow-hidden ${
                        isDark
                          ? 'border-[#262626] bg-[#0A0A0A]'
                          : 'border-[#D9CEBF] bg-[#FFFDF9]'
                      }`}
                    >
                      {youtubeEmbedUrl ? (
                        <div className="aspect-video w-full bg-black border-b border-inherit">
                          <iframe
                            src={youtubeEmbedUrl}
                            title={`Pratinjau YouTube @${username}`}
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                            allowFullScreen
                            loading="lazy"
                            referrerPolicy="strict-origin-when-cross-origin"
                            className="w-full h-full border-0"
                          />
                        </div>
                      ) : (
                        post.postType === 'photo' &&
                        resolvedMediaUrls.length > 0 && (
                          <div className="border-b border-inherit">
                            <PostMediaCarousel
                              mediaUrls={resolvedMediaUrls}
                              altBase={`Lampiran @${username}`}
                              isDark={isDark}
                            />
                          </div>
                        )
                      )}

                      {(parsedContent.bodyContent || parsedContent.moreText) && (
                        <div
                          className={
                            noteBgOption
                              ? `${noteBgOption.bgClass} px-5 py-6`
                              : 'p-3.5 space-y-1.5'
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

                          {parsedContent.moreText && (
                            <p
                              className={`text-xs whitespace-pre-wrap break-words pt-1 ${
                                noteBgOption?.isDarkSurface
                                  ? 'text-[#E5DDD2]'
                                  : noteBgOption
                                  ? 'text-[#473D34]'
                                  : isDark
                                  ? 'text-[#A8A8A8]'
                                  : 'text-[#6F645A]'
                              }`}
                            >
                              {parsedContent.moreText}
                            </p>
                          )}
                        </div>
                      )}

                      {poll && (
                        <div
                          className={`px-3.5 py-2.5 border-t flex items-center gap-2 text-xs ${
                            isDark
                              ? 'border-[#262626] text-[#A8A8A8]'
                              : 'border-[#EAE2D8] text-[#6F645A]'
                          }`}
                        >
                          <BarChart2 className="w-4 h-4 text-[#C85A32] shrink-0" />
                          <span className="truncate">Polling: {poll.question}</span>
                        </div>
                      )}
                    </div>

                    {/* Moderation Action Buttons */}
                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleRestoreQuarantinedPost(post)}
                        disabled={isProcessing}
                        className={`min-h-[44px] px-3.5 py-2 rounded-[2px] border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 touch-manipulation ${
                          isDark
                            ? 'border-emerald-800/70 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-950/70'
                            : 'border-emerald-500/50 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        }`}
                      >
                        {restoringPostId === post.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <RotateCcw className="w-4 h-4 shrink-0" />
                        )}
                        <span>
                          {restoringPostId === post.id ? 'Memulihkan...' : 'Pulihkan'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPendingPermanentDelete(post)}
                        disabled={isProcessing}
                        className="min-h-[44px] px-3.5 py-2 rounded-[2px] bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer touch-manipulation"
                      >
                        <Trash2 className="w-4 h-4 shrink-0" />
                        <span>Hapus Permanen</span>
                      </button>
                    </div>
                  </article>
                );
              })}
                </div>
              )}
            </section>

            {/* Section 2: Komentar Dikarantina */}
            <section>
              <div
                className={`px-4 sm:px-5 py-2.5 border-y flex items-center justify-between gap-2 ${
                  isDark
                    ? 'bg-[#0A0A0A] border-[#262626]'
                    : 'bg-[#F2ECE3] border-[#D9CEBF]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MessageSquare className="w-4 h-4 text-[#C85A32] shrink-0" />
                  <h2
                    className={`text-xs sm:text-sm font-bold uppercase tracking-wider truncate ${
                      isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                    }`}
                  >
                    Komentar Dikarantina
                  </h2>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-[2px] border text-[11px] font-bold tabular-nums shrink-0 ${
                    isDark
                      ? 'border-[#262626] bg-[#000000] text-[#F5F5F5]'
                      : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E]'
                  }`}
                >
                  {quarantinedComments.length}
                </span>
              </div>

              {quarantinedComments.length === 0 ? (
                <div
                  className={`border-b px-4 sm:px-5 py-6 text-xs text-center ${
                    isDark
                      ? 'bg-[#000000] border-[#262626] text-[#A8A8A8]'
                      : 'bg-[#FAF7F2] border-[#D9CEBF] text-[#7B6F63]'
                  }`}
                >
                  Tidak ada komentar yang dikarantina saat ini.
                </div>
              ) : (
                <div
                  className={`divide-y border-b ${
                    isDark
                      ? 'divide-[#262626] border-[#262626] bg-[#000000]'
                      : 'divide-[#D9CEBF] border-[#D9CEBF] bg-[#FAF7F2]'
                  }`}
                >
                  {quarantinedComments.map((comment) => {
                    const initial = (comment.authorUsername || comment.authorName || 'A')
                      .charAt(0)
                      .toUpperCase();
                    const isProcessingComment =
                      restoringCommentId === comment.id || deletingCommentId === comment.id;

                    return (
                      <article key={comment.id} className="px-4 sm:px-5 py-4 space-y-3">
                        {/* Author + Timestamp + Quarantine Badge */}
                        <div className="flex flex-wrap items-start justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-[2px] border bg-[#C85A32] text-white flex items-center justify-center font-bold text-xs shrink-0 ${
                                isDark ? 'border-[#262626]' : 'border-[#D9CEBF]'
                              }`}
                            >
                              {initial}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`text-sm font-bold truncate ${
                                    isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                                  }`}
                                >
                                  {comment.authorName || `@${comment.authorUsername}`}
                                </span>
                                <span
                                  className={`text-xs truncate ${
                                    isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'
                                  }`}
                                >
                                  @{comment.authorUsername}
                                </span>
                              </div>
                              <p
                                className={`text-xs ${
                                  isDark ? 'text-[#8C8C8C]' : 'text-[#8F8275]'
                                }`}
                              >
                                {formatRelativeTimeId(comment.createdAt)}
                              </p>
                            </div>
                          </div>

                          <span
                            className={`px-2 py-0.5 rounded-[2px] border text-[11px] font-semibold shrink-0 ${quarantineAlertClass}`}
                          >
                            Karantina Sistem
                          </span>
                        </div>

                        {/* Quarantine Reason */}
                        <div
                          className={`p-3 rounded-[2px] border text-xs leading-relaxed flex items-start gap-2 ${quarantineAlertClass}`}
                        >
                          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <span className="font-bold">Alasan Karantina: </span>
                            <span>
                              {comment.moderationReason ||
                                'Komentar ditahan otomatis oleh sistem moderasi.'}
                            </span>
                          </div>
                        </div>

                        {/* Comment Content + Related Post Preview */}
                        <div
                          className={`rounded-[2px] border overflow-hidden ${
                            isDark
                              ? 'border-[#262626] bg-[#0A0A0A]'
                              : 'border-[#D9CEBF] bg-[#FFFDF9]'
                          }`}
                        >
                          <div className="p-3.5">
                            <p
                              className={`whitespace-pre-wrap break-words text-sm leading-relaxed ${
                                isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                              }`}
                            >
                              {comment.content}
                            </p>
                          </div>
                          <div
                            className={`px-3.5 py-2 border-t text-xs flex items-start gap-2 ${
                              isDark
                                ? 'border-[#262626] bg-[#050505] text-[#A8A8A8]'
                                : 'border-[#EAE2D8] bg-[#FAF7F2] text-[#6F645A]'
                            }`}
                          >
                            <span className="font-semibold shrink-0">Pada postingan:</span>
                            <span className="line-clamp-2 break-words">{comment.postPreview}</span>
                          </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="grid grid-cols-2 gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={() => void handleRestoreQuarantinedComment(comment)}
                            disabled={isProcessingComment}
                            className={`min-h-[44px] px-3.5 py-2 rounded-[2px] border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 touch-manipulation ${
                              isDark
                                ? 'border-emerald-800/70 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-950/70'
                                : 'border-emerald-500/50 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            }`}
                          >
                            {restoringCommentId === comment.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <RotateCcw className="w-4 h-4 shrink-0" />
                            )}
                            <span>
                              {restoringCommentId === comment.id ? 'Memulihkan...' : 'Pulihkan'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setPendingPermanentDeleteComment(comment)}
                            disabled={isProcessingComment}
                            className="min-h-[44px] px-3.5 py-2 rounded-[2px] bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer touch-manipulation"
                          >
                            <Trash2 className="w-4 h-4 shrink-0" />
                            <span>Hapus Permanen</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )
      ) : /* Member Quota Rows */
      loading && members.length === 0 ? (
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

      {/* Confirmation Step Before Permanent Deletion of Quarantined/Reported Post */}
      <AdaptiveModalShell
        isOpen={Boolean(pendingPermanentDelete)}
        onClose={() => !deletingPostId && setPendingPermanentDelete(null)}
        title="Konfirmasi Hapus Permanen"
        subtitle={
          pendingPermanentDelete
            ? `@${pendingPermanentDelete.author.username || 'anggota'}`
            : undefined
        }
        icon={<ShieldAlert className="w-5 h-5 text-rose-500" />}
        maxWidthClass="md:max-w-md"
        forceDark={isDark}
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setPendingPermanentDelete(null)}
              disabled={Boolean(deletingPostId)}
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
              onClick={() => void handleConfirmPermanentDelete()}
              disabled={Boolean(deletingPostId)}
              className="min-h-[44px] px-5 py-2 rounded-[2px] bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              {deletingPostId && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{deletingPostId ? 'Menghapus...' : 'Ya, Hapus Permanen'}</span>
            </button>
          </div>
        }
      >
        {pendingPermanentDelete && (
          <div className="space-y-3 text-sm leading-relaxed">
            <p className={isDark ? 'text-[#E0E0E0]' : 'text-[#594E44]'}>
              Postingan milik{' '}
              <strong className={isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'}>
                @{pendingPermanentDelete.author.username || 'anggota'}
              </strong>{' '}
              beserta seluruh laporan dan foto yang tersimpan di Supabase Storage akan dihapus secara permanen dan tidak dapat dipulihkan.
            </p>
            <div
              className={`p-3 rounded-[2px] border text-xs ${
                isDark
                  ? 'border-[#262626] bg-[#000000] text-[#A8A8A8]'
                  : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#6F645A]'
              }`}
            >
              {stripNotomediaHtmlToPlainText(pendingPermanentDelete.content).slice(0, 140) ||
                (pendingPermanentDelete.youtubeVideoId
                  ? `Video YouTube (${pendingPermanentDelete.youtubeVideoId})`
                  : 'Postingan Media')}
            </div>
          </div>
        )}
      </AdaptiveModalShell>

      {/* Confirmation Step Before Permanent Deletion of Quarantined Comment */}
      <AdaptiveModalShell
        isOpen={Boolean(pendingPermanentDeleteComment)}
        onClose={() => !deletingCommentId && setPendingPermanentDeleteComment(null)}
        title="Konfirmasi Hapus Komentar"
        subtitle={
          pendingPermanentDeleteComment
            ? `@${pendingPermanentDeleteComment.authorUsername || 'anggota'}`
            : undefined
        }
        icon={<ShieldAlert className="w-5 h-5 text-rose-500" />}
        maxWidthClass="md:max-w-md"
        forceDark={isDark}
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setPendingPermanentDeleteComment(null)}
              disabled={Boolean(deletingCommentId)}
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
              onClick={() => void handleConfirmPermanentDeleteComment()}
              disabled={Boolean(deletingCommentId)}
              className="min-h-[44px] px-5 py-2 rounded-[2px] bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              {deletingCommentId && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{deletingCommentId ? 'Menghapus...' : 'Ya, Hapus Permanen'}</span>
            </button>
          </div>
        }
      >
        {pendingPermanentDeleteComment && (
          <div className="space-y-3 text-sm leading-relaxed">
            <p className={isDark ? 'text-[#E0E0E0]' : 'text-[#594E44]'}>
              Komentar milik{' '}
              <strong className={isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'}>
                @{pendingPermanentDeleteComment.authorUsername || 'anggota'}
              </strong>{' '}
              akan dihapus secara permanen dari database dan tidak dapat dipulihkan.
            </p>
            <div
              className={`p-3 rounded-[2px] border text-xs whitespace-pre-wrap break-words ${
                isDark
                  ? 'border-[#262626] bg-[#000000] text-[#A8A8A8]'
                  : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#6F645A]'
              }`}
            >
              {pendingPermanentDeleteComment.content.slice(0, 180)}
            </div>
          </div>
        )}
      </AdaptiveModalShell>

      {/* Confirmation Step Before Resetting Notoplay Data */}
      <AdaptiveModalShell
        isOpen={Boolean(pendingResetConfirm)}
        onClose={() => !resettingNotoplayData && setPendingResetConfirm(null)}
        title="Konfirmasi Reset Data Notoplay"
        subtitle={pendingResetConfirm?.label}
        icon={<RotateCcw className="w-5 h-5 text-rose-500" />}
        maxWidthClass="md:max-w-md"
        forceDark={isDark}
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setPendingResetConfirm(null)}
              disabled={resettingNotoplayData}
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
              onClick={() => void handleConfirmResetNotoplay()}
              disabled={resettingNotoplayData}
              className="min-h-[44px] px-5 py-2 rounded-[2px] bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              {resettingNotoplayData && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{resettingNotoplayData ? 'Mereset...' : 'Ya, Reset Sekarang'}</span>
            </button>
          </div>
        }
      >
        {pendingResetConfirm && (
          <div className="space-y-3 text-sm leading-relaxed">
            <p className={isDark ? 'text-[#E0E0E0]' : 'text-[#594E44]'}>
              Anda akan mereset seluruh data Notoplay untuk{' '}
              <strong className={isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'}>
                {pendingResetConfirm.label}
              </strong>
              :
            </p>
            <ul
              className={`text-xs space-y-1 p-3 rounded-[2px] border list-disc pl-6 ${
                isDark
                  ? 'border-[#262626] bg-[#000000] text-[#A8A8A8]'
                  : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#6F645A]'
              }`}
            >
              <li>Saldo Play Coins dikembalikan ke 0 PC</li>
              <li>Seluruh item koleksi &amp; kosmetik terpasang dihapus</li>
              <li>Statistik Wordie, Memory Cards, Quick Math, Teka-Teki Silang &amp; riwayat sesi dihapus</li>
            </ul>
            <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
              Tindakan ini tidak dapat dibatalkan.
            </p>
          </div>
        )}
      </AdaptiveModalShell>
    </div>
  );
};
