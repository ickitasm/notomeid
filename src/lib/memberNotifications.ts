/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { supabase } from './supabase';
import { UpdateLogCategory } from '../types';

export const NOTOME_APP_URL = 'https://notomee.vercel.app';
export const ADMIN_EMAIL = 'mike777rafael@gmail.com';
export const ADMIN_NAME = 'Mike Rafael';

export interface MemberNotificationResult {
  success: boolean;
  automated: boolean;
  message: string;
  gmailComposeUrl: string;
  mailtoUrl: string;
  subject: string;
  body: string;
}

export interface UpdateLogBroadcastInput {
  title: string;
  version?: string;
  date?: string;
  category?: UpdateLogCategory;
  description: string;
}

export interface UpdateLogBroadcastResult {
  success: boolean;
  automated: boolean;
  sentCount: number;
  message: string;
}

/**
 * Generates official invitation email subject & body in clean Indonesian
 */
export function getInviteEmailContent(recipientEmail: string, recipientName?: string) {
  const greeting = recipientName ? `Halo ${recipientName},` : 'Halo,';
  const subject = `[Notomee] Akun Google Anda Telah Didaftarkan (Akses Diberikan)`;
  const body = `${greeting}

Akun Google Anda (${recipientEmail}) telah berhasil didaftarkan dan disetujui untuk mengakses Notomee Sanctuary secara pribadi.

Anda dapat langsung masuk melalui tautan resmi Notomee:
${NOTOME_APP_URL}

Langkah masuk:
1. Buka tautan di atas: ${NOTOME_APP_URL}
2. Klik tombol "Lanjutkan dengan Google"
3. Pilih akun Google Anda (${recipientEmail})

Catatan Keamanan & Privasi:
Seluruh data catatan, kalender, film, nutrisi, hewan peliharaan, mimpi, dan musik Anda terisolasi secara privat di akun Anda sendiri.

Salam hangat,
${ADMIN_NAME}
Primary Admin — Notomee Sanctuary
${ADMIN_EMAIL}`;

  return { subject, body };
}

/**
 * Generates official removal / revocation email subject & body in clean Indonesian
 */
export function getRemovalEmailContent(recipientEmail: string, recipientName?: string) {
  const greeting = recipientName ? `Halo ${recipientName},` : 'Halo,';
  const subject = `[Notomee] Pemberitahuan: Akses Akun Anda Telah Dicabut`;
  const body = `${greeting}

Kami menginformasikan bahwa izin akses untuk akun Google Anda (${recipientEmail}) pada Notomee Sanctuary (${NOTOME_APP_URL}) telah dicabut / dihapus oleh Primary Admin.

Jika Anda merasa ini adalah kekeliruan atau ingin mengajukan permohonan akses kembali, silakan hubungi admin langsung melalui balasan email ini atau ke ${ADMIN_EMAIL}.

Terima kasih atas pengertian Anda.

Salam hangat,
${ADMIN_NAME}
Primary Admin — Notomee Sanctuary
${ADMIN_EMAIL}`;

  return { subject, body };
}

/**
 * Generates RFC-compliant mailto URI for direct native email apps (Gmail on Android & iOS)
 */
export function buildMailtoUrl(to: string, subject: string, body: string): string {
  const encodedSubject = encodeURIComponent(subject);
  const encodedBody = encodeURIComponent(body);
  return `mailto:${encodeURIComponent(to)}?subject=${encodedSubject}&body=${encodedBody}`;
}

/**
 * Generates direct Gmail compose URI
 */
export function buildGmailComposeUrl(to: string, subject: string, body: string): string {
  return buildMailtoUrl(to, subject, body);
}

/**
 * Directly launches the native Gmail app on user click with clean Indonesian subject & body
 */
