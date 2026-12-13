/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const YOUTUBE_VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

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

export function isValidYoutubeVideoId(candidate?: string | null): candidate is string {
  if (typeof candidate !== 'string') return false;
  return YOUTUBE_VIDEO_ID_REGEX.test(candidate.trim());
}

/**
 * Extracts a strict 11-character YouTube video ID from:
 * - youtube.com/watch?v=...
 * - youtu.be/...
 * - youtube.com/shorts/...
 * - youtube.com/embed/... or youtube-nocookie.com/embed/...
 */
export function extractYoutubeVideoId(rawInput: string): string | null {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return null;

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

  let parsed: URL;
  try {
    parsed = new URL(normalizedUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YOUTUBE_HOSTS.has(host)) {
    return null;
  }

  const pathSegments = parsed.pathname.split('/').filter(Boolean);
  let candidateId: string | null = null;

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    candidateId = pathSegments[0] || null;
  } else if (pathSegments[0] === 'shorts' || pathSegments[0] === 'embed' || pathSegments[0] === 'live') {
    candidateId = pathSegments[1] || null;
  } else if (pathSegments[0] === 'watch' || parsed.searchParams.has('v')) {
    candidateId = parsed.searchParams.get('v');
  }

  if (!candidateId) return null;
  const cleanId = candidateId.trim();
  return YOUTUBE_VIDEO_ID_REGEX.test(cleanId) ? cleanId : null;
}

export function buildYoutubeNoCookieEmbedUrl(videoId?: string | null): string | null {
  if (!isValidYoutubeVideoId(videoId)) return null;
  return `https://www.youtube-nocookie.com/embed/${videoId.trim()}?rel=0`;
}

export interface TextModerationResult {
  allowed: boolean;
  reason?: string;
}

const EXPLICIT_PROFANITY_PATTERNS: RegExp[] = [
  /(^|[^a-z0-9])(kontol+|memek+|ngentot+|entot+|janc[ou]k+|bangsat+|bajingan+|keparat+|pelacur+|lonte+|perek+|bokep+|porno+|pornografi|pecun+|jembut+)([^a-z0-9]|$)/i,
  /(^|[^a-z0-9])(anjing\s+(lu|lo|kau|banget)|dasar\s+anjing|anak\s+anjing|babi\s+(lu|lo|kau)|dasar\s+babi)([^a-z0-9]|$)/i,
  /(^|[^a-z0-9])(fuck(?:ing|er|ed)?|motherfucker|bitch(?:es)?|whore|slut|cunt|blowjob|handjob|pornhub|xvideos|xnxx|onlyfans)([^a-z0-9]|$)/i,
];

