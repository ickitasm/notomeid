import { MusicTrack } from '../types';

export interface ParsedExportifyFileResult {
  fileName: string;
  playlistName: string;
  skipped: boolean;
  skipReason?: 'missing_track_uri' | 'empty_file';
  tracks: Array<{
    trackUri: string;
    title: string;
    artist: string;
    album: string;
    releaseDate: string;
    durationMs: number;
    genres: string[];
    addedAt: string;
    spotifyUrl: string;
    playlists: string[];
  }>;
}

export interface MusicBatchImportSummary {
  filesProcessed: number;
  addedCount: number;
  mergedCount: number;
  skippedFiles: Array<{
    fileName: string;
    reason: 'missing_track_uri' | 'empty_file';
  }>;
}

export interface SpotifyOEmbedInfo {
  title: string;
  thumbnailUrl: string;
  authorName: string;
}

const SPOTIFY_ID_REGEX = /^[A-Za-z0-9]{10,32}$/;

/**
 * Extracts a validated Spotify track ID from either:
 * - https://open.spotify.com/track/<id>
 * - https://open.spotify.com/intl-id/track/<id>?si=...
 * - spotify:track:<id>
 */
export function extractSpotifyTrackId(input?: string | null): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('spotify:track:')) {
    const id = trimmed.slice('spotify:track:'.length).split(':')[0].trim();
    return SPOTIFY_ID_REGEX.test(id) ? id : null;
  }

  try {
    const url = new URL(trimmed);
    const host = url.hostname.toLowerCase();
    if (host !== 'open.spotify.com' && host !== 'play.spotify.com') {
      return null;
    }
    const segments = url.pathname.split('/').filter(Boolean);
    const trackIdx = segments.findIndex((seg) => seg === 'track');
    if (trackIdx === -1 || trackIdx + 1 >= segments.length) {
      return null;
    }
    const id = segments[trackIdx + 1].trim();
    return SPOTIFY_ID_REGEX.test(id) ? id : null;
  } catch {
    return null;
  }
}

export function normalizeSpotifyTrackUrl(input?: string | null): string {
  const id = extractSpotifyTrackId(input);
  if (id) {
    return `https://open.spotify.com/track/${id}`;
  }
  return '';
}

export function normalizeSpotifyTrackUri(input?: string | null): string {
  const id = extractSpotifyTrackId(input);
  if (id) {
    return `spotify:track:${id}`;
  }
  return (input || '').trim();
}

export function buildSpotifyEmbedUrl(trackUriOrUrl?: string | null): string | null {
  const id = extractSpotifyTrackId(trackUriOrUrl);
  if (!id) return null;
  return `https://open.spotify.com/embed/track/${id}?utm_source=generator`;
}

export function buildYouTubeSearchUrl(title: string, artist: string): string {
  const q = [title, artist].map((s) => s.trim()).filter(Boolean).join(' ');
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(q || 'music')}`;
}

export async function fetchSpotifyOEmbed(
  trackUrlOrUri: string
): Promise<SpotifyOEmbedInfo | null> {
  const normalizedUrl = normalizeSpotifyTrackUrl(trackUrlOrUri);
  if (!normalizedUrl) return null;

  const endpoint = `https://open.spotify.com/oembed?url=${encodeURIComponent(normalizedUrl)}`;
  const res = await fetch(endpoint);
  if (!res.ok) {
    throw new Error(`Spotify oEmbed request failed (${res.status})`);
  }
  const data = await res.json();
  return {
    title: typeof data.title === 'string' ? data.title.trim() : '',
    thumbnailUrl: typeof data.thumbnail_url === 'string' ? data.thumbnail_url.trim() : '',
    authorName: typeof data.author_name === 'string' ? data.author_name.trim() : '',
  };
}

/**
 * Cleans CSV filename to playlist name:
 * - removes trailing .csv (case-insensitive)
 * - replaces -_ / - / _ sequences with spaces
 * - collapses extra whitespace and calls .trim()
 * - falls back to "Untitled Playlist" when empty (e.g. "-_ .csv")
 */
export function cleanPlaylistNameFromFilename(filename: string): string {
  const withoutExt = filename.replace(/\.csv$/i, '');
  const cleaned = withoutExt
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'Untitled Playlist';
}

/**
 * RFC-4180 compliant CSV parser supporting BOM, quoted commas, and escaped quotes ("").
 */
