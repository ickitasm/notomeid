/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback } from 'react';
import {
  AppLog,
  AppLogPortal,
  AppLogCategory,
  AppFeedback,
  AppFeedbackCategory,
  AppFeedbackStatus,
} from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { AppUser, PRIMARY_ADMIN_EMAIL } from './useAuth';

const LOCAL_APP_LOGS_KEY = 'notomee_tocenter_app_logs_v1';
const LOCAL_APP_FEEDBACK_KEY = 'notomee_tocenter_app_feedback_v1';

const SEED_APP_LOGS: AppLog[] = [
  {
    id: 'seed-log-notomee-5',
    portal: 'notomee',
    version: 'v2.5.1',
    category: 'Perbaikan',
    releaseDate: '2026-12-14',
    title: 'Penyempurnaan Tombol Kembali Seragam & Dokumentasi to Centre',
    description:
      '• Menyeragamkan ukuran dan posisi tombol kembali bundar di pojok kanan bawah layar agar bebas dari pergeseran container.\n• Memperbarui panduan pengguna, QnA, dan kebijakan privasi di pusat bantuan to Centre.',
    createdBy: PRIMARY_ADMIN_EMAIL,
    createdAt: '2026-12-14T02:00:00.000Z',
  },
  {
    id: 'seed-log-notomee-4',
    portal: 'notomee',
    version: 'v2.5.0',
    category: 'Fitur Baru',
    releaseDate: '2026-12-13',
    title: '5 Modul Inti, Olahraga GPS, Notifikasi Web Push & Font Catatan Baru',
    description:
      '• Menyederhanakan navigasi awal menjadi 5 modul utama bawaan (Catatan, Kalender, Film, Nutrisi, Hewan) dengan 3 modul tambahan (Mimpi, Musik, Olahraga) yang dapat diaktifkan di Pengaturan.\n• Menambahkan spotlight panduan pengaturan modul serta tombol kembali bundar seragam di pojok kanan bawah.\n• Meluncurkan modul Olahraga baru dengan pencatatan manual maupun pelacakan rute GPS secara langsung.\n• Menghadirkan notifikasi layar bawaan browser (Web Push) untuk pengingat jadwal Kalender.\n• Memperbarui tipografi modul Catatan menggunakan font-sans agar lebih nyaman dan seragam dibaca.',
    createdBy: PRIMARY_ADMIN_EMAIL,
    createdAt: '2026-12-13T04:00:00.000Z',
  },
  {
    id: 'seed-log-notomee-3',
    portal: 'notomee',
    version: 'v2.4.0',
    category: 'Tampilan',
    releaseDate: '2026-12-12',
    title: 'Tema Dark Coffee Pekat & Pusat Bantuan to Centre',
    description:
      '• Menambahkan halaman terpadu to Centre (QnA, Panduan Pengguna, Kebijakan Privasi, Log, dan Feedback).\n• Memperdalam palet Dark Coffee agar nyaman dipakai saat kondisi gelap total.\n• Menyatukan bilah pencarian dan filter kategori agar lebih ringkas di seluruh modul.',
    createdBy: PRIMARY_ADMIN_EMAIL,
    createdAt: '2026-12-12T08:00:00.000Z',
  },
  {
    id: 'seed-log-notomee-2',
    portal: 'notomee',
    version: 'v2.3.0',
    category: 'Fitur Baru',
    releaseDate: '2026-12-08',
    title: 'Form Halaman Penuh & Cadangan JSON Terstruktur',
    description:
      '• Mengubah seluruh form tambah dan edit di modul utama menjadi halaman penuh dengan tombol Kembali.\n• Memperbaiki unduh dan pulihkan cadangan JSON agar sinkron aman dengan cloud Supabase di desktop maupun mobile PWA.\n• Input rating Film & Serial kini otomatis membagi angka dengan 10 secara langsung (contoh: 85 menjadi 8.5).',
    createdBy: PRIMARY_ADMIN_EMAIL,
    createdAt: '2026-12-08T10:00:00.000Z',
  },
  {
    id: 'seed-log-notomee-1',
    portal: 'notomee',
    version: 'v2.2.0',
    category: 'Keamanan',
    releaseDate: '2026-12-01',
    title: 'Perlindungan Whitelist & Row Level Security Cloud',
    description:
      '• Menjaga isolasi data pribadi tiap akun menggunakan kebijakan Row Level Security (RLS) di Supabase.\n• Menambahkan layar pemeliharaan otomatis serta pengelolaan daftar anggota oleh Primary Admin.',
    createdBy: PRIMARY_ADMIN_EMAIL,
    createdAt: '2026-12-01T09:00:00.000Z',
  },
  {
    id: 'seed-log-notomedia-4',
    portal: 'notomedia',
    version: 'v1.6.0',
    category: 'Fitur Baru',
    releaseDate: '2026-12-14',
    title: 'Notoplay: 3 Mini-Game, Gachapon Kosmetik, Play Trade & Advent Calendar Natal',
    description:
      '• Meluncurkan tab Notoplay dengan navigasi geser (swipe) ramah layar mobile untuk halaman PLAY ACCOUNT, GACHAPON, WORDIE, MEMORY CARDS, QUICK MATH, dan ADVENT CALENDAR.\n• Menghadirkan 3 mini-game terjadwal WIB (Wordie, Memory Cards, Quick Math), klaim Daily Streak 7 hari, serta sistem mata uang virtual Play Coins (PC).\n• Menambahkan mesin Gachapon 1× & 5× dengan 4 kategori kosmetik (Ava Frame, Note Pallete, Stickon-Name, Virtual Pet) yang tampil langsung di profil dan linimasa.\n• Membuka fitur Play Trade untuk barter item & PC antaranggota serta event Advent Calendar Natal (14–25 Desember 2026 WIB) dengan border rarity dan hitung mundur harian.',
    createdBy: PRIMARY_ADMIN_EMAIL,
    createdAt: '2026-12-14T02:00:00.000Z',
  },
  {
    id: 'seed-log-notomedia-3',
    portal: 'notomedia',
    version: 'v1.5.0',
    category: 'Fitur Baru',
    releaseDate: '2026-12-13',
    title: 'Carousel 1–3 Foto, YOUTUBE LINK, Lagu Eksternal, Mention & Moderasi Berlapis',
    description:
      '• Mendukung unggah Carousel 1–3 foto (otomatis diperiksa keamanannya dan dikompresi) serta penyematan video YouTube Publik melalui YOUTUBE LINK.\n• Menambahkan filter feed khusus YOUTUBE dalam satu baris filter horizontal.\n• Menambahkan lampiran lagu eksternal pada postingan dan fitur mention @username beserta lonceng & notifikasi Web Push interaksi.\n• Menghadirkan sistem moderasi 3 lapis serta tombol Laporkan konten melalui menu titik tiga postingan.',
    createdBy: PRIMARY_ADMIN_EMAIL,
    createdAt: '2026-12-13T04:00:00.000Z',
  },
  {
    id: 'seed-log-notomedia-2',
    portal: 'notomedia',
    version: 'v1.4.0',
    category: 'Tampilan',
    releaseDate: '2026-12-12',
    title: 'Animasi Transisi Mesin Capit & Integrasi to Centre',
    description:
      '• Menghadirkan animasi transisi khusus berkonsep mesin capit saat berpindah dari Notomee menuju Notomedia.\n• Menyediakan panduan lengkap Notomedia, info badge, dan formulir Feedback langsung di to Centre.',
    createdBy: PRIMARY_ADMIN_EMAIL,
    createdAt: '2026-12-12T07:30:00.000Z',
  },
  {
    id: 'seed-log-notomedia-1',
    portal: 'notomedia',
    version: 'v1.3.0',
    category: 'Fitur Baru',
    releaseDate: '2026-12-05',
    title: 'Polling Interaktif, 10 Badge Pencapaian & Grid Profil 2 Kolom',
    description:
      '• Anggota kini dapat membuat polling interaktif di dalam postingan catatan dan melihat hasil suara langsung.\n• Penambahan 10 badge pencapaian unik yang bisa dipajang di profil.\n• Tata letak profil grid 2 kolom agar foto dan catatan tampil rapi.',
    createdBy: PRIMARY_ADMIN_EMAIL,
    createdAt: '2026-12-05T14:00:00.000Z',
  },
];

