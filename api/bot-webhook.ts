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

const KNOWN_WEBHOOK_KEYS = [
  'source',
  'title',
  'content',
  'summary',
  'text',
  'description',
  'body',
  'caption',
  'url',
  'link',
  'entryUrl',
  'entry_url',
  'imageUrl',
  'image_url',
  'image',
  'youtubeVideoId',
  'youtube_video_id',
  'youtubeUrl',
  'youtube_url',
  'noteTag',
  'note_tag',
] as const;

const KNOWN_KEY_SET = new Set<string>(KNOWN_WEBHOOK_KEYS);
const MAX_WEBHOOK_BYTES = 512 * 1024;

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

function unwrapIftttDelimiters(raw: string): string {
  let text = raw.trim();
  while (text.startsWith('<<<') && text.endsWith('>>>') && text.length >= 6) {
    text = text.slice(3, -3).trim();
  }
  text = text.replace(/<<<|>>>/g, '');
  return text.trim();
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&#(\d+);/g, (_match, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(
      /&(amp|quot|apos|lt|gt|nbsp|hellip|ndash|mdash|lsquo|rsquo|ldquo|rdquo);/gi,
      (entity) => {
        switch (entity.toLowerCase()) {
          case '&amp;':
            return '&';
          case '&quot;':
            return '"';
          case '&apos;':
            return "'";
          case '&lt;':
            return '<';
          case '&gt;':
            return '>';
          case '&nbsp;':
            return ' ';
          case '&hellip;':
            return '...';
          case '&ndash;':
            return '–';
          case '&mdash;':
            return '—';
          case '&lsquo;':
          case '&rsquo;':
            return "'";
          case '&ldquo;':
          case '&rdquo;':
            return '"';
          default:
            return entity;
        }
      }
    );
}

