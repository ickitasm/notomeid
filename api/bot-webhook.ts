/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createClient } from '@supabase/supabase-js';

type NoteTag = 'Catatan' | 'Kutipan' | 'Momen' | 'Ulasan';

interface WebhookRequest extends IncomingMessage {
  body?: unknown;
}

interface WebhookResponse extends ServerResponse {
  status?: (statusCode: number) => WebhookResponse;
  json?: (payload: unknown) => void;
}

const VALID_NOTE_TAGS: NoteTag[] = ['Catatan', 'Kutipan', 'Momen', 'Ulasan'];
const YOUTUBE_VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const APP_SETTINGS_BOT_SUBSCRIBERS_KEY = 'notomedia_bot_notify_subscribers';
const ALLOWED_YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const SOURCE_LABELS: Record<string, string> = {
  youtube: '[YouTube]',
  yt: '[YouTube]',
  news: '[Berita]',
  berita: '[Berita]',
  rss: '[Berita]',
  x: '[X]',
  twitter: '[X]',
  github: '[GitHub]',
  instagram: '[Instagram]',
  ig: '[Instagram]',
  reddit: '[Reddit]',
  podcast: '[Podcast]',
};

function sendJson(res: WebhookResponse, statusCode: number, payload: Record<string, unknown>): void {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const nextRes = res.status(statusCode);
    if (typeof nextRes.json === 'function') {
      nextRes.json(payload);
      return;
    }
  }
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function getSingleHeader(
  headers: IncomingMessage['headers'],
  name: string
): string | null {
  const raw = headers[name.toLowerCase()];
  if (typeof raw === 'string') return raw.trim();
  if (Array.isArray(raw) && typeof raw[0] === 'string') return raw[0].trim();
  return null;
}

function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function verifySecret(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const expectedTrimmed = expected.trim();
  if (!expectedTrimmed) return false;
  const providedDigest = crypto.createHash('sha256').update(provided, 'utf8').digest();
  const expectedDigest = crypto.createHash('sha256').update(expectedTrimmed, 'utf8').digest();
  return crypto.timingSafeEqual(providedDigest, expectedDigest);
}

function asOptionalString(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

function stripUnsafeMarkupAndControlChars(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function truncateText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const slice = text.slice(0, Math.max(0, maxChars - 3)).trimEnd();
  return `${slice}...`;
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]'
  ) {
    return true;
  }
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) {
    return true;
  }
  return false;
}

