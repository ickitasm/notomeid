/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import 'dotenv/config';
import { Resend } from 'resend';

const PRIMARY_ADMIN_EMAIL = 'mike777rafael@gmail.com';
const NOTOME_APP_URL = 'https://notomee.vercel.app';
const BATCH_CHUNK_SIZE = 100;

const EMAIL_CATEGORY_LABELS: Record<string, string> = {
  fitur_baru: 'Fitur Baru',
  peningkatan: 'Peningkatan',
  perbaikan: 'Perbaikan Bug',
  rencana: 'Rencana Roadmap',
};

function sanitizeEnv(value?: string): string {
  return (value || '').trim().replace(/^['"]+|['"]+$/g, '');
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function resolveAllowedOrigin(req: any): string | null {
  const originHeader = typeof req?.headers?.origin === 'string' ? req.headers.origin.trim() : '';
  if (!originHeader) return null;

  const hostHeader = typeof req?.headers?.host === 'string' ? req.headers.host.trim() : '';
  const configuredAppUrl = sanitizeEnv(process.env.APP_URL);

  try {
    const parsedOrigin = new URL(originHeader);
    if (originHeader === NOTOME_APP_URL) return originHeader;
    if (configuredAppUrl && originHeader === configuredAppUrl.replace(/\/+$/, '')) {
      return originHeader;
    }
    if (hostHeader && parsedOrigin.host === hostHeader) {
      return originHeader;
    }
    if (
      parsedOrigin.hostname === 'localhost' ||
      parsedOrigin.hostname === '127.0.0.1'
    ) {
      return originHeader;
    }
  } catch {
    return null;
  }

  return null;
}

function formatIndonesianDate(dateStr?: string): string {
  if (!dateStr) {
    return new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) {
    return dateStr;
  }
  return parsed.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function buildEmailLayout(params: {
  eyebrow: string;
  heading: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
}): string {
  const eyebrow = escapeHtml(params.eyebrow);
  const heading = escapeHtml(params.heading);
  const ctaHtml =
    params.ctaLabel && params.ctaUrl
      ? `<div style="margin: 26px 0 18px;">
           <a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;background:#C85A32;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:12px 22px;border-radius:4px;">
             ${escapeHtml(params.ctaLabel)}
           </a>
         </div>`
      : '';

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${heading}</title>
</head>
<body style="margin:0;padding:0;background-color:#FAF7F2;color:#2D2823;font-family:'DM Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#FAF7F2;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#FFFDF9;border:1px solid #D9CEBF;border-radius:4px;overflow:hidden;">
          <tr>
            <td style="padding:20px 28px;border-bottom:1px solid #EAE2D8;background-color:#F6F0E7;">
              <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#C85A32;">
                ${eyebrow}
              </div>
              <h1 style="margin:6px 0 0;font-size:20px;line-height:1.35;font-weight:700;color:#2B241E;">
                ${heading}
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px;font-size:14px;line-height:1.65;color:#4E4339;">
              ${params.bodyHtml}
              ${ctaHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;border-top:1px solid #EAE2D8;background-color:#FAF7F2;font-size:12px;line-height:1.5;color:#7B6F63;">
              <strong style="color:#2B241E;">Notomee Sanctuary</strong> · Dikirim oleh Mike Rafael (Primary Admin)<br />
              Pertanyaan atau bantuan: <a href="mailto:${PRIMARY_ADMIN_EMAIL}" style="color:#C85A32;text-decoration:underline;">${PRIMARY_ADMIN_EMAIL}</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildMemberAddedContent(to: string, name?: string) {
  const safeGreeting = name ? `Halo ${escapeHtml(name)},` : 'Halo,';
  const safeEmail = escapeHtml(to);
  const subject = '[Notomee] Akun Google Anda Telah Didaftarkan (Akses Diberikan)';

  const text = `${name ? `Halo ${name},` : 'Halo,'}

Akun Google Anda (${to}) telah berhasil didaftarkan dan disetujui untuk mengakses Notomee Sanctuary secara pribadi.

Anda dapat langsung masuk melalui tautan resmi Notomee:
${NOTOME_APP_URL}

Langkah masuk:
1. Buka tautan: ${NOTOME_APP_URL}
2. Klik tombol "Lanjutkan dengan Google"
3. Pilih akun Google Anda (${to})

Catatan Keamanan & Privasi:
Seluruh data catatan, kalender, film, nutrisi, hewan peliharaan, mimpi, dan musik Anda tersimpan secara privat di akun Anda sendiri.

Salam hangat,
Mike Rafael
Primary Admin — Notomee Sanctuary
${PRIMARY_ADMIN_EMAIL}`;

  const bodyHtml = `
    <p style="margin:0 0 14px;">${safeGreeting}</p>
    <p style="margin:0 0 14px;">
      Akun Google Anda (<strong style="color:#2B241E;">${safeEmail}</strong>) telah didaftarkan ke whitelist resmi
      <strong style="color:#2B241E;">Notomee Sanctuary</strong> dan kini siap digunakan.
    </p>
    <div style="margin:18px 0;padding:14px 16px;background-color:#FAF7F2;border:1px solid #E5DDD2;border-left:3px solid #C85A32;border-radius:2px;">
      <div style="font-weight:700;color:#2B241E;margin-bottom:6px;">Langkah Masuk ke Aplikasi:</div>
      <ol style="margin:0;padding-left:18px;color:#4E4339;">
        <li style="margin-bottom:4px;">Buka tautan resmi Notomee melalui tombol di bawah ini.</li>
        <li style="margin-bottom:4px;">Pilih <strong>Lanjutkan dengan Google</strong>.</li>
        <li>Masuk menggunakan akun <strong>${safeEmail}</strong>.</li>
      </ol>
    </div>
    <p style="margin:0;font-size:13px;color:#7B6F63;">
      Seluruh catatan, jadwal, pelacakan hiburan, nutrisi, hewan peliharaan, mimpi, dan arsip musik Anda bersifat privat untuk akun Anda sendiri.
    </p>`;

  const html = buildEmailLayout({
    eyebrow: 'Undangan Resmi Anggota',
    heading: 'Selamat Datang di Notomee Sanctuary',
    bodyHtml,
    ctaLabel: 'Masuk ke Notomee',
    ctaUrl: NOTOME_APP_URL,
  });

  return { subject, text, html };
}

function buildMemberRemovedContent(to: string, name?: string) {
  const safeGreeting = name ? `Halo ${escapeHtml(name)},` : 'Halo,';
  const safeEmail = escapeHtml(to);
  const subject = '[Notomee] Pemberitahuan: Akses Akun Anda Telah Dicabut';

  const text = `${name ? `Halo ${name},` : 'Halo,'}

Kami menginformasikan bahwa izin akses untuk akun Google Anda (${to}) pada Notomee Sanctuary (${NOTOME_APP_URL}) telah dicabut / dihapus oleh Primary Admin.

Jika Anda merasa ini adalah kekeliruan atau ingin mengajukan permohonan akses kembali, silakan hubungi admin di ${PRIMARY_ADMIN_EMAIL}.

Terima kasih atas pengertian Anda.

Salam hangat,
Mike Rafael
Primary Admin — Notomee Sanctuary
${PRIMARY_ADMIN_EMAIL}`;

  const bodyHtml = `
    <p style="margin:0 0 14px;">${safeGreeting}</p>
    <p style="margin:0 0 14px;">
      Kami informasikan bahwa hak akses untuk akun Google Anda (<strong style="color:#2B241E;">${safeEmail}</strong>)
      pada <strong>Notomee Sanctuary</strong> telah dicabut dan dihapus dari daftar whitelist oleh Primary Admin.
    </p>
    <div style="margin:18px 0;padding:14px 16px;background-color:#FFF5F5;border:1px solid #F3C6C6;border-left:3px solid #C53030;border-radius:2px;color:#6B2121;">
      Akun tersebut tidak lagi dapat masuk ke aplikasi kecuali didaftarkan kembali oleh admin.
    </div>
    <p style="margin:0;">
      Apabila Anda merasa pencabutan ini merupakan kekeliruan atau membutuhkan akses kembali, silakan balas email ini atau hubungi
      <a href="mailto:${PRIMARY_ADMIN_EMAIL}" style="color:#C85A32;font-weight:600;">${PRIMARY_ADMIN_EMAIL}</a>.
    </p>`;

  const html = buildEmailLayout({
    eyebrow: 'Pemberitahuan Akses Akun',
    heading: 'Akses Notomee Anda Telah Dicabut',
    bodyHtml,
  });

  return { subject, text, html };
}

function buildUpdateLogBroadcastContent(log: {
  title: string;
  version?: string;
  date?: string;
  category?: string;
  description: string;
}) {
  const versionText = (log.version || '').trim();
  const categoryLabel = EMAIL_CATEGORY_LABELS[log.category || ''] || 'Pembaruan';
  const formattedDate = formatIndonesianDate(log.date);
  const subject = `[Notomee] ${versionText ? `${versionText} — ` : ''}${log.title}`;

  const text = `Pembaruan Terbaru Notomee Sanctuary

Judul: ${log.title}
Versi: ${versionText || '-'}
Kategori: ${categoryLabel}
Tanggal: ${formattedDate}

Rincian Pembaruan:
${log.description}

Buka Notomee Sanctuary: ${NOTOME_APP_URL}

Salam hangat,
Mike Rafael
Primary Admin — Notomee Sanctuary`;

  const formattedDescHtml = escapeHtml(log.description).replace(/\r?\n/g, '<br />');

  const bodyHtml = `
    <p style="margin:0 0 14px;">Halo Anggota Notomee,</p>
    <p style="margin:0 0 16px;">
      Terdapat pembaruan baru yang telah dirilis di <strong>Notomee Sanctuary</strong>. Berikut ringkasan lengkapnya:
    </p>
    <div style="margin:16px 0;padding:16px 18px;background-color:#FAF7F2;border:1px solid #E5DDD2;border-radius:4px;">
      <div style="margin-bottom:10px;">
        ${
          versionText
            ? `<span style="display:inline-block;background:#C85A32;color:#FFFFFF;font-family:monospace;font-size:11px;font-weight:700;padding:3px 8px;border-radius:2px;margin-right:6px;">${escapeHtml(versionText)}</span>`
            : ''
        }
        <span style="display:inline-block;background:#EFE8DD;color:#594E44;font-size:11px;font-weight:700;padding:3px 8px;border-radius:2px;">${escapeHtml(categoryLabel)}</span>
        <span style="display:inline-block;color:#8F8275;font-size:12px;margin-left:8px;">${escapeHtml(formattedDate)}</span>
      </div>
      <div style="font-size:17px;font-weight:700;color:#2B241E;margin-bottom:10px;">
        ${escapeHtml(log.title)}
      </div>
      <div style="font-size:14px;line-height:1.65;color:#4E4339;border-left:3px solid #C85A32;padding-left:12px;">
        ${formattedDescHtml}
      </div>
    </div>`;

  const html = buildEmailLayout({
    eyebrow: 'Log Pembaruan & Roadmap',
    heading: log.title,
    bodyHtml,
    ctaLabel: 'Buka Notomee Sekarang',
    ctaUrl: NOTOME_APP_URL,
  });

  return { subject, text, html };
}

async function verifyPrimaryAdminBearerToken(
  req: any
): Promise<{ ok: true; email: string; token: string } | { ok: false; status: number; error: string }> {
  const authHeader =
    typeof req?.headers?.authorization === 'string'
      ? req.headers.authorization
      : typeof req?.headers?.Authorization === 'string'
      ? req.headers.Authorization
      : '';

  if (!authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Header Authorization Bearer tidak ditemukan.' };
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return { ok: false, status: 401, error: 'Token sesi Supabase kosong.' };
  }

  const supabaseUrl = sanitizeEnv(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL).replace(
    /\/+$/,
    ''
  );
  const supabaseAnonKey = sanitizeEnv(
    process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
  );

  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      ok: false,
      status: 500,
      error: 'Konfigurasi Supabase server belum lengkap untuk verifikasi token.',
    };
  }

  try {
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: supabaseAnonKey,
      },
    });

    if (!userRes.ok) {
      return { ok: false, status: 401, error: 'Sesi Supabase tidak valid atau telah kedaluwarsa.' };
    }

    const userData: any = await userRes.json();
    const userEmail = String(userData?.email || '').toLowerCase().trim();
    if (!userEmail) {
      return { ok: false, status: 401, error: 'Email pengguna tidak ditemukan pada token sesi.' };
    }

    if (userEmail === PRIMARY_ADMIN_EMAIL) {
      return { ok: true, email: userEmail, token };
    }

    const roleRes = await fetch(
      `${supabaseUrl}/rest/v1/invited_users?email=ilike.${encodeURIComponent(
        userEmail
      )}&status=eq.active&select=role,status`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: supabaseAnonKey,
        },
      }
    );

    if (roleRes.ok) {
      const rows: any = await roleRes.json();
      const hasAdminRole =
        Array.isArray(rows) &&
        rows.some((row) => row?.role === 'primary_admin' && row?.status === 'active');

      if (hasAdminRole) {
        return { ok: true, email: userEmail, token };
      }
    }

    return {
      ok: false,
      status: 403,
      error: 'Akses ditolak: hanya Primary Admin yang dapat mengirim notifikasi email.',
    };
  } catch (err: any) {
    return {
      ok: false,
      status: 500,
      error: err?.message || 'Gagal memverifikasi otorisasi sesi admin.',
    };
  }
}

