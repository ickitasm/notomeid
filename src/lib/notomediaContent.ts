/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SocialPollData, SocialPostType } from '../types';

const POLL_BLOCK_REGEX = /\[\[poll:([^\]]+)\]\]/g;
const MORE_BLOCK_REGEX = /\[\[more:([^\]]+)\]\]/g;
const POLL_VOTE_REGEX = /^\[\[pollvote:(\d+)\]\]$/;

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'strike',
  'del',
  'h1',
  'h2',
  'ul',
  'ol',
  'li',
  'blockquote',
  'div',
]);

const DROP_WITH_CONTENT_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'noscript',
]);

const BLOCK_LEVEL_TAGS = new Set(['p', 'h1', 'h2', 'div', 'blockquote', 'li', 'ul', 'ol']);

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodeUtf8Base64(encoded: string): string | null {
  try {
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function isPollVoteContent(raw: string): boolean {
  return POLL_VOTE_REGEX.test(raw.trim());
}

export function parsePollVoteIndex(raw: string): number | null {
  const match = raw.trim().match(POLL_VOTE_REGEX);
  if (!match) return null;
  const idx = Number.parseInt(match[1], 10);
  if (Number.isNaN(idx) || idx < 0 || idx > 3) return null;
  return idx;
}

export function formatPollVoteContent(optionIndex: number): string {
  return `[[pollvote:${optionIndex}]]`;
}

function normalizePoll(candidate: unknown): SocialPollData | undefined {
  if (!candidate || typeof candidate !== 'object') return undefined;
  const record = candidate as Record<string, unknown>;
  const question = typeof record.question === 'string' ? record.question.trim().slice(0, 200) : '';
  const rawOptions = Array.isArray(record.options)
    ? record.options
    : Array.isArray(record.o)
    ? record.o
    : [];
  const rawQ = question || (typeof record.q === 'string' ? record.q.trim().slice(0, 200) : '');

  const options = rawOptions
    .map((item) => (typeof item === 'string' ? item.trim().slice(0, 80) : ''))
    .filter(Boolean)
    .slice(0, 4);

  if (!rawQ || options.length < 2) return undefined;
  return {
    question: rawQ,
    options,
  };
}

function decodePollPayload(payload: string): SocialPollData | undefined {
  const decoded = decodeUtf8Base64(payload);
  if (decoded) {
    try {
      return normalizePoll(JSON.parse(decoded));
    } catch {
      // fall through to raw JSON parse attempt
    }
  }
  try {
    return normalizePoll(JSON.parse(payload));
  } catch {
    return undefined;
  }
}

export function composeNotomediaContent(input: {
  postType: SocialPostType;
  body: string;
  moreText?: string;
  poll?: SocialPollData | null;
}): string {
  const trimmedMore = (input.moreText || '').trim();
  const cleanBody =
    input.postType === 'note'
      ? sanitizeNotomediaRichHtml(input.body)
      : trimmedMore;

  const parts: string[] = [];
  if (cleanBody) {
    parts.push(cleanBody);
  }

  if (input.postType === 'note' && trimmedMore) {
    parts.push(`[[more:${encodeUtf8Base64(trimmedMore)}]]`);
  }

  const validPoll = normalizePoll(input.poll);
  if (validPoll) {
    parts.push(`[[poll:${encodeUtf8Base64(JSON.stringify(validPoll))}]]`);
  }

  return parts.join('\n');
}

export function parseNotomediaContent(
  rawContent: string,
  postType: SocialPostType
): {
  bodyContent: string;
  moreText: string;
  poll?: SocialPollData;
} {
  let working = rawContent || '';
  let poll: SocialPollData | undefined;
  let moreText = '';

  working = working.replace(POLL_BLOCK_REGEX, (_full, payload: string) => {
    const parsed = decodePollPayload(payload);
    if (parsed && !poll) {
      poll = parsed;
    }
    return '';
  });

  working = working.replace(MORE_BLOCK_REGEX, (_full, payload: string) => {
    const decoded = decodeUtf8Base64(payload);
    const resolved = decoded !== null ? decoded : payload;
    if (resolved.trim() && !moreText) {
      moreText = resolved.trim();
    }
    return '';
  });

  const bodyContent = working.trim();
  if (postType === 'photo') {
    return {
      bodyContent,
      moreText: '',
      poll,
    };
  }

  return {
    bodyContent,
    moreText,
    poll,
  };
}

function getSafeTextAlign(el: HTMLElement): 'left' | 'center' | 'right' | null {
  const inlineAlign = el.style?.textAlign?.toLowerCase().trim();
  if (inlineAlign === 'left' || inlineAlign === 'center' || inlineAlign === 'right') {
    return inlineAlign;
  }
  const alignAttr = el.getAttribute('align')?.toLowerCase().trim();
  if (alignAttr === 'left' || alignAttr === 'center' || alignAttr === 'right') {
    return alignAttr;
  }
  return null;
}

function serializeAllowedNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return '';
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (DROP_WITH_CONTENT_TAGS.has(tag)) {
    return '';
  }

  const childrenHtml = Array.from(el.childNodes).map(serializeAllowedNode).join('');

  if (!ALLOWED_TAGS.has(tag)) {
    return childrenHtml;
  }

  if (tag === 'br') {
    return '<br>';
  }

  let normalizedTag = tag;
  if (tag === 'strong') normalizedTag = 'b';
  if (tag === 'em') normalizedTag = 'i';
  if (tag === 'strike' || tag === 'del') normalizedTag = 's';

  const align = BLOCK_LEVEL_TAGS.has(normalizedTag) ? getSafeTextAlign(el) : null;
  const styleAttr = align ? ` style="text-align:${align}"` : '';

  return `<${normalizedTag}${styleAttr}>${childrenHtml}</${normalizedTag}>`;
}

export function sanitizeNotomediaRichHtml(rawHtml: string): string {
  const trimmed = (rawHtml || '').trim();
  if (!trimmed) return '';

  if (typeof DOMParser === 'undefined') {
    return trimmed.replace(/<[^>]+>/g, '');
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(trimmed, 'text/html');
  const sanitized = Array.from(doc.body.childNodes).map(serializeAllowedNode).join('').trim();
  return sanitized;
}

export function stripNotomediaHtmlToPlainText(rawOrHtml: string): string {
  if (!rawOrHtml) return '';

  // Strip any poll/more metadata markers first
  const withoutMarkers = rawOrHtml
    .replace(POLL_BLOCK_REGEX, '')
    .replace(MORE_BLOCK_REGEX, (_full, payload: string) => {
      const decoded = decodeUtf8Base64(payload);
      return decoded ? `\n${decoded}` : '';
    })
    .trim();

  if (!withoutMarkers) return '';

  if (typeof DOMParser === 'undefined') {
    return withoutMarkers.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(withoutMarkers, 'text/html');

  const parts: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push(node.textContent || '');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (DROP_WITH_CONTENT_TAGS.has(tag)) return;

    if (tag === 'br') {
      parts.push('\n');
      return;
    }

    const isBlock = BLOCK_LEVEL_TAGS.has(tag);
    if (isBlock && parts.length > 0 && !parts[parts.length - 1].endsWith('\n')) {
      parts.push('\n');
    }

    Array.from(el.childNodes).forEach(walk);

    if (isBlock && parts.length > 0 && !parts[parts.length - 1].endsWith('\n')) {
      parts.push('\n');
    }
  };

  Array.from(doc.body.childNodes).forEach(walk);

  return parts
    .join('')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function hasRichContentText(html: string): boolean {
  return stripNotomediaHtmlToPlainText(html).length > 0;
}

export function hasHtmlTags(value: string): boolean {
  return /<[a-z][\s\S]*>/i.test(value);
}