export function parseRfc4180Csv(text: string): string[][] {
  const cleanText = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function normalizeHeaderName(header: string): string {
  return header.trim().toLowerCase().replace(/\s+/g, ' ');
}

function findHeaderIndex(headers: string[], candidates: string[]): number {
  const normalized = headers.map(normalizeHeaderName);
  for (const candidate of candidates) {
    const idx = normalized.indexOf(candidate.toLowerCase());
    if (idx !== -1) return idx;
  }
  return -1;
}

export function parseExportifyCsvFile(
  fileName: string,
  csvText: string
): ParsedExportifyFileResult {
  const playlistName = cleanPlaylistNameFromFilename(fileName);
  const rows = parseRfc4180Csv(csvText);

  if (rows.length === 0) {
    return {
      fileName,
      playlistName,
      skipped: true,
      skipReason: 'empty_file',
      tracks: [],
    };
  }

  const headers = rows[0];
  const uriIdx = findHeaderIndex(headers, ['track uri']);

  if (uriIdx === -1) {
    return {
      fileName,
      playlistName,
      skipped: true,
      skipReason: 'missing_track_uri',
      tracks: [],
    };
  }

  const titleIdx = findHeaderIndex(headers, ['track name', 'name', 'title']);
  const artistIdx = findHeaderIndex(headers, ['artist name(s)', 'artist name', 'artists', 'artist']);
  const albumIdx = findHeaderIndex(headers, ['album name', 'album']);
  const releaseDateIdx = findHeaderIndex(headers, ['release date', 'album release date']);
  const durationIdx = findHeaderIndex(headers, ['duration (ms)', 'duration_ms', 'duration']);
  const genresIdx = findHeaderIndex(headers, ['genres', 'artist genres']);
  const addedAtIdx = findHeaderIndex(headers, ['added at', 'added_at']);

  const parsedTracks: ParsedExportifyFileResult['tracks'] = [];

  for (let i = 1; i < rows.length; i++) {
    const cols = rows[i];
    const rawUri = (cols[uriIdx] || '').trim();
    const rawTitle = titleIdx !== -1 ? (cols[titleIdx] || '').trim() : '';
    const rawArtist = artistIdx !== -1 ? (cols[artistIdx] || '').trim() : '';

    if (!rawUri && !rawTitle) continue;

    const normalizedUri = normalizeSpotifyTrackUri(rawUri) || rawUri;
    const spotifyUrl = normalizeSpotifyTrackUrl(normalizedUri);
    const album = albumIdx !== -1 ? (cols[albumIdx] || '').trim() : '';
    const releaseDate = releaseDateIdx !== -1 ? (cols[releaseDateIdx] || '').trim() : '';
    const durationRaw = durationIdx !== -1 ? Number(cols[durationIdx] || 0) : 0;
    const durationMs = Number.isFinite(durationRaw) && durationRaw > 0 ? Math.round(durationRaw) : 0;
    const genresRaw = genresIdx !== -1 ? (cols[genresIdx] || '').trim() : '';
    const genres = genresRaw
      ? Array.from(
          new Set(
            genresRaw
              .split(',')
              .map((g) => g.trim())
              .filter(Boolean)
          )
        )
      : [];
    const addedAt = addedAtIdx !== -1 ? (cols[addedAtIdx] || '').trim() : '';

    parsedTracks.push({
      trackUri: normalizedUri,
      title: rawTitle || 'Untitled Track',
      artist: rawArtist || 'Unknown Artist',
      album,
      releaseDate,
      durationMs,
      genres,
      addedAt,
      spotifyUrl,
      playlists: [playlistName],
    });
  }

  return {
    fileName,
    playlistName,
    skipped: false,
    tracks: parsedTracks,
  };
}

export function formatDurationMs(ms?: number): string {
  if (!ms || !Number.isFinite(ms) || ms <= 0) return '0:00';
  const totalSeconds = Math.floor(ms / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function parseDurationInputToMs(input: string): number {
  const trimmed = input.trim();
  if (!trimmed) return 0;
  if (trimmed.includes(':')) {
    const [mStr, sStr] = trimmed.split(':');
    const mins = Number(mStr);
    const secs = Number(sStr);
    if (Number.isFinite(mins) && Number.isFinite(secs) && mins >= 0 && secs >= 0) {
      return Math.round((mins * 60 + secs) * 1000);
    }
    return 0;
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num <= 0) return 0;
  // Treat small numbers as seconds if <= 1800, otherwise raw ms
  return num <= 1800 ? Math.round(num * 1000) : Math.round(num);
}

export function mergeUniqueCaseInsensitive(existing: string[], incoming: string[]): string[] {
  const seen = new Map<string, string>();
  for (const item of existing) {
    const cleaned = item.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) seen.set(key, cleaned);
  }
  for (const item of incoming) {
    const cleaned = item.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) seen.set(key, cleaned);
  }
  return Array.from(seen.values());
}

function escapeCsvCell(value: string | number | boolean | undefined | null): string {
  const str = String(value ?? '');
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
  const safeStr = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safeStr)) {
    return `"${safeStr.replace(/"/g, '""')}"`;
  }
  return safeStr;
}

export function exportTracksToJson(tracks: MusicTrack[]): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      totalTracks: tracks.length,
      tracks,
    },
    null,
    2
  );
}

export function exportTracksToCsv(tracks: MusicTrack[]): string {
  const headers = [
    'ID',
    'Track URI',
    'Track Name',
    'Artist Name(s)',
    'Album Name',
    'Release Date',
    'Duration (ms)',
    'Spotify URL',
    'Cover URL',
    'Playlists',
    'Genres',
    'Mood Tags',
    'Rating',
    'Favorite Lyric',
    'Memory Notes',
    'Pinned',
    'Added At',
    'Created At',
  ];

  const lines = [headers.map(escapeCsvCell).join(',')];

  for (const track of tracks) {
    const row = [
      track.id,
      track.trackUri,
      track.title,
      track.artist,
      track.album,
      track.releaseDate,
      track.durationMs,
      track.spotifyUrl,
      track.coverUrl,
      track.playlists.join('; '),
      track.genres.join(', '),
      track.moodTags.join(', '),
      track.rating,
      track.favoriteLyric,
      track.memoryNotes,
      track.isPinned ? 'true' : 'false',
      track.addedAt,
      track.createdAt,
    ];
    lines.push(row.map(escapeCsvCell).join(','));
  }

  return lines.join('\r\n');
}