function stripUnsafeMarkupAndControlChars(raw: string): string {
  const unwrapped = unwrapIftttDelimiters(raw);
  const withLineBreaks = unwrapped
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|blockquote|h[1-6])>/gi, '\n');
  const firstPass = withLineBreaks.replace(/<[^>]*>/g, ' ');
  const decoded = decodeHtmlEntities(firstPass);
  const secondPass = decoded
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|blockquote|h[1-6])>/gi, '\n')
    .replace(/<[^>]*>/g, ' ');

  return secondPass
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function cleanUrlCandidate(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let cleaned = unwrapIftttDelimiters(raw);
  if (!cleaned) return '';

  const attrMatch = cleaned.match(/\b(?:src|href)\s*=\s*["']([^"']+)["']/i);
  if (attrMatch && !/^https?:\/\//i.test(cleaned)) {
    cleaned = attrMatch[1];
  }

  cleaned = cleaned.replace(/<[^>]*>/g, ' ').trim();
  cleaned = decodeHtmlEntities(cleaned);
  cleaned = cleaned.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  return cleaned;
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
    host === '[::1]' ||
    host.startsWith('[::ffff:')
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
  const cleaned = cleanUrlCandidate(raw);
  if (!cleaned || cleaned.length > 2048) return null;
  try {
    const parsed = new URL(cleaned);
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
  const trimmed = cleanUrlCandidate(rawInput);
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
      pathSegments[0] === 'live' ||
      pathSegments[0] === 'v'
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
  const cleaned = unwrapIftttDelimiters(rawTag).toLowerCase();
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

function parseUrlEncodedBody(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  if (!trimmed || !trimmed.includes('=')) return null;

  const params = new URLSearchParams(rawText);
  const result: Record<string, unknown> = {};
  let entryCount = 0;

  for (const [key, value] of params.entries()) {
    entryCount += 1;
    result[key] = value;
  }

  if (entryCount === 0) return null;

  // Guard against raw JSON accidentally sent with x-www-form-urlencoded header
  const keys = Object.keys(result);
  if (keys.length === 1 && keys[0].trim().startsWith('{') && result[keys[0]] === '') {
    return null;
  }

  return result;
}

function unescapeJsonFragment(raw: string): string {
  return raw.replace(
    /\\(["\\/bfnrt]|u[0-9a-fA-F]{4})/g,
    (match, seq: string) => {
      switch (seq) {
        case '"':
          return '"';
        case '\\':
          return '\\';
        case '/':
          return '/';
        case 'b':
          return '\b';
        case 'f':
          return '\f';
        case 'n':
          return '\n';
        case 'r':
          return '\r';
        case 't':
          return '\t';
        default:
          if (seq.startsWith('u')) {
            const code = parseInt(seq.slice(1), 16);
            return Number.isFinite(code) ? String.fromCharCode(code) : match;
          }
          return match;
      }
    }
  );
}

function parseMalformedJsonObject(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith('{')) return null;

  // Match top-level webhook key declarations even when values contain unescaped " or raw newlines
  const keyPattern = /(?:^|[\{,\r\n])\s*"([A-Za-z0-9_]+)"\s*:/g;
  const matches: Array<{ key: string; matchStart: number; valueStart: number }> = [];
  let m: RegExpExecArray | null;

  while ((m = keyPattern.exec(trimmed)) !== null) {
    if (KNOWN_KEY_SET.has(m[1])) {
      matches.push({
        key: m[1],
        matchStart: m.index,
        valueStart: m.index + m[0].length,
      });
    }
  }

  if (matches.length === 0) return null;

  const closingBraceIndex = trimmed.lastIndexOf('}');
  const bodyEnd =
    closingBraceIndex > matches[matches.length - 1].valueStart
      ? closingBraceIndex
      : trimmed.length;

  const extracted: Record<string, unknown> = {};

  for (let i = 0; i < matches.length; i += 1) {
    const current = matches[i];
    const nextStart = i + 1 < matches.length ? matches[i + 1].matchStart : bodyEnd;
    let rawSlice = trimmed.slice(current.valueStart, nextStart).trim();

    // Remove trailing comma left between JSON properties
    rawSlice = rawSlice.replace(/,\s*$/, '').trim();
    rawSlice = unwrapIftttDelimiters(rawSlice);

    if (rawSlice.startsWith('"') && rawSlice.endsWith('"') && rawSlice.length >= 2) {
      rawSlice = rawSlice.slice(1, -1);
      rawSlice = unescapeJsonFragment(rawSlice);
      rawSlice = unwrapIftttDelimiters(rawSlice);
    } else if (/^(?:null|undefined)$/i.test(rawSlice)) {
      rawSlice = '';
    }

    extracted[current.key] = rawSlice;
  }

  return extracted;
}

interface ParsedWebhookBody {
  payload: Record<string, unknown> | null;
  parseMode: string;
  contentType: string;
  rawPreview?: string;
  errorReason?: string;
}

async function readRawRequestString(req: WebhookRequest): Promise<{
  text: string | null;
  tooLarge: boolean;
  readError?: string;
}> {
  const maybeRaw = (req as WebhookRequest & { rawBody?: unknown }).rawBody;
  if (typeof maybeRaw === 'string') {
    return { text: maybeRaw, tooLarge: maybeRaw.length > MAX_WEBHOOK_BYTES };
  }
  if (Buffer.isBuffer(maybeRaw)) {
    return {
      text: maybeRaw.toString('utf8'),
      tooLarge: maybeRaw.length > MAX_WEBHOOK_BYTES,
    };
  }

  if (req.readableEnded) {
    return { text: null, tooLarge: false, readError: 'Request stream already ended.' };
  }

  try {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    for await (const chunk of req) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8');
      totalBytes += buf.length;
      if (totalBytes > MAX_WEBHOOK_BYTES) {
        return { text: null, tooLarge: true, readError: `Payload exceeded ${MAX_WEBHOOK_BYTES} bytes.` };
      }
      chunks.push(buf);
    }
    return { text: Buffer.concat(chunks).toString('utf8'), tooLarge: false };
  } catch (err) {
    return {
      text: null,
      tooLarge: false,
      readError: err instanceof Error ? err.message : 'Failed reading request stream.',
    };
  }
}

function parseRawStringPayload(rawText: string, contentType: string): ParsedWebhookBody {
  const trimmed = rawText.trim();
  const safePreview = trimmed.slice(0, 180).replace(/[\r\n]+/g, '\\n');

  if (!trimmed) {
    return {
      payload: null,
      parseMode: 'empty',
      contentType,
      errorReason: 'Request body is empty.',
    };
  }

  // 1. Try URL-encoded form body first when Content-Type indicates form-urlencoded
  if (contentType.includes('application/x-www-form-urlencoded')) {
    const formParsed = parseUrlEncodedBody(rawText);
    if (formParsed) {
      return { payload: formParsed, parseMode: 'urlencoded', contentType };
    }
  }

  // 2. Try strict JSON.parse
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return {
        payload: parsed as Record<string, unknown>,
        parseMode: 'json-strict',
        contentType,
      };
    }
    if (typeof parsed === 'string' && parsed.trim()) {
      return {
        payload: { content: parsed },
        parseMode: 'json-string-fallback',
        contentType,
      };
    }
  } catch {
    // Fall through to resilient IFTTT parsers
  }

  // 3. Resilient recovery for malformed JSON (unescaped quotes/newlines from IFTTT)
  const recoveredJson = parseMalformedJsonObject(rawText);
  if (recoveredJson && Object.keys(recoveredJson).length > 0) {
    return {
      payload: recoveredJson,
      parseMode: 'json-malformed-recovered',
      contentType,
    };
  }

  // 4. Fallback URL-encoded parse even if Content-Type was omitted or text/plain
  const fallbackForm = parseUrlEncodedBody(rawText);
  if (fallbackForm) {
    return {
      payload: fallbackForm,
      parseMode: 'urlencoded-fallback',
      contentType,
    };
  }

  // 5. Final fallback: raw non-JSON plain text body treated as caption content
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
    return {
      payload: { content: rawText },
      parseMode: 'raw-text-fallback',
      contentType,
    };
  }

  return {
    payload: null,
    parseMode: 'unparseable',
    contentType,
    rawPreview: safePreview,
    errorReason: 'Unable to parse request body as JSON, form-urlencoded, or recoverable IFTTT payload.',
  };
}