async function fetchActiveMemberEmailsFromSupabase(token: string): Promise<string[]> {
  const supabaseUrl = sanitizeEnv(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL).replace(
    /\/+$/,
    ''
  );
  const supabaseAnonKey = sanitizeEnv(
    process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
  );

  if (!supabaseUrl || !supabaseAnonKey) return [];

  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/invited_users?status=eq.active&select=email`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: supabaseAnonKey,
        },
      }
    );

    if (!res.ok) return [];
    const rows: any = await res.json();
    if (!Array.isArray(rows)) return [];

    return rows
      .map((r) => String(r?.email || '').toLowerCase().trim())
      .filter((email) => isValidEmail(email));
  } catch {
    return [];
  }
}

export default async function handler(req: any, res: any) {
  const allowedOrigin = resolveAllowedOrigin(req);
  if (allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Authorization, X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ success: false, automated: false, error: 'Method not allowed' });
    return;
  }

  const authCheck = await verifyPrimaryAdminBearerToken(req);
  if (!authCheck.ok) {
    res.status(authCheck.status).json({
      success: false,
      automated: false,
      error: authCheck.error,
      message: authCheck.error,
    });
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      res.status(400).json({
        success: false,
        automated: false,
        error: 'Format JSON tidak valid.',
      });
      return;
    }
  }

  const rawType = String(body?.type || '').trim();
  const normalizedType =
    rawType === 'invite' || rawType === 'invited'
      ? 'member_added'
      : rawType === 'removal' || rawType === 'removed'
      ? 'member_removed'
      : rawType;

  if (
    normalizedType !== 'member_added' &&
    normalizedType !== 'member_removed' &&
    normalizedType !== 'update_log_broadcast'
  ) {
    res.status(400).json({
      success: false,
      automated: false,
      error: 'Jenis email tidak dikenali.',
    });
    return;
  }

  const apiKey = sanitizeEnv(process.env.RESEND_API_KEY);
  if (!apiKey) {
    res.status(200).json({
      success: false,
      automated: false,
      message: 'RESEND_API_KEY belum dikonfigurasi di server.',
    });
    return;
  }

  const fromAddress =
    sanitizeEnv(process.env.EMAIL_FROM) || 'Notomee Sanctuary <onboarding@resend.dev>';
  const resend = new Resend(apiKey);

  try {
    if (normalizedType === 'member_added' || normalizedType === 'member_removed') {
      const to = String(body?.to || '').toLowerCase().trim();
      const name = typeof body?.name === 'string' ? body.name.trim() : undefined;

      if (!to || !isValidEmail(to)) {
        res.status(400).json({
          success: false,
          automated: false,
          error: 'Alamat email penerima tidak valid.',
        });
        return;
      }

      const content =
        normalizedType === 'member_added'
          ? buildMemberAddedContent(to, name)
          : buildMemberRemovedContent(to, name);

      const { data, error } = await resend.emails.send({
        from: fromAddress,
        to: [to],
        subject: content.subject,
        html: content.html,
        text: content.text,
      });

      if (error) {
        console.error('Resend API error:', error);
        res.status(200).json({
          success: false,
          automated: false,
          message: error.message || 'Gagal mengirim email via Resend.',
        });
        return;
      }

      res.status(200).json({
        success: true,
        automated: true,
        message:
          normalizedType === 'member_added'
            ? `Email pemberitahuan akses berhasil dikirim ke ${to}.`
            : `Email pemberitahuan pencabutan akses berhasil dikirim ke ${to}.`,
        id: data?.id,
      });
      return;
    }

    // update_log_broadcast
    const log = body?.log;
    if (!log || typeof log.title !== 'string' || !log.title.trim() || typeof log.description !== 'string' || !log.description.trim()) {
      res.status(400).json({
        success: false,
        automated: false,
        error: 'Data log pembaruan (judul dan rincian) wajib diisi.',
      });
      return;
    }

    const dbActiveEmails = await fetchActiveMemberEmailsFromSupabase(authCheck.token);
    const clientRecipients: string[] = Array.isArray(body?.recipients)
      ? body.recipients
          .map((item: unknown) => String(item || '').toLowerCase().trim())
          .filter((email: string) => isValidEmail(email))
      : [];

    const uniqueRecipients = Array.from(
      new Set(dbActiveEmails.length > 0 ? dbActiveEmails : clientRecipients)
    );

    if (uniqueRecipients.length === 0) {
      res.status(200).json({
        success: false,
        automated: false,
        sentCount: 0,
        message: 'Tidak ada anggota berstatus aktif yang terdaftar untuk menerima email siaran.',
      });
      return;
    }

    const broadcastContent = buildUpdateLogBroadcastContent({
      title: log.title.trim(),
      version: typeof log.version === 'string' ? log.version.trim() : undefined,
      date: typeof log.date === 'string' ? log.date.trim() : undefined,
      category: typeof log.category === 'string' ? log.category.trim() : undefined,
      description: log.description.trim(),
    });

    let sentCount = 0;
    const batchErrors: string[] = [];

    for (let i = 0; i < uniqueRecipients.length; i += BATCH_CHUNK_SIZE) {
      const chunk = uniqueRecipients.slice(i, i + BATCH_CHUNK_SIZE);
      const batchPayload = chunk.map((recipientEmail) => ({
        from: fromAddress,
        to: [recipientEmail],
        subject: broadcastContent.subject,
        html: broadcastContent.html,
        text: broadcastContent.text,
      }));

      const { data, error } = await resend.batch.send(batchPayload);
      if (error) {
        batchErrors.push(error.message || 'Gagal mengirim batch email.');
      } else {
        const batchResults = (data as any)?.data;
        sentCount += Array.isArray(batchResults) ? batchResults.length : chunk.length;
      }
    }

    if (sentCount === 0 && batchErrors.length > 0) {
      res.status(200).json({
        success: false,
        automated: false,
        sentCount: 0,
        message: batchErrors[0] || 'Gagal mengirim siaran email log pembaruan.',
      });
      return;
    }

    res.status(200).json({
      success: batchErrors.length === 0,
      automated: true,
      sentCount,
      totalRecipients: uniqueRecipients.length,
      message:
        batchErrors.length > 0
          ? `Siaran terkirim ke ${sentCount} dari ${uniqueRecipients.length} anggota aktif (${batchErrors[0]}).`
          : `Notifikasi log pembaruan berhasil dikirim ke ${sentCount} anggota aktif.`,
    });
  } catch (err: any) {
    console.error('Email dispatch exception:', err);
    res.status(200).json({
      success: false,
      automated: false,
      message: err?.message || 'Terjadi kendala saat mengirim email otomatis via Resend.',
    });
  }
}