export function openNativeGmailApp(to: string, subject: string, body: string) {
  const mailtoUri = buildMailtoUrl(to, subject, body);

  if (typeof navigator !== 'undefined') {
    const ua = navigator.userAgent || '';
    const isIOS = /iPad|iPhone|iPod/.test(ua);

    if (isIOS) {
      const gmailScheme = `googlegmail:///co?to=${encodeURIComponent(to)}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      const fallbackTimer = setTimeout(() => {
        window.location.href = mailtoUri;
      }, 400);

      try {
        window.location.href = gmailScheme;
        return;
      } catch {
        clearTimeout(fallbackTimer);
        window.location.href = mailtoUri;
        return;
      }
    }
  }

  window.location.href = mailtoUri;
}

async function getSupabaseBearerToken(): Promise<string | null> {
  if (!supabase) return null;
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return session?.access_token || null;
  } catch {
    return null;
  }
}

/**
 * Dispatches automated member_added notification via secured /api/send-member-email
 */
export async function notifyMemberInvited(
  email: string,
  name?: string
): Promise<MemberNotificationResult> {
  const { subject, body } = getInviteEmailContent(email, name);
  const mailtoUrl = buildMailtoUrl(email, subject, body);
  const gmailComposeUrl = buildGmailComposeUrl(email, subject, body);

  const token = await getSupabaseBearerToken();
  if (!token) {
    return {
      success: false,
      automated: false,
      message: `Email Resend belum dapat dikirim (sesi Cloud belum aktif). Anda dapat mengirim undangan secara manual lewat Gmail.`,
      gmailComposeUrl,
      mailtoUrl,
      subject,
      body,
    };
  }

  try {
    const res = await fetch('/api/send-member-email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ to: email, type: 'member_added', name }),
    });

    const data = await res.json().catch(() => null);
    if (res.ok && data?.automated && data?.success) {
      return {
        success: true,
        automated: true,
        message: data.message || `Email pemberitahuan akses berhasil dikirim ke ${email}.`,
        gmailComposeUrl,
        mailtoUrl,
        subject,
        body,
      };
    }

    return {
      success: false,
      automated: false,
      message:
        data?.message ||
        data?.error ||
        `Gagal mengirim email otomatis ke ${email} melalui Resend.`,
      gmailComposeUrl,
      mailtoUrl,
      subject,
      body,
    };
  } catch {
    return {
      success: false,
      automated: false,
      message: `Gagal terhubung ke layanan email Resend untuk ${email}.`,
      gmailComposeUrl,
      mailtoUrl,
      subject,
      body,
    };
  }
}

/**
 * Dispatches automated member_removed notification via secured /api/send-member-email
 */
export async function notifyMemberRemoved(
  email: string,
  name?: string
): Promise<MemberNotificationResult> {
  const { subject, body } = getRemovalEmailContent(email, name);
  const mailtoUrl = buildMailtoUrl(email, subject, body);
  const gmailComposeUrl = buildGmailComposeUrl(email, subject, body);

  const token = await getSupabaseBearerToken();
  if (!token) {
    return {
      success: false,
      automated: false,
      message: `Email pencabutan Resend belum dapat dikirim (sesi Cloud belum aktif). Gunakan tombol Gmail opsional bila diperlukan.`,
      gmailComposeUrl,
      mailtoUrl,
      subject,
      body,
    };
  }

  try {
    const res = await fetch('/api/send-member-email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ to: email, type: 'member_removed', name }),
    });

    const data = await res.json().catch(() => null);
    if (res.ok && data?.automated && data?.success) {
      return {
        success: true,
        automated: true,
        message:
          data.message || `Email pemberitahuan pencabutan akses berhasil dikirim ke ${email}.`,
        gmailComposeUrl,
        mailtoUrl,
        subject,
        body,
      };
    }

    return {
      success: false,
      automated: false,
      message:
        data?.message ||
        data?.error ||
        `Gagal mengirim email pencabutan akses ke ${email} melalui Resend.`,
      gmailComposeUrl,
      mailtoUrl,
      subject,
      body,
    };
  } catch {
    return {
      success: false,
      automated: false,
      message: `Gagal terhubung ke layanan email Resend untuk ${email}.`,
      gmailComposeUrl,
      mailtoUrl,
      subject,
      body,
    };
  }
}

/**
 * Fetches active member emails from invited_users and dispatches update_log_broadcast in chunks of 100 via Resend
 */
export async function broadcastUpdateLogEmail(
  log: UpdateLogBroadcastInput
): Promise<UpdateLogBroadcastResult> {
  if (!supabase) {
    return {
      success: false,
      automated: false,
      sentCount: 0,
      message: 'Sinkronisasi Supabase tidak tersedia untuk mengambil daftar anggota aktif.',
    };
  }

  const token = await getSupabaseBearerToken();
  if (!token) {
    return {
      success: false,
      automated: false,
      sentCount: 0,
      message: 'Sesi otorisasi Primary Admin tidak ditemukan untuk mengirim siaran email.',
    };
  }

  let activeRecipients: string[] = [];
  try {
    const { data, error } = await supabase
      .from('invited_users')
      .select('email')
      .eq('status', 'active');

    if (error) {
      return {
        success: false,
        automated: false,
        sentCount: 0,
        message: `Gagal mengambil daftar anggota aktif: ${error.message}`,
      };
    }

    activeRecipients = Array.from(
      new Set(
        (data || [])
          .map((row: { email?: string }) => String(row?.email || '').toLowerCase().trim())
          .filter((email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      )
    );
  } catch {
    return {
      success: false,
      automated: false,
      sentCount: 0,
      message: 'Terjadi kendala saat mengambil daftar penerima dari invited_users.',
    };
  }

  if (activeRecipients.length === 0) {
    return {
      success: false,
      automated: false,
      sentCount: 0,
      message: 'Tidak ada anggota berstatus aktif yang ditemukan di whitelist.',
    };
  }

  try {
    const res = await fetch('/api/send-member-email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        type: 'update_log_broadcast',
        recipients: activeRecipients,
        log,
      }),
    });

    const data = await res.json().catch(() => null);
    if (res.ok && data?.success) {
      return {
        success: true,
        automated: true,
        sentCount: Number(data.sentCount || activeRecipients.length),
        message:
          data.message ||
          `Siaran email pembaruan berhasil dikirim ke ${activeRecipients.length} anggota aktif.`,
      };
    }

    return {
      success: false,
      automated: false,
      sentCount: Number(data?.sentCount || 0),
      message:
        data?.message ||
        data?.error ||
        'Gagal mengirim siaran email pembaruan via Resend.',
    };
  } catch {
    return {
      success: false,
      automated: false,
      sentCount: 0,
      message: 'Gagal terhubung ke endpoint siaran email Resend.',
    };
  }
}