export const TO_CENTER_SQL_SCRIPT = `-- Jalankan di Supabase Dashboard -> SQL Editor:
-- 1. Tabel Log Pembaruan (public.app_logs)
CREATE TABLE IF NOT EXISTS public.app_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    portal TEXT NOT NULL DEFAULT 'notomee' CHECK (portal IN ('notomee', 'notomedia')),
    version TEXT NOT NULL DEFAULT 'v1.0.0',
    category TEXT NOT NULL DEFAULT 'Fitur Baru' CHECK (category IN ('Fitur Baru', 'Perbaikan', 'Tampilan', 'Keamanan')),
    release_date DATE NOT NULL DEFAULT CURRENT_DATE,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    created_by TEXT DEFAULT 'mike777rafael@gmail.com',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_logs_portal_date ON public.app_logs(portal, release_date DESC);
ALTER TABLE public.app_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active members can read app_logs" ON public.app_logs;
CREATE POLICY "Active members can read app_logs" ON public.app_logs
    FOR SELECT USING (public.is_active_member());

DROP POLICY IF EXISTS "Primary Admin can manage app_logs" ON public.app_logs;
CREATE POLICY "Primary Admin can manage app_logs" ON public.app_logs
    FOR ALL USING (public.is_primary_admin())
    WITH CHECK (public.is_primary_admin());

-- 2. Tabel Masukan Pengguna / Feedback (public.app_feedback)
CREATE TABLE IF NOT EXISTS public.app_feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    sender_email TEXT,
    user_email TEXT,
    sender_name TEXT,
    user_name TEXT,
    portal TEXT NOT NULL DEFAULT 'notomee' CHECK (portal IN ('notomee', 'notomedia')),
    category TEXT NOT NULL DEFAULT 'Saran Fitur' CHECK (category IN ('Laporan Bug', 'Saran Fitur', 'Pertanyaan', 'Lainnya')),
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'unread' CHECK (status IN ('unread', 'read', 'resolved')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.app_feedback ADD COLUMN IF NOT EXISTS sender_email TEXT;
ALTER TABLE public.app_feedback ADD COLUMN IF NOT EXISTS user_email TEXT;
ALTER TABLE public.app_feedback ADD COLUMN IF NOT EXISTS sender_name TEXT;
ALTER TABLE public.app_feedback ADD COLUMN IF NOT EXISTS user_name TEXT;

CREATE INDEX IF NOT EXISTS idx_app_feedback_created_at ON public.app_feedback(created_at DESC);
ALTER TABLE public.app_feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can submit own feedback" ON public.app_feedback;
CREATE POLICY "Users can submit own feedback" ON public.app_feedback
    FOR INSERT WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Users can read own feedback or admin all" ON public.app_feedback;
CREATE POLICY "Users can read own feedback or admin all" ON public.app_feedback
    FOR SELECT USING (
        (auth.uid() = user_id AND public.is_active_member())
        OR public.is_primary_admin()
    );

DROP POLICY IF EXISTS "Primary Admin can update app_feedback" ON public.app_feedback;
CREATE POLICY "Primary Admin can update app_feedback" ON public.app_feedback
    FOR UPDATE USING (public.is_primary_admin())
    WITH CHECK (public.is_primary_admin());

DROP POLICY IF EXISTS "Primary Admin can delete app_feedback" ON public.app_feedback;
CREATE POLICY "Primary Admin can delete app_feedback" ON public.app_feedback
    FOR DELETE USING (public.is_primary_admin());`;

