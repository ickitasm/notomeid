/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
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
  Download,
  Radio,
  UserX,
  UserCheck,
  X,
  MessageSquare,
  MailOpen,
  Clock,
  Leaf,
} from 'lucide-react';
import { AppFeedback, AppFeedbackStatus, AppLogPortal, InvitedUser } from '../../types';
import { Language } from '../../lib/translations';
import { checkIsAdmin } from '../../hooks/useAuth';
import { TO_CENTER_SQL_SCRIPT } from '../../hooks/useToCenter';

export interface AdminDashboardViewProps {
  onBack: () => void;
  previousTabName?: string;
  invitedUsers: InvitedUser[];
  onAddUser: (email: string, fullName?: string, notes?: string) => Promise<{ success: boolean; error?: string }>;
  onUpdateStatus: (id: string, status: 'active' | 'revoked', email?: string) => Promise<{ success: boolean; error?: string }>;
  onDeleteUser: (id: string, email?: string) => Promise<{ success: boolean; error?: string }>;
  onRefresh?: () => Promise<void>;
  language: Language;
  isMaintenance?: boolean;
  maintenanceReason?: string;
  onToggleMaintenance?: (enabled: boolean, reason?: string) => void;
  adminEmail?: string;
  feedbackItems?: AppFeedback[];
  feedbackLoading?: boolean;
  onRefreshFeedback?: () => Promise<void>;
  onUpdateFeedbackStatus?: (
    id: string,
    status: AppFeedbackStatus
  ) => Promise<{ success: boolean; error?: string }>;
  onDeleteFeedback?: (id: string) => Promise<{ success: boolean; error?: string }>;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  onBack,
  previousTabName,
  invitedUsers,
  onAddUser,
  onUpdateStatus,
  onDeleteUser,
  onRefresh,
  language,
  isMaintenance = false,
  maintenanceReason = '',
  onToggleMaintenance,
  adminEmail = 'mike777rafael@gmail.com',
  feedbackItems = [],
  feedbackLoading = false,
  onRefreshFeedback,
  onUpdateFeedbackStatus,
  onDeleteFeedback,
}) => {
  const [tab, setTab] = useState<'members' | 'add' | 'feedback' | 'maintenance' | 'database'>('members');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'revoked'>('all');
  const [feedbackPortalFilter, setFeedbackPortalFilter] = useState<'all' | AppLogPortal>('all');
  const [feedbackStatusFilter, setFeedbackStatusFilter] = useState<'all' | AppFeedbackStatus>('all');
  const [feedbackDeleteCandidate, setFeedbackDeleteCandidate] = useState<AppFeedback | null>(null);
  const [customReason, setCustomReason] = useState(maintenanceReason);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  // Form states for adding user
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Feedback states
  const [copiedSql, setCopiedSql] = useState(false);

  // Deletion modal confirmation
  const [deletionCandidate, setDeletionCandidate] = useState<{
    id: string;
    email: string;
    name?: string;
  } | null>(null);

  const isId = true;
  void language;

  // KPI Metrics Calculations
  const totalMembers = invitedUsers.length;
  const activeMembers = invitedUsers.filter((u) => u.status === 'active').length;
  const revokedMembers = invitedUsers.filter((u) => u.status === 'revoked').length;

  useEffect(() => {
    if (tab === 'members' && onRefresh) {
      void onRefresh();
    } else if (tab === 'feedback' && onRefreshFeedback) {
      void onRefreshFeedback();
    }
  }, [tab, onRefresh, onRefreshFeedback]);

  const handleRefreshData = async () => {
    if (!onRefresh && !onRefreshFeedback) return;
    setIsRefreshing(true);
    setActionError(null);
    try {
      await Promise.all([onRefresh?.(), onRefreshFeedback?.()]);
      setStatusMessage(isId ? 'Data anggota & inbox berhasil disinkronkan live.' : 'Member data successfully refreshed.');
    } catch {
      setStatusMessage(null);
      setActionError(isId ? 'Gagal menyinkronkan data.' : 'Failed to refresh data.');
    } finally {
      setTimeout(() => setIsRefreshing(false), 500);
      setTimeout(() => setStatusMessage(null), 3000);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    setActionError(null);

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
      setTab('members');
      setStatusMessage(`Akun ${emailTrimmed} berhasil didaftarkan ke whitelist.`);
      setTimeout(() => setStatusMessage(null), 3500);
    }
    setSubmitting(false);
  };

  const handleConfirmDelete = async () => {
    if (!deletionCandidate || isDeleting) return;
    const { id, email } = deletionCandidate;
    setIsDeleting(true);
    setActionError(null);
    setStatusMessage(null);

    try {
      const res = await onDeleteUser(id, email);
      if (res.success) {
        setStatusMessage(`Akses untuk ${email} telah dihapus permanen.`);
        setTimeout(() => setStatusMessage(null), 3500);
      } else {
        setActionError(res.error || `Gagal menghapus akses untuk ${email}.`);
      }
    } finally {
      setIsDeleting(false);
      setDeletionCandidate(null);
    }
  };

  const handleToggleStatus = async (id: string, email: string, nextStatus: 'active' | 'revoked') => {
    if (updatingUserId) return;
    setUpdatingUserId(id);
    setActionError(null);
    setStatusMessage(null);

    try {
      const res = await onUpdateStatus(id, nextStatus, email);
      if (res.success) {
        setStatusMessage(
          nextStatus === 'revoked'
            ? `Akses untuk ${email} telah dinonaktifkan.`
            : `Akses untuk ${email} telah diaktifkan kembali.`
        );
        setTimeout(() => setStatusMessage(null), 3500);
      } else {
        setActionError(res.error || `Gagal mengubah status akses untuk ${email}.`);
      }
    } finally {
      setUpdatingUserId(null);
    }
  };

  // Crucial Feature: Export Members to CSV
  const handleExportCSV = () => {
    if (invitedUsers.length === 0) return;

    const headers = ['ID', 'Email', 'Full Name', 'Role', 'Status', 'Notes', 'Created At', 'Invited By'];
    const rows = invitedUsers.map((u) => [
      `"${u.id}"`,
      `"${u.email}"`,
      `"${u.fullName || ''}"`,
      `"${u.role || 'member'}"`,
      `"${u.status}"`,
      `"${(u.notes || '').replace(/"/g, '""')}"`,
      `"${new Date(u.createdAt).toISOString()}"`,
      `"${u.invitedBy || 'mike777rafael@gmail.com'}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `notomee-members-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);

    setStatusMessage(isId ? 'Daftar audit anggota berhasil diunduh (CSV).' : 'Member audit list exported (CSV).');
    setTimeout(() => setStatusMessage(null), 3000);
  };

  // SQL Migration Code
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

-- Fungsi helper (SECURITY DEFINER) untuk validasi Primary Admin & Anggota Aktif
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

-- 2. Kebijakan RLS Ketat: Tolak Baca/Tulis Data dari Anggota Nonaktif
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
CREATE POLICY "Anyone can read app_settings" ON public.app_settings FOR SELECT USING (true);

DROP POLICY IF EXISTS "Primary Admin can manage app_settings" ON public.app_settings;
CREATE POLICY "Primary Admin can manage app_settings" ON public.app_settings
    FOR ALL USING (LOWER(COALESCE(auth.jwt() ->> 'email', '')) IN ('mike777rafael@gmail.com', 'michael777rafael@gmail.com'))
    WITH CHECK (LOWER(COALESCE(auth.jwt() ->> 'email', '')) IN ('mike777rafael@gmail.com', 'michael777rafael@gmail.com'));

INSERT INTO public.app_settings (key, value, updated_by)
VALUES ('maintenance', '{"isEnabled": false, "reason": ""}'::jsonb, 'mike777rafael@gmail.com')
ON CONFLICT (key) DO NOTHING;

-- 4. Portal Sosial Notomedia & Bucket Penyimpanan WebP
CREATE TABLE IF NOT EXISTS public.social_profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    username TEXT UNIQUE NOT NULL CHECK (username ~ '^[a-z0-9_]{3,24}$'),
    display_name TEXT NOT NULL,
    avatar_url TEXT,
    bio TEXT NOT NULL DEFAULT '' CHECK (char_length(bio) <= 140),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.social_posts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    post_type TEXT NOT NULL CHECK (post_type IN ('photo', 'note')),
    content TEXT NOT NULL DEFAULT '',
    image_url TEXT,
    image_path TEXT,
    note_tag TEXT CHECK (note_tag IN ('Catatan', 'Kutipan', 'Momen', 'Ulasan')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.social_likes (
    post_id UUID NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.social_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_social_posts_created_at ON public.social_posts(created_at DESC);
ALTER TABLE public.social_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active members can view social profiles" ON public.social_profiles;
CREATE POLICY "Active members can view social profiles" ON public.social_profiles FOR SELECT USING (public.is_active_member());
DROP POLICY IF EXISTS "Users can create own social profile" ON public.social_profiles;
CREATE POLICY "Users can create own social profile" ON public.social_profiles FOR INSERT WITH CHECK (auth.uid() = id AND public.is_active_member());
DROP POLICY IF EXISTS "Users can update own social profile" ON public.social_profiles;
CREATE POLICY "Users can update own social profile" ON public.social_profiles FOR UPDATE USING (auth.uid() = id AND public.is_active_member()) WITH CHECK (auth.uid() = id AND public.is_active_member());
DROP POLICY IF EXISTS "Primary Admin can update any social profile" ON public.social_profiles;
CREATE POLICY "Primary Admin can update any social profile" ON public.social_profiles FOR UPDATE USING (public.is_primary_admin()) WITH CHECK (public.is_primary_admin());

DROP POLICY IF EXISTS "Active members can view social posts" ON public.social_posts;
CREATE POLICY "Active members can view social posts" ON public.social_posts FOR SELECT USING (public.is_active_member());
DROP POLICY IF EXISTS "Active members can create own social posts" ON public.social_posts;
CREATE POLICY "Active members can create own social posts" ON public.social_posts FOR INSERT WITH CHECK (auth.uid() = user_id AND public.is_active_member());
DROP POLICY IF EXISTS "Owners can delete own social posts" ON public.social_posts;
CREATE POLICY "Owners can delete own social posts" ON public.social_posts FOR DELETE USING (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Active members can view social likes" ON public.social_likes;
CREATE POLICY "Active members can view social likes" ON public.social_likes FOR SELECT USING (public.is_active_member());
DROP POLICY IF EXISTS "Active members can toggle own social likes" ON public.social_likes;
CREATE POLICY "Active members can toggle own social likes" ON public.social_likes FOR INSERT WITH CHECK (auth.uid() = user_id AND public.is_active_member());
DROP POLICY IF EXISTS "Users can remove own social likes" ON public.social_likes;
CREATE POLICY "Users can remove own social likes" ON public.social_likes FOR DELETE USING (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Active members can view social comments" ON public.social_comments;
CREATE POLICY "Active members can view social comments" ON public.social_comments FOR SELECT USING (public.is_active_member());
DROP POLICY IF EXISTS "Active members can add own social comments" ON public.social_comments;
CREATE POLICY "Active members can add own social comments" ON public.social_comments FOR INSERT WITH CHECK (auth.uid() = user_id AND public.is_active_member());
DROP POLICY IF EXISTS "Owners can delete own social comments" ON public.social_comments;
CREATE POLICY "Owners can delete own social comments" ON public.social_comments FOR DELETE USING (auth.uid() = user_id AND public.is_active_member());

INSERT INTO storage.buckets (id, name, public) VALUES ('social-uploads', 'social-uploads', true) ON CONFLICT (id) DO NOTHING;
DROP POLICY IF EXISTS "Active members can read social uploads" ON storage.objects;
CREATE POLICY "Active members can read social uploads" ON storage.objects FOR SELECT USING (bucket_id = 'social-uploads' AND public.is_active_member());
DROP POLICY IF EXISTS "Active members can upload own social files" ON storage.objects;
CREATE POLICY "Active members can upload own social files" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'social-uploads' AND auth.uid()::text = (storage.foldername(name))[1] AND public.is_active_member());
DROP POLICY IF EXISTS "Owners can delete own social files" ON storage.objects;
CREATE POLICY "Owners can delete own social files" ON storage.objects FOR DELETE USING (bucket_id = 'social-uploads' AND auth.uid()::text = (storage.foldername(name))[1] AND public.is_active_member());

-- 5. to Center: Log Pembaruan & Kotak Masuk Feedback
${TO_CENTER_SQL_SCRIPT}`;

  const handleCopySql = () => {
    navigator.clipboard.writeText(sqlMigrationCode);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2500);
  };

  // Filtered User list
  const filteredUsers = invitedUsers.filter((u) => {
    const q = search.toLowerCase().trim();
    const matchQuery =
      !q ||
      u.email.toLowerCase().includes(q) ||
      (u.fullName && u.fullName.toLowerCase().includes(q)) ||
      (u.notes && u.notes.toLowerCase().includes(q));

    if (!matchQuery) return false;

    if (statusFilter === 'active') return u.status === 'active';
    if (statusFilter === 'revoked') return u.status === 'revoked';
    return true;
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
    <div className="max-w-6xl w-full mx-auto pb-20 space-y-6 animate-in fade-in duration-200">
      {/* 1. Top Navigation & Return Bar - Full Width Horizontal Button */}
      <div className="pb-4 border-b border-[#E0D7CB] dark:border-[#38312B]">
        <button
          type="button"
          onClick={onBack}
          className="w-full flex items-center justify-center gap-2.5 py-3 px-4 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#201B17] hover:bg-[#F4ECE3] dark:hover:bg-[#28221D] text-[#594E44] dark:text-[#C5B8AA] font-semibold text-sm transition-all active:scale-[0.99] cursor-pointer shadow-2xs"
        >
          <ArrowLeft className="w-4 h-4 text-[#C85A32] shrink-0" />
          <span>{`Kembali ke ${previousTabName || 'Modul'}`}</span>
        </button>
      </div>

      {/* 2. Executive Dashboard Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[2px] bg-[#C85A32]/10 border border-[#C85A32]/25 flex items-center justify-center text-[#C85A32]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#2B241E] dark:text-[#EFE9E2]">
                  Panel Eksekutif Admin
                </h1>
                <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-[2px] bg-[#C85A32]/15 text-[#C85A32]">
                  Primary Admin
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184] font-mono mt-0.5">
                {adminEmail} · Otoritas Pengendali Penuh Santuari
              </p>
            </div>
          </div>
        </div>

        {/* Header Actions */}
        <div className="flex flex-row items-center gap-2.5 shrink-0 self-start sm:self-center">
          {onRefresh && (
            <button
              type="button"
              onClick={handleRefreshData}
              disabled={isRefreshing}
              title="Sinkronkan Live"
              aria-label="Sinkronkan Live"
              className="w-11 h-11 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#201B17] hover:bg-[#F4ECE3] dark:hover:bg-[#28221D] text-[#594E44] dark:text-[#C5B8AA] transition-colors cursor-pointer flex items-center justify-center shadow-2xs disabled:opacity-50"
            >
              <RefreshCw className={`w-5 h-5 text-[#C85A32] ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCSV}
            title="Ekspor CSV"
            aria-label="Ekspor CSV"
            className="w-11 h-11 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#201B17] hover:bg-[#F4ECE3] dark:hover:bg-[#28221D] text-[#594E44] dark:text-[#C5B8AA] transition-colors cursor-pointer flex items-center justify-center shadow-2xs"
          >
            <Download className="w-5 h-5 text-[#8C6D4F]" />
          </button>
        </div>
      </div>

      {/* Status Feedback Toast */}
      {statusMessage && (
        <div className="p-3.5 rounded-[2px] border border-[#5B7A58]/35 bg-[#5B7A58]/15 text-[#324C30] dark:text-[#92C48E] text-sm flex items-center justify-between gap-2.5 shadow-xs animate-in fade-in duration-150">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#5B7A58]" />
            <span className="font-medium">{statusMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            aria-label="Tutup pesan status"
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Action Error Banner */}
      {actionError && (
        <div
          role="alert"
          className="p-3.5 rounded-[2px] border border-rose-300 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-sm flex items-center justify-between gap-2.5 shadow-xs animate-in fade-in duration-150"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span className="font-medium">{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Tutup pesan error"
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 3. Executive KPI Metric Strip (4 Cards) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        {/* Metric 1: Total Registered */}
        <div
          title="Total Whitelist"
          aria-label={`Total Whitelist: ${totalMembers}`}
          className="p-4 sm:p-5 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] shadow-xs flex flex-col items-center justify-center gap-2 text-center"
        >
          <Users className="w-7 h-7 sm:w-8 sm:h-8 text-[#C85A32]" />
          <div className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#2B241E] dark:text-[#EFE9E2]">
            {totalMembers}
          </div>
        </div>

        {/* Metric 2: Active Members */}
        <div
          title="Akses Aktif"
          aria-label={`Akses Aktif: ${activeMembers}`}
          className="p-4 sm:p-5 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] shadow-xs flex flex-col items-center justify-center gap-2 text-center"
        >
          <UserCheck className="w-7 h-7 sm:w-8 sm:h-8 text-emerald-600" />
          <div className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {activeMembers}
          </div>
        </div>

        {/* Metric 3: Revoked / Frozen */}
        <div
          title="Dinonaktifkan"
          aria-label={`Dinonaktifkan: ${revokedMembers}`}
          className="p-4 sm:p-5 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] shadow-xs flex flex-col items-center justify-center gap-2 text-center"
        >
          <UserX className="w-7 h-7 sm:w-8 sm:h-8 text-rose-600" />
          <div className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
            {revokedMembers}
          </div>
        </div>

        {/* Metric 4: System Status */}
        <div
          title={isMaintenance ? 'Status Santuari: Mode Pemeliharaan Aktif' : 'Status Santuari: Sistem Normal'}
          aria-label={isMaintenance ? 'Status Santuari: Mode Pemeliharaan Aktif' : 'Status Santuari: Sistem Normal'}
          className={`p-4 sm:p-5 rounded-[2px] border shadow-xs flex items-center justify-center transition-colors ${
            isMaintenance
              ? 'border-rose-300 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20'
              : 'border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815]'
          }`}
        >
          {isMaintenance ? (
            <ShieldAlert className="w-8 h-8 sm:w-9 sm:h-9 text-rose-600 dark:text-rose-400" />
          ) : (
            <Leaf className="w-8 h-8 sm:w-9 sm:h-9 text-emerald-600 dark:text-emerald-400" />
          )}
        </div>
      </div>

      {/* 4. Tab Segmented Navigation Bar (Icon Only) */}
      <div className="grid grid-cols-5 border-b border-[#E0D7CB] dark:border-[#38312B]">
        <button
          type="button"
          onClick={() => setTab('members')}
          title={isId ? `Daftar Anggota (${invitedUsers.length})` : `Members (${invitedUsers.length})`}
          aria-label="Daftar Anggota"
          className={`py-3 flex items-center justify-center transition-colors border-b-2 cursor-pointer ${
            tab === 'members'
              ? 'border-[#C85A32] text-[#C85A32]'
              : 'border-transparent text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2]'
          }`}
        >
          <Users className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => setTab('feedback')}
          title={unreadFeedbackCount > 0 ? `Inbox Feedback (${unreadFeedbackCount} belum dibaca)` : 'Inbox Feedback'}
          aria-label="Inbox Feedback"
          className={`py-3 flex items-center justify-center transition-colors border-b-2 cursor-pointer ${
            tab === 'feedback'
              ? 'border-[#9333EA] text-[#9333EA]'
              : 'border-transparent text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2]'
          }`}
        >
          <span className="relative inline-flex items-center justify-center">
            <MessageSquare className="w-5 h-5" />
            {unreadFeedbackCount > 0 && (
              <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#9333EA]" />
            )}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab('add')}
          title={isId ? 'Daftarkan Akun Baru' : 'Register New Member'}
          aria-label="Daftarkan Akun Baru"
          className={`py-3 flex items-center justify-center transition-colors border-b-2 cursor-pointer ${
            tab === 'add'
              ? 'border-[#C85A32] text-[#C85A32]'
              : 'border-transparent text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2]'
          }`}
        >
          <UserPlus className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => setTab('maintenance')}
          title={isId ? 'Mode Pemeliharaan (Pause)' : 'Maintenance Mode'}
          aria-label="Mode Pemeliharaan"
          className={`py-3 flex items-center justify-center transition-colors border-b-2 cursor-pointer ${
            tab === 'maintenance'
              ? isMaintenance
                ? 'border-rose-600 text-rose-600'
                : 'border-[#C85A32] text-[#C85A32]'
              : isMaintenance
              ? 'border-transparent text-rose-600 dark:text-rose-400'
              : 'border-transparent text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2]'
          }`}
        >
          <span className="relative inline-flex items-center justify-center">
            <ShieldAlert className="w-5 h-5" />
            {isMaintenance && (
              <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-rose-600 animate-pulse" />
            )}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab('database')}
          title="Skrip SQL & Keamanan"
          aria-label="Skrip SQL & Keamanan"
          className={`py-3 flex items-center justify-center transition-colors border-b-2 cursor-pointer ${
            tab === 'database'
              ? 'border-[#C85A32] text-[#C85A32]'
              : 'border-transparent text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2]'
          }`}
        >
          <Database className="w-5 h-5" />
        </button>
      </div>

      {/* 5. TAB CONTENT PANES */}

      {/* TAB 1: MEMBERS DIRECTORY */}
      {tab === 'members' && (
        <div className="space-y-4">
          {/* Controls Bar: Search, Status Filters, Add Shortcut */}
          <div className="p-4 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8F8275]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari alamat Gmail, nama, atau catatan..."
                className="w-full pl-10 pr-3.5 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-sm font-sans focus:outline-hidden focus:border-[#C85A32]"
              />
            </div>

            {/* Status Filter Segment */}
            <div className="flex items-center gap-1 p-1 bg-[#FAF7F2] dark:bg-[#201B17] rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B]">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1.5 rounded-[2px] text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  statusFilter === 'all'
                    ? 'bg-white dark:bg-[#2A231D] text-[#C85A32] shadow-xs'
                    : 'text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2]'
                }`}
              >
                Semua ({invitedUsers.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('active')}
                className={`px-3 py-1.5 rounded-[2px] text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  statusFilter === 'active'
                    ? 'bg-white dark:bg-[#2A231D] text-emerald-600 shadow-xs'
                    : 'text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2]'
                }`}
              >
                Aktif ({activeMembers})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('revoked')}
                className={`px-3 py-1.5 rounded-[2px] text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  statusFilter === 'revoked'
                    ? 'bg-white dark:bg-[#2A231D] text-rose-600 shadow-xs'
                    : 'text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2]'
                }`}
              >
                Dinonaktifkan ({revokedMembers})
              </button>
            </div>

            {/* Add User Shortcut Button */}
            <button
              type="button"
              onClick={() => setTab('add')}
              className="py-2.5 px-4 rounded-[2px] bg-[#C85A32] hover:bg-[#B34B25] text-white font-semibold text-xs sm:text-sm transition-all active:scale-[0.98] cursor-pointer flex items-center justify-center gap-2 shadow-xs shrink-0"
            >
              <UserPlus className="w-4 h-4" />
              <span>Daftarkan Anggota</span>
            </button>
          </div>

          {/* Members Directory Table (Horizontally Scrollable Across All Screens) */}
          {filteredUsers.length === 0 ? (
            <div className="p-12 text-center border border-dashed border-[#E0D7CB] dark:border-[#38312B] rounded-[2px] bg-[#FFFDF9]/60 dark:bg-[#1C1815]/60 text-sm text-[#8F8275] space-y-3">
              <Users className="w-8 h-8 text-[#C85A32]/40 mx-auto" />
              <p>
                {search
                  ? 'Tidak ada akun yang sesuai dengan pencarian Anda.'
                  : 'Belum ada anggota yang didaftarkan. Klik tombol Daftarkan Anggota di atas.'}
              </p>
            </div>
          ) : (
            <div className="rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] shadow-xs overflow-hidden">
              <div className="overflow-x-auto touch-pan-x">
                <table className="w-full min-w-[780px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#201B17] text-xs font-semibold uppercase tracking-wider text-[#7B6F63] dark:text-[#9F9184]">
                      <th className="py-3.5 px-4 whitespace-nowrap">Anggota / Email</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Peran / Status</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Catatan</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Bergabung</th>
                      <th className="py-3.5 px-4 text-right whitespace-nowrap">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE8DD] dark:divide-[#2E2823] text-xs sm:text-sm">
                    {filteredUsers.map((u) => {
                      const isSelfAdmin = checkIsAdmin(u.email);

                      return (
                        <tr
                          key={u.id}
                          className={`transition-colors ${
                            u.status === 'revoked'
                              ? 'bg-rose-50/30 dark:bg-rose-950/20 opacity-85'
                              : isSelfAdmin
                              ? 'bg-[#C85A32]/5'
                              : 'hover:bg-[#FAF7F2]/80 dark:hover:bg-[#201B17]/80'
                          }`}
                        >
                          {/* Email & Full Name */}
                          <td className="py-3.5 px-4 align-middle">
                            <div className="min-w-0">
                              <div className="font-mono text-sm font-semibold text-[#2B241E] dark:text-[#EFE9E2] whitespace-nowrap">
                                {u.email}
                              </div>
                              {u.fullName && (
                                <div className="text-xs font-medium text-[#7B6F63] dark:text-[#9F9184] mt-0.5 whitespace-nowrap">
                                  {u.fullName}
                                </div>
                              )}
                            </div>
                          </td>

                          {/* Role / Status Badge */}
                          <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                            {isSelfAdmin ? (
                              <span className="inline-flex items-center text-xs font-mono px-2.5 py-1 rounded-[2px] bg-[#C85A32]/20 text-[#C85A32] font-bold">
                                Primary Admin
                              </span>
                            ) : u.status === 'active' ? (
                              <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-[2px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-semibold">
                                <span className="w-1.5 h-1.5 rounded-none bg-emerald-500" />
                                <span>Aktif</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-[2px] bg-rose-500/15 text-rose-700 dark:text-rose-400 font-semibold">
                                <span className="w-1.5 h-1.5 rounded-none bg-rose-500" />
                                <span>Dinonaktifkan</span>
                              </span>
                            )}
                          </td>

                          {/* Notes */}
                          <td className="py-3.5 px-4 align-middle text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184] max-w-[220px]">
                            {u.notes ? (
                              <span className="italic line-clamp-2" title={u.notes}>
                                {u.notes}
                              </span>
                            ) : (
                              <span className="text-[#B5A99B] dark:text-[#6B6259]">—</span>
                            )}
                          </td>

                          {/* Joined Date */}
                          <td className="py-3.5 px-4 align-middle font-mono text-xs tabular-nums text-[#7B6F63] dark:text-[#9F9184] whitespace-nowrap">
                            {new Date(u.createdAt).toLocaleDateString('id-ID', {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                            })}
                          </td>

                          {/* Action Buttons with Generous Mobile Touch Spacing */}
                          <td className="py-3 px-4 align-middle whitespace-nowrap">
                            {!isSelfAdmin && (
                              <div className="flex items-center justify-end gap-2.5 sm:gap-2">
                                {/* Toggle Active / Revoked */}
                                <button
                                  type="button"
                                  disabled={updatingUserId === u.id || isDeleting}
                                  onClick={() =>
                                    handleToggleStatus(
                                      u.id,
                                      u.email,
                                      u.status === 'active' ? 'revoked' : 'active'
                                    )
                                  }
                                  className={`min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] p-2.5 sm:p-2 rounded-[2px] border text-xs font-semibold flex items-center justify-center cursor-pointer transition-colors shadow-2xs touch-manipulation disabled:opacity-50 ${
                                    u.status === 'active'
                                      ? 'border-amber-200 dark:border-amber-900/50 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                                      : 'border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                                  }`}
                                  title={u.status === 'active' ? 'Nonaktifkan akses anggota' : 'Aktifkan kembali akses anggota'}
                                >
                                  {updatingUserId === u.id ? (
                                    <RefreshCw className="w-4 h-4 sm:w-3.5 sm:h-3.5 animate-spin" />
                                  ) : (
                                    <Power className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                                  )}
                                </button>

                                {/* Permanent Deletion */}
                                <button
                                  type="button"
                                  disabled={updatingUserId === u.id || isDeleting}
                                  onClick={() => {
                                    setDeletionCandidate({
                                      id: u.id,
                                      email: u.email,
                                      name: u.fullName,
                                    });
                                  }}
                                  className="min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] p-2.5 sm:p-2 rounded-[2px] border border-rose-200 dark:border-rose-900/40 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center justify-center cursor-pointer transition-colors shadow-2xs touch-manipulation disabled:opacity-50"
                                  title="Hapus akun dari whitelist"
                                >
                                  <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: REGISTER NEW MEMBER */}
      {tab === 'add' && (
        <div className="max-w-2xl mx-auto p-5 sm:p-6 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] shadow-xs space-y-5">
          <div className="space-y-1">
            <h3 className="text-lg sm:text-xl font-bold text-[#2B241E] dark:text-[#EFE9E2] flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-[#C85A32]" />
              <span>Otorisasi & Daftarkan Anggota Baru</span>
            </h3>
            <p className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184] leading-relaxed">
              Setelah didaftarkan, alamat Gmail ini akan langsung diizinkan masuk ke santuari Notomee menggunakan tombol Sign-in Google.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-[2px] bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/40 text-rose-700 dark:text-rose-300 text-xs sm:text-sm flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleAddSubmit} className="space-y-4">
            <div>
              <label className="block text-xs sm:text-sm font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-1.5">
                Alamat Gmail Anggota *
              </label>
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="nama@gmail.com"
                className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-sm font-mono focus:outline-hidden focus:border-[#C85A32]"
              />
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-1.5">
                Nama Lengkap / Panggilan (Opsional)
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Budi Pratama"
                className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-sm focus:outline-hidden focus:border-[#C85A32]"
              />
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-1.5">
                Catatan Internal / Relasi (Opsional)
              </label>
              <input
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Sahabat dekat / Kolega riset"
                className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-sm focus:outline-hidden focus:border-[#C85A32]"
              />
            </div>

            <div className="pt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setTab('members')}
                className="flex-1 py-2.5 px-4 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] text-xs sm:text-sm font-semibold text-[#594E44] dark:text-[#C5B8AA] hover:bg-[#F4ECE3] dark:hover:bg-[#28221D] transition-colors cursor-pointer"
              >
                Batal
              </button>

              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2.5 px-4 rounded-[2px] bg-[#C85A32] text-white text-xs sm:text-sm font-semibold hover:bg-[#B34B25] active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                <span>{submitting ? 'Mendaftarkan...' : 'Daftarkan Anggota'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 3: SYSTEM MAINTENANCE & LIVE BROADCAST PREVIEW */}
      {tab === 'maintenance' && (
        <div className="space-y-5">
          {/* Main Pause Toggle Card */}
          <div
            className={`p-5 sm:p-6 rounded-[2px] border transition-all shadow-xs ${
              isMaintenance
                ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-300 dark:border-rose-900/60'
                : 'bg-[#FFFDF9] dark:bg-[#1C1815] border-[#E4DCDB] dark:border-[#352F2B]'
            }`}
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <span className="text-xs uppercase font-mono font-bold tracking-wider text-[#7B6F63] block">
                  Kontrol Status Global Santuari
                </span>
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-3 h-3 rounded-none shrink-0 ${
                      isMaintenance ? 'bg-rose-600 animate-pulse' : 'bg-emerald-500'
                    }`}
                  />
                  <h3 className="text-lg sm:text-xl font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                    {isMaintenance
                      ? 'Mode Pemeliharaan AKTIF (Aplikasi Dijeda)'
                      : 'Sistem Berjalan Normal (Akses Terbuka)'}
                  </h3>
                </div>
                <p className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184] leading-relaxed max-w-2xl">
                  {isMaintenance
                    ? 'Seluruh pengguna umum dan anggota terdaftar akan tertahan di layar Maintenance. Anda sebagai Primary Admin tetap memiliki akses penuh tanpa gangguan.'
                    : 'Seluruh modul dapat diakses dengan normal oleh anggota whitelist.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (onToggleMaintenance) {
                    onToggleMaintenance(!isMaintenance, customReason);
                    setStatusMessage(
                      !isMaintenance
                        ? 'Mode Pemeliharaan aktif & tersinkronisasi ke Cloud. Semua perangkat anggota kini tertahan di layar maintenance.'
                        : 'Mode Pemeliharaan dinonaktifkan. Akses santuari kembali dibuka normal.'
                    );
                    setTimeout(() => setStatusMessage(null), 4000);
                  }
                }}
                className={`py-3 px-5 rounded-[2px] text-xs sm:text-sm font-bold shadow-xs transition-all active:scale-95 shrink-0 cursor-pointer flex items-center justify-center gap-2 ${
                  isMaintenance
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'bg-rose-600 hover:bg-rose-700 text-white'
                }`}
              >
                <Power className="w-4 h-4" />
                <span>
                  {isMaintenance ? 'Buka Kembali Akses Normal' : 'Jeda Akses Santuari Sekarang'}
                </span>
              </button>
            </div>
          </div>

          {/* Announcement Message Editor & Quick Presets */}
          <div className="p-5 sm:p-6 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <label className="block text-sm font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                Teks Pengumuman untuk Anggota
              </label>
              <span className="text-xs text-[#8F8275] font-mono">
                Pesan siaran langsung
              </span>
            </div>

            <textarea
              rows={3}
              value={customReason}
              onChange={(e) => setCustomReason(e.target.value)}
              placeholder="Contoh: Notomee sedang menjalani pembaruan sistem dan optimalisasi basis data. Akses akan segera dipulihkan."
              className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-sm focus:outline-hidden focus:border-[#C85A32] leading-relaxed"
            />

            {/* Quick Preset Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs font-semibold text-[#8F8275]">
                Pilihan Cepat:
              </span>
              <button
                type="button"
                onClick={() =>
                  setCustomReason('Pembaruan fitur baru dan peningkatan kinerja database sedang berlangsung.')
                }
                className="px-2.5 py-1 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#201B17] hover:bg-[#F4ECE3] text-xs text-[#594E44] dark:text-[#C5B8AA] cursor-pointer transition-colors"
              >
                Pembaruan Fitur
              </button>
              <button
                type="button"
                onClick={() =>
                  setCustomReason('Pemeliharaan server berkala untuk menjaga stabilitas dan kecepatan santuari Anda.')
                }
                className="px-2.5 py-1 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#201B17] hover:bg-[#F4ECE3] text-xs text-[#594E44] dark:text-[#C5B8AA] cursor-pointer transition-colors"
              >
                Pemeliharaan Rutin
              </button>
              <button
                type="button"
                onClick={() =>
                  setCustomReason('Pencadangan data arsip tahunan sedang diselesaikan. Mohon tunggu beberapa saat.')
                }
                className="px-2.5 py-1 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#201B17] hover:bg-[#F4ECE3] text-xs text-[#594E44] dark:text-[#C5B8AA] cursor-pointer transition-colors"
              >
                Cadangan Arsip
              </button>
            </div>

            {/* Save Announcement Note Button */}
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  if (onToggleMaintenance) {
                    onToggleMaintenance(isMaintenance, customReason);
                    setStatusMessage('Pesan pemeliharaan berhasil disimpan.');
                    setTimeout(() => setStatusMessage(null), 3000);
                  }
                }}
                className="px-4 py-2 rounded-[2px] bg-[#8C6D4F] hover:bg-[#785C42] text-white text-xs sm:text-sm font-semibold cursor-pointer transition-all shadow-2xs"
              >
                Simpan Pesan Pengumuman
              </button>
            </div>
          </div>

          {/* Crucial New Feature: Live Broadcast Announcement Preview */}
          <div className="p-5 sm:p-6 rounded-[2px] border border-rose-200/80 dark:border-rose-950/80 bg-rose-50/20 dark:bg-rose-950/10 space-y-3">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-rose-800 dark:text-rose-300">
              <Radio className="w-4 h-4 text-rose-600 animate-pulse" />
              <span>Pratinjau Langsung Tampilan Anggota (Live Broadcast Preview)</span>
            </div>
            <p className="text-xs text-[#7B6F63] dark:text-[#9F9184]">
              Berikut adalah simulasi persis tampilan kartu yang akan dilihat anggota pada layar mereka saat aplikasi dijeda:
            </p>

            {/* Simulated Member Maintenance Holding Box */}
            <div className="p-5 rounded-[2px] border border-rose-300/80 dark:border-rose-900/60 bg-white dark:bg-[#1A1613] shadow-md space-y-2 text-center max-w-lg mx-auto">
              <div className="w-10 h-10 rounded-[2px] bg-rose-100 dark:bg-rose-950/60 text-rose-600 mx-auto flex items-center justify-center">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <h4 className="font-bold text-base text-[#2B241E] dark:text-[#EFE9E2]">
                Sistem Sedang Dalam Pemeliharaan
              </h4>
              <p className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184] leading-relaxed italic">
                "{customReason.trim() || 'Notomee sedang menjalani pemeliharaan sistem berkala.'}"
              </p>
              <div className="pt-2 text-xs font-mono text-[#8F8275]">
                Waktu aktivasi: Real-time Supabase Synchronized
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: INBOX FEEDBACK */}
      {tab === 'feedback' && (
        <div className="space-y-4">
          <div className="p-4 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
              <div className="flex items-center gap-1 p-1 bg-[#FAF7F2] dark:bg-[#201B17] rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] overflow-x-auto flex-nowrap whitespace-nowrap scrollbar-none">
                {(['all', 'notomee', 'notomedia'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setFeedbackPortalFilter(p)}
                    className={`px-3 py-1.5 rounded-[2px] text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                      feedbackPortalFilter === p
                        ? 'bg-white dark:bg-[#2A231D] text-[#C85A32] shadow-xs'
                        : 'text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2]'
                    }`}
                  >
                    {p === 'all' ? 'Semua Portal' : p === 'notomee' ? 'Notomee' : 'Notomedia'}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#FAF7F2] dark:bg-[#201B17] rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] overflow-x-auto flex-nowrap whitespace-nowrap scrollbar-none">
                {(
                  [
                    { id: 'all', label: 'Semua Status' },
                    { id: 'unread', label: 'Belum Dibaca' },
                    { id: 'read', label: 'Sudah Dibaca' },
                    { id: 'resolved', label: 'Selesai' },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setFeedbackStatusFilter(s.id)}
                    className={`px-3 py-1.5 rounded-[2px] text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                      feedbackStatusFilter === s.id
                        ? 'bg-white dark:bg-[#2A231D] text-[#9333EA] shadow-xs'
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
                className="px-3.5 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#201B17] hover:bg-[#F4ECE3] dark:hover:bg-[#28221D] text-[#594E44] dark:text-[#C5B8AA] font-semibold text-xs sm:text-sm transition-colors cursor-pointer flex items-center gap-1.5 self-start lg:self-auto disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#9333EA] ${feedbackLoading ? 'animate-spin' : ''}`} />
                <span>Segarkan Inbox</span>
              </button>
            )}
          </div>

          {filteredFeedback.length === 0 ? (
            <div className="p-12 text-center border border-dashed border-[#E0D7CB] dark:border-[#38312B] rounded-[2px] bg-[#FFFDF9]/60 dark:bg-[#1C1815]/60 text-sm text-[#8F8275] space-y-2">
              <MessageSquare className="w-8 h-8 text-[#9333EA]/40 mx-auto" />
              <p>Belum ada masukan pengguna yang sesuai filter saat ini.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredFeedback.map((fb) => {
                const statusBadge =
                  fb.status === 'resolved'
                    ? {
                        label: 'Selesai',
                        cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
                      }
                    : fb.status === 'read'
                    ? {
                        label: 'Sudah Dibaca',
                        cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30',
                      }
                    : {
                        label: 'Belum Dibaca',
                        cls: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
                      };

                return (
                  <article
                    key={fb.id}
                    className={`p-4 sm:p-5 rounded-[2px] border bg-[#FFFDF9] dark:bg-[#1C1815] shadow-xs space-y-3 ${
                      fb.status === 'unread'
                        ? 'border-[#9333EA]/50'
                        : 'border-[#E4DCDB] dark:border-[#352F2B]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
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
                        <span
                          className={`text-xs px-2 py-0.5 rounded-[2px] border font-semibold ${statusBadge.cls}`}
                        >
                          {statusBadge.label}
                        </span>
                      </div>

                      <div className="text-xs font-mono text-[#7B6F63] dark:text-[#9F9184] flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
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
                      <h3 className="text-base sm:text-lg font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                        {fb.subject}
                      </h3>
                      <p className="text-xs font-mono text-[#7B6F63] dark:text-[#9F9184] mt-0.5 break-all">
                        Dari:{' '}
                        {fb.senderName && fb.senderEmail
                          ? `${fb.senderName} (${fb.senderEmail})`
                          : fb.senderName || fb.senderEmail || 'Anggota Notomee'}
                      </p>
                    </div>

                    <p className="text-sm text-[#4E4339] dark:text-[#C5B8AA] whitespace-pre-line leading-relaxed border-l-2 border-[#9333EA]/40 pl-3 py-0.5">
                      {fb.message}
                    </p>

                    <div className="pt-2 border-t border-[#EFE8DD] dark:border-[#2E2823] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {onUpdateFeedbackStatus && (
                          <>
                            <button
                              type="button"
                              onClick={() => void onUpdateFeedbackStatus(fb.id, 'unread')}
                              disabled={fb.status === 'unread'}
                              className="px-2.5 py-1.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] text-xs font-semibold hover:bg-[#F4ECE3] dark:hover:bg-[#28221D] cursor-pointer disabled:opacity-45"
                            >
                              Belum Dibaca
                            </button>
                            <button
                              type="button"
                              onClick={() => void onUpdateFeedbackStatus(fb.id, 'read')}
                              disabled={fb.status === 'read'}
                              className="px-2.5 py-1.5 rounded-[2px] border border-amber-300 dark:border-amber-900/50 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-50 dark:hover:bg-amber-950/30 flex items-center gap-1 cursor-pointer disabled:opacity-45"
                            >
                              <MailOpen className="w-3.5 h-3.5" />
                              <span>Sudah Dibaca</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void onUpdateFeedbackStatus(fb.id, 'resolved')}
                              disabled={fb.status === 'resolved'}
                              className="px-2.5 py-1.5 rounded-[2px] border border-emerald-300 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/30 flex items-center gap-1 cursor-pointer disabled:opacity-45"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Selesai</span>
                            </button>
                          </>
                        )}
                      </div>

                      {onDeleteFeedback && (
                        <button
                          type="button"
                          onClick={() => setFeedbackDeleteCandidate(fb)}
                          className="px-3 py-1.5 rounded-[2px] border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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

      {/* TAB 5: DATABASE & SUPABASE SECURITY */}
      {tab === 'database' && (
        <div className="space-y-4">
          <div className="p-5 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] shadow-xs space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="font-bold text-sm sm:text-base text-[#2B241E] dark:text-[#EFE9E2] flex items-center gap-2">
                <Database className="w-4.5 h-4.5 text-[#C85A32]" />
                <span>Skrip SQL Migrasi & Keamanan Supabase</span>
              </h3>
              <a
                href="https://supabase.com/dashboard/project/zkakakhaorbdwvnvjtco/sql"
                target="_blank"
                rel="noreferrer"
                className="text-xs sm:text-sm font-semibold text-[#C85A32] hover:text-[#B34B25] flex items-center gap-1.5 underline"
              >
                <span>Buka Supabase SQL Editor</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
            <p className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184] leading-relaxed">
              Skrip SQL di bawah ini mengunci hak akses Row Level Security (RLS) sehingga hanya Primary Admin Permanen (mike777rafael@gmail.com dan michael777rafael@gmail.com) yang berhak mengelola pendaftaran anggota dan mengubah mode pemeliharaan.
            </p>
          </div>

          <div className="relative rounded-[2px] overflow-hidden border border-[#38312B] bg-[#1E1B18] text-[#F3EFEA] shadow-lg">
            <button
              type="button"
              onClick={handleCopySql}
              className="absolute right-3.5 top-3.5 px-3 py-1.5 rounded-[2px] bg-[#2B241E] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-[#403832] transition-colors border border-white/10 shadow-xs"
            >
              {copiedSql ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedSql ? 'Tersalin!' : 'Salin Skrip SQL'}</span>
            </button>
            <pre className="p-5 font-mono text-xs overflow-x-auto leading-relaxed text-[#E0D7CB]">
              {sqlMigrationCode}
            </pre>
          </div>
        </div>
      )}

      {/* Deletion Confirmation Modal (Member) */}
      {deletionCandidate && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-[#FAF7F2] dark:bg-[#1A1613] text-[#2D2823] dark:text-[#EAE3DA] rounded-none sm:rounded-[2px] border border-[#E5DDD2] dark:border-[#38312B] p-5 sm:p-6 sm:max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-[2px] bg-rose-100 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-base text-[#2B241E] dark:text-[#EFE9E2]">
                  Hapus Akses Anggota?
                </h3>
                <p className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184] truncate">
                  {deletionCandidate.email}
                </p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184] leading-relaxed">
              Setelah dihapus, akun Google ini tidak lagi dapat masuk ke Notomee.
            </p>

            <div className="flex items-center gap-2.5 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeletionCandidate(null)}
                className="flex-1 min-h-[44px] py-2.5 px-4 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] text-xs sm:text-sm font-semibold text-[#594E44] dark:text-[#C5B8AA] hover:bg-[#F4ECE3] dark:hover:bg-[#28221D] transition-colors cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="flex-1 min-h-[44px] py-2.5 px-4 rounded-[2px] bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs disabled:opacity-50"
              >
                {isDeleting ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                <span>{isDeleting ? 'Menghapus...' : 'Hapus Permanen'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Deletion Confirmation Modal (Feedback) */}
      {feedbackDeleteCandidate && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-[#FAF7F2] dark:bg-[#1A1613] text-[#2D2823] dark:text-[#EAE3DA] rounded-none sm:rounded-[2px] border border-[#E5DDD2] dark:border-[#38312B] p-5 sm:p-6 sm:max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-[2px] bg-rose-100 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-base text-[#2B241E] dark:text-[#EFE9E2]">
                  Hapus Masukan Pengguna?
                </h3>
                <p className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184] truncate">
                  {feedbackDeleteCandidate.subject}
                </p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184] leading-relaxed">
              Masukan dari {feedbackDeleteCandidate.senderEmail} akan dihapus permanen dari kotak masuk.
            </p>

            <div className="flex items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setFeedbackDeleteCandidate(null)}
                className="flex-1 min-h-[44px] py-2.5 px-4 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] text-xs sm:text-sm font-semibold text-[#594E44] dark:text-[#C5B8AA] hover:bg-[#F4ECE3] dark:hover:bg-[#28221D] transition-colors cursor-pointer"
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
                className="flex-1 min-h-[44px] py-2.5 px-4 rounded-[2px] bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs"
              >
                <Trash2 className="w-4 h-4" />
                <span>Hapus Sekarang</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