function sanitizeHttpUrl(
  raw: unknown,
  allowedProtocols: ReadonlyArray<'http:' | 'https:'>
): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (!allowedProtocols.includes(parsed.protocol as 'http:' | 'https:')) {
      return null;
    }
    if (!parsed.hostname || isPrivateOrLocalHostname(parsed.hostname)) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function extractYoutubeVideoId(rawInput: unknown): string | null {
  if (typeof rawInput !== 'string') return null;
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (YOUTUBE_VIDEO_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  let normalizedUrl = trimmed;
  if (!/^https?:\/\//i.test(normalizedUrl)) {
    if (
      /^(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(
        normalizedUrl
      )
    ) {
      normalizedUrl = `https://${normalizedUrl}`;
    } else {
      return null;
    }
  }

  try {
    const parsed = new URL(normalizedUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_YOUTUBE_HOSTS.has(host)) return null;

    const pathSegments = parsed.pathname.split('/').filter(Boolean);
    let candidateId: string | null = null;
    if (host === 'youtu.be' || host === 'www.youtu.be') {
      candidateId = pathSegments[0] || null;
    } else if (
      pathSegments[0] === 'shorts' ||
      pathSegments[0] === 'embed' ||
      pathSegments[0] === 'live'
    ) {
      candidateId = pathSegments[1] || null;
    } else if (pathSegments[0] === 'watch' || parsed.searchParams.has('v')) {
      candidateId = parsed.searchParams.get('v');
    }

    if (!candidateId) return null;
    const cleanId = candidateId.trim();
    return YOUTUBE_VIDEO_ID_REGEX.test(cleanId) ? cleanId : null;
  } catch {
    return null;
  }
}

function resolveNoteTag(rawTag: unknown): NoteTag {
  if (typeof rawTag !== 'string') return 'Catatan';
  const cleaned = rawTag.trim().toLowerCase();
  const matched = VALID_NOTE_TAGS.find((tag) => tag.toLowerCase() === cleaned);
  return matched || 'Catatan';
}

function formatSourceLabel(rawSource: string): string {
  const normalized = stripUnsafeMarkupAndControlChars(rawSource);
  if (!normalized) return '';
  const mapped = SOURCE_LABELS[normalized.toLowerCase()];
  if (mapped) return mapped;
  return `[${normalized.slice(0, 24)}]`;
}

async function readJsonBody(req: WebhookRequest): Promise<Record<string, unknown> | null> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object' && !Array.isArray(req.body)) {
      return req.body as Record<string, unknown>;
    }
    if (typeof req.body === 'string') {
      try {
        const parsed = JSON.parse(req.body);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? (parsed as Record<string, unknown>)
          : null;
      } catch {
        return null;
      }
    }
    return null;
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    totalBytes += buf.length;
    if (totalBytes > 256 * 1024) {
      return null;
    }
    chunks.push(buf);
  }
  if (chunks.length === 0) return {};
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export default async function handler(
  req: WebhookRequest,
  res: WebhookResponse
): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
    return;
  }

  const headerSecret =
    getSingleHeader(req.headers, 'x-bot-secret') ||
    extractBearerToken(getSingleHeader(req.headers, 'authorization'));

  if (!verifySecret(headerSecret, process.env.BOT_WEBHOOK_SECRET)) {
    sendJson(res, 401, { ok: false, error: 'Unauthorized' });
    return;
  }

  const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const notobotUserId = (process.env.NOTOBOT_USER_ID || '').trim();

  if (!supabaseUrl || !serviceRoleKey || !notobotUserId) {
    sendJson(res, 500, { ok: false, error: 'Server webhook configuration incomplete.' });
    return;
  }

  const payload = await readJsonBody(req);
  if (!payload) {
    sendJson(res, 400, { ok: false, error: 'Invalid JSON payload.' });
    return;
  }

  const sourceRaw = asOptionalString(payload.source, 60);
  const titleRaw = asOptionalString(payload.title, 240);
  const textRaw =
    asOptionalString(payload.summary, 3000) || asOptionalString(payload.text, 3000);
  const safeUrl = sanitizeHttpUrl(payload.url, ['http:', 'https:']);
  const safeImageUrl = sanitizeHttpUrl(payload.imageUrl, ['https:']);
  const youtubeVideoId =
    extractYoutubeVideoId(payload.youtubeVideoId) ||
    extractYoutubeVideoId(payload.youtubeUrl) ||
    extractYoutubeVideoId(safeUrl);
  const noteTag = resolveNoteTag(payload.noteTag);

  const sourceLabel = formatSourceLabel(sourceRaw);
  const cleanTitle = stripUnsafeMarkupAndControlChars(titleRaw).slice(0, 180);
  const cleanSummary = truncateText(stripUnsafeMarkupAndControlChars(textRaw), 450);

  const headerLine = [sourceLabel, cleanTitle].filter(Boolean).join(' ');
  const content = [headerLine, cleanSummary, safeUrl].filter(Boolean).join('\n\n').trim();

  if (!content && !youtubeVideoId && !safeImageUrl) {
    sendJson(res, 400, {
      ok: false,
      error: 'Payload must include text/title, url, imageUrl, or YouTube video.',
    });
    return;
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  try {
    const { data: recentPosts, error: recentErr } = await supabase
      .from('social_posts')
      .select('id, youtube_video_id, content')
      .eq('user_id', notobotUserId)
      .order('created_at', { ascending: false })
      .limit(30);

    if (recentErr) {
      throw recentErr;
    }

    const isDuplicate = (recentPosts || []).some((row) => {
      if (youtubeVideoId && row.youtube_video_id === youtubeVideoId) {
        return true;
      }
      if (safeUrl && typeof row.content === 'string' && row.content.includes(safeUrl)) {
        return true;
      }
      return false;
    });

    if (isDuplicate) {
      sendJson(res, 200, { ok: true, skipped: true, reason: 'duplicate' });
      return;
    }

    const postType: 'photo' | 'note' =
      safeImageUrl && !youtubeVideoId ? 'photo' : 'note';

    const insertRow: Record<string, unknown> = {
      user_id: notobotUserId,
      post_type: postType,
      content,
      moderation_status: 'approved',
      youtube_video_id: youtubeVideoId,
      image_url: safeImageUrl,
      note_tag: noteTag,
    };

    if (postType === 'photo' && safeImageUrl) {
      insertRow.media_urls = [safeImageUrl];
    }

    const { data: inserted, error: insertErr } = await supabase
      .from('social_posts')
      .insert([insertRow])
      .select('id')
      .single();

    if (insertErr) {
      throw insertErr;
    }

    const newPostId = String(inserted.id);

    try {
      const { data: subscribersRow, error: subscribersErr } = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', APP_SETTINGS_BOT_SUBSCRIBERS_KEY)
        .maybeSingle();

      if (subscribersErr) {
        console.warn('Bot subscriber lookup warning:', subscribersErr.message);
      } else if (subscribersRow?.value !== undefined && subscribersRow?.value !== null) {
        const rawValue = subscribersRow.value;
        const rawList = Array.isArray(rawValue)
          ? rawValue
          : rawValue &&
            typeof rawValue === 'object' &&
            Array.isArray((rawValue as { subscribers?: unknown[] }).subscribers)
          ? (rawValue as { subscribers: unknown[] }).subscribers
          : [];

        const recipientIds = Array.from(
          new Set(
            rawList
              .filter((item): item is string => typeof item === 'string')
              .map((item) => item.trim())
              .filter(
                (id) =>
                  UUID_REGEX.test(id) && id.toLowerCase() !== notobotUserId.toLowerCase()
              )
          )
        );

        if (recipientIds.length > 0) {
          const previewSource = (
            cleanTitle ||
            cleanSummary ||
            headerLine ||
            stripUnsafeMarkupAndControlChars(content) ||
            'Kiriman baru dari NotoBot'
          )
            .replace(/\s+/g, ' ')
            .trim();
          const contentPreview = truncateText(previewSource, 100);

          const notifRows = recipientIds.map((recipientId) => ({
            recipient_id: recipientId,
            actor_id: notobotUserId,
            actor_name: 'NotoBot',
            type: 'mention',
            post_id: newPostId,
            content_preview: contentPreview,
            is_read: false,
          }));

          const { error: notifErr } = await supabase
            .from('notomedia_notifications')
            .insert(notifRows);

          if (notifErr) {
            console.warn('Bot notification batch insert warning:', notifErr.message);
          }
        }
      }
    } catch (notifCatchErr) {
      console.warn(
        'Bot notification dispatch warning:',
        notifCatchErr instanceof Error ? notifCatchErr.message : 'Unknown error'
      );
    }

    sendJson(res, 200, {
      ok: true,
      postId: newPostId,
    });
  } catch (err) {
    console.error('Bot webhook error:', err instanceof Error ? err.message : 'Unknown error');
    sendJson(res, 500, { ok: false, error: 'Failed to process bot webhook.' });
  }
}