function normalizePortal(val: unknown): AppLogPortal {
  return String(val).toLowerCase() === 'notomedia' ? 'notomedia' : 'notomee';
}

function normalizeLogCategory(val: unknown): AppLogCategory {
  const s = String(val || '').trim();
  if (s === 'Perbaikan' || s === 'Tampilan' || s === 'Keamanan') return s;
  return 'Fitur Baru';
}

function normalizeFeedbackCategory(val: unknown): AppFeedbackCategory {
  const s = String(val || '').trim();
  if (s === 'Laporan Bug' || s === 'Pertanyaan' || s === 'Lainnya') return s;
  return 'Saran Fitur';
}

function normalizeFeedbackStatus(val: unknown): AppFeedbackStatus {
  const s = String(val || '').toLowerCase().trim();
  if (s === 'read' || s === 'resolved') return s;
  return 'unread';
}

function mapAppLogRow(row: any): AppLog {
  return {
    id: String(row.id),
    portal: normalizePortal(row.portal),
    version: String(row.version || 'v1.0.0'),
    category: normalizeLogCategory(row.category),
    releaseDate: String(row.release_date || row.date || new Date().toISOString().slice(0, 10)).slice(0, 10),
    title: String(row.title || ''),
    description: String(row.description || ''),
    createdBy: row.created_by ? String(row.created_by) : undefined,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapAppFeedbackRow(row: any): AppFeedback {
  const resolvedEmail =
    String(row.sender_email || '').trim() ||
    String(row.user_email || '').trim() ||
    '';
  const resolvedName =
    String(row.sender_name || '').trim() ||
    String(row.user_name || '').trim() ||
    undefined;
  return {
    id: String(row.id),
    userId: String(row.user_id || ''),
    senderEmail: resolvedEmail,
    senderName: resolvedName,
    portal: normalizePortal(row.portal),
    category: normalizeFeedbackCategory(row.category),
    subject: String(row.subject || ''),
    message: String(row.message || ''),
    status: normalizeFeedbackStatus(row.status),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function extractMissingSchemaColumn(err: { code?: string; message?: string } | null | undefined): string | null {
  if (!err) return null;
  const msg = String(err.message || '');
  const isPgrst204 = err.code === 'PGRST204' || /schema cache/i.test(msg);
  if (!isPgrst204) return null;
  const match = msg.match(/Could not find the ['"]([^'"]+)['"] column/i);
  return match?.[1] || null;
}

function loadLocalAppLogs(): AppLog[] {
  try {
    const raw = localStorage.getItem(LOCAL_APP_LOGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const mapped = parsed.map(mapAppLogRow);
        const customLogs = mapped.filter((item) => !item.id.startsWith('seed-'));
        if (customLogs.length === 0) {
          return SEED_APP_LOGS;
        }
        const existingKeys = new Set(
          customLogs.map((item) => `${item.portal}:${item.version}`)
        );
        const missingSeeds = SEED_APP_LOGS.filter(
          (seed) => !existingKeys.has(`${seed.portal}:${seed.version}`)
        );
        return [...missingSeeds, ...customLogs].sort((a, b) =>
          b.releaseDate.localeCompare(a.releaseDate)
        );
      }
    }
  } catch {
    // fallback
  }
  return SEED_APP_LOGS;
}

function saveLocalAppLogs(logs: AppLog[]) {
  try {
    localStorage.setItem(LOCAL_APP_LOGS_KEY, JSON.stringify(logs));
  } catch {
    // ignore quota error
  }
}

function loadLocalFeedback(): AppFeedback[] {
  try {
    const raw = localStorage.getItem(LOCAL_APP_FEEDBACK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map(mapAppFeedbackRow);
      }
    }
  } catch {
    // fallback
  }
  return [];
}

function saveLocalFeedback(items: AppFeedback[]) {
  try {
    localStorage.setItem(LOCAL_APP_FEEDBACK_KEY, JSON.stringify(items));
  } catch {
    // ignore quota error
  }
}

export function useToCenter(
  user: AppUser | null,
  isPrimaryAdmin: boolean,
  onToast?: (type: 'success' | 'error', message: string, detail?: string) => void
) {
  const [appLogs, setAppLogs] = useState<AppLog[]>(loadLocalAppLogs);
  const [logsLoading, setLogsLoading] = useState(false);

  const [feedbackItems, setFeedbackItems] = useState<AppFeedback[]>(loadLocalFeedback);
  const [feedbackLoading, setFeedbackLoading] = useState(false);

  const canUseCloud = Boolean(isSupabaseConfigured && supabase && user && user.provider !== 'guest');

  const resolveAuthUid = useCallback(async (): Promise<string | null> => {
    if (!supabase) return user?.id || null;
    try {
      const { data } = await supabase.auth.getSession();
      if (data?.session?.user?.id) return data.session.user.id;
      const { data: userData } = await supabase.auth.getUser();
      if (userData?.user?.id) return userData.user.id;
    } catch {
      // fallback
    }
    return user?.id || null;
  }, [user?.id]);

  // Fetch public.app_logs
  const fetchAppLogs = useCallback(async () => {
    if (!canUseCloud || !supabase) {
      setAppLogs(loadLocalAppLogs());
      return;
    }

    try {
      setLogsLoading(true);
      const { data, error } = await supabase
        .from('app_logs')
        .select('*')
        .order('release_date', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) {
        console.warn('Supabase app_logs query note:', error.message);
        setAppLogs(loadLocalAppLogs());
      } else if (Array.isArray(data) && data.length > 0) {
        const mapped = data.map(mapAppLogRow);
        setAppLogs(mapped);
        saveLocalAppLogs(mapped);
      } else {
        setAppLogs(loadLocalAppLogs());
      }
    } catch (err) {
      console.error('Failed fetching app_logs:', err);
      setAppLogs(loadLocalAppLogs());
    } finally {
      setLogsLoading(false);
    }
  }, [canUseCloud]);

  // Fetch public.app_feedback
  const fetchFeedback = useCallback(async () => {
    const sortNewestFirst = (items: AppFeedback[]) =>
      [...items].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

    if (!canUseCloud || !supabase) {
      const cached = sortNewestFirst(loadLocalFeedback());
      if (isPrimaryAdmin) {
        setFeedbackItems(cached);
      } else if (user?.id) {
        setFeedbackItems(cached.filter((f) => f.userId === user.id));
      } else {
        setFeedbackItems([]);
      }
      return;
    }

    try {
      setFeedbackLoading(true);
      let query = supabase
        .from('app_feedback')
        .select('*')
        .order('created_at', { ascending: false });

      if (!isPrimaryAdmin && user?.id) {
        query = query.eq('user_id', user.id);
      }

      const { data, error } = await query;

      if (error) {
        console.warn('Supabase app_feedback query note:', error.message);
      } else if (Array.isArray(data)) {
        const mapped = sortNewestFirst(data.map(mapAppFeedbackRow));
        setFeedbackItems(mapped);
        saveLocalFeedback(mapped);
      }
    } catch (err) {
      console.error('Failed fetching app_feedback:', err);
    } finally {
      setFeedbackLoading(false);
    }
  }, [canUseCloud, isPrimaryAdmin, user?.id]);

  useEffect(() => {
    if (user) {
      void fetchAppLogs();
      void fetchFeedback();
    }
  }, [user, fetchAppLogs, fetchFeedback]);

  // Admin: Add Log to public.app_logs
  const addAppLog = useCallback(
    async (
      entry: Omit<AppLog, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>
    ): Promise<{ success: boolean; error?: string }> => {
      if (!isPrimaryAdmin) {
        return { success: false, error: 'Hanya Primary Admin yang dapat menambah log.' };
      }

      const tempId = `log-${Date.now()}`;
      const nowIso = new Date().toISOString();
      const optimistic: AppLog = {
        ...entry,
        id: tempId,
        createdBy: user?.email || PRIMARY_ADMIN_EMAIL,
        createdAt: nowIso,
      };

      if (canUseCloud && supabase) {
        try {
          const { data, error } = await supabase
            .from('app_logs')
            .insert([
              {
                portal: entry.portal,
                version: entry.version.trim() || 'v1.0.0',
                category: entry.category,
                release_date: entry.releaseDate,
                title: entry.title.trim(),
                description: entry.description.trim(),
                created_by: user?.email || PRIMARY_ADMIN_EMAIL,
              },
            ])
            .select('*')
            .single();

          if (error) {
            onToast?.(
              'error',
              'Gagal menyimpan log ke database Supabase.',
              `[${error.code || 'ERR'}] ${error.message}`
            );
            return { success: false, error: error.message };
          }

          const saved = mapAppLogRow(data);
          setAppLogs((prev) => {
            const next = [saved, ...prev.filter((item) => !item.id.startsWith('seed-'))];
            saveLocalAppLogs(next);
            return next;
          });
          onToast?.('success', 'Log pembaruan berhasil disimpan ke Cloud.');
          return { success: true };
        } catch (err: any) {
          const msg = err?.message || 'Terjadi kesalahan saat menyimpan log.';
          onToast?.('error', 'Gagal menyimpan log ke Cloud.', msg);
          return { success: false, error: msg };
        }
      }

      setAppLogs((prev) => {
        const next = [optimistic, ...prev];
        saveLocalAppLogs(next);
        return next;
      });
      onToast?.('success', 'Log pembaruan berhasil disimpan.');
      return { success: true };
    },
    [canUseCloud, isPrimaryAdmin, onToast, user?.email]
  );

  // Admin: Update Log in public.app_logs
  const updateAppLog = useCallback(
    async (
      id: string,
      updates: Partial<Omit<AppLog, 'id' | 'createdAt' | 'createdBy'>>
    ): Promise<{ success: boolean; error?: string }> => {
      if (!isPrimaryAdmin) {
        return { success: false, error: 'Hanya Primary Admin yang dapat mengubah log.' };
      }

      const nowIso = new Date().toISOString();

      if (canUseCloud && supabase && !id.startsWith('seed-')) {
        try {
          const payload: Record<string, any> = { updated_at: nowIso };
          if (updates.portal) payload.portal = updates.portal;
          if (updates.version !== undefined) payload.version = updates.version.trim() || 'v1.0.0';
          if (updates.category) payload.category = updates.category;
          if (updates.releaseDate) payload.release_date = updates.releaseDate;
          if (updates.title !== undefined) payload.title = updates.title.trim();
          if (updates.description !== undefined) payload.description = updates.description.trim();

          const { data, error } = await supabase
            .from('app_logs')
            .update(payload)
            .eq('id', id)
            .select('*')
            .single();

          if (error) {
            onToast?.(
              'error',
              'Gagal memperbarui log di database Supabase.',
              `[${error.code || 'ERR'}] ${error.message}`
            );
            return { success: false, error: error.message };
          }

          const updated = mapAppLogRow(data);
          setAppLogs((prev) => {
            const next = prev.map((item) => (item.id === id ? updated : item));
            saveLocalAppLogs(next);
            return next;
          });
          onToast?.('success', 'Perubahan log pembaruan berhasil disimpan.');
          return { success: true };
        } catch (err: any) {
          const msg = err?.message || 'Gagal memperbarui log.';
          onToast?.('error', 'Gagal memperbarui log.', msg);
          return { success: false, error: msg };
        }
      }

      setAppLogs((prev) => {
        const next = prev.map((item) =>
          item.id === id ? { ...item, ...updates, updatedAt: nowIso } : item
        );
        saveLocalAppLogs(next);
        return next;
      });
      onToast?.('success', 'Perubahan log berhasil disimpan.');
      return { success: true };
    },
    [canUseCloud, isPrimaryAdmin, onToast]
  );

  // Admin: Delete Log in public.app_logs
  const deleteAppLog = useCallback(
    async (id: string): Promise<{ success: boolean; error?: string }> => {
      if (!isPrimaryAdmin) {
        return { success: false, error: 'Hanya Primary Admin yang dapat menghapus log.' };
      }

      if (canUseCloud && supabase && !id.startsWith('seed-')) {
        try {
          const { data, error } = await supabase
            .from('app_logs')
            .delete()
            .eq('id', id)
            .select('id');
          if (error) {
            onToast?.(
              'error',
              'Gagal menghapus log dari Supabase.',
              `[${error.code || 'ERR'}] ${error.message}`
            );
            return { success: false, error: error.message };
          }
          if (!data || data.length === 0) {
            onToast?.(
              'error',
              'Penghapusan ditolak database.',
              'Pastikan kebijakan RLS DELETE pada tabel app_logs sudah dijalankan di Supabase.'
            );
            return { success: false, error: 'Tidak ada baris yang terhapus di database.' };
          }
        } catch (err: any) {
          const msg = err?.message || 'Gagal menghapus log.';
          onToast?.('error', 'Gagal menghapus log.', msg);
          return { success: false, error: msg };
        }
      }

      setAppLogs((prev) => {
        const next = prev.filter((item) => item.id !== id);
        saveLocalAppLogs(next);
        return next;
      });
      onToast?.('success', 'Log pembaruan berhasil dihapus.');
      return { success: true };
    },
    [canUseCloud, isPrimaryAdmin, onToast]
  );

  // Member: Submit Feedback to public.app_feedback (routed to Notomee Admin Inbox)
  const submitFeedback = useCallback(
    async (entry: {
      portal: AppLogPortal;
      category: AppFeedbackCategory;
      subject: string;
      message: string;
    }): Promise<{ success: boolean; error?: string }> => {
      const uid = await resolveAuthUid();
      const senderEmail = user?.email || '';
      const senderName = user?.fullName || user?.email?.split('@')[0] || 'Anggota Notomee';

      if (canUseCloud && supabase && uid) {
        try {
          const payload: Record<string, any> = {
            user_id: uid,
            sender_email: senderEmail,
            user_email: senderEmail,
            sender_name: senderName,
            user_name: senderName,
            portal: entry.portal,
            category: entry.category,
            subject: entry.subject.trim(),
            message: entry.message.trim(),
            status: 'unread',
          };

          let savedRow: any = null;
          let lastError: any = null;

          for (let attempt = 0; attempt < 8; attempt += 1) {
            const { data, error } = await supabase
              .from('app_feedback')
              .insert([payload])
              .select('*')
              .single();

            if (!error) {
              savedRow = data;
              lastError = null;
              break;
            }

            lastError = error;
            const missingCol = extractMissingSchemaColumn(error);
            if (missingCol && Object.prototype.hasOwnProperty.call(payload, missingCol)) {
              delete payload[missingCol];
              continue;
            }
            break;
          }

          if (lastError) {
            onToast?.(
              'error',
              'Gagal mengirim masukan ke Inbox Admin.',
              `[${lastError.code || 'ERR'}] ${lastError.message}`
            );
            return { success: false, error: lastError.message };
          }

          const saved = mapAppFeedbackRow(savedRow);
          setFeedbackItems((prev) => {
            const next = [saved, ...prev];
            saveLocalFeedback(next);
            return next;
          });
          onToast?.('success', 'Masukan kamu berhasil terkirim ke Inbox Admin Notomee.');
          return { success: true };
        } catch (err: any) {
          const msg = err?.message || 'Terjadi kesalahan saat mengirim masukan.';
          onToast?.('error', 'Gagal mengirim masukan.', msg);
          return { success: false, error: msg };
        }
      }

      const localItem: AppFeedback = {
        id: `fb-${Date.now()}`,
        userId: uid || 'local-user',
        senderEmail: senderEmail || 'lokal@notomee.app',
        senderName,
        portal: entry.portal,
        category: entry.category,
        subject: entry.subject.trim(),
        message: entry.message.trim(),
        status: 'unread',
        createdAt: new Date().toISOString(),
      };
      setFeedbackItems((prev) => {
        const next = [localItem, ...prev];
        saveLocalFeedback(next);
        return next;
      });
      onToast?.('success', 'Masukan kamu tersimpan dan siap ditinjau Admin.');
      return { success: true };
    },
    [canUseCloud, onToast, resolveAuthUid, user?.email, user?.fullName]
  );

  // Admin: Update Feedback Status
  const updateFeedbackStatus = useCallback(
    async (
      id: string,
      status: AppFeedbackStatus
    ): Promise<{ success: boolean; error?: string }> => {
      if (!isPrimaryAdmin) {
        return { success: false, error: 'Hanya Primary Admin yang dapat memperbarui status masukan.' };
      }

      const nowIso = new Date().toISOString();

      if (canUseCloud && supabase) {
        try {
          const updatePayload: Record<string, any> = { status, updated_at: nowIso };
          let { error } = await supabase
            .from('app_feedback')
            .update(updatePayload)
            .eq('id', id);

          if (error) {
            const missingCol = extractMissingSchemaColumn(error);
            if (missingCol === 'updated_at') {
              const retryRes = await supabase
                .from('app_feedback')
                .update({ status })
                .eq('id', id);
              error = retryRes.error;
            }
          }

          if (error) {
            onToast?.(
              'error',
              'Gagal memperbarui status masukan.',
              `[${error.code || 'ERR'}] ${error.message}`
            );
            return { success: false, error: error.message };
          }
        } catch (err: any) {
          const msg = err?.message || 'Gagal memperbarui status masukan.';
          onToast?.('error', 'Gagal memperbarui status masukan.', msg);
          return { success: false, error: msg };
        }
      }

      setFeedbackItems((prev) => {
        const next = prev.map((item) =>
          item.id === id ? { ...item, status, updatedAt: nowIso } : item
        );
        saveLocalFeedback(next);
        return next;
      });
      onToast?.(
        'success',
        status === 'resolved'
          ? 'Masukan ditandai sebagai Selesai.'
          : status === 'read'
          ? 'Masukan ditandai Sudah Dibaca.'
          : 'Masukan dikembalikan ke status Belum Dibaca.'
      );
      return { success: true };
    },
    [canUseCloud, isPrimaryAdmin, onToast]
  );

  // Admin: Delete Feedback
  const deleteFeedback = useCallback(
    async (id: string): Promise<{ success: boolean; error?: string }> => {
      if (!isPrimaryAdmin) {
        return { success: false, error: 'Hanya Primary Admin yang dapat menghapus masukan.' };
      }

      if (canUseCloud && supabase) {
        try {
          const { data, error } = await supabase
            .from('app_feedback')
            .delete()
            .eq('id', id)
            .select('id');
          if (error) {
            onToast?.(
              'error',
              'Gagal menghapus masukan.',
              `[${error.code || 'ERR'}] ${error.message}`
            );
            return { success: false, error: error.message };
          }
          if (!data || data.length === 0) {
            onToast?.(
              'error',
              'Penghapusan ditolak database.',
              'Pastikan kebijakan RLS DELETE pada tabel app_feedback sudah dijalankan di Supabase.'
            );
            return { success: false, error: 'Tidak ada baris yang terhapus di database.' };
          }
        } catch (err: any) {
          const msg = err?.message || 'Gagal menghapus masukan.';
          onToast?.('error', 'Gagal menghapus masukan.', msg);
          return { success: false, error: msg };
        }
      }

      setFeedbackItems((prev) => {
        const next = prev.filter((item) => item.id !== id);
        saveLocalFeedback(next);
        return next;
      });
      onToast?.('success', 'Masukan pengguna berhasil dihapus.');
      return { success: true };
    },
    [canUseCloud, isPrimaryAdmin, onToast]
  );

  return {
    appLogs,
    logsLoading,
    fetchAppLogs,
    addAppLog,
    updateAppLog,
    deleteAppLog,
    feedbackItems,
    feedbackLoading,
    fetchFeedback,
    submitFeedback,
    updateFeedbackStatus,
    deleteFeedback,
  };
}