async function parseWebhookBody(req: WebhookRequest): Promise<ParsedWebhookBody> {
  const contentType = (getSingleHeader(req.headers, 'content-type') || '').toLowerCase();
  let directBody: unknown;
  let bodyGetterError: string | null = null;

  try {
    directBody = req.body;
  } catch (err) {
    bodyGetterError = err instanceof Error ? err.message : 'req.body getter threw';
  }

  if (directBody !== undefined && directBody !== null) {
    if (typeof directBody === 'object' && !Array.isArray(directBody) && !Buffer.isBuffer(directBody)) {
      const obj = directBody as Record<string, unknown>;
      const objKeys = Object.keys(obj);
      // Handle JSON string sent with application/x-www-form-urlencoded Content-Type
      if (objKeys.length === 1 && objKeys[0].trim().startsWith('{') && obj[objKeys[0]] === '') {
        return parseRawStringPayload(objKeys[0], contentType);
      }
      return {
        payload: obj,
        parseMode: 'preparsed-object',
        contentType,
      };
    }

    if (typeof directBody === 'string') {
      return parseRawStringPayload(directBody, contentType);
    }

    if (Buffer.isBuffer(directBody)) {
      return parseRawStringPayload(directBody.toString('utf8'), contentType);
    }

    return {
      payload: null,
      parseMode: 'unsupported-body-type',
      contentType,
      errorReason: `Unsupported pre-parsed req.body type: ${Array.isArray(directBody) ? 'array' : typeof directBody}`,
    };
  }

  const streamRead = await readRawRequestString(req);
  if (streamRead.tooLarge) {
    return {
      payload: null,
      parseMode: 'too-large',
      contentType,
      errorReason: streamRead.readError || 'Payload exceeded size limit.',
    };
  }

  if (streamRead.text === null) {
    return {
      payload: null,
      parseMode: 'stream-unavailable',
      contentType,
      errorReason:
        bodyGetterError
          ? `req.body parser error (${bodyGetterError}) and raw stream unavailable (${streamRead.readError || 'unknown'}).`
          : streamRead.readError || 'Request body was empty or unreadable.',
    };
  }

  return parseRawStringPayload(streamRead.text, contentType);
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

  const xBotSecret = getSingleHeader(req.headers, 'x-bot-secret');
  const bearerSecret = extractBearerToken(getSingleHeader(req.headers, 'authorization'));
  const headerSecret = xBotSecret || bearerSecret;
  const expectedSecret = process.env.BOT_WEBHOOK_SECRET;

  if (!verifySecret(headerSecret, expectedSecret)) {
    const authReason = !expectedSecret?.trim()
      ? 'Server BOT_WEBHOOK_SECRET is not configured'
      : !headerSecret
      ? 'Missing x-bot-secret or Authorization Bearer header'
      : 'Provided x-bot-secret/Bearer token does not match BOT_WEBHOOK_SECRET';
    console.error('Bot webhook 401 Unauthorized:', {
      reason: authReason,
      hasXBotSecretHeader: Boolean(xBotSecret),
      hasBearerHeader: Boolean(bearerSecret),
      hasServerSecret: Boolean(expectedSecret?.trim()),
    });
    sendJson(res, 401, { ok: false, error: 'Unauthorized' });
    return;
  }

  const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const notobotUserId = (process.env.NOTOBOT_USER_ID || '').trim();

  if (!supabaseUrl || !serviceRoleKey || !notobotUserId) {
    console.error('Bot webhook 500: Incomplete server configuration', {
      hasSupabaseUrl: Boolean(supabaseUrl),
      hasServiceRoleKey: Boolean(serviceRoleKey),
      hasNotobotUserId: Boolean(notobotUserId),
    });
    sendJson(res, 500, { ok: false, error: 'Server webhook configuration incomplete.' });
    return;
  }

  const parsedBody = await parseWebhookBody(req);
  if (!parsedBody.payload) {
    console.error('Bot webhook 400 Bad Request (body parse failed):', {
      parseMode: parsedBody.parseMode,
      contentType: parsedBody.contentType || '(none)',
      reason: parsedBody.errorReason || 'Invalid payload',
      rawPreview: parsedBody.rawPreview || null,
    });
    sendJson(res, 400, {
      ok: false,
      error: parsedBody.errorReason || 'Invalid webhook payload.',
    });
    return;
  }

  const payload = parsedBody.payload;

  const sourceRaw = asOptionalString(payload.source, 60);
  const titleRaw = asOptionalString(payload.title, 500);
  const bodyRaw =
    asOptionalString(payload.content, 10000) ||
    asOptionalString(payload.summary, 10000) ||
    asOptionalString(payload.text, 10000) ||
    asOptionalString(payload.description, 10000) ||
    asOptionalString(payload.caption, 10000) ||
    asOptionalString(payload.body, 10000);
  const rawUrlInput =
    payload.url ?? payload.link ?? payload.entryUrl ?? payload.entry_url;
  const rawImageInput =
    payload.imageUrl ?? payload.image_url ?? payload.image;

  const safeUrl = sanitizeHttpUrl(rawUrlInput, ['http:', 'https:']);
  const safeImageUrl = sanitizeHttpUrl(rawImageInput, ['https:']);
  const youtubeVideoId =
    extractYoutubeVideoId(payload.youtubeVideoId ?? payload.youtube_video_id) ||
    extractYoutubeVideoId(payload.youtubeUrl ?? payload.youtube_url) ||
    extractYoutubeVideoId(safeUrl) ||
    extractYoutubeVideoId(rawUrlInput);
  const noteTag = resolveNoteTag(payload.noteTag ?? payload.note_tag);

  const sourceLabel = formatSourceLabel(sourceRaw);
  const cleanTitle = stripUnsafeMarkupAndControlChars(titleRaw).slice(0, 180);
  const cleanSummaryRaw = stripUnsafeMarkupAndControlChars(bodyRaw);
  const cleanSummary =
    cleanTitle &&
    cleanSummaryRaw &&
    cleanSummaryRaw.toLowerCase() === cleanTitle.toLowerCase()
      ? ''
      : truncateText(cleanSummaryRaw, 450);

  const headerLine = [sourceLabel, cleanTitle].filter(Boolean).join(' ');
  const content = [headerLine, cleanSummary, safeUrl].filter(Boolean).join('\n\n').trim();

  if (!content && !youtubeVideoId && !safeImageUrl) {
    console.error('Bot webhook 400 Bad Request (empty normalized payload):', {
      parseMode: parsedBody.parseMode,
      contentType: parsedBody.contentType || '(none)',
      receivedKeys: Object.keys(payload),
      hasTitle: Boolean(cleanTitle),
      hasBody: Boolean(cleanSummaryRaw),
      hasSafeUrl: Boolean(safeUrl),
      hasSafeImageUrl: Boolean(safeImageUrl),
      hasYoutubeVideoId: Boolean(youtubeVideoId),
    });
    sendJson(res, 400, {
      ok: false,
      error: 'Payload must include content/summary/text/title, url, imageUrl, or YouTube video.',
    });
    return;
  }

  console.log('Bot webhook parsed payload:', {
    parseMode: parsedBody.parseMode,
    contentType: parsedBody.contentType || '(none)',
    keys: Object.keys(payload),
    hasYoutube: Boolean(youtubeVideoId),
    hasImage: Boolean(safeImageUrl),
    hasUrl: Boolean(safeUrl),
  });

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