const GAMBLING_OR_PHISHING_PATTERNS: RegExp[] = [
  /\b(slot\s*gacor|situs\s*slot|link\s*gacor|judi\s*online|judol|bandar\s*togel|togel\s*online|sbobet|maxwin|rtp\s*slot|depo\s*slot|wd\s*slot|scatter\s*hitam|slot88|pragmatic\s*slot|zeus\s*slot|casino\s*online|poker\s*online)\b/i,
  /\b(dana\s*kaget\s*gratis|klaim\s*saldo\s*gratis|pinjol\s*ilegal|hadiah\s*undian\s*(?:klik|sekarang)|verifikasi\s*rekening\s*(?:sekarang|klik))\b/i,
  /https?:\/\/[^\s"'<>]+\.apk(?:\b|[?#])/i,
  /https?:\/\/\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\/[^\s]*(?:login|verify|dana|bca|bri|mandiri|klaim)/i,
];

const SHORTENER_LINK_REGEX =
  /https?:\/\/(?:bit\.ly|tinyurl\.com|s\.id|cutt\.ly|rb\.gy|tiny\.cc)\/[^\s]+/i;
const PHISHING_BAIT_REGEX =
  /\b(klaim|hadiah|gratis|saldo|gacor|slot|togel|login|verifikasi|undian|bonus|wd|deposit|cuan)\b/i;

/**
 * Layer 1 client-side text gatekeeper:
 * Blocks explicit profanity, online gambling spam, and phishing links before submit.
 */
export function checkTextModeration(rawText: string): TextModerationResult {
  const normalized = (rawText || '').replace(/\s+/g, ' ').trim();
  if (!normalized) return { allowed: true };

  for (const pattern of EXPLICIT_PROFANITY_PATTERNS) {
    if (pattern.test(normalized)) {
      return {
        allowed: false,
        reason:
          'Teks terdeteksi mengandung kata kasar atau konten tidak pantas. Mohon sunting sebelum mengirim.',
      };
    }
  }

  for (const pattern of GAMBLING_OR_PHISHING_PATTERNS) {
    if (pattern.test(normalized)) {
      return {
        allowed: false,
        reason:
          'Teks terdeteksi mengandung promosi judi online, spam, atau tautan phishing dan ditolak otomatis.',
      };
    }
  }

  if (SHORTENER_LINK_REGEX.test(normalized) && PHISHING_BAIT_REGEX.test(normalized)) {
    return {
      allowed: false,
      reason:
        'Teks terdeteksi mengandung tautan singkat mencurigakan dengan indikasi spam/phishing.',
    };
  }

  return { allowed: true };
}

export interface ImageModerationResult {
  allowed: boolean;
  reason?: string;
  skipped?: boolean;
}

interface NsfwPrediction {
  className: string;
  probability: number;
}

interface NsfwModelLike {
  classify: (img: HTMLImageElement) => Promise<NsfwPrediction[]>;
}

const NSFW_THRESHOLD = 0.75;
const NSFW_TIMEOUT_MS = 12_000;

let nsfwModelPromise: Promise<NsfwModelLike | null> | null = null;

async function getNsfwModel(): Promise<NsfwModelLike | null> {
  if (!nsfwModelPromise) {
    nsfwModelPromise = (async () => {
      try {
        const tf = await import('@tensorflow/tfjs');
        if (typeof tf.ready === 'function') {
          await tf.ready();
        }
        const nsfwModule = await import('nsfwjs');
        const loadFn =
          (nsfwModule as unknown as { load?: () => Promise<NsfwModelLike> }).load ||
          (nsfwModule as unknown as { default?: { load?: () => Promise<NsfwModelLike> } }).default
            ?.load;

        if (typeof loadFn !== 'function') {
          return null;
        }
        const model = await loadFn();
        return model || null;
      } catch (err) {
        console.warn('NSFWJS model unavailable, skipping client image check:', err);
        nsfwModelPromise = null;
        return null;
      }
    })();
  }
  return nsfwModelPromise;
}

function loadImageElementFromFile(file: File): Promise<{ img: HTMLImageElement; revoke: () => void }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve({ img, revoke: () => URL.revokeObjectURL(objectUrl) });
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Gagal memuat gambar untuk pemeriksaan keamanan.'));
    };
    img.src = objectUrl;
  });
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error('Timeout pemeriksaan keamanan gambar'));
    }, timeoutMs);
    promise
      .then((val) => {
        window.clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        window.clearTimeout(timer);
        reject(err);
      });
  });
}

/**
 * Layer 1 client-side NSFW gatekeeper using lazy-loaded nsfwjs + @tensorflow/tfjs.
 * Rejects images where Porn or Hentai probability > 0.75.
 * Falls back gracefully (allows upload) if model fails to load or times out.
 */
export async function checkImageWithNsfwJs(file: File): Promise<ImageModerationResult> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return { allowed: true, skipped: true };
  }

  let revokeObjectUrl: (() => void) | null = null;
  try {
    const model = await withTimeout(getNsfwModel(), NSFW_TIMEOUT_MS);
    if (!model) {
      return { allowed: true, skipped: true };
    }

    const loaded = await loadImageElementFromFile(file);
    revokeObjectUrl = loaded.revoke;

    const predictions = await withTimeout(model.classify(loaded.img), NSFW_TIMEOUT_MS);
    const pornScore =
      predictions.find((p) => p.className === 'Porn')?.probability ?? 0;
    const hentaiScore =
      predictions.find((p) => p.className === 'Hentai')?.probability ?? 0;

    if (pornScore > NSFW_THRESHOLD || hentaiScore > NSFW_THRESHOLD) {
      return {
        allowed: false,
        reason:
          'Foto terdeteksi mengandung konten tidak senonoh/sensitif dan dibatalkan otomatis sebelum diunggah.',
      };
    }

    return { allowed: true };
  } catch (err) {
    console.warn('NSFWJS check bypassed due to runtime error/timeout:', err);
    return { allowed: true, skipped: true };
  } finally {
    if (revokeObjectUrl) {
      revokeObjectUrl();
    }
  }
}
