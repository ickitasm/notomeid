/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  ShieldCheck,
  UserPlus,
  Users,
  Search,
  Check,
  Copy,
  Trash2,
  Power,
  Database,
  ExternalLink,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
  MessageSquare,
  MailOpen,
  Clock,
} from 'lucide-react';
import { AppFeedback, AppFeedbackStatus, AppLogPortal, InvitedUser } from '../../types';
import { Language } from '../../lib/translations';
import { checkIsAdmin } from '../../hooks/useAuth';
import { TO_CENTER_SQL_SCRIPT } from '../../hooks/useToCenter';

interface AdminPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  invitedUsers: InvitedUser[];
  onAddUser: (email: string, fullName?: string, notes?: string) => Promise<{ success: boolean; error?: string }>;
  onUpdateStatus: (id: string, status: 'active' | 'revoked') => Promise<{ success: boolean; error?: string }>;
  onDeleteUser: (id: string) => Promise<{ success: boolean; error?: string }>;
  onRefresh?: () => Promise<void>;
  language: Language;
  isMaintenance?: boolean;
  maintenanceReason?: string;
  onToggleMaintenance?: (enabled: boolean, reason?: string) => void;
  feedbackItems?: AppFeedback[];
  feedbackLoading?: boolean;
  onRefreshFeedback?: () => Promise<void>;
  onUpdateFeedbackStatus?: (
    id: string,
    status: AppFeedbackStatus
  ) => Promise<{ success: boolean; error?: string }>;
  onDeleteFeedback?: (id: string) => Promise<{ success: boolean; error?: string }>;
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isOpen,
  onClose,
  invitedUsers,
  onAddUser,
  onUpdateStatus,
  onDeleteUser,
  onRefresh,
  language,
  isMaintenance = false,
  maintenanceReason = '',
  onToggleMaintenance,
  feedbackItems = [],
  feedbackLoading = false,
  onRefreshFeedback,
  onUpdateFeedbackStatus,
  onDeleteFeedback,
}) => {
  const [tab, setTab] = useState<'list' | 'feedback' | 'add' | 'sql' | 'maintenance'>('list');
  const [feedbackPortalFilter, setFeedbackPortalFilter] = useState<'all' | AppLogPortal>('all');
  const [feedbackStatusFilter, setFeedbackStatusFilter] = useState<'all' | AppFeedbackStatus>('all');
  const [feedbackDeleteCandidate, setFeedbackDeleteCandidate] = useState<AppFeedback | null>(null);
  const [customReason, setCustomReason] = useState(maintenanceReason);
  const [maintenanceSuccessNotice, setMaintenanceSuccessNotice] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);

  // Deletion modal state
  const [deletionCandidate, setDeletionCandidate] = useState<{
    id: string;
    email: string;
    name?: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen && tab === 'feedback' && onRefreshFeedback) {
      void onRefreshFeedback();
    }
  }, [isOpen, tab, onRefreshFeedback]);

  if (!isOpen) return null;

  void language;

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);

    const emailTrimmed = newEmail.trim();
    const nameTrimmed = newName.trim() || undefined;
    const notesTrimmed = newNotes.trim() || undefined;

    const res = await onAddUser(emailTrimmed, nameTrimmed, notesTrimmed);
    if (!res.success && res.error) {
      setErrorMsg(res.error);
    } else {
      setNewEmail('');
      setNewName('');
      setNewNotes('');
      setTab('list');
    }
    setSubmitting(false);
  };

  const handleConfirmDelete = async () => {
    if (!deletionCandidate) return;
    const { id } = deletionCandidate;

    const res = await onDeleteUser(id);
    if (!res.success && res.error) {
      setErrorMsg(res.error);
    }

    setDeletionCandidate(null);
  };

  const sqlMigrationCode = `-- Jalankan di Supabase Dashboard -> SQL Editor:
-- 1. Tabel Anggota Whitelist (Primary Admin Permanen: mike777rafael@gmail.com & michael777rafael@gmail.com)
CREATE TABLE IF NOT EXISTS public.invited_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    full_name TEXT,
    notes TEXT,
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('primary_admin', 'member')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
    invited_by TEXT DEFAULT 'mike777rafael@gmail.com',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    last_login_at TIMESTAMPTZ
);

ALTER TABLE public.invited_users ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_primary_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT (
        LOWER(COALESCE(auth.jwt() ->> 'email', '')) IN ('mike777rafael@gmail.com', 'michael777rafael@gmail.com')
        OR EXISTS (
            SELECT 1
            FROM public.invited_users
            WHERE LOWER(email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
              AND role = 'primary_admin'
              AND status = 'active'
        )
    );
$$;

CREATE OR REPLACE FUNCTION public.is_active_member()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT (
        auth.uid() IS NOT NULL
        AND (
            LOWER(COALESCE(auth.jwt() ->> 'email', '')) IN ('mike777rafael@gmail.com', 'michael777rafael@gmail.com')
            OR EXISTS (
                SELECT 1
                FROM public.invited_users
                WHERE LOWER(email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
                  AND status = 'active'
            )
        )
    );
$$;

GRANT EXECUTE ON FUNCTION public.is_active_member() TO authenticated;

DROP POLICY IF EXISTS "Users can check own invite status" ON public.invited_users;
CREATE POLICY "Users can check own invite status" ON public.invited_users
    FOR SELECT USING (
        LOWER(email) = LOWER(auth.jwt() ->> 'email')
        OR public.is_primary_admin()
    );

DROP POLICY IF EXISTS "Users can update own last_login_at" ON public.invited_users;
CREATE POLICY "Users can update own last_login_at" ON public.invited_users
    FOR UPDATE USING (
        LOWER(email) = LOWER(auth.jwt() ->> 'email')
        AND status = 'active'
    )
    WITH CHECK (
        LOWER(email) = LOWER(auth.jwt() ->> 'email')
        AND status = 'active'
    );

DROP POLICY IF EXISTS "Primary Admin full control on invites" ON public.invited_users;
CREATE POLICY "Primary Admin full control on invites" ON public.invited_users
    FOR ALL USING (public.is_primary_admin())
    WITH CHECK (public.is_primary_admin());

INSERT INTO public.invited_users (email, full_name, notes, role, status, invited_by)
VALUES 
    ('mike777rafael@gmail.com', 'Mike Rafael', 'Primary Admin Permanen', 'primary_admin', 'active', 'system'),
    ('michael777rafael@gmail.com', 'Michael Rafael', 'Primary Admin Permanen', 'primary_admin', 'active', 'system')
ON CONFLICT (email) DO UPDATE SET role = 'primary_admin', status = 'active';

-- 2. Kebijakan RLS Ketat untuk Anggota Aktif pada Seluruh Tabel Data
DROP POLICY IF EXISTS "Users access own notes" ON public.notes;
CREATE POLICY "Users access own notes" ON public.notes
    FOR ALL USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Users access own dreams" ON public.dreams;
CREATE POLICY "Users access own dreams" ON public.dreams
    FOR ALL USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Users access own music tracks" ON public.music_tracks;
CREATE POLICY "Users access own music tracks" ON public.music_tracks
    FOR ALL USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Users access own sport activities" ON public.sport_activities;
CREATE POLICY "Users access own sport activities" ON public.sport_activities
    FOR ALL USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Users access own media" ON public.media_items;
CREATE POLICY "Users access own media" ON public.media_items
    FOR ALL USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Users access own nutrition" ON public.daily_nutrition_logs;
CREATE POLICY "Users access own nutrition" ON public.daily_nutrition_logs
    FOR ALL USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Users access own meals" ON public.meal_items;
CREATE POLICY "Users access own meals" ON public.meal_items
    FOR ALL USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Users access own pets" ON public.pet_profiles;
CREATE POLICY "Users access own pets" ON public.pet_profiles
    FOR ALL USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Users access own pet records" ON public.pet_medical_records;
CREATE POLICY "Users access own pet records" ON public.pet_medical_records
    FOR ALL USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Users access own pet meds" ON public.pet_medications;
CREATE POLICY "Users access own pet meds" ON public.pet_medications
    FOR ALL USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Users access own events" ON public.calendar_events;
CREATE POLICY "Users access own events" ON public.calendar_events
    FOR ALL USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

-- 3. Mode Pemeliharaan Global (app_settings)
CREATE TABLE IF NOT EXISTS public.app_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    updated_by TEXT
);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read app_settings" ON public.app_settings;
CREATE POLICY "Anyone can read app_settings" ON public.app_settings
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "Primary Admin can manage app_settings" ON public.app_settings;
CREATE POLICY "Primary Admin can manage app_settings" ON public.app_settings
    FOR ALL USING (LOWER(COALESCE(auth.jwt() ->> 'email', '')) IN ('mike777rafael@gmail.com', 'michael777rafael@gmail.com'))
    WITH CHECK (LOWER(COALESCE(auth.jwt() ->> 'email', '')) IN ('mike777rafael@gmail.com', 'michael777rafael@gmail.com'));

INSERT INTO public.app_settings (key, value, updated_by)
VALUES ('maintenance', '{"isEnabled": false, "reason": ""}'::jsonb, 'mike777rafael@gmail.com')
ON CONFLICT (key) DO NOTHING;

-- 4. to Center: Log Pembaruan & Kotak Masuk Feedback
${TO_CENTER_SQL_SCRIPT}`;

  const handleCopySql = () => {
    navigator.clipboard.writeText(sqlMigrationCode);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2500);
  };

  const filteredUsers = invitedUsers.filter((u) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      u.email.toLowerCase().includes(q) ||
      (u.fullName && u.fullName.toLowerCase().includes(q)) ||
      (u.notes && u.notes.toLowerCase().includes(q))
    );
  });

  const unreadFeedbackCount = feedbackItems.filter((f) => f.status === 'unread').length;

  const filteredFeedback = [...feedbackItems]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .filter((f) => {
      if (feedbackPortalFilter !== 'all' && f.portal !== feedbackPortalFilter) return false;
      if (feedbackStatusFilter !== 'all' && f.status !== feedbackStatusFilter) return false;
      return true;
    });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-[#FAF7F2] dark:bg-[#1A1613] text-[#2D2823] dark:text-[#EAE3DA] rounded-[2px] border border-[#E5DDD2] dark:border-[#38312B] shadow-2xl max-w-2xl lg:max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="p-5 border-b border-[#E5DDD2] dark:border-[#38312B] flex items-center justify-between bg-[#FFFDF9] dark:bg-[#201B17]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[2px] bg-[#C85A32]/10 border border-[#C85A32]/20 flex items-center justify-center text-[#C85A32]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[#2B241E] dark:text-[#EFE9E2]">
                  Panel Akses & Notifikasi Anggota
                </h2>
                <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-[2px] bg-[#C85A32]/15 text-[#C85A32]">
                  Primary Admin
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#8F8275] dark:text-[#7A7067] mt-0.5">
                Kelola pendaftaran, status akses, dan mode pemeliharaan anggota
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-[2px] text-[#8F8275] hover:text-[#2D2823] dark:hover:text-[#EAE3DA] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-[#E5DDD2] dark:border-[#38312B] bg-[#FFFDF9]/60 dark:bg-[#201B17]/60 flex items-center gap-2 text-xs sm:text-sm font-medium overflow-x-auto scrollbar-none">
          <button
            type="button"
            onClick={() => setTab('list')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'list'
                ? 'bg-[#C85A32] text-white font-semibold shadow-xs'
                : 'text-[#6F645A] dark:text-[#A89C90] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>{`Daftar Anggota (${invitedUsers.length})`}</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('feedback')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'feedback'
                ? 'bg-[#9333EA] text-white font-semibold shadow-xs'
                : 'text-[#6F645A] dark:text-[#A89C90] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D]'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Inbox Feedback</span>
            {unreadFeedbackCount > 0 && (
              <span
                className={`px-1.5 py-0.5 min-w-[18px] text-center rounded-[2px] text-[11px] font-mono font-bold tabular-nums ${
                  tab === 'feedback' ? 'bg-white text-[#9333EA]' : 'bg-[#9333EA] text-white'
                }`}
              >
                {unreadFeedbackCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTab('add')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'add'
                ? 'bg-[#C85A32] text-white font-semibold shadow-xs'
                : 'text-[#6F645A] dark:text-[#A89C90] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D]'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Daftarkan Akun Baru</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('sql')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'sql'
                ? 'bg-[#C85A32] text-white font-semibold shadow-xs'
                : 'text-[#6F645A] dark:text-[#A89C90] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D]'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>Skrip SQL Supabase</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('maintenance')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'maintenance'
                ? isMaintenance
                  ? 'bg-rose-600 text-white font-semibold shadow-xs'
                  : 'bg-[#C85A32] text-white font-semibold shadow-xs'
                : isMaintenance
                ? 'text-rose-600 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/20'
                : 'text-[#6F645A] dark:text-[#A89C90] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D]'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span>Mode Maintenance (Pause)</span>
            {isMaintenance && (
              <span className="w-2 h-2 rounded-none bg-rose-500 animate-pulse ml-0.5" />
            )}
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* TAB 1: LIST */}
          {tab === 'list' && (
            <div className="space-y-4">
              {/* Search Bar, Sync Button & Add Button */}
              <div className="flex items-center justify-between gap-2 sm:gap-3">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#8F8275]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari email atau nama anggota..."
                    className="w-full pl-9 pr-3 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-xs sm:text-sm focus:outline-hidden focus:border-[#C85A32]"
                  />
                </div>
                {onRefresh && (
                  <button
                    type="button"
                    onClick={async () => {
                      setIsRefreshing(true);
                      await onRefresh();
                      setTimeout(() => setIsRefreshing(false), 500);
                    }}
                    disabled={isRefreshing}
                    className="px-2.5 sm:px-3 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-[#594E44] dark:text-[#C5B8AA] hover:bg-[#EFE8DD] dark:hover:bg-[#2E2822] text-xs sm:text-sm font-medium flex items-center gap-1.5 shrink-0 cursor-pointer shadow-xs transition-colors"
                    title="Sinkronkan data live dari Supabase"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#C85A32]' : ''}`} />
                    <span className="hidden sm:inline">Sinkronkan</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTab('add')}
                  className="px-3 py-2 rounded-[2px] bg-[#C85A32] text-white text-xs sm:text-sm font-medium hover:bg-[#B34B25] flex items-center gap-1.5 shrink-0 cursor-pointer shadow-xs"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Tambah</span>
                </button>
              </div>

              {/* Users List */}
              <div className="space-y-2.5">
                {filteredUsers.length === 0 ? (
                  <div className="p-8 text-center border border-dashed border-[#E0D7CB] dark:border-[#38312B] rounded-[2px] text-xs sm:text-sm text-[#8F8275]">
                    {search
                      ? 'Tidak ada akun yang cocok dengan pencarian.'
                      : 'Belum ada akun yang didaftarkan. Klik "Daftarkan Akun Baru" di atas.'}
                  </div>
                ) : (
                  filteredUsers.map((u) => {
                    const isSelfAdmin = checkIsAdmin(u.email);

                    return (
                      <div
                        key={u.id}
                        className={`p-3.5 rounded-[2px] border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          u.status === 'revoked'
                            ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/40 opacity-75'
                            : isSelfAdmin
                            ? 'bg-[#C85A32]/5 border-[#C85A32]/25'
                            : 'bg-white dark:bg-[#201B17] border-[#E0D7CB] dark:border-[#38312B]'
                        }`}
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs sm:text-sm font-semibold text-[#2B241E] dark:text-[#EFE9E2] truncate">
                              {u.email}
                            </span>
                            {isSelfAdmin ? (
                              <span className="text-xs font-mono px-2 py-0.5 rounded-[2px] bg-[#C85A32]/20 text-[#C85A32] font-semibold">
                                Primary Admin
                              </span>
                            ) : u.status === 'active' ? (
                              <span className="text-xs px-2 py-0.5 rounded-[2px] bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold">
                                Aktif
                              </span>
                            ) : (
                              <span className="text-xs px-2 py-0.5 rounded-[2px] bg-rose-500/15 text-rose-600 dark:text-rose-400 font-semibold">
                                Dinonaktifkan
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#8F8275]">
                            {u.fullName && <span>{u.fullName}</span>}
                            {u.notes && (
                              <>
                                <span>·</span>
                                <span className="italic">{u.notes}</span>
                              </>
                            )}
                            <span>·</span>
                            <span>{new Date(u.createdAt).toLocaleDateString('id-ID')}</span>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                          {!isSelfAdmin && (
                            <button
                              type="button"
                              onClick={() => onUpdateStatus(u.id, u.status === 'active' ? 'revoked' : 'active')}
                              className={`p-1.5 rounded-[2px] border text-xs cursor-pointer transition-colors ${
                                u.status === 'active'
                                  ? 'border-amber-200 dark:border-amber-900/40 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                                  : 'border-emerald-200 dark:border-emerald-900/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                              }`}
                              title={u.status === 'active' ? 'Bekukan / Nonaktifkan akses' : 'Aktifkan kembali akses'}
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {!isSelfAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeletionCandidate({
                                  id: u.id,
                                  email: u.email,
                                  name: u.fullName,
                                });
                              }}
                              className="p-1.5 rounded-[2px] border border-rose-200 dark:border-rose-900/40 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer transition-colors"
                              title="Hapus akses akun"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB: INBOX FEEDBACK */}
          {tab === 'feedback' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
                  <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#201B17] rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] overflow-x-auto flex-nowrap whitespace-nowrap scrollbar-none">
                    {(['all', 'notomee', 'notomedia'] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setFeedbackPortalFilter(p)}
                        className={`px-2.5 py-1 rounded-[2px] text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                          feedbackPortalFilter === p
                            ? 'bg-[#C85A32] text-white'
                            : 'text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2]'
                        }`}
                      >
                        {p === 'all' ? 'Semua Portal' : p === 'notomee' ? 'Notomee' : 'Notomedia'}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#201B17] rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] overflow-x-auto flex-nowrap whitespace-nowrap scrollbar-none">
                    {(
                      [
                        { id: 'all', label: 'Semua' },
                        { id: 'unread', label: 'Belum Dibaca' },
                        { id: 'read', label: 'Sudah Dibaca' },
                        { id: 'resolved', label: 'Selesai' },
                      ] as const
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setFeedbackStatusFilter(s.id)}
                        className={`px-2.5 py-1 rounded-[2px] text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                          feedbackStatusFilter === s.id
                            ? 'bg-[#9333EA] text-white'
                            : 'text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2]'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                {onRefreshFeedback && (
                  <button
                    type="button"
                    onClick={() => void onRefreshFeedback()}
                    disabled={feedbackLoading}
                    className="px-3 py-1.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#201B17] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D] text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-[#9333EA] ${feedbackLoading ? 'animate-spin' : ''}`} />
                    <span>Segarkan</span>
                  </button>
                )}
              </div>

              {filteredFeedback.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-[#E0D7CB] dark:border-[#38312B] rounded-[2px] text-xs sm:text-sm text-[#8F8275] space-y-2">
                  <MessageSquare className="w-7 h-7 text-[#9333EA]/40 mx-auto" />
                  <p>Belum ada masukan pengguna yang sesuai filter.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredFeedback.map((fb) => {
                    const statusBadge =
                      fb.status === 'resolved'
                        ? { label: 'Selesai', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' }
                        : fb.status === 'read'
                        ? { label: 'Sudah Dibaca', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-400' }
                        : { label: 'Belum Dibaca', cls: 'bg-purple-500/15 text-purple-700 dark:text-purple-300' };

                    return (
                      <article
                        key={fb.id}
                        className={`p-4 rounded-[2px] border bg-white dark:bg-[#201B17] space-y-2.5 ${
                          fb.status === 'unread'
                            ? 'border-[#9333EA]/50'
                            : 'border-[#E0D7CB] dark:border-[#38312B]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-xs font-mono font-bold px-2 py-0.5 rounded-[2px] ${
                                fb.portal === 'notomedia'
                                  ? 'bg-[#C85A32]/15 text-[#C85A32]'
                                  : 'bg-[#6366F1]/15 text-[#6366F1]'
                              }`}
                            >
                              {fb.portal === 'notomedia' ? 'Notomedia' : 'Notomee'}
                            </span>
                            <span className="text-xs px-2 py-0.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] text-[#594E44] dark:text-[#C5B8AA] font-medium">
                              {fb.category}
                            </span>
                            <span className={`text-xs px-2 py-0.5 rounded-[2px] font-semibold ${statusBadge.cls}`}>
                              {statusBadge.label}
                            </span>
                          </div>

                          <div className="text-xs font-mono text-[#7B6F63] dark:text-[#9F9184] flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>
                              {new Date(fb.createdAt).toLocaleString('id-ID', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        </div>

                        <div>
                          <h4 className="text-sm sm:text-base font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                            {fb.subject}
                          </h4>
                          <p className="text-xs font-mono text-[#7B6F63] dark:text-[#9F9184] mt-0.5 break-all">
                            Dari:{' '}
                            {fb.senderName && fb.senderEmail
                              ? `${fb.senderName} (${fb.senderEmail})`
                              : fb.senderName || fb.senderEmail || 'Anggota Notomee'}
                          </p>
                        </div>

                        <p className="text-xs sm:text-sm text-[#4E4339] dark:text-[#C5B8AA] whitespace-pre-line leading-relaxed border-l-2 border-[#9333EA]/40 pl-3 py-0.5">
                          {fb.message}
                        </p>

                        <div className="pt-2 border-t border-[#EFE8DD] dark:border-[#2E2823] flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {onUpdateFeedbackStatus && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void onUpdateFeedbackStatus(fb.id, 'read')}
                                  disabled={fb.status === 'read'}
                                  className="px-2.5 py-1 rounded-[2px] border border-amber-300 dark:border-amber-900/50 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-50 dark:hover:bg-amber-950/30 flex items-center gap-1 cursor-pointer disabled:opacity-45"
                                >
                                  <MailOpen className="w-3 h-3" />
                                  <span>Sudah Dibaca</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void onUpdateFeedbackStatus(fb.id, 'resolved')}
                                  disabled={fb.status === 'resolved'}
                                  className="px-2.5 py-1 rounded-[2px] border border-emerald-300 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/30 flex items-center gap-1 cursor-pointer disabled:opacity-45"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Selesai</span>
                                </button>
                              </>
                            )}
                          </div>

                          {onDeleteFeedback && (
                            <button
                              type="button"
                              onClick={() => setFeedbackDeleteCandidate(fb)}
                              className="px-2.5 py-1 rounded-[2px] border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Hapus</span>
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: ADD USER */}
          {tab === 'add' && (
            <form onSubmit={handleAddSubmit} className="space-y-4 max-w-lg mx-auto py-2">
              <div className="space-y-1">
                <h3 className="text-base sm:text-lg font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                  Daftarkan Akun Google / Anggota Baru
                </h3>
                <p className="text-xs sm:text-sm text-[#8F8275]">
                  Setelah didaftarkan, pengguna dapat langsung login ke Notomee menggunakan tombol Google mereka.
                </p>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-[2px] bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/40 text-rose-700 dark:text-rose-300 text-xs sm:text-sm">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs sm:text-sm font-medium text-[#594E44] dark:text-[#C5B8AA] mb-1">
                  Alamat Gmail Anggota *
                </label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="teman@gmail.com"
                  className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-xs sm:text-sm font-mono focus:outline-hidden focus:border-[#C85A32]"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-[#594E44] dark:text-[#C5B8AA] mb-1">
                  Nama Lengkap / Panggilan (Opsional)
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Budi Santoso"
                  className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-xs sm:text-sm focus:outline-hidden focus:border-[#C85A32]"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-[#594E44] dark:text-[#C5B8AA] mb-1">
                  Catatan Internal (Opsional)
                </label>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Kolega / Sahabat"
                  className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-xs sm:text-sm focus:outline-hidden focus:border-[#C85A32]"
                />
              </div>

              <div className="pt-2 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setTab('list')}
                  className="flex-1 py-2.5 rounded-[2px] border border-[#D5CBC0] dark:border-[#403832] text-xs sm:text-sm font-medium hover:bg-[#EFE8DD] transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 rounded-[2px] bg-[#C85A32] text-white text-xs sm:text-sm font-medium hover:bg-[#B34B25] active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Mendaftarkan...' : 'Daftarkan Anggota'}</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: SQL MIGRATION INSTRUCTIONS */}
          {tab === 'sql' && (
            <div className="space-y-4 text-xs sm:text-sm">
              <div className="p-3.5 rounded-[2px] bg-[#F4ECE3]/70 dark:bg-[#25201C] border border-[#E0D7CB] dark:border-[#38312B] space-y-1.5">
                <div className="font-semibold text-[#C85A32] flex items-center gap-1.5">
                  <Database className="w-4 h-4" />
                  <span>Sinkronisasi Tabel Whitelist ke Supabase</span>
                </div>
                <p className="text-[#594E44] dark:text-[#C5B8AA] leading-relaxed">
                  Aplikasi telah memiliki proteksi ganda (frontend & lokal). Agar sinkronisasi cloud Supabase berfungsi sempurna, cukup salin dan jalankan skrip SQL berikut di Supabase SQL Editor proyek Anda:
                </p>
                <div className="pt-1">
                  <a
                    href="https://supabase.com/dashboard/project/zkakakhaorbdwvnvjtco/sql"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-[#C85A32] font-semibold underline hover:text-[#B34B25]"
                  >
                    <span>Buka Supabase SQL Editor Proyek Anda</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={handleCopySql}
                  className="absolute right-2.5 top-2.5 px-2.5 py-1 rounded-[2px] bg-[#2B241E] text-white text-xs font-medium flex items-center gap-1 cursor-pointer hover:bg-[#403832] transition-colors"
                >
                  {copiedSql ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedSql ? 'Disalin!' : 'Salin Skrip'}</span>
                </button>
                <pre className="p-4 rounded-[2px] bg-[#1E1B18] text-[#F3EFEA] font-mono text-xs overflow-x-auto leading-relaxed border border-[#38312B]">
                  {sqlMigrationCode}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 4: SYSTEM MAINTENANCE / PAUSE MODE */}
          {tab === 'maintenance' && (
            <div className="space-y-4 max-w-lg mx-auto py-2 text-xs sm:text-sm">
              <div className="space-y-1">
                <h3 className="text-base font-bold text-[#2B241E] dark:text-[#EFE9E2] flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-[#C85A32]" />
                  <span>Kontrol Jeda Sistem & Mode Pemeliharaan</span>
                </h3>
                <p className="text-xs sm:text-sm text-[#8F8275]">
                  Fitur khusus Primary Admin untuk menjeda akses web app bagi seluruh pengguna umum (kecuali halaman login).
                </p>
              </div>

              {maintenanceSuccessNotice && (
                <div className="p-3 rounded-[2px] bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/40 text-emerald-800 dark:text-emerald-300 text-xs sm:text-sm flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                  <span>{maintenanceSuccessNotice}</span>
                </div>
              )}

              {/* Status Indicator Card */}
              <div
                className={`p-4 rounded-[2px] border transition-all ${
                  isMaintenance
                    ? 'bg-rose-50/60 dark:bg-rose-950/20 border-rose-300 dark:border-rose-900/50'
                    : 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/50'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span className="text-xs uppercase font-mono font-bold tracking-wider text-[#7B6F63] block">
                      Status Saat Ini
                    </span>
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2.5 h-2.5 rounded-none ${
                          isMaintenance ? 'bg-rose-600 animate-pulse' : 'bg-emerald-500'
                        }`}
                      />
                      <span className="text-sm font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                        {isMaintenance
                          ? 'Mode Pemeliharaan AKTIF (Aplikasi Dijeda)'
                          : 'Sistem Berjalan Normal (Akses Terbuka)'}
                      </span>
                    </div>
                    <p className="text-xs text-[#7B6F63] dark:text-[#9F9184] leading-relaxed pt-1">
                      {isMaintenance
                        ? 'Pengguna non-admin yang masuk akan tertahan di layar Maintenance. Anda (Mike) tetap dapat mengakses seluruh data secara penuh.'
                        : 'Seluruh anggota yang terdaftar di whitelist dapat mengakses modul secara bebas.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (onToggleMaintenance) {
                        onToggleMaintenance(!isMaintenance, customReason);
                        setMaintenanceSuccessNotice(
                          !isMaintenance
                            ? 'Mode Pemeliharaan aktif & tersinkronisasi ke Cloud Supabase. Semua perangkat anggota (desktop & mobile) kini langsung tertahan di layar maintenance.'
                            : 'Mode Pemeliharaan dinonaktifkan di Cloud Supabase. Akses santuari kembali dibuka normal untuk semua anggota.'
                        );
                        setTimeout(() => setMaintenanceSuccessNotice(null), 5000);
                      }
                    }}
                    className={`min-h-[40px] px-4 py-2 rounded-[2px] text-xs sm:text-sm font-semibold shadow-xs transition-all active:scale-95 shrink-0 cursor-pointer flex items-center gap-1.5 ${
                      isMaintenance
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-rose-600 hover:bg-rose-700 text-white'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>
                      {isMaintenance ? 'Buka Akses Normal' : 'Jeda Aplikasi Sekarang'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Maintenance Reason / Note */}
              <div className="p-4 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#201B17] space-y-3">
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-[#594E44] dark:text-[#C5B8AA] mb-1">
                    Pesan Pemeliharaan untuk Pengguna (Opsional)
                  </label>
                  <textarea
                    rows={3}
                    value={customReason}
                    onChange={(e) => setCustomReason(e.target.value)}
                    placeholder="Contoh: Notomee sedang menjalani pemeliharaan sistem berkala dan pembaruan database. Kami akan segera kembali."
                    className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#25201C] text-xs sm:text-sm leading-relaxed focus:outline-hidden focus:border-[#C85A32]"
                  />
                  <span className="text-xs text-[#8F8275] block mt-1">
                    Pesan ini akan langsung ditampilkan kepada anggota yang membuka Notomee saat maintenance aktif.
                  </span>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      if (onToggleMaintenance) {
                        onToggleMaintenance(isMaintenance, customReason);
                        setMaintenanceSuccessNotice('Pesan pemeliharaan berhasil diperbarui.');
                        setTimeout(() => setMaintenanceSuccessNotice(null), 3000);
                      }
                    }}
                    className="px-4 py-2 rounded-[2px] bg-[#2B241E] dark:bg-[#3D352E] hover:bg-[#403832] text-white text-xs sm:text-sm font-medium cursor-pointer transition-colors"
                  >
                    Simpan Pesan
                  </button>
                </div>
              </div>

              {/* Security & Access Guarantee Box */}
              <div className="p-3.5 rounded-[2px] bg-[#FAF7F2] dark:bg-[#25201C] border border-[#E0D7CB] dark:border-[#38312B] text-xs sm:text-sm space-y-1.5">
                <span className="font-semibold text-[#C85A32] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Jaminan Akses Khusus Mike</span>
                </span>
                <p className="text-xs text-[#7B6F63] dark:text-[#9F9184] leading-relaxed">
                  Sebagai Primary Admin (mike777rafael@gmail.com / michael777rafael@gmail.com), Anda memegang otoritas penuh. Mode jeda ini tidak akan mengunci akun Anda sendiri, sehingga Anda tetap leluasa melakukan pembaruan, pengujian, atau konfigurasi data secara langsung.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Confirmation & Notification Modal for Deleting User */}
      {deletionCandidate && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-[#FFFDF9] dark:bg-[#1E1916] rounded-[2px] border border-rose-200 dark:border-rose-900/50 p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-[2px] bg-rose-100 dark:bg-rose-950/60 flex items-center justify-center text-rose-600">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                  Cabut Akses Pengguna?
                </h3>
                <p className="text-xs sm:text-sm text-[#8F8275]">{deletionCandidate.email}</p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-[#594E44] dark:text-[#C5B8AA] leading-relaxed">
              Akun ini tidak akan lagi dapat masuk ke Notomee setelah dihapus dari daftar whitelist.
            </p>

            <div className="flex items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeletionCandidate(null)}
                className="flex-1 min-h-[44px] py-2.5 rounded-[2px] border border-[#D5CBC0] dark:border-[#403832] text-xs sm:text-sm font-medium text-[#594E44] dark:text-[#C5B8AA] hover:bg-[#EFE8DD] dark:hover:bg-[#25201C] cursor-pointer transition-colors"
              >
                Batal
              </button>

              <button
                type="button"
                onClick={handleConfirmDelete}
                className="flex-1 min-h-[44px] py-2.5 rounded-[2px] bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Permanen</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Confirmation Modal for Deleting Feedback */}
      {feedbackDeleteCandidate && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-[#FFFDF9] dark:bg-[#1E1916] rounded-[2px] border border-rose-200 dark:border-rose-900/50 p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-[2px] bg-rose-100 dark:bg-rose-950/60 flex items-center justify-center text-rose-600">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                  Hapus Masukan Pengguna?
                </h3>
                <p className="text-xs sm:text-sm text-[#8F8275] truncate">{feedbackDeleteCandidate.subject}</p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-[#594E44] dark:text-[#C5B8AA] leading-relaxed">
              Masukan ini akan dihapus permanen dari kotak masuk admin.
            </p>

            <div className="flex items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setFeedbackDeleteCandidate(null)}
                className="flex-1 min-h-[44px] py-2.5 rounded-[2px] border border-[#D5CBC0] dark:border-[#403832] text-xs sm:text-sm font-medium text-[#594E44] dark:text-[#C5B8AA] hover:bg-[#EFE8DD] dark:hover:bg-[#25201C] cursor-pointer transition-colors"
              >
                Batal
              </button>

              <button
                type="button"
                onClick={async () => {
                  if (onDeleteFeedback) {
                    await onDeleteFeedback(feedbackDeleteCandidate.id);
                  }
                  setFeedbackDeleteCandidate(null);
                }}
                className="flex-1 min-h-[44px] py-2.5 rounded-[2px] bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Permanen</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
