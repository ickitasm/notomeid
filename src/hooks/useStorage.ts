/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  MediaItem,
  DailyNutritionLog,
  PetProfile,
  PetMedicalRecord,
  PetMedication,
  CalendarEvent,
  UserPreferences,
  ThemeMode,
  MealItem,
  NoteItem,
  NoteCategory,
  FootnoteItem,
  DreamLog,
  DreamLucidityLevel,
  MusicTrack,
  SportActivity,
  ModuleId,
} from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  ParsedExportifyFileResult,
  MusicBatchImportSummary,
  mergeUniqueCaseInsensitive,
  normalizeSpotifyTrackUri,
  normalizeSpotifyTrackUrl,
} from '../lib/musicUtils';
import {
  buildCalendarEventPayloadForSport,
  computeAvgPaceMinPerKm,
  normalizeSportType,
  sanitizeRoutePoints,
} from '../lib/sportUtils';

const BASE_STORAGE_KEYS = {
  PREFS: 'chronolife_prefs_v1',
  MEDIA: 'chronolife_media_v1',
  NUTRITION: 'chronolife_nutrition_v1',
  PETS: 'chronolife_pets_v1',
  MEDICAL: 'chronolife_medical_v1',
  MEDS: 'chronolife_meds_v1',
  EVENTS: 'chronolife_events_v1',
  EVENT_REMINDERS: 'chronolife_event_reminders_v1',
  NOTES: 'chronolife_notes_v1',
  DREAMS: 'chronolife_dreams_v1',
  MUSIC: 'chronolife_music_v1',
  SPORTS: 'chronolife_sports_v1',
} as const;

const LRU_ACCOUNTS_KEY = 'notomee_cached_accounts_lru_v1';
const MAX_CACHED_ACCOUNTS = 2;

export const ALL_MODULE_IDS: ModuleId[] = [
  'notes',
  'calendar',
  'media',
  'nutrition',
  'pet',
  'dream',
  'music',
  'sport',
];

export const DEFAULT_ENABLED_MODULES: ModuleId[] = [
  'notes',
  'calendar',
  'media',
  'nutrition',
  'pet',
];

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'light',
  language: 'id',
  enabledModules: [...DEFAULT_ENABLED_MODULES],
  defaultCalorieGoal: 2100,
  defaultSugarLimit: 36,
  weightUnit: 'kg',
};

function normalizeUserScope(userId?: string | null): string {
  const normalized = typeof userId === 'string' ? userId.trim() : '';
  return normalized || 'guest';
}

export function getScopedStorageKeys(userId?: string | null) {
  const suffix = normalizeUserScope(userId);
  return {
    PREFS: `${BASE_STORAGE_KEYS.PREFS}_${suffix}`,
    MEDIA: `${BASE_STORAGE_KEYS.MEDIA}_${suffix}`,
    NUTRITION: `${BASE_STORAGE_KEYS.NUTRITION}_${suffix}`,
    PETS: `${BASE_STORAGE_KEYS.PETS}_${suffix}`,
    MEDICAL: `${BASE_STORAGE_KEYS.MEDICAL}_${suffix}`,
    MEDS: `${BASE_STORAGE_KEYS.MEDS}_${suffix}`,
    EVENTS: `${BASE_STORAGE_KEYS.EVENTS}_${suffix}`,
    EVENT_REMINDERS: `${BASE_STORAGE_KEYS.EVENT_REMINDERS}_${suffix}`,
    NOTES: `${BASE_STORAGE_KEYS.NOTES}_${suffix}`,
    DREAMS: `${BASE_STORAGE_KEYS.DREAMS}_${suffix}`,
    MUSIC: `${BASE_STORAGE_KEYS.MUSIC}_${suffix}`,
    SPORTS: `${BASE_STORAGE_KEYS.SPORTS}_${suffix}`,
  };
}

export function getPrefsStorageKey(userId?: string | null): string {
  return getScopedStorageKeys(userId).PREFS;
}

function normalizePreferences(raw: Partial<UserPreferences> | null | undefined): UserPreferences {
  const rawTheme = raw?.theme as string | undefined;
  const mappedTheme =
    rawTheme === 'roast' || rawTheme === 'roast-dark' || rawTheme === 'dark'
      ? 'dark-coffee'
      : rawTheme;
  const validThemes: ThemeMode[] = ['light', 'dark-coffee', 'christmas'];
  const theme: ThemeMode =
    mappedTheme && validThemes.includes(mappedTheme as ThemeMode)
      ? (mappedTheme as ThemeMode)
      : 'light';

  const rawModules = Array.isArray(raw?.enabledModules) ? raw.enabledModules : [];
  const validModules = Array.from(
    new Set(rawModules.filter((m): m is ModuleId => ALL_MODULE_IDS.includes(m as ModuleId)))
  );

  return {
    theme,
    language: 'id',
    enabledModules: validModules.length > 0 ? validModules : [...DEFAULT_ENABLED_MODULES],
    defaultCalorieGoal: Number(raw?.defaultCalorieGoal) || DEFAULT_PREFERENCES.defaultCalorieGoal,
    defaultSugarLimit: Number(raw?.defaultSugarLimit) || DEFAULT_PREFERENCES.defaultSugarLimit,
    weightUnit: raw?.weightUnit === 'lbs' ? 'lbs' : 'kg',
  };
}

function readLruAccountIds(): string[] {
  try {
    const raw = localStorage.getItem(LRU_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(
        parsed
          .map((id) => (typeof id === 'string' ? id.trim() : ''))
          .filter((id) => Boolean(id) && id !== 'guest')
      )
    );
  } catch {
    return [];
  }
}

function removeScopedCacheForAccount(accountId: string) {
  const cleanId = accountId.trim();
  if (!cleanId) return;
  const scoped = getScopedStorageKeys(cleanId);
  for (const key of Object.values(scoped)) {
    try {
      localStorage.removeItem(key);
    } catch (e) {
      console.warn(`Failed to remove cached key: ${key}`, e);
    }
  }
}

function removeLegacyGlobalCache() {
  for (const legacyKey of Object.values(BASE_STORAGE_KEYS)) {
    try {
      localStorage.removeItem(legacyKey);
    } catch {
      // Ignore legacy cleanup failures
    }
  }
}

function registerAccountCacheLru(activeUserId: string) {
  const cleanId = typeof activeUserId === 'string' ? activeUserId.trim() : '';
  if (!cleanId || cleanId === 'guest') return;

  removeLegacyGlobalCache();

  const currentList = readLruAccountIds();
  const nextList = [cleanId, ...currentList.filter((id) => id !== cleanId)];
  const keptIds = nextList.slice(0, MAX_CACHED_ACCOUNTS);
  const evictedIds = nextList.slice(MAX_CACHED_ACCOUNTS);

  try {
    localStorage.setItem(LRU_ACCOUNTS_KEY, JSON.stringify(keptIds));
  } catch (e) {
    console.error(`Failed to persist LRU account list: ${LRU_ACCOUNTS_KEY}`, e);
  }

  for (const evictedId of evictedIds) {
    removeScopedCacheForAccount(evictedId);
  }
}

function evictOldestCachedAccount(activeUserId?: string | null): boolean {
  const cleanActive = typeof activeUserId === 'string' ? activeUserId.trim() : '';
  const currentList = readLruAccountIds();
  const oldestOtherId = [...currentList].reverse().find((id) => id !== cleanActive);
  if (!oldestOtherId) return false;

  removeScopedCacheForAccount(oldestOtherId);
  const remaining = currentList.filter((id) => id !== oldestOtherId);
  try {
    localStorage.setItem(LRU_ACCOUNTS_KEY, JSON.stringify(remaining));
  } catch {
    // Ignore LRU metadata write failure during quota cleanup
  }
  return true;
}

function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  );
}

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch (e) {
    console.error(`Failed to parse stored key: ${key}`, e);
    return fallback;
  }
}

function saveStored<T>(key: string, value: T, activeUserId?: string | null) {
  let serialized: string;
  try {
    serialized = JSON.stringify(value);
  } catch (e) {
    console.error(`Failed to serialize key: ${key}`, e);
    return;
  }

  try {
    localStorage.setItem(key, serialized);
  } catch (e) {
    if (isQuotaExceededError(e)) {
      const evicted = evictOldestCachedAccount(activeUserId);
      if (evicted) {
        try {
          localStorage.setItem(key, serialized);
          return;
        } catch (retryErr) {
          console.error(`Failed to persist key after LRU eviction: ${key}`, retryErr);
          return;
        }
      }
    }
    console.error(`Failed to persist key: ${key}`, e);
  }
}

export interface CloudToastNotice {
  id: number;
  type: 'success' | 'error';
  message: string;
  detail?: string;
}

export interface CloudSyncResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
  code?: string;
}

function generateClientId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const STANDARD_UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeEntityUuid(rawId: unknown): string {
  const raw = typeof rawId === 'string' ? rawId.trim() : '';
  if (!raw) return generateUuid();
  if (STANDARD_UUID_REGEX.test(raw)) return raw;
  const stripped = raw.replace(/^(note|dream)-/i, '');
  if (STANDARD_UUID_REGEX.test(stripped)) return stripped;
  return generateUuid();
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function sanitizeNullableDate(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) return trimmed.slice(0, 10);
  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return null;
}

function sanitizeRequiredDate(val: unknown, fallback?: string): string {
  return sanitizeNullableDate(val) ?? fallback ?? todayIsoDate();
}

function sanitizeIsoTimestamp(val: unknown): string {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed && !Number.isNaN(Date.parse(trimmed))) {
      return trimmed;
    }
  }
  return new Date().toISOString();
}

function sanitizeNullableText(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return trimmed ? trimmed : null;
}

function formatSupabaseError(err: unknown): { formatted: string; code?: string; message: string } {
  if (!err || typeof err !== 'object') {
    const msg = String(err || 'Terjadi kesalahan tidak dikenal saat menyimpan ke Supabase.');
    return { formatted: msg, message: msg };
  }
  const e = err as { message?: string; code?: string; details?: string; hint?: string };
  const code = e.code ? String(e.code).trim() : undefined;
  const message = e.message ? String(e.message).trim() : 'Gagal menyimpan data ke Supabase.';
  const details = e.details ? String(e.details).trim() : '';
  const hint = e.hint ? String(e.hint).trim() : '';
  const extra = details && details !== message ? ` (${details})` : hint ? ` (${hint})` : '';
  const formatted = code ? `[${code}] ${message}${extra}` : `${message}${extra}`;
  return { formatted, code, message };
}

// --- Supabase Row Mappers (with explicit Number(...) conversion for NUMERIC columns) ---

function mapMediaRow(row: any): MediaItem {
  return {
    id: String(row.id),
    title: String(row.title ?? ''),
    type: row.type,
    status: row.status,
    releaseDate: row.release_date ?? undefined,
    rating: Number(row.rating ?? 0),
    posterUrl: row.poster_url ?? undefined,
    genres: Array.isArray(row.genres) ? row.genres : [],
    notes: row.notes ?? undefined,
    seriesDetails: row.series_details
      ? {
          totalSeasons: Number(row.series_details.totalSeasons ?? 1),
          totalEpisodes: Number(row.series_details.totalEpisodes ?? 1),
          currentSeason: Number(row.series_details.currentSeason ?? 1),
          currentEpisode: Number(row.series_details.currentEpisode ?? 0),
        }
      : undefined,
    scheduledWatchDate: row.scheduled_watch_date ?? undefined,
    durationNotes: row.duration_notes
      ? {
          hours: Number(row.duration_notes.hours ?? 0),
          minutes: Number(row.duration_notes.minutes ?? 0),
          seconds: Number(row.duration_notes.seconds ?? 0),
        }
      : undefined,
    updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
  };
}

function mapMealRow(row: any): MealItem {
  return {
    id: String(row.id),
    mealType: row.meal_type,
    name: String(row.name ?? ''),
    calories: Number(row.calories ?? 0),
    sugarGrams: Number(row.sugar_grams ?? 0),
    proteinGrams: row.protein_grams != null ? Number(row.protein_grams) : undefined,
    carbsGrams: row.carbs_grams != null ? Number(row.carbs_grams) : undefined,
    fatGrams: row.fat_grams != null ? Number(row.fat_grams) : undefined,
    time: String(row.time ?? '12:00'),
  };
}

function mapNutritionLogs(
  logRows: any[],
  mealRows: any[],
  defaultCalorieGoal: number,
  defaultSugarLimit: number
): DailyNutritionLog[] {
  const mealsByDate = new Map<string, MealItem[]>();

  for (const mealRow of mealRows) {
    const dateKey = String(mealRow.date);
    const list = mealsByDate.get(dateKey) || [];
    list.push(mapMealRow(mealRow));
    mealsByDate.set(dateKey, list);
  }

  const seenDates = new Set<string>();
  const combined: DailyNutritionLog[] = logRows.map((row) => {
    const dateKey = String(row.date);
    seenDates.add(dateKey);
    return {
      date: dateKey,
      caloriesConsumed: Number(row.calories_consumed ?? 0),
      calorieGoal: Number(row.calorie_goal ?? defaultCalorieGoal),
      sugarGrams: Number(row.sugar_grams ?? 0),
      sugarLimitGrams: Number(row.sugar_limit_grams ?? defaultSugarLimit),
      weightKg: row.weight_kg != null ? Number(row.weight_kg) : undefined,
      waterMl: Number(row.water_ml ?? 0),
      notes: row.notes ?? undefined,
      meals: mealsByDate.get(dateKey) || [],
    };
  });

  // Include any date that has meal_items without a daily_nutrition_logs parent row
  for (const [dateKey, meals] of mealsByDate.entries()) {
    if (!seenDates.has(dateKey)) {
      const caloriesConsumed = meals.reduce((sum, m) => sum + Number(m.calories || 0), 0);
      const sugarGrams = meals.reduce((sum, m) => sum + Number(m.sugarGrams || 0), 0);
      combined.push({
        date: dateKey,
        caloriesConsumed,
        calorieGoal: defaultCalorieGoal,
        sugarGrams,
        sugarLimitGrams: defaultSugarLimit,
        waterMl: 0,
        meals,
      });
    }
  }

  return combined.sort((a, b) => b.date.localeCompare(a.date));
}

function mapPetRow(row: any): PetProfile {
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    species: row.species,
    breed: String(row.breed ?? ''),
    birthDate: String(row.birth_date ?? ''),
    gender: row.gender,
    weightKg: Number(row.weight_kg ?? 0),
    microchipId: row.microchip_id ?? undefined,
    avatarUrl: row.avatar_url ?? undefined,
    allergies: Array.isArray(row.allergies) ? row.allergies : [],
    dietaryNotes: row.dietary_notes ?? undefined,
    vetClinicName: row.vet_clinic_name ?? undefined,
    emergencyContact: row.emergency_contact ?? undefined,
  };
}

function mapMedicalRecordRow(row: any): PetMedicalRecord {
  return {
    id: String(row.id),
    petId: String(row.pet_id),
    type: row.type,
    title: String(row.title ?? ''),
    date: String(row.date ?? ''),
    nextDueDate: row.next_due_date ?? undefined,
    clinicName: row.clinic_name ?? undefined,
    veterinarian: row.veterinarian ?? undefined,
    cost: row.cost != null ? Number(row.cost) : undefined,
    notes: row.notes ?? undefined,
    completed: Boolean(row.completed ?? true),
  };
}

function mapMedicationRow(row: any): PetMedication {
  return {
    id: String(row.id),
    petId: String(row.pet_id),
    name: String(row.name ?? ''),
    dosage: String(row.dosage ?? ''),
    frequency: String(row.frequency ?? ''),
    startDate: String(row.start_date ?? ''),
    endDate: row.end_date ?? undefined,
    isActive: Boolean(row.is_active ?? true),
    notes: row.notes ?? undefined,
  };
}

function loadEventRemindersMap(userId?: string | null): Record<string, number | null> {
  return loadStored<Record<string, number | null>>(
    getScopedStorageKeys(userId).EVENT_REMINDERS,
    {}
  );
}

function saveEventReminder(
  eventId: string,
  reminderMinutes: number | null | undefined,
  userId?: string | null
) {
  const key = getScopedStorageKeys(userId).EVENT_REMINDERS;
  const map = loadEventRemindersMap(userId);
  if (reminderMinutes === undefined) {
    delete map[eventId];
  } else {
    map[eventId] = reminderMinutes;
  }
  saveStored(key, map, userId);
}

function mapEventRow(row: any, remindersMap?: Record<string, number | null>): CalendarEvent {
  const id = String(row.id);
  const storedReminder =
    row.reminder_minutes !== undefined
      ? (row.reminder_minutes as number | null)
      : remindersMap && Object.prototype.hasOwnProperty.call(remindersMap, id)
      ? remindersMap[id]
      : undefined;

  return {
    id,
    title: String(row.title ?? ''),
    date: String(row.date ?? ''),
    time: row.time ?? undefined,
    category: row.category,
    description: row.description ?? undefined,
    relatedId: row.related_id ?? undefined,
    isCompleted: row.is_completed != null ? Boolean(row.is_completed) : undefined,
    reminderMinutes: storedReminder,
  };
}

const VALID_NOTE_CATEGORIES: NoteCategory[] = ['idea', 'project', 'personal', 'research', 'archive'];

function normalizeNoteFootnotes(raw: unknown): FootnoteItem[] {
  if (Array.isArray(raw)) {
    return raw.map((fn: any, idx: number) => ({
      id: String(fn?.id || `fn-${idx + 1}`),
      index: Number(fn?.index ?? idx + 1) || idx + 1,
      label: String(fn?.label ?? ''),
      content: String(fn?.content ?? ''),
    }));
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? normalizeNoteFootnotes(parsed) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function normalizeNoteCategory(val: unknown): NoteCategory {
  return VALID_NOTE_CATEGORIES.includes(val as NoteCategory) ? (val as NoteCategory) : 'personal';
}

function normalizeDreamLucidityLevel(val: unknown, fallbackScore?: unknown): DreamLucidityLevel {
  if (val === 'biasa' || val === 'semi' || val === 'lucid') {
    return val;
  }
  const numeric = Number(val ?? fallbackScore);
  if (Number.isFinite(numeric)) {
    if (numeric >= 4) return 'lucid';
    if (numeric >= 2) return 'semi';
  }
  return 'biasa';
}

function normalizeLocalNoteItem(raw: any): NoteItem {
  const now = new Date().toISOString();
  return {
    id: normalizeEntityUuid(raw?.id),
    title: String(raw?.title ?? ''),
    category: normalizeNoteCategory(raw?.category),
    content: String(raw?.content ?? ''),
    footnotes: normalizeNoteFootnotes(raw?.footnotes),
    isPinned: Boolean(raw?.isPinned ?? raw?.is_pinned ?? false),
    createdAt: String(raw?.createdAt || raw?.created_at || now),
    updatedAt: String(raw?.updatedAt || raw?.updated_at || raw?.createdAt || raw?.created_at || now),
  };
}

function normalizeLocalDreamLog(raw: any): DreamLog {
  const now = new Date().toISOString();
  const rawDate = sanitizeNullableDate(raw?.dreamDate ?? raw?.dream_date ?? raw?.date);
  const clarity = Math.min(
    5,
    Math.max(1, Math.round(Number(raw?.clarityLevel ?? raw?.clarity_level ?? raw?.clarityScore ?? 3) || 3))
  );
  const rawRating = Number(raw?.rating ?? 0);
  const rating = Number.isFinite(rawRating) ? Math.min(10, Math.max(0, rawRating)) : 0;

  return {
    id: normalizeEntityUuid(raw?.id),
    title: String(raw?.title ?? ''),
    story: String(raw?.story ?? raw?.description ?? ''),
    dreamDate: rawDate ?? undefined,
    rating,
    clarityLevel: clarity,
    lucidityLevel: normalizeDreamLucidityLevel(raw?.lucidityLevel ?? raw?.lucidity_level, raw?.lucidityScore),
    isRecurring: Boolean(raw?.isRecurring ?? raw?.is_recurring ?? false),
    isNightmare: Boolean(raw?.isNightmare ?? raw?.is_nightmare ?? false),
    tags: Array.isArray(rowOrRawTags(raw?.tags)) ? rowOrRawTags(raw?.tags) : [],
    privateNotes: sanitizeNullableText(raw?.privateNotes ?? raw?.private_notes ?? raw?.interpretationNotes) ?? undefined,
    createdAt: String(raw?.createdAt || raw?.created_at || now),
    updatedAt: String(raw?.updatedAt || raw?.updated_at || raw?.createdAt || raw?.created_at || now),
  };
}

function rowOrRawTags(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.map((t: any) => String(t).trim()).filter(Boolean) : [];
}

function mapNoteRow(row: any): NoteItem {
  return {
    id: String(row.id),
    title: String(row.title ?? ''),
    category: normalizeNoteCategory(row.category),
    content: String(row.content ?? ''),
    footnotes: normalizeNoteFootnotes(row.footnotes),
    isPinned: Boolean(row.is_pinned ?? false),
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
  };
}

function mapDreamRow(row: any): DreamLog {
  const clarity = Math.min(5, Math.max(1, Math.round(Number(row.clarity_level ?? 3) || 3)));
  const rawRating = Number(row.rating ?? 0);
  const rating = Number.isFinite(rawRating) ? Math.min(10, Math.max(0, rawRating)) : 0;

  return {
    id: String(row.id),
    title: String(row.title ?? ''),
    story: String(row.story ?? ''),
    dreamDate: sanitizeNullableDate(row.dream_date) ?? undefined,
    rating,
    clarityLevel: clarity,
    lucidityLevel: normalizeDreamLucidityLevel(row.lucidity_level),
    isRecurring: Boolean(row.is_recurring ?? false),
    isNightmare: Boolean(row.is_nightmare ?? false),
    tags: rowOrRawTags(row.tags),
    privateNotes: sanitizeNullableText(row.private_notes) ?? undefined,
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
  };
}

function mapMusicRow(row: any): MusicTrack {
  return {
    id: String(row.id),
    trackUri: String(row.track_uri ?? ''),
    title: String(row.title ?? ''),
    artist: String(row.artist ?? ''),
    album: String(row.album ?? ''),
    releaseDate: String(row.release_date ?? ''),
    durationMs: Number(row.duration_ms ?? 0),
    coverUrl: String(row.cover_url ?? ''),
    spotifyUrl: String(row.spotify_url ?? ''),
    playlists: Array.isArray(row.playlists) ? row.playlists : [],
    genres: Array.isArray(row.genres) ? row.genres : [],
    moodTags: Array.isArray(row.mood_tags) ? row.mood_tags : [],
    rating: Number(row.rating ?? 0),
    favoriteLyric: String(row.favorite_lyric ?? ''),
    memoryNotes: String(row.memory_notes ?? ''),
    isPinned: Boolean(row.is_pinned ?? false),
    addedAt: String(row.added_at ?? row.created_at ?? ''),
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
  };
}

function normalizeSportSource(val: unknown): 'gps' | 'manual' {
  if (val === 'gps') return 'gps';
  return 'manual';
}

function normalizeLocalSportActivity(raw: any): SportActivity {
  const now = new Date().toISOString();
  const sportType = normalizeSportType(raw?.sportType ?? raw?.sport_type);
  const durationSeconds = Math.max(0, Math.round(Number(raw?.durationSeconds ?? raw?.duration_seconds ?? 0) || 0));
  const rawDistance = Number(raw?.distanceKm ?? raw?.distance_km ?? 0);
  const distanceKm = Number.isFinite(rawDistance) && rawDistance > 0
    ? Math.round(rawDistance * 1000) / 1000
    : 0;
  const rawPace = raw?.avgPaceMinPerKm ?? raw?.avg_pace_min_per_km;
  const avgPaceMinPerKm =
    distanceKm > 0
      ? rawPace != null && Number.isFinite(Number(rawPace)) && Number(rawPace) > 0
        ? Math.round(Number(rawPace) * 100) / 100
        : computeAvgPaceMinPerKm(distanceKm, durationSeconds)
      : null;

  return {
    id: String(raw?.id || generateClientId('sport')),
    sportType,
    title: String(raw?.title ?? '').trim() || 'Aktivitas Olahraga',
    activityDate: sanitizeRequiredDate(raw?.activityDate ?? raw?.activity_date),
    startTime: String(raw?.startTime ?? raw?.start_time ?? '06:00').trim() || '06:00',
    durationSeconds,
    distanceKm,
    avgPaceMinPerKm,
    caloriesBurned: Math.max(0, Math.round(Number(raw?.caloriesBurned ?? raw?.calories_burned ?? 0) || 0)),
    notes: sanitizeNullableText(raw?.notes) ?? undefined,
    routePoints: sanitizeRoutePoints(raw?.routePoints ?? raw?.route_points),
    source: normalizeSportSource(raw?.source),
    createdAt: sanitizeIsoTimestamp(raw?.createdAt ?? raw?.created_at ?? now),
    updatedAt: sanitizeIsoTimestamp(raw?.updatedAt ?? raw?.updated_at ?? raw?.createdAt ?? raw?.created_at ?? now),
  };
}

function mapSportActivityRow(row: any): SportActivity {
  return normalizeLocalSportActivity(row);
}

// --- Supabase Payload Builders (Client TS -> PostgreSQL columns strictly matching supabase_schema.sql) ---

function toMediaDbRow(item: MediaItem, userId: string) {
  const cleanSeriesDetails =
    item.type === 'series' && item.seriesDetails
      ? {
          totalSeasons: Math.max(1, Number(item.seriesDetails.totalSeasons ?? 1) || 1),
          totalEpisodes: Math.max(1, Number(item.seriesDetails.totalEpisodes ?? 1) || 1),
          currentSeason: Math.max(1, Number(item.seriesDetails.currentSeason ?? 1) || 1),
          currentEpisode: Math.max(0, Number(item.seriesDetails.currentEpisode ?? 0) || 0),
        }
      : null;

  const cleanDurationNotes = item.durationNotes
    ? {
        hours: Math.max(0, Number(item.durationNotes.hours ?? 0) || 0),
        minutes: Math.max(0, Number(item.durationNotes.minutes ?? 0) || 0),
        seconds: Math.max(0, Number(item.durationNotes.seconds ?? 0) || 0),
      }
    : null;

  const validType = item.type === 'series' ? 'series' : 'movie';
  const validStatus = (['watchlist', 'watching', 'completed', 'dropped'] as const).includes(item.status)
    ? item.status
    : 'watchlist';
  const rawRating = Number(item.rating ?? 0);
  const cleanRating = Number.isFinite(rawRating)
    ? Math.round(Math.min(10, Math.max(0, rawRating)) * 10) / 10
    : 0;

  return {
    id: String(item.id),
    user_id: userId,
    title: String(item.title ?? '').trim() || 'Tanpa Judul',
    type: validType,
    status: validStatus,
    release_date: sanitizeNullableDate(item.releaseDate),
    rating: cleanRating,
    poster_url: sanitizeNullableText(item.posterUrl),
    genres: Array.isArray(item.genres) ? item.genres.map((g) => String(g).trim()).filter(Boolean) : [],
    notes: sanitizeNullableText(item.notes),
    series_details: cleanSeriesDetails,
    scheduled_watch_date: sanitizeNullableDate(item.scheduledWatchDate),
    duration_notes: cleanDurationNotes,
    updated_at: sanitizeIsoTimestamp(item.updatedAt),
  };
}

function toNutritionLogDbRow(log: DailyNutritionLog, userId: string) {
  const cleanDate = sanitizeRequiredDate(log.date);
  return {
    id: `${userId}_${cleanDate}`,
    user_id: userId,
    date: cleanDate,
    calories_consumed: Math.max(0, Math.round(Number(log.caloriesConsumed ?? 0) || 0)),
    calorie_goal: Math.max(0, Math.round(Number(log.calorieGoal ?? 2100) || 2100)),
    sugar_grams: Math.max(0, Math.round((Number(log.sugarGrams ?? 0) || 0) * 10) / 10),
    sugar_limit_grams: Math.max(0, Math.round((Number(log.sugarLimitGrams ?? 36) || 36) * 10) / 10),
    weight_kg:
      log.weightKg != null && Number.isFinite(Number(log.weightKg))
        ? Math.min(999.99, Math.max(0, Math.round(Number(log.weightKg) * 100) / 100))
        : null,
    water_ml: Math.max(0, Math.round(Number(log.waterMl ?? 0) || 0)),
    notes: sanitizeNullableText(log.notes),
    updated_at: new Date().toISOString(),
  };
}

function toMealDbRow(meal: MealItem, dateStr: string, userId: string) {
  const validMealType = (['breakfast', 'lunch', 'dinner', 'snack'] as const).includes(meal.mealType)
    ? meal.mealType
    : 'snack';
  return {
    id: String(meal.id),
    user_id: userId,
    date: sanitizeRequiredDate(dateStr),
    meal_type: validMealType,
    name: String(meal.name ?? '').trim() || 'Makanan',
    calories: Math.max(0, Math.round(Number(meal.calories ?? 0) || 0)),
    sugar_grams: Math.max(0, Math.round((Number(meal.sugarGrams ?? 0) || 0) * 10) / 10),
    protein_grams:
      meal.proteinGrams != null && Number.isFinite(Number(meal.proteinGrams))
        ? Math.max(0, Math.round(Number(meal.proteinGrams) * 10) / 10)
        : null,
    carbs_grams:
      meal.carbsGrams != null && Number.isFinite(Number(meal.carbsGrams))
        ? Math.max(0, Math.round(Number(meal.carbsGrams) * 10) / 10)
        : null,
    fat_grams:
      meal.fatGrams != null && Number.isFinite(Number(meal.fatGrams))
        ? Math.max(0, Math.round(Number(meal.fatGrams) * 10) / 10)
        : null,
    time: String(meal.time ?? '12:00').trim() || '12:00',
  };
}

function toPetDbRow(pet: PetProfile, userId: string) {
  const validSpecies = (['dog', 'cat', 'bird', 'rabbit', 'other'] as const).includes(pet.species)
    ? pet.species
    : 'other';
  const validGender = pet.gender === 'female' ? 'female' : 'male';
  const rawWeight = Number(pet.weightKg ?? 0);
  const cleanWeight = Number.isFinite(rawWeight)
    ? Math.min(999.99, Math.max(0, Math.round(rawWeight * 100) / 100))
    : 0;

  return {
    id: String(pet.id),
    user_id: userId,
    name: String(pet.name ?? '').trim() || 'Hewan Peliharaan',
    species: validSpecies,
    breed: String(pet.breed ?? '').trim(),
    birth_date: sanitizeRequiredDate(pet.birthDate),
    gender: validGender,
    weight_kg: cleanWeight,
    microchip_id: sanitizeNullableText(pet.microchipId),
    avatar_url: sanitizeNullableText(pet.avatarUrl),
    allergies: Array.isArray(pet.allergies) ? pet.allergies.map((a) => String(a).trim()).filter(Boolean) : [],
    dietary_notes: sanitizeNullableText(pet.dietaryNotes),
    vet_clinic_name: sanitizeNullableText(pet.vetClinicName),
    emergency_contact: sanitizeNullableText(pet.emergencyContact),
    updated_at: new Date().toISOString(),
  };
}

function toMedicalRecordDbRow(record: PetMedicalRecord, userId: string) {
  const validType = (
    ['vaccine', 'checkup', 'medication', 'surgery', 'deworming', 'grooming', 'lab', 'observation'] as const
  ).includes(record.type)
    ? record.type
    : 'checkup';

  return {
    id: String(record.id),
    user_id: userId,
    pet_id: String(record.petId),
    type: validType,
    title: String(record.title ?? '').trim() || 'Catatan Medis',
    date: sanitizeRequiredDate(record.date),
    next_due_date: sanitizeNullableDate(record.nextDueDate),
    clinic_name: sanitizeNullableText(record.clinicName),
    veterinarian: sanitizeNullableText(record.veterinarian),
    cost:
      record.cost != null && Number.isFinite(Number(record.cost))
        ? Math.min(999999.99, Math.max(0, Math.round(Number(record.cost) * 100) / 100))
        : null,
    notes: sanitizeNullableText(record.notes),
    completed: Boolean(record.completed ?? true),
  };
}

function toMedicationDbRow(med: PetMedication, userId: string) {
  return {
    id: String(med.id),
    user_id: userId,
    pet_id: String(med.petId),
    name: String(med.name ?? '').trim() || 'Obat',
    dosage: String(med.dosage ?? '').trim(),
    frequency: String(med.frequency ?? '').trim(),
    start_date: sanitizeRequiredDate(med.startDate),
    end_date: sanitizeNullableDate(med.endDate),
    is_active: Boolean(med.isActive ?? true),
    notes: sanitizeNullableText(med.notes),
  };
}

function toEventDbRow(evt: CalendarEvent, userId: string) {
  const validCategory = (['media', 'nutrition', 'pet', 'personal'] as const).includes(evt.category)
    ? evt.category
    : 'personal';
  return {
    id: String(evt.id),
    user_id: userId,
    title: String(evt.title ?? '').trim() || 'Acara',
    date: sanitizeRequiredDate(evt.date),
    time: sanitizeNullableText(evt.time),
    category: validCategory,
    description: sanitizeNullableText(evt.description),
    related_id: sanitizeNullableText(evt.relatedId),
    is_completed: Boolean(evt.isCompleted ?? false),
  };
}

function toNoteDbRow(note: NoteItem, userId: string) {
  return {
    id: normalizeEntityUuid(note.id),
    user_id: userId,
    title: String(note.title ?? '').trim() || 'Catatan Tanpa Judul',
    category: normalizeNoteCategory(note.category),
    content: String(note.content ?? ''),
    footnotes: normalizeNoteFootnotes(note.footnotes),
    is_pinned: Boolean(note.isPinned),
    created_at: sanitizeIsoTimestamp(note.createdAt),
    updated_at: sanitizeIsoTimestamp(note.updatedAt),
  };
}

function toDreamDbRow(dream: DreamLog, userId: string) {
  const clarity = Math.min(5, Math.max(1, Math.round(Number(dream.clarityLevel ?? 3) || 3)));
  const rawRating = Number(dream.rating ?? 0);
  const cleanRating = Number.isFinite(rawRating)
    ? Math.round(Math.min(10, Math.max(0, rawRating)) * 10) / 10
    : 0;

  return {
    id: normalizeEntityUuid(dream.id),
    user_id: userId,
    title: String(dream.title ?? '').trim() || 'Mimpi Tanpa Judul',
    story: String(dream.story ?? ''),
    dream_date: sanitizeNullableDate(dream.dreamDate),
    rating: cleanRating,
    clarity_level: clarity,
    lucidity_level: normalizeDreamLucidityLevel(dream.lucidityLevel),
    is_recurring: Boolean(dream.isRecurring),
    is_nightmare: Boolean(dream.isNightmare),
    tags: Array.isArray(dream.tags) ? dream.tags.map((t) => String(t).trim()).filter(Boolean) : [],
    private_notes: sanitizeNullableText(dream.privateNotes),
    created_at: sanitizeIsoTimestamp(dream.createdAt),
    updated_at: sanitizeIsoTimestamp(dream.updatedAt),
  };
}

function toMusicDbRow(track: MusicTrack, userId: string) {
  const rawRating = Number(track.rating ?? 0);
  const cleanRating = Number.isFinite(rawRating)
    ? Math.round(Math.min(10, Math.max(0, rawRating)) * 10) / 10
    : 0;
  return {
    id: String(track.id),
    user_id: userId,
    track_uri: sanitizeNullableText(track.trackUri),
    title: String(track.title ?? '').trim() || 'Untitled Track',
    artist: String(track.artist ?? '').trim() || 'Unknown Artist',
    album: sanitizeNullableText(track.album),
    release_date: sanitizeNullableText(track.releaseDate),
    duration_ms: Math.max(0, Math.round(Number(track.durationMs ?? 0) || 0)),
    cover_url: sanitizeNullableText(track.coverUrl),
    spotify_url: sanitizeNullableText(track.spotifyUrl),
    playlists: Array.isArray(track.playlists) ? track.playlists.map((p) => String(p).trim()).filter(Boolean) : [],
    genres: Array.isArray(track.genres) ? track.genres.map((g) => String(g).trim()).filter(Boolean) : [],
    mood_tags: Array.isArray(track.moodTags) ? track.moodTags.map((m) => String(m).trim()).filter(Boolean) : [],
    rating: cleanRating,
    favorite_lyric: sanitizeNullableText(track.favoriteLyric),
    memory_notes: sanitizeNullableText(track.memoryNotes),
    is_pinned: Boolean(track.isPinned),
    added_at: sanitizeNullableText(track.addedAt),
    created_at: sanitizeIsoTimestamp(track.createdAt),
    updated_at: sanitizeIsoTimestamp(track.updatedAt),
  };
}

function toSportActivityDbRow(act: SportActivity, userId: string) {
  const cleanDistance = Math.max(0, Math.round((Number(act.distanceKm ?? 0) || 0) * 1000) / 1000);
  const cleanDuration = Math.max(0, Math.round(Number(act.durationSeconds ?? 0) || 0));
  const cleanPace =
    cleanDistance > 0
      ? act.avgPaceMinPerKm != null && Number.isFinite(Number(act.avgPaceMinPerKm)) && Number(act.avgPaceMinPerKm) > 0
        ? Math.round(Number(act.avgPaceMinPerKm) * 100) / 100
        : computeAvgPaceMinPerKm(cleanDistance, cleanDuration)
      : null;

  return {
    id: String(act.id),
    user_id: userId,
    sport_type: normalizeSportType(act.sportType),
    title: String(act.title ?? '').trim() || 'Aktivitas Olahraga',
    activity_date: sanitizeRequiredDate(act.activityDate),
    start_time: String(act.startTime ?? '06:00').trim() || '06:00',
    duration_seconds: cleanDuration,
    distance_km: cleanDistance,
    avg_pace_min_per_km: cleanPace,
    calories_burned: Math.max(0, Math.round(Number(act.caloriesBurned ?? 0) || 0)),
    notes: sanitizeNullableText(act.notes),
    route_points: sanitizeRoutePoints(act.routePoints),
    source: normalizeSportSource(act.source),
    created_at: sanitizeIsoTimestamp(act.createdAt),
    updated_at: sanitizeIsoTimestamp(act.updatedAt),
  };
}

export function useStorage(userId?: string | null, forceWarmPaperDom = false) {
  const activeAccountScope = normalizeUserScope(userId);
  const scopedKeys = getScopedStorageKeys(userId);

  const [preferences, setPreferencesState] = useState<UserPreferences>(() =>
    normalizePreferences(loadStored<Partial<UserPreferences>>(scopedKeys.PREFS, DEFAULT_PREFERENCES))
  );

  const [mediaItems, setMediaItemsState] = useState<MediaItem[]>(() =>
    loadStored<MediaItem[]>(scopedKeys.MEDIA, [])
  );

  const [nutritionLogs, setNutritionLogsState] = useState<DailyNutritionLog[]>(() =>
    loadStored<DailyNutritionLog[]>(scopedKeys.NUTRITION, [])
  );

  const [pets, setPetsState] = useState<PetProfile[]>(() =>
    loadStored<PetProfile[]>(scopedKeys.PETS, [])
  );

  const [medicalRecords, setMedicalRecordsState] = useState<PetMedicalRecord[]>(() =>
    loadStored<PetMedicalRecord[]>(scopedKeys.MEDICAL, [])
  );

  const [medications, setMedicationsState] = useState<PetMedication[]>(() =>
    loadStored<PetMedication[]>(scopedKeys.MEDS, [])
  );

  const [calendarEvents, setCalendarEventsState] = useState<CalendarEvent[]>(() =>
    loadStored<CalendarEvent[]>(scopedKeys.EVENTS, [])
  );

  const [notes, setNotesState] = useState<NoteItem[]>(() =>
    loadStored<any[]>(scopedKeys.NOTES, []).map(normalizeLocalNoteItem)
  );

  const [dreamLogs, setDreamLogsState] = useState<DreamLog[]>(() =>
    loadStored<any[]>(scopedKeys.DREAMS, []).map(normalizeLocalDreamLog)
  );

  const [musicTracks, setMusicTracksState] = useState<MusicTrack[]>(() =>
    loadStored<MusicTrack[]>(scopedKeys.MUSIC, [])
  );

  const [sportActivities, setSportActivitiesState] = useState<SportActivity[]>(() =>
    loadStored<any[]>(scopedKeys.SPORTS, []).map(normalizeLocalSportActivity)
  );

  const prefsRef = useRef(preferences);
  prefsRef.current = preferences;
  const mediaItemsRef = useRef(mediaItems);
  mediaItemsRef.current = mediaItems;
  const nutritionLogsRef = useRef(nutritionLogs);
  nutritionLogsRef.current = nutritionLogs;
  const petsRef = useRef(pets);
  petsRef.current = pets;
  const medicalRecordsRef = useRef(medicalRecords);
  medicalRecordsRef.current = medicalRecords;
  const medicationsRef = useRef(medications);
  medicationsRef.current = medications;
  const calendarEventsRef = useRef(calendarEvents);
  calendarEventsRef.current = calendarEvents;
  const notesRef = useRef(notes);
  notesRef.current = notes;
  const dreamLogsRef = useRef(dreamLogs);
  dreamLogsRef.current = dreamLogs;
  const musicTracksRef = useRef(musicTracks);
  musicTracksRef.current = musicTracks;
  const sportActivitiesRef = useRef(sportActivities);
  sportActivitiesRef.current = sportActivities;

  const canSyncCloud = Boolean(isSupabaseConfigured && supabase && userId);

  const [cloudToast, setCloudToast] = useState<CloudToastNotice | null>(null);
  const cloudToastTimerRef = useRef<number | null>(null);

  const dismissCloudToast = useCallback(() => {
    if (cloudToastTimerRef.current !== null) {
      window.clearTimeout(cloudToastTimerRef.current);
      cloudToastTimerRef.current = null;
    }
    setCloudToast(null);
  }, []);

  const showCloudToast = useCallback(
    (type: 'success' | 'error', message: string, detail?: string) => {
      if (cloudToastTimerRef.current !== null) {
        window.clearTimeout(cloudToastTimerRef.current);
      }
      const nextId = Date.now() + Math.floor(Math.random() * 1000);
      setCloudToast({ id: nextId, type, message, detail });
      const durationMs = type === 'error' ? 7500 : 2800;
      cloudToastTimerRef.current = window.setTimeout(() => {
        setCloudToast((prev) => (prev?.id === nextId ? null : prev));
        cloudToastTimerRef.current = null;
      }, durationMs);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (cloudToastTimerRef.current !== null) {
        window.clearTimeout(cloudToastTimerRef.current);
      }
    };
  }, []);

  const resolveCloudSession = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase || !userId) return null;
    try {
      const { data, error } = await supabase.auth.getSession();
      if (!error && data?.session?.user?.id) {
        return { client: supabase, uid: data.session.user.id };
      }
      const { data: userData, error: userErr } = await supabase.auth.getUser();
      if (!userErr && userData?.user?.id) {
        return { client: supabase, uid: userData.user.id };
      }
    } catch {
      // Fallback to active userId
    }
    return { client: supabase, uid: userId };
  }, [userId]);

  const executeCloudWrite = useCallback(
    async (
      label: string,
      op: (ctx: { client: NonNullable<typeof supabase>; uid: string }) => PromiseLike<{ error: any }>,
      options?: { silentSuccessToast?: boolean }
    ): Promise<CloudSyncResult> => {
      const ctx = await resolveCloudSession();
      if (!ctx) {
        return { success: true };
      }
      try {
        const { error } = await op(ctx);
        if (error) {
          const { formatted, code } = formatSupabaseError(error);
          console.warn(`Supabase ${label} failed:`, formatted, error);
          showCloudToast('error', 'Gagal menyimpan ke cloud', formatted);
          return { success: false, error: formatted, code };
        }
        if (!options?.silentSuccessToast) {
          showCloudToast('success', 'Tersimpan ke cloud');
        }
        return { success: true };
      } catch (err) {
        const { formatted, code } = formatSupabaseError(err);
        console.error(`Supabase ${label} exception:`, err);
        showCloudToast('error', 'Gagal menyimpan ke cloud', formatted);
        return { success: false, error: formatted, code };
      }
    },
    [resolveCloudSession, showCloudToast]
  );

  const loadedAccountScopeRef = useRef<string>(activeAccountScope);

  // Register active account in LRU cache (keep max 2 accounts and clean up legacy global keys)
  useEffect(() => {
    const cleanId = typeof userId === 'string' ? userId.trim() : '';
    if (cleanId && cleanId !== 'guest') {
      registerAccountCacheLru(cleanId);
    }
  }, [userId]);

  // Sync theme with HTML data-theme attribute and dark class (allow non-destructive Warm Paper lock)
  useEffect(() => {
    if (loadedAccountScopeRef.current !== activeAccountScope) return;
    const effectiveTheme: ThemeMode = forceWarmPaperDom ? 'light' : preferences.theme;
    document.documentElement.setAttribute('data-theme', effectiveTheme);
    if (effectiveTheme === 'dark-coffee' || effectiveTheme === 'christmas') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    saveStored(scopedKeys.PREFS, preferences, userId);
  }, [preferences, forceWarmPaperDom, scopedKeys.PREFS, activeAccountScope, userId]);

  // Immediately reset and reload all per-account states & refs when userId changes
  useEffect(() => {
    if (loadedAccountScopeRef.current === activeAccountScope) return;
    loadedAccountScopeRef.current = activeAccountScope;

    const nextKeys = getScopedStorageKeys(userId);
    const nextPrefs = normalizePreferences(
      loadStored<Partial<UserPreferences>>(nextKeys.PREFS, DEFAULT_PREFERENCES)
    );
    const nextMedia = loadStored<MediaItem[]>(nextKeys.MEDIA, []);
    const nextNutrition = loadStored<DailyNutritionLog[]>(nextKeys.NUTRITION, []);
    const nextPets = loadStored<PetProfile[]>(nextKeys.PETS, []);
    const nextMedical = loadStored<PetMedicalRecord[]>(nextKeys.MEDICAL, []);
    const nextMeds = loadStored<PetMedication[]>(nextKeys.MEDS, []);
    const nextEvents = loadStored<CalendarEvent[]>(nextKeys.EVENTS, []);
    const nextNotes = loadStored<any[]>(nextKeys.NOTES, []).map(normalizeLocalNoteItem);
    const nextDreams = loadStored<any[]>(nextKeys.DREAMS, []).map(normalizeLocalDreamLog);
    const nextMusic = loadStored<MusicTrack[]>(nextKeys.MUSIC, []);
    const nextSports = loadStored<any[]>(nextKeys.SPORTS, []).map(normalizeLocalSportActivity);

    prefsRef.current = nextPrefs;
    mediaItemsRef.current = nextMedia;
    nutritionLogsRef.current = nextNutrition;
    petsRef.current = nextPets;
    medicalRecordsRef.current = nextMedical;
    medicationsRef.current = nextMeds;
    calendarEventsRef.current = nextEvents;
    notesRef.current = nextNotes;
    dreamLogsRef.current = nextDreams;
    musicTracksRef.current = nextMusic;
    sportActivitiesRef.current = nextSports;

    setPreferencesState(nextPrefs);
    setMediaItemsState(nextMedia);
    setNutritionLogsState(nextNutrition);
    setPetsState(nextPets);
    setMedicalRecordsState(nextMedical);
    setMedicationsState(nextMeds);
    setCalendarEventsState(nextEvents);
    setNotesState(nextNotes);
    setDreamLogsState(nextDreams);
    setMusicTracksState(nextMusic);
    setSportActivitiesState(nextSports);
  }, [activeAccountScope, userId]);

  // Hydrate all user tables from Supabase when authenticated
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !userId) return;

    const client = supabase;
    const targetUserId = userId;
    const targetKeys = getScopedStorageKeys(targetUserId);
    let cancelled = false;

    (async () => {
      try {
        const [
          mediaRes,
          nutritionRes,
          mealsRes,
          petsRes,
          medicalRes,
          medsRes,
          eventsRes,
          notesRes,
          dreamsRes,
          musicRes,
          sportsRes,
        ] = await Promise.all([
          client.from('media_items').select('*').eq('user_id', targetUserId).order('updated_at', { ascending: false }),
          client.from('daily_nutrition_logs').select('*').eq('user_id', targetUserId).order('date', { ascending: false }),
          client.from('meal_items').select('*').eq('user_id', targetUserId).order('created_at', { ascending: true }),
          client.from('pet_profiles').select('*').eq('user_id', targetUserId).order('created_at', { ascending: true }),
          client.from('pet_medical_records').select('*').eq('user_id', targetUserId).order('date', { ascending: false }),
          client.from('pet_medications').select('*').eq('user_id', targetUserId).order('created_at', { ascending: false }),
          client.from('calendar_events').select('*').eq('user_id', targetUserId).order('date', { ascending: true }),
          client.from('notes').select('*').eq('user_id', targetUserId).order('updated_at', { ascending: false }),
          client.from('dreams').select('*').eq('user_id', targetUserId).order('dream_date', { ascending: false, nullsFirst: false }),
          client.from('music_tracks').select('*').eq('user_id', targetUserId).order('updated_at', { ascending: false }),
          client.from('sport_activities').select('*').eq('user_id', targetUserId).order('activity_date', { ascending: false }).order('created_at', { ascending: false }),
        ]);

        if (cancelled) return;

        if (mediaRes.error) {
          console.warn('Supabase fetch media_items note:', mediaRes.error.message);
        } else if (mediaRes.data) {
          const mapped = mediaRes.data.map(mapMediaRow);
          mediaItemsRef.current = mapped;
          setMediaItemsState(mapped);
          saveStored(targetKeys.MEDIA, mapped, targetUserId);
        }

        if (nutritionRes.error) {
          console.warn('Supabase fetch daily_nutrition_logs note:', nutritionRes.error.message);
        } else if (mealsRes.error) {
          console.warn('Supabase fetch meal_items note:', mealsRes.error.message);
        } else {
          const mapped = mapNutritionLogs(
            nutritionRes.data || [],
            mealsRes.data || [],
            prefsRef.current.defaultCalorieGoal,
            prefsRef.current.defaultSugarLimit
          );
          nutritionLogsRef.current = mapped;
          setNutritionLogsState(mapped);
          saveStored(targetKeys.NUTRITION, mapped, targetUserId);
        }

        if (petsRes.error) {
          console.warn('Supabase fetch pet_profiles note:', petsRes.error.message);
        } else if (petsRes.data) {
          const mapped = petsRes.data.map(mapPetRow);
          petsRef.current = mapped;
          setPetsState(mapped);
          saveStored(targetKeys.PETS, mapped, targetUserId);
        }

        if (medicalRes.error) {
          console.warn('Supabase fetch pet_medical_records note:', medicalRes.error.message);
        } else if (medicalRes.data) {
          const mapped = medicalRes.data.map(mapMedicalRecordRow);
          medicalRecordsRef.current = mapped;
          setMedicalRecordsState(mapped);
          saveStored(targetKeys.MEDICAL, mapped, targetUserId);
        }

        if (medsRes.error) {
          console.warn('Supabase fetch pet_medications note:', medsRes.error.message);
        } else if (medsRes.data) {
          const mapped = medsRes.data.map(mapMedicationRow);
          medicationsRef.current = mapped;
          setMedicationsState(mapped);
          saveStored(targetKeys.MEDS, mapped, targetUserId);
        }

        if (eventsRes.error) {
          console.warn('Supabase fetch calendar_events note:', eventsRes.error.message);
        } else if (eventsRes.data) {
          const remindersMap = loadEventRemindersMap(targetUserId);
          const mapped = eventsRes.data.map((row: any) => mapEventRow(row, remindersMap));
          calendarEventsRef.current = mapped;
          setCalendarEventsState(mapped);
          saveStored(targetKeys.EVENTS, mapped, targetUserId);
        }

        if (notesRes.error) {
          console.warn('Supabase fetch notes note:', notesRes.error.message);
        } else if (notesRes.data) {
          const mapped = notesRes.data.map(mapNoteRow);
          notesRef.current = mapped;
          setNotesState(mapped);
          saveStored(targetKeys.NOTES, mapped, targetUserId);
        }

        if (dreamsRes.error) {
          console.warn('Supabase fetch dreams note:', dreamsRes.error.message);
        } else if (dreamsRes.data) {
          const mapped = dreamsRes.data.map(mapDreamRow);
          dreamLogsRef.current = mapped;
          setDreamLogsState(mapped);
          saveStored(targetKeys.DREAMS, mapped, targetUserId);
        }

        if (musicRes.error) {
          console.warn('Supabase fetch music_tracks note:', musicRes.error.message);
        } else if (musicRes.data) {
          const mapped = musicRes.data.map(mapMusicRow);
          musicTracksRef.current = mapped;
          setMusicTracksState(mapped);
          saveStored(targetKeys.MUSIC, mapped, targetUserId);
        }

        if (sportsRes.error) {
          console.warn('Supabase fetch sport_activities note:', sportsRes.error.message);
        } else if (sportsRes.data) {
          const mapped = sportsRes.data.map(mapSportActivityRow);
          sportActivitiesRef.current = mapped;
          setSportActivitiesState(mapped);
          saveStored(targetKeys.SPORTS, mapped, targetUserId);
        }
      } catch (err) {
        console.error('Supabase hydration exception:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Persist handlers
  const updatePreferences = useCallback(
    (updates: Partial<UserPreferences>) => {
      const targetUserId = userId;
      const storageKey = getScopedStorageKeys(targetUserId).PREFS;
      setPreferencesState((prev) => {
        const next = normalizePreferences({ ...prev, ...updates });
        saveStored(storageKey, next, targetUserId);
        return next;
      });
    },
    [userId]
  );

  const setTheme = useCallback(
    (newTheme: ThemeMode) => {
      const targetUserId = userId;
      const storageKey = getScopedStorageKeys(targetUserId).PREFS;
      setPreferencesState((prev) => {
        const next = normalizePreferences({ ...prev, theme: newTheme });
        saveStored(storageKey, next, targetUserId);
        return next;
      });
    },
    [userId]
  );

  const toggleTheme = useCallback(() => {
    const targetUserId = userId;
    const storageKey = getScopedStorageKeys(targetUserId).PREFS;
    setPreferencesState((prev) => {
      const themes: ThemeMode[] = ['light', 'dark-coffee', 'christmas'];
      const currentIndex = themes.indexOf(prev.theme);
      const nextTheme = themes[(currentIndex + 1) % themes.length];
      const next = normalizePreferences({ ...prev, theme: nextTheme });
      saveStored(storageKey, next, targetUserId);
      return next;
    });
  }, [userId]);

  // --- MEDIA OPERATIONS ---
  const addMediaItem = useCallback(
    async (item: Omit<MediaItem, 'id' | 'updatedAt'>): Promise<CloudSyncResult<MediaItem>> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const newItem: MediaItem = {
        ...item,
        id: generateClientId('media'),
        updatedAt: new Date().toISOString(),
      };

      const res = await executeCloudWrite('insert media_items', ({ client, uid }) =>
        client.from('media_items').insert([toMediaDbRow(newItem, uid)])
      );
      if (!res.success) {
        return { success: false, error: res.error, code: res.code };
      }

      const next = [newItem, ...mediaItemsRef.current];
      mediaItemsRef.current = next;
      setMediaItemsState(next);
      saveStored(targetKeys.MEDIA, next, targetUserId);
      return { success: true, data: newItem };
    },
    [executeCloudWrite, userId]
  );

  const updateMediaItem = useCallback(
    async (id: string, updates: Partial<MediaItem>): Promise<CloudSyncResult<MediaItem>> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const existing = mediaItemsRef.current.find((item) => item.id === id);
      if (!existing) {
        return { success: false, error: 'Entri media tidak ditemukan.' };
      }
      const updatedItem: MediaItem = {
        ...existing,
        ...updates,
        updatedAt: new Date().toISOString(),
      };

      const res = await executeCloudWrite('upsert media_items', ({ client, uid }) =>
        client.from('media_items').upsert([toMediaDbRow(updatedItem, uid)], { onConflict: 'id' })
      );
      if (!res.success) {
        return { success: false, error: res.error, code: res.code };
      }

      const next = mediaItemsRef.current.map((item) => (item.id === id ? updatedItem : item));
      mediaItemsRef.current = next;
      setMediaItemsState(next);
      saveStored(targetKeys.MEDIA, next, targetUserId);
      return { success: true, data: updatedItem };
    },
    [executeCloudWrite, userId]
  );

  const deleteMediaItem = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = mediaItemsRef.current;
      const next = prev.filter((item) => item.id !== id);
      mediaItemsRef.current = next;
      setMediaItemsState(next);
      saveStored(targetKeys.MEDIA, next, targetUserId);

      const res = await executeCloudWrite('delete media_items', ({ client, uid }) =>
        client.from('media_items').delete().eq('id', id).eq('user_id', uid)
      );
      if (!res.success) {
        mediaItemsRef.current = prev;
        setMediaItemsState(prev);
        saveStored(targetKeys.MEDIA, prev, targetUserId);
      }
      return res;
    },
    [executeCloudWrite, userId]
  );

  const incrementEpisode = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = mediaItemsRef.current;
      let updatedItem: MediaItem | null = null;
      const next = prev.map((item) => {
        if (item.id !== id || item.type !== 'series' || !item.seriesDetails) return item;
        const details = item.seriesDetails;
        const nextEp = details.currentEpisode + 1;
        const isFinished = nextEp >= details.totalEpisodes;
        updatedItem = {
          ...item,
          status: isFinished ? ('completed' as const) : item.status,
          seriesDetails: {
            ...details,
            currentEpisode: Math.min(nextEp, details.totalEpisodes),
          },
          updatedAt: new Date().toISOString(),
        };
        return updatedItem;
      });
      if (!updatedItem) {
        return { success: false, error: 'Serial tidak ditemukan.' };
      }
      const target: MediaItem = updatedItem;

      mediaItemsRef.current = next;
      setMediaItemsState(next);
      saveStored(targetKeys.MEDIA, next, targetUserId);

      const res = await executeCloudWrite('upsert media_items incrementEpisode', ({ client, uid }) =>
        client.from('media_items').upsert([toMediaDbRow(target, uid)], { onConflict: 'id' })
      );
      if (!res.success) {
        mediaItemsRef.current = prev;
        setMediaItemsState(prev);
        saveStored(targetKeys.MEDIA, prev, targetUserId);
      }
      return res;
    },
    [executeCloudWrite, userId]
  );

  const decrementEpisode = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = mediaItemsRef.current;
      let updatedItem: MediaItem | null = null;
      const next = prev.map((item) => {
        if (item.id !== id || item.type !== 'series' || !item.seriesDetails) return item;
        const details = item.seriesDetails;
        const prevEp = Math.max(0, details.currentEpisode - 1);
        updatedItem = {
          ...item,
          status:
            item.status === 'completed' && prevEp < details.totalEpisodes
              ? ('watching' as const)
              : item.status,
          seriesDetails: {
            ...details,
            currentEpisode: prevEp,
          },
          updatedAt: new Date().toISOString(),
        };
        return updatedItem;
      });
      if (!updatedItem) {
        return { success: false, error: 'Serial tidak ditemukan.' };
      }
      const target: MediaItem = updatedItem;

      mediaItemsRef.current = next;
      setMediaItemsState(next);
      saveStored(targetKeys.MEDIA, next, targetUserId);

      const res = await executeCloudWrite('upsert media_items decrementEpisode', ({ client, uid }) =>
        client.from('media_items').upsert([toMediaDbRow(target, uid)], { onConflict: 'id' })
      );
      if (!res.success) {
        mediaItemsRef.current = prev;
        setMediaItemsState(prev);
        saveStored(targetKeys.MEDIA, prev, targetUserId);
      }
      return res;
    },
    [executeCloudWrite, userId]
  );

  // --- NUTRITION OPERATIONS ---
  const getLogForDate = useCallback(
    (dateStr: string): DailyNutritionLog => {
      const existing = nutritionLogs.find((l) => l.date === dateStr);
      if (existing) return existing;
      return {
        date: dateStr,
        caloriesConsumed: 0,
        calorieGoal: preferences.defaultCalorieGoal,
        sugarGrams: 0,
        sugarLimitGrams: preferences.defaultSugarLimit,
        waterMl: 0,
        meals: [],
      };
    },
    [nutritionLogs, preferences.defaultCalorieGoal, preferences.defaultSugarLimit]
  );

  const addMealToDate = useCallback(
    async (dateStr: string, meal: Omit<MealItem, 'id'>): Promise<CloudSyncResult> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const newMeal: MealItem = {
        ...meal,
        id: generateClientId('meal'),
      };

      const prev = nutritionLogsRef.current;
      const existing = prev.find((l) => l.date === dateStr);
      let targetLog: DailyNutritionLog;
      let nextLogs: DailyNutritionLog[];

      if (existing) {
        const nextMeals = [...existing.meals, newMeal];
        const nextCalories = nextMeals.reduce((sum, m) => sum + Number(m.calories || 0), 0);
        const nextSugar = nextMeals.reduce((sum, m) => sum + Number(m.sugarGrams || 0), 0);
        targetLog = {
          ...existing,
          meals: nextMeals,
          caloriesConsumed: nextCalories,
          sugarGrams: nextSugar,
        };
        nextLogs = prev.map((l) => (l.date === dateStr ? targetLog : l));
      } else {
        targetLog = {
          date: dateStr,
          caloriesConsumed: Number(newMeal.calories || 0),
          calorieGoal: preferences.defaultCalorieGoal,
          sugarGrams: Number(newMeal.sugarGrams || 0),
          sugarLimitGrams: preferences.defaultSugarLimit,
          waterMl: 0,
          meals: [newMeal],
        };
        nextLogs = [targetLog, ...prev];
      }

      nutritionLogsRef.current = nextLogs;
      setNutritionLogsState(nextLogs);
      saveStored(targetKeys.NUTRITION, nextLogs, targetUserId);

      const res = await executeCloudWrite('addMealToDate', async ({ client, uid }) => {
        const logRes = await client
          .from('daily_nutrition_logs')
          .upsert([toNutritionLogDbRow(targetLog, uid)], { onConflict: 'user_id,date' });
        if (logRes.error) return { error: logRes.error };
        const mealRes = await client
          .from('meal_items')
          .insert([toMealDbRow(newMeal, dateStr, uid)]);
        return { error: mealRes.error };
      });

      if (!res.success) {
        nutritionLogsRef.current = prev;
        setNutritionLogsState(prev);
        saveStored(targetKeys.NUTRITION, prev, targetUserId);
      }
      return res;
    },
    [executeCloudWrite, preferences.defaultCalorieGoal, preferences.defaultSugarLimit, userId]
  );

  const deleteMealFromDate = useCallback(
    async (dateStr: string, mealId: string): Promise<CloudSyncResult> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = nutritionLogsRef.current;
      let targetLog: DailyNutritionLog | null = null;
      const nextLogs = prev.map((log) => {
        if (log.date !== dateStr) return log;
        const nextMeals = log.meals.filter((m) => m.id !== mealId);
        const nextCalories = nextMeals.reduce((sum, m) => sum + Number(m.calories || 0), 0);
        const nextSugar = nextMeals.reduce((sum, m) => sum + Number(m.sugarGrams || 0), 0);
        targetLog = {
          ...log,
          meals: nextMeals,
          caloriesConsumed: nextCalories,
          sugarGrams: nextSugar,
        };
        return targetLog;
      });
      nutritionLogsRef.current = nextLogs;
      setNutritionLogsState(nextLogs);
      saveStored(targetKeys.NUTRITION, nextLogs, targetUserId);

      const res = await executeCloudWrite('deleteMealFromDate', async ({ client, uid }) => {
        const delRes = await client
          .from('meal_items')
          .delete()
          .eq('id', mealId)
          .eq('user_id', uid);
        if (delRes.error) return { error: delRes.error };
        if (targetLog) {
          const logRes = await client
            .from('daily_nutrition_logs')
            .upsert([toNutritionLogDbRow(targetLog, uid)], { onConflict: 'user_id,date' });
          if (logRes.error) return { error: logRes.error };
        }
        return { error: null };
      });

      if (!res.success) {
        nutritionLogsRef.current = prev;
        setNutritionLogsState(prev);
        saveStored(targetKeys.NUTRITION, prev, targetUserId);
      }
      return res;
    },
    [executeCloudWrite, userId]
  );

  const updateMealInDate = useCallback(
    async (dateStr: string, mealId: string, updates: Partial<MealItem>): Promise<CloudSyncResult> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = nutritionLogsRef.current;
      let targetLog: DailyNutritionLog | null = null;
      let targetMeal: MealItem | null = null;
      const nextLogs = prev.map((log) => {
        if (log.date !== dateStr) return log;
        const nextMeals = log.meals.map((m) => {
          if (m.id !== mealId) return m;
          targetMeal = { ...m, ...updates };
          return targetMeal;
        });
        const nextCalories = nextMeals.reduce((sum, m) => sum + Number(m.calories || 0), 0);
        const nextSugar = nextMeals.reduce((sum, m) => sum + Number(m.sugarGrams || 0), 0);
        targetLog = {
          ...log,
          meals: nextMeals,
          caloriesConsumed: nextCalories,
          sugarGrams: nextSugar,
        };
        return targetLog;
      });
      nutritionLogsRef.current = nextLogs;
      setNutritionLogsState(nextLogs);
      saveStored(targetKeys.NUTRITION, nextLogs, targetUserId);

      const res = await executeCloudWrite('updateMealInDate', async ({ client, uid }) => {
        if (targetMeal) {
          const mealRes = await client
            .from('meal_items')
            .upsert([toMealDbRow(targetMeal, dateStr, uid)], { onConflict: 'id' });
          if (mealRes.error) return { error: mealRes.error };
        }
        if (targetLog) {
          const logRes = await client
            .from('daily_nutrition_logs')
            .upsert([toNutritionLogDbRow(targetLog, uid)], { onConflict: 'user_id,date' });
          if (logRes.error) return { error: logRes.error };
        }
        return { error: null };
      });

      if (!res.success) {
        nutritionLogsRef.current = prev;
        setNutritionLogsState(prev);
        saveStored(targetKeys.NUTRITION, prev, targetUserId);
      }
      return res;
    },
    [executeCloudWrite, userId]
  );

  const updateWeightForDate = useCallback(
    async (dateStr: string, weightKg: number): Promise<CloudSyncResult> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = nutritionLogsRef.current;
      const existing = prev.find((l) => l.date === dateStr);
      let targetLog: DailyNutritionLog;
      let nextLogs: DailyNutritionLog[];
      if (existing) {
        targetLog = { ...existing, weightKg: Number(weightKg) };
        nextLogs = prev.map((l) => (l.date === dateStr ? targetLog : l));
      } else {
        targetLog = {
          date: dateStr,
          caloriesConsumed: 0,
          calorieGoal: preferences.defaultCalorieGoal,
          sugarGrams: 0,
          sugarLimitGrams: preferences.defaultSugarLimit,
          weightKg: Number(weightKg),
          waterMl: 0,
          meals: [],
        };
        nextLogs = [targetLog, ...prev];
      }
      nutritionLogsRef.current = nextLogs;
      setNutritionLogsState(nextLogs);
      saveStored(targetKeys.NUTRITION, nextLogs, targetUserId);

      const res = await executeCloudWrite('updateWeightForDate', ({ client, uid }) =>
        client
          .from('daily_nutrition_logs')
          .upsert([toNutritionLogDbRow(targetLog, uid)], { onConflict: 'user_id,date' })
      );
      if (!res.success) {
        nutritionLogsRef.current = prev;
        setNutritionLogsState(prev);
        saveStored(targetKeys.NUTRITION, prev, targetUserId);
      }
      return res;
    },
    [executeCloudWrite, preferences.defaultCalorieGoal, preferences.defaultSugarLimit, userId]
  );

  const updateWaterForDate = useCallback(
    async (dateStr: string, amountDeltaMl: number): Promise<CloudSyncResult> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = nutritionLogsRef.current;
      const existing = prev.find((l) => l.date === dateStr);
      let targetLog: DailyNutritionLog;
      let nextLogs: DailyNutritionLog[];
      if (existing) {
        targetLog = { ...existing, waterMl: Math.max(0, Number(existing.waterMl || 0) + amountDeltaMl) };
        nextLogs = prev.map((l) => (l.date === dateStr ? targetLog : l));
      } else {
        targetLog = {
          date: dateStr,
          caloriesConsumed: 0,
          calorieGoal: preferences.defaultCalorieGoal,
          sugarGrams: 0,
          sugarLimitGrams: preferences.defaultSugarLimit,
          waterMl: Math.max(0, amountDeltaMl),
          meals: [],
        };
        nextLogs = [targetLog, ...prev];
      }
      nutritionLogsRef.current = nextLogs;
      setNutritionLogsState(nextLogs);
      saveStored(targetKeys.NUTRITION, nextLogs, targetUserId);

      const res = await executeCloudWrite('updateWaterForDate', ({ client, uid }) =>
        client
          .from('daily_nutrition_logs')
          .upsert([toNutritionLogDbRow(targetLog, uid)], { onConflict: 'user_id,date' })
      );
      if (!res.success) {
        nutritionLogsRef.current = prev;
        setNutritionLogsState(prev);
        saveStored(targetKeys.NUTRITION, prev, targetUserId);
      }
      return res;
    },
    [executeCloudWrite, preferences.defaultCalorieGoal, preferences.defaultSugarLimit, userId]
  );

  // --- PET OPERATIONS ---
  const addPet = useCallback(
    (pet: Omit<PetProfile, 'id'>): PetProfile => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = petsRef.current;
      const newPet: PetProfile = {
        ...pet,
        id: generateClientId('pet'),
      };
      const next = [...prev, newPet];
      petsRef.current = next;
      setPetsState(next);
      saveStored(targetKeys.PETS, next, targetUserId);

      void (async () => {
        const res = await executeCloudWrite('insert pet_profiles', ({ client, uid }) =>
          client.from('pet_profiles').insert([toPetDbRow(newPet, uid)])
        );
        if (!res.success) {
          petsRef.current = prev;
          setPetsState(prev);
          saveStored(targetKeys.PETS, prev, targetUserId);
        }
      })();

      return newPet;
    },
    [executeCloudWrite, userId]
  );

  const updatePet = useCallback(
    async (id: string, updates: Partial<PetProfile>): Promise<CloudSyncResult> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = petsRef.current;
      let updatedPet: PetProfile | null = null;
      const next = prev.map((p) => {
        if (p.id !== id) return p;
        updatedPet = { ...p, ...updates };
        return updatedPet;
      });
      if (!updatedPet) return { success: false, error: 'Profil peliharaan tidak ditemukan.' };
      const target: PetProfile = updatedPet;

      petsRef.current = next;
      setPetsState(next);
      saveStored(targetKeys.PETS, next, targetUserId);

      const res = await executeCloudWrite('upsert pet_profiles', ({ client, uid }) =>
        client.from('pet_profiles').upsert([toPetDbRow(target, uid)], { onConflict: 'id' })
      );
      if (!res.success) {
        petsRef.current = prev;
        setPetsState(prev);
        saveStored(targetKeys.PETS, prev, targetUserId);
      }
      return res;
    },
    [executeCloudWrite, userId]
  );

  const deletePet = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prevPets = petsRef.current;
      const prevRecords = medicalRecordsRef.current;
      const prevMeds = medicationsRef.current;

      const nextPets = prevPets.filter((p) => p.id !== id);
      petsRef.current = nextPets;
      setPetsState(nextPets);
      saveStored(targetKeys.PETS, nextPets, targetUserId);

      const nextRecords = prevRecords.filter((r) => r.petId !== id);
      medicalRecordsRef.current = nextRecords;
      setMedicalRecordsState(nextRecords);
      saveStored(targetKeys.MEDICAL, nextRecords, targetUserId);

      const nextMeds = prevMeds.filter((m) => m.petId !== id);
      medicationsRef.current = nextMeds;
      setMedicationsState(nextMeds);
      saveStored(targetKeys.MEDS, nextMeds, targetUserId);

      const res = await executeCloudWrite('delete pet_profiles', ({ client, uid }) =>
        client.from('pet_profiles').delete().eq('id', id).eq('user_id', uid)
      );
      if (!res.success) {
        petsRef.current = prevPets;
        setPetsState(prevPets);
        saveStored(targetKeys.PETS, prevPets, targetUserId);
        medicalRecordsRef.current = prevRecords;
        setMedicalRecordsState(prevRecords);
        saveStored(targetKeys.MEDICAL, prevRecords, targetUserId);
        medicationsRef.current = prevMeds;
        setMedicationsState(prevMeds);
        saveStored(targetKeys.MEDS, prevMeds, targetUserId);
      }
      return res;
    },
    [executeCloudWrite, userId]
  );

  // --- MEDICAL RECORDS ---
  const addMedicalRecord = useCallback(
    (record: Omit<PetMedicalRecord, 'id'>): PetMedicalRecord => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = medicalRecordsRef.current;
      const newRecord: PetMedicalRecord = {
        ...record,
        id: generateClientId('med'),
      };
      const next = [newRecord, ...prev];
      medicalRecordsRef.current = next;
      setMedicalRecordsState(next);
      saveStored(targetKeys.MEDICAL, next, targetUserId);

      void (async () => {
        const res = await executeCloudWrite('insert pet_medical_records', ({ client, uid }) =>
          client.from('pet_medical_records').insert([toMedicalRecordDbRow(newRecord, uid)])
        );
        if (!res.success) {
          medicalRecordsRef.current = prev;
          setMedicalRecordsState(prev);
          saveStored(targetKeys.MEDICAL, prev, targetUserId);
        }
      })();

      return newRecord;
    },
    [executeCloudWrite, userId]
  );

  const updateMedicalRecord = useCallback(
    async (id: string, updates: Partial<PetMedicalRecord>): Promise<CloudSyncResult> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = medicalRecordsRef.current;
      let updatedRecord: PetMedicalRecord | null = null;
      const next = prev.map((r) => {
        if (r.id !== id) return r;
        updatedRecord = { ...r, ...updates };
        return updatedRecord;
      });
      if (!updatedRecord) return { success: false, error: 'Catatan medis tidak ditemukan.' };
      const target: PetMedicalRecord = updatedRecord;

      medicalRecordsRef.current = next;
      setMedicalRecordsState(next);
      saveStored(targetKeys.MEDICAL, next, targetUserId);

      const res = await executeCloudWrite('upsert pet_medical_records', ({ client, uid }) =>
        client
          .from('pet_medical_records')
          .upsert([toMedicalRecordDbRow(target, uid)], { onConflict: 'id' })
      );
      if (!res.success) {
        medicalRecordsRef.current = prev;
        setMedicalRecordsState(prev);
        saveStored(targetKeys.MEDICAL, prev, targetUserId);
      }
      return res;
    },
    [executeCloudWrite, userId]
  );

  const deleteMedicalRecord = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = medicalRecordsRef.current;
      const next = prev.filter((r) => r.id !== id);
      medicalRecordsRef.current = next;
      setMedicalRecordsState(next);
      saveStored(targetKeys.MEDICAL, next, targetUserId);

      const res = await executeCloudWrite('delete pet_medical_records', ({ client, uid }) =>
        client.from('pet_medical_records').delete().eq('id', id).eq('user_id', uid)
      );
      if (!res.success) {
        medicalRecordsRef.current = prev;
        setMedicalRecordsState(prev);
        saveStored(targetKeys.MEDICAL, prev, targetUserId);
      }
      return res;
    },
    [executeCloudWrite, userId]
  );

  // --- MEDICATIONS ---
  const addMedication = useCallback(
    (med: Omit<PetMedication, 'id'>): PetMedication => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = medicationsRef.current;
      const newMed: PetMedication = {
        ...med,
        id: generateClientId('rx'),
      };
      const next = [newMed, ...prev];
      medicationsRef.current = next;
      setMedicationsState(next);
      saveStored(targetKeys.MEDS, next, targetUserId);

      void (async () => {
        const res = await executeCloudWrite('insert pet_medications', ({ client, uid }) =>
          client.from('pet_medications').insert([toMedicationDbRow(newMed, uid)])
        );
        if (!res.success) {
          medicationsRef.current = prev;
          setMedicationsState(prev);
          saveStored(targetKeys.MEDS, prev, targetUserId);
        }
      })();

      return newMed;
    },
    [executeCloudWrite, userId]
  );

  const updateMedication = useCallback(
    async (id: string, updates: Partial<PetMedication>): Promise<CloudSyncResult> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = medicationsRef.current;
      let updatedMed: PetMedication | null = null;
      const next = prev.map((m) => {
        if (m.id !== id) return m;
        updatedMed = { ...m, ...updates };
        return updatedMed;
      });
      if (!updatedMed) return { success: false, error: 'Data obat tidak ditemukan.' };
      const target: PetMedication = updatedMed;

      medicationsRef.current = next;
      setMedicationsState(next);
      saveStored(targetKeys.MEDS, next, targetUserId);

      const res = await executeCloudWrite('upsert pet_medications', ({ client, uid }) =>
        client.from('pet_medications').upsert([toMedicationDbRow(target, uid)], { onConflict: 'id' })
      );
      if (!res.success) {
        medicationsRef.current = prev;
        setMedicationsState(prev);
        saveStored(targetKeys.MEDS, prev, targetUserId);
      }
      return res;
    },
    [executeCloudWrite, userId]
  );

  const deleteMedication = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = medicationsRef.current;
      const next = prev.filter((m) => m.id !== id);
      medicationsRef.current = next;
      setMedicationsState(next);
      saveStored(targetKeys.MEDS, next, targetUserId);

      const res = await executeCloudWrite('delete pet_medications', ({ client, uid }) =>
        client.from('pet_medications').delete().eq('id', id).eq('user_id', uid)
      );
      if (!res.success) {
        medicationsRef.current = prev;
        setMedicationsState(prev);
        saveStored(targetKeys.MEDS, prev, targetUserId);
      }
      return res;
    },
    [executeCloudWrite, userId]
  );

  // --- CALENDAR EVENTS ---
  const addCalendarEvent = useCallback(
    async (event: Omit<CalendarEvent, 'id'>): Promise<CloudSyncResult<CalendarEvent>> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = calendarEventsRef.current;
      const newEvent: CalendarEvent = {
        ...event,
        id: generateClientId('evt'),
      };
      const next = [newEvent, ...prev];
      calendarEventsRef.current = next;
      setCalendarEventsState(next);
      saveStored(targetKeys.EVENTS, next, targetUserId);
      saveEventReminder(newEvent.id, newEvent.reminderMinutes, targetUserId);

      const res = await executeCloudWrite('insert calendar_events', ({ client, uid }) =>
        client.from('calendar_events').insert([toEventDbRow(newEvent, uid)])
      );
      if (!res.success) {
        calendarEventsRef.current = prev;
        setCalendarEventsState(prev);
        saveStored(targetKeys.EVENTS, prev, targetUserId);
        saveEventReminder(newEvent.id, undefined, targetUserId);
        return { success: false, error: res.error, code: res.code };
      }

      return { success: true, data: newEvent };
    },
    [executeCloudWrite, userId]
  );

  const updateCalendarEvent = useCallback(
    async (id: string, updates: Partial<CalendarEvent>): Promise<CloudSyncResult> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = calendarEventsRef.current;
      let prevReminder: number | null | undefined = undefined;
      let updatedEvent: CalendarEvent | null = null;
      const next = prev.map((e) => {
        if (e.id !== id) return e;
        prevReminder = e.reminderMinutes;
        updatedEvent = { ...e, ...updates };
        return updatedEvent;
      });
      if (!updatedEvent) return { success: false, error: 'Agenda tidak ditemukan.' };
      const target: CalendarEvent = updatedEvent;

      calendarEventsRef.current = next;
      setCalendarEventsState(next);
      saveStored(targetKeys.EVENTS, next, targetUserId);
      if (Object.prototype.hasOwnProperty.call(updates, 'reminderMinutes')) {
        saveEventReminder(id, target.reminderMinutes, targetUserId);
      }

      const res = await executeCloudWrite('upsert calendar_events', ({ client, uid }) =>
        client.from('calendar_events').upsert([toEventDbRow(target, uid)], { onConflict: 'id' })
      );
      if (!res.success) {
        calendarEventsRef.current = prev;
        setCalendarEventsState(prev);
        saveStored(targetKeys.EVENTS, prev, targetUserId);
        if (Object.prototype.hasOwnProperty.call(updates, 'reminderMinutes')) {
          saveEventReminder(id, prevReminder, targetUserId);
        }
      }
      return res;
    },
    [executeCloudWrite, userId]
  );

  const deleteCalendarEvent = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = calendarEventsRef.current;
      const deletedTarget = prev.find((e) => e.id === id);
      const next = prev.filter((e) => e.id !== id);
      calendarEventsRef.current = next;
      setCalendarEventsState(next);
      saveStored(targetKeys.EVENTS, next, targetUserId);
      saveEventReminder(id, undefined, targetUserId);

      const res = await executeCloudWrite('delete calendar_events', ({ client, uid }) =>
        client.from('calendar_events').delete().eq('id', id).eq('user_id', uid)
      );
      if (!res.success) {
        calendarEventsRef.current = prev;
        setCalendarEventsState(prev);
        saveStored(targetKeys.EVENTS, prev, targetUserId);
        if (deletedTarget) {
          saveEventReminder(id, deletedTarget.reminderMinutes, targetUserId);
        }
      }
      return res;
    },
    [executeCloudWrite, userId]
  );

  // --- NOTES OPERATIONS ---
  const addNote = useCallback(
    async (
      note: Omit<NoteItem, 'id' | 'createdAt' | 'updatedAt'>,
      options?: { silentSuccessToast?: boolean }
    ): Promise<CloudSyncResult<NoteItem>> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const now = new Date().toISOString();
      const newNote: NoteItem = normalizeLocalNoteItem({
        ...note,
        id: generateUuid(),
        createdAt: now,
        updatedAt: now,
      });

      const res = await executeCloudWrite(
        'insert notes',
        ({ client, uid }) => client.from('notes').insert([toNoteDbRow(newNote, uid)]),
        options
      );
      if (!res.success) {
        return { success: false, error: res.error, code: res.code };
      }

      const next = [newNote, ...notesRef.current];
      notesRef.current = next;
      setNotesState(next);
      saveStored(targetKeys.NOTES, next, targetUserId);
      return { success: true, data: newNote };
    },
    [executeCloudWrite, userId]
  );

  const updateNote = useCallback(
    async (id: string, updates: Partial<NoteItem>): Promise<CloudSyncResult<NoteItem>> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const existing = notesRef.current.find((item) => item.id === id);
      if (!existing) return { success: false, error: 'Catatan tidak ditemukan.' };
      const cleanId = normalizeEntityUuid(existing.id);
      const target: NoteItem = normalizeLocalNoteItem({
        ...existing,
        ...updates,
        id: cleanId,
        createdAt: existing.createdAt,
        updatedAt: new Date().toISOString(),
      });

      const res = await executeCloudWrite('upsert notes', ({ client, uid }) =>
        client.from('notes').upsert([toNoteDbRow(target, uid)], { onConflict: 'id' })
      );
      if (!res.success) {
        return { success: false, error: res.error, code: res.code };
      }

      const next = notesRef.current.map((item) => (item.id === id ? target : item));
      notesRef.current = next;
      setNotesState(next);
      saveStored(targetKeys.NOTES, next, targetUserId);
      return { success: true, data: target };
    },
    [executeCloudWrite, userId]
  );

  const deleteNote = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = notesRef.current;
      const next = prev.filter((item) => item.id !== id);
      notesRef.current = next;
      setNotesState(next);
      saveStored(targetKeys.NOTES, next, targetUserId);

      const cleanId = normalizeEntityUuid(id);
      const res = await executeCloudWrite('delete notes', ({ client, uid }) =>
        client.from('notes').delete().eq('id', cleanId).eq('user_id', uid)
      );
      if (!res.success) {
        notesRef.current = prev;
        setNotesState(prev);
        saveStored(targetKeys.NOTES, prev, targetUserId);
      }
      return res;
    },
    [executeCloudWrite, userId]
  );

  const togglePinNote = useCallback(
    async (id: string): Promise<CloudSyncResult<NoteItem>> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = notesRef.current;
      let updatedNote: NoteItem | null = null;
      const next = prev.map((item) => {
        if (item.id !== id) return item;
        updatedNote = normalizeLocalNoteItem({
          ...item,
          id: normalizeEntityUuid(item.id),
          isPinned: !item.isPinned,
          updatedAt: new Date().toISOString(),
        });
        return updatedNote;
      });
      if (!updatedNote) return { success: false, error: 'Catatan tidak ditemukan.' };
      const target: NoteItem = updatedNote;

      notesRef.current = next;
      setNotesState(next);
      saveStored(targetKeys.NOTES, next, targetUserId);

      const res = await executeCloudWrite('togglePinNote', ({ client, uid }) =>
        client.from('notes').upsert([toNoteDbRow(target, uid)], { onConflict: 'id' })
      );
      if (!res.success) {
        notesRef.current = prev;
        setNotesState(prev);
        saveStored(targetKeys.NOTES, prev, targetUserId);
        return { success: false, error: res.error, code: res.code };
      }
      return { success: true, data: target };
    },
    [executeCloudWrite, userId]
  );

  // --- DREAM CATCHER OPERATIONS ---
  const addDreamLog = useCallback(
    async (log: Omit<DreamLog, 'id' | 'createdAt' | 'updatedAt'>): Promise<CloudSyncResult<DreamLog>> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const now = new Date().toISOString();
      const newLog: DreamLog = normalizeLocalDreamLog({
        ...log,
        id: generateUuid(),
        createdAt: now,
        updatedAt: now,
      });

      const res = await executeCloudWrite('insert dreams', ({ client, uid }) =>
        client.from('dreams').insert([toDreamDbRow(newLog, uid)])
      );
      if (!res.success) {
        return { success: false, error: res.error, code: res.code };
      }

      const next = [newLog, ...dreamLogsRef.current];
      dreamLogsRef.current = next;
      setDreamLogsState(next);
      saveStored(targetKeys.DREAMS, next, targetUserId);
      return { success: true, data: newLog };
    },
    [executeCloudWrite, userId]
  );

  const updateDreamLog = useCallback(
    async (id: string, updates: Partial<DreamLog>): Promise<CloudSyncResult<DreamLog>> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const existing = dreamLogsRef.current.find((item) => item.id === id);
      if (!existing) return { success: false, error: 'Catatan mimpi tidak ditemukan.' };
      const cleanId = normalizeEntityUuid(existing.id);
      const target: DreamLog = normalizeLocalDreamLog({
        ...existing,
        ...updates,
        id: cleanId,
        createdAt: existing.createdAt,
        updatedAt: new Date().toISOString(),
      });

      const res = await executeCloudWrite('upsert dreams', ({ client, uid }) =>
        client.from('dreams').upsert([toDreamDbRow(target, uid)], { onConflict: 'id' })
      );
      if (!res.success) {
        return { success: false, error: res.error, code: res.code };
      }

      const next = dreamLogsRef.current.map((item) => (item.id === id ? target : item));
      dreamLogsRef.current = next;
      setDreamLogsState(next);
      saveStored(targetKeys.DREAMS, next, targetUserId);
      return { success: true, data: target };
    },
    [executeCloudWrite, userId]
  );

  const deleteDreamLog = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = dreamLogsRef.current;
      const next = prev.filter((item) => item.id !== id);
      dreamLogsRef.current = next;
      setDreamLogsState(next);
      saveStored(targetKeys.DREAMS, next, targetUserId);

      const cleanId = normalizeEntityUuid(id);
      const res = await executeCloudWrite('delete dreams', ({ client, uid }) =>
        client.from('dreams').delete().eq('id', cleanId).eq('user_id', uid)
      );
      if (!res.success) {
        dreamLogsRef.current = prev;
        setDreamLogsState(prev);
        saveStored(targetKeys.DREAMS, prev, targetUserId);
      }
      return res;
    },
    [executeCloudWrite, userId]
  );

  // --- MUSIC VAULT OPERATIONS ---
  const addMusicTrack = useCallback(
    async (track: Omit<MusicTrack, 'id' | 'createdAt' | 'updatedAt'>): Promise<CloudSyncResult<MusicTrack>> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = musicTracksRef.current;
      const now = new Date().toISOString();
      const normalizedUri = normalizeSpotifyTrackUri(track.trackUri || track.spotifyUrl);
      const normalizedUrl = normalizeSpotifyTrackUrl(track.spotifyUrl || track.trackUri);
      const newTrack: MusicTrack = {
        ...track,
        id: generateClientId('music'),
        trackUri: normalizedUri,
        spotifyUrl: normalizedUrl || track.spotifyUrl || '',
        addedAt: track.addedAt || now,
        createdAt: now,
        updatedAt: now,
      };
      const next = [newTrack, ...prev];
      musicTracksRef.current = next;
      setMusicTracksState(next);
      saveStored(targetKeys.MUSIC, next, targetUserId);

      const res = await executeCloudWrite('insert music_tracks', ({ client, uid }) =>
        client.from('music_tracks').insert([toMusicDbRow(newTrack, uid)])
      );
      if (!res.success) {
        musicTracksRef.current = prev;
        setMusicTracksState(prev);
        saveStored(targetKeys.MUSIC, prev, targetUserId);
        return { success: false, error: res.error, code: res.code };
      }

      return { success: true, data: newTrack };
    },
    [executeCloudWrite, userId]
  );

  const updateMusicTrack = useCallback(
    async (id: string, updates: Partial<MusicTrack>): Promise<CloudSyncResult> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = musicTracksRef.current;
      let updatedTrack: MusicTrack | null = null;
      const next = prev.map((item) => {
        if (item.id !== id) return item;
        const mergedUrl = updates.spotifyUrl ?? item.spotifyUrl;
        const mergedUri = updates.trackUri ?? item.trackUri;
        updatedTrack = {
          ...item,
          ...updates,
          trackUri: normalizeSpotifyTrackUri(mergedUri || mergedUrl),
          spotifyUrl: normalizeSpotifyTrackUrl(mergedUrl || mergedUri) || mergedUrl || '',
          updatedAt: new Date().toISOString(),
        };
        return updatedTrack;
      });
      if (!updatedTrack) return { success: false, error: 'Lagu tidak ditemukan.' };
      const target: MusicTrack = updatedTrack;

      musicTracksRef.current = next;
      setMusicTracksState(next);
      saveStored(targetKeys.MUSIC, next, targetUserId);

      const res = await executeCloudWrite('upsert music_tracks', ({ client, uid }) =>
        client.from('music_tracks').upsert([toMusicDbRow(target, uid)], { onConflict: 'id' })
      );
      if (!res.success) {
        musicTracksRef.current = prev;
        setMusicTracksState(prev);
        saveStored(targetKeys.MUSIC, prev, targetUserId);
      }
      return res;
    },
    [executeCloudWrite, userId]
  );

  const deleteMusicTrack = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = musicTracksRef.current;
      const next = prev.filter((item) => item.id !== id);
      musicTracksRef.current = next;
      setMusicTracksState(next);
      saveStored(targetKeys.MUSIC, next, targetUserId);

      const res = await executeCloudWrite('delete music_tracks', ({ client, uid }) =>
        client.from('music_tracks').delete().eq('id', id).eq('user_id', uid)
      );
      if (!res.success) {
        musicTracksRef.current = prev;
        setMusicTracksState(prev);
        saveStored(targetKeys.MUSIC, prev, targetUserId);
      }
      return res;
    },
    [executeCloudWrite, userId]
  );

  const togglePinMusicTrack = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prev = musicTracksRef.current;
      let updatedTrack: MusicTrack | null = null;
      const next = prev.map((item) => {
        if (item.id !== id) return item;
        updatedTrack = { ...item, isPinned: !item.isPinned, updatedAt: new Date().toISOString() };
        return updatedTrack;
      });
      if (!updatedTrack) return { success: false, error: 'Lagu tidak ditemukan.' };
      const target: MusicTrack = updatedTrack;

      musicTracksRef.current = next;
      setMusicTracksState(next);
      saveStored(targetKeys.MUSIC, next, targetUserId);

      const res = await executeCloudWrite('togglePinMusicTrack', ({ client, uid }) =>
        client.from('music_tracks').upsert([toMusicDbRow(target, uid)], { onConflict: 'id' })
      );
      if (!res.success) {
        musicTracksRef.current = prev;
        setMusicTracksState(prev);
        saveStored(targetKeys.MUSIC, prev, targetUserId);
      }
      return res;
    },
    [executeCloudWrite, userId]
  );

  const importMusicTracksBatch = useCallback(
    (parsedFiles: ParsedExportifyFileResult[]): MusicBatchImportSummary => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const now = new Date().toISOString();
      const prevAll = [...musicTracksRef.current];
      const existingList = [...prevAll];
      const newItems: MusicTrack[] = [];
      const uriIndexMap = new Map<string, { isNew: boolean; idx: number }>();

      existingList.forEach((track, idx) => {
        const key = (normalizeSpotifyTrackUri(track.trackUri) || track.trackUri || '').trim().toLowerCase();
        if (key && !uriIndexMap.has(key)) {
          uriIndexMap.set(key, { isNew: false, idx });
        }
      });

      const changedIds = new Set<string>();
      const skippedFiles: MusicBatchImportSummary['skippedFiles'] = [];
      let addedCount = 0;
      let mergedCount = 0;

      for (const file of parsedFiles) {
        if (file.skipped) {
          skippedFiles.push({
            fileName: file.fileName,
            reason: file.skipReason || 'missing_track_uri',
          });
          continue;
        }

        for (const row of file.tracks) {
          const normalizedUri = (normalizeSpotifyTrackUri(row.trackUri) || row.trackUri).trim();
          const lookupKey = normalizedUri.toLowerCase();

          if (lookupKey && uriIndexMap.has(lookupKey)) {
            const loc = uriIndexMap.get(lookupKey)!;
            const target = loc.isNew ? newItems[loc.idx] : existingList[loc.idx];

            const mergedPlaylists = mergeUniqueCaseInsensitive(target.playlists, row.playlists);
            const nextTitle =
              target.title && target.title !== 'Untitled Track' ? target.title : row.title;
            const nextArtist =
              target.artist && target.artist !== 'Unknown Artist' ? target.artist : row.artist;
            const nextAlbum = target.album || row.album;
            const nextReleaseDate = target.releaseDate || row.releaseDate;
            const nextDurationMs =
              (target.durationMs ?? 0) > 0 ? (target.durationMs ?? 0) : row.durationMs;
            const nextSpotifyUrl = target.spotifyUrl || row.spotifyUrl;
            const nextGenres = target.genres.length > 0 ? target.genres : row.genres;
            const nextAddedAt = target.addedAt || row.addedAt;

            const updated: MusicTrack = {
              ...target,
              title: nextTitle,
              artist: nextArtist,
              album: nextAlbum,
              releaseDate: nextReleaseDate,
              durationMs: nextDurationMs,
              spotifyUrl: nextSpotifyUrl,
              genres: nextGenres,
              addedAt: nextAddedAt,
              playlists: mergedPlaylists,
              updatedAt: now,
            };

            if (loc.isNew) {
              newItems[loc.idx] = updated;
            } else {
              existingList[loc.idx] = updated;
            }
            changedIds.add(updated.id);
            mergedCount++;
          } else {
            const created: MusicTrack = {
              id: generateClientId('music'),
              trackUri: normalizedUri,
              title: row.title,
              artist: row.artist,
              album: row.album,
              releaseDate: row.releaseDate,
              durationMs: row.durationMs,
              coverUrl: '',
              spotifyUrl: row.spotifyUrl,
              playlists: mergeUniqueCaseInsensitive([], row.playlists),
              genres: row.genres,
              moodTags: [],
              rating: 0,
              favoriteLyric: '',
              memoryNotes: '',
              isPinned: false,
              addedAt: row.addedAt || now,
              createdAt: now,
              updatedAt: now,
            };
            const newIdx = newItems.length;
            newItems.push(created);
            if (lookupKey) {
              uriIndexMap.set(lookupKey, { isNew: true, idx: newIdx });
            }
            changedIds.add(created.id);
            addedCount++;
          }
        }
      }

      const nextAll = [...newItems, ...existingList];
      musicTracksRef.current = nextAll;
      setMusicTracksState(nextAll);
      saveStored(targetKeys.MUSIC, nextAll, targetUserId);

      if (changedIds.size > 0) {
        const changedTracks = nextAll.filter((t) => changedIds.has(t.id));
        void (async () => {
          const res = await executeCloudWrite('batch upsert music_tracks', async ({ client, uid }) => {
            const rowsToSync = changedTracks.map((t) => toMusicDbRow(t, uid));
            const CHUNK_SIZE = 200;
            for (let i = 0; i < rowsToSync.length; i += CHUNK_SIZE) {
              const chunk = rowsToSync.slice(i, i + CHUNK_SIZE);
              const { error } = await client
                .from('music_tracks')
                .upsert(chunk, { onConflict: 'id' });
              if (error) return { error };
            }
            return { error: null };
          });
          if (!res.success) {
            musicTracksRef.current = prevAll;
            setMusicTracksState(prevAll);
            saveStored(targetKeys.MUSIC, prevAll, targetUserId);
          }
        })();
      }

      return {
        filesProcessed: parsedFiles.length,
        addedCount,
        mergedCount,
        skippedFiles,
      };
    },
    [executeCloudWrite, userId]
  );

  // --- SPORT ACTIVITIES OPERATIONS (with Automatic Calendar Sync) ---
  const addSportActivity = useCallback(
    async (
      activity: Omit<SportActivity, 'id' | 'createdAt' | 'updatedAt'>
    ): Promise<CloudSyncResult<SportActivity>> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prevSports = sportActivitiesRef.current;
      const prevEvents = calendarEventsRef.current;
      const now = new Date().toISOString();

      const newActivity: SportActivity = normalizeLocalSportActivity({
        ...activity,
        id: generateClientId('sport'),
        createdAt: now,
        updatedAt: now,
      });

      const linkedEvent: CalendarEvent = {
        ...buildCalendarEventPayloadForSport(newActivity),
        id: generateClientId('evt'),
      };

      const nextSports = [newActivity, ...prevSports].sort((a, b) => {
        const cmp = b.activityDate.localeCompare(a.activityDate);
        if (cmp !== 0) return cmp;
        return b.createdAt.localeCompare(a.createdAt);
      });
      const nextEvents = [linkedEvent, ...prevEvents];

      sportActivitiesRef.current = nextSports;
      setSportActivitiesState(nextSports);
      saveStored(targetKeys.SPORTS, nextSports, targetUserId);

      calendarEventsRef.current = nextEvents;
      setCalendarEventsState(nextEvents);
      saveStored(targetKeys.EVENTS, nextEvents, targetUserId);

      const res = await executeCloudWrite('insert sport_activities', async ({ client, uid }) => {
        const { error: sportErr } = await client
          .from('sport_activities')
          .insert([toSportActivityDbRow(newActivity, uid)]);
        if (sportErr) return { error: sportErr };

        const { error: evtErr } = await client
          .from('calendar_events')
          .insert([toEventDbRow(linkedEvent, uid)]);
        if (evtErr) return { error: evtErr };

        return { error: null };
      });

      if (!res.success) {
        sportActivitiesRef.current = prevSports;
        setSportActivitiesState(prevSports);
        saveStored(targetKeys.SPORTS, prevSports, targetUserId);

        calendarEventsRef.current = prevEvents;
        setCalendarEventsState(prevEvents);
        saveStored(targetKeys.EVENTS, prevEvents, targetUserId);
        return { success: false, error: res.error, code: res.code };
      }

      return { success: true, data: newActivity };
    },
    [executeCloudWrite, userId]
  );

  const updateSportActivity = useCallback(
    async (
      id: string,
      updates: Partial<SportActivity>
    ): Promise<CloudSyncResult<SportActivity>> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prevSports = sportActivitiesRef.current;
      const prevEvents = calendarEventsRef.current;
      const existing = prevSports.find((item) => item.id === id);
      if (!existing) {
        return { success: false, error: 'Sesi olahraga tidak ditemukan.' };
      }

      const updatedActivity: SportActivity = normalizeLocalSportActivity({
        ...existing,
        ...updates,
        id: existing.id,
        createdAt: existing.createdAt,
        updatedAt: new Date().toISOString(),
      });

      const nextSports = prevSports
        .map((item) => (item.id === id ? updatedActivity : item))
        .sort((a, b) => {
          const cmp = b.activityDate.localeCompare(a.activityDate);
          if (cmp !== 0) return cmp;
          return b.createdAt.localeCompare(a.createdAt);
        });

      const eventPayload = buildCalendarEventPayloadForSport(updatedActivity);
      const existingLinkedEvent = prevEvents.find((e) => e.relatedId === id);
      const targetCalendarEvent: CalendarEvent = existingLinkedEvent
        ? { ...existingLinkedEvent, ...eventPayload }
        : { ...eventPayload, id: generateClientId('evt') };

      const nextEvents = existingLinkedEvent
        ? prevEvents.map((e) => (e.id === existingLinkedEvent.id ? targetCalendarEvent : e))
        : [targetCalendarEvent, ...prevEvents];

      sportActivitiesRef.current = nextSports;
      setSportActivitiesState(nextSports);
      saveStored(targetKeys.SPORTS, nextSports, targetUserId);

      calendarEventsRef.current = nextEvents;
      setCalendarEventsState(nextEvents);
      saveStored(targetKeys.EVENTS, nextEvents, targetUserId);

      const res = await executeCloudWrite('upsert sport_activities', async ({ client, uid }) => {
        const { error: sportErr } = await client
          .from('sport_activities')
          .upsert([toSportActivityDbRow(updatedActivity, uid)], { onConflict: 'id' });
        if (sportErr) return { error: sportErr };

        const { error: evtErr } = await client
          .from('calendar_events')
          .upsert([toEventDbRow(targetCalendarEvent, uid)], { onConflict: 'id' });
        if (evtErr) return { error: evtErr };

        return { error: null };
      });

      if (!res.success) {
        sportActivitiesRef.current = prevSports;
        setSportActivitiesState(prevSports);
        saveStored(targetKeys.SPORTS, prevSports, targetUserId);

        calendarEventsRef.current = prevEvents;
        setCalendarEventsState(prevEvents);
        saveStored(targetKeys.EVENTS, prevEvents, targetUserId);
        return { success: false, error: res.error, code: res.code };
      }

      return { success: true, data: updatedActivity };
    },
    [executeCloudWrite, userId]
  );

  const deleteSportActivity = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);
      const prevSports = sportActivitiesRef.current;
      const prevEvents = calendarEventsRef.current;
      const linkedEvents = prevEvents.filter((e) => e.relatedId === id);

      const nextSports = prevSports.filter((item) => item.id !== id);
      const nextEvents = prevEvents.filter((e) => e.relatedId !== id);

      sportActivitiesRef.current = nextSports;
      setSportActivitiesState(nextSports);
      saveStored(targetKeys.SPORTS, nextSports, targetUserId);

      calendarEventsRef.current = nextEvents;
      setCalendarEventsState(nextEvents);
      saveStored(targetKeys.EVENTS, nextEvents, targetUserId);
      linkedEvents.forEach((evt) => saveEventReminder(evt.id, undefined, targetUserId));

      const res = await executeCloudWrite('delete sport_activities', async ({ client, uid }) => {
        const { error: sportErr } = await client
          .from('sport_activities')
          .delete()
          .eq('id', id)
          .eq('user_id', uid);
        if (sportErr) return { error: sportErr };

        const { error: evtErr } = await client
          .from('calendar_events')
          .delete()
          .eq('related_id', id)
          .eq('user_id', uid);
        if (evtErr) return { error: evtErr };

        return { error: null };
      });

      if (!res.success) {
        sportActivitiesRef.current = prevSports;
        setSportActivitiesState(prevSports);
        saveStored(targetKeys.SPORTS, prevSports, targetUserId);

        calendarEventsRef.current = prevEvents;
        setCalendarEventsState(prevEvents);
        saveStored(targetKeys.EVENTS, prevEvents, targetUserId);
        linkedEvents.forEach((evt) => saveEventReminder(evt.id, evt.reminderMinutes, targetUserId));
      }

      return res;
    },
    [executeCloudWrite, userId]
  );

  // --- CLOUD BULK SYNC HELPERS (for import / reset / wipe) ---
  const syncBundleToCloud = useCallback(
    async (
      bundle: {
        mediaItems: MediaItem[];
        nutritionLogs: DailyNutritionLog[];
        pets: PetProfile[];
        medicalRecords: PetMedicalRecord[];
        medications: PetMedication[];
        calendarEvents: CalendarEvent[];
        notes: NoteItem[];
        dreamLogs: DreamLog[];
        musicTracks: MusicTrack[];
        sportActivities: SportActivity[];
      },
      options?: { successMessage?: string; errorTitle?: string }
    ): Promise<CloudSyncResult> => {
      const ctx = await resolveCloudSession();
      if (!ctx) {
        return { success: true };
      }

      const { client, uid } = ctx;
      const errorTitle = options?.errorTitle || 'Gagal menyimpan ke cloud';
      const successMessage = options?.successMessage || 'Tersimpan ke cloud';

      const upsertChunked = async (
        table: string,
        rows: Record<string, any>[],
        onConflict = 'id',
        chunkSize = 200
      ) => {
        for (let i = 0; i < rows.length; i += chunkSize) {
          const chunk = rows.slice(i, i + chunkSize);
          const { error } = await client.from(table).upsert(chunk, { onConflict });
          if (error) return { error };
        }
        return { error: null };
      };

      try {
        // 1. Delete existing user rows in strict child-before-parent order to respect FK constraints
        const childDelResults = await Promise.all([
          client.from('meal_items').delete().eq('user_id', uid),
          client.from('pet_medical_records').delete().eq('user_id', uid),
          client.from('pet_medications').delete().eq('user_id', uid),
        ]);
        const firstChildDelErr = childDelResults.find((r) => r.error)?.error;
        if (firstChildDelErr) {
          const { formatted, code } = formatSupabaseError(firstChildDelErr);
          showCloudToast('error', errorTitle, formatted);
          return { success: false, error: formatted, code };
        }

        const parentDelResults = await Promise.all([
          client.from('daily_nutrition_logs').delete().eq('user_id', uid),
          client.from('pet_profiles').delete().eq('user_id', uid),
          client.from('media_items').delete().eq('user_id', uid),
          client.from('calendar_events').delete().eq('user_id', uid),
          client.from('notes').delete().eq('user_id', uid),
          client.from('dreams').delete().eq('user_id', uid),
          client.from('music_tracks').delete().eq('user_id', uid),
          client.from('sport_activities').delete().eq('user_id', uid),
        ]);
        const firstParentDelErr = parentDelResults.find((r) => r.error)?.error;
        if (firstParentDelErr) {
          const { formatted, code } = formatSupabaseError(firstParentDelErr);
          showCloudToast('error', errorTitle, formatted);
          return { success: false, error: formatted, code };
        }

        // 2. Sequential parent-before-child upserts with uid strictly stamped onto every row
        if (bundle.pets.length > 0) {
          const res = await upsertChunked(
            'pet_profiles',
            bundle.pets.map((p) => toPetDbRow(p, uid)),
            'id'
          );
          if (res.error) {
            const { formatted, code } = formatSupabaseError(res.error);
            showCloudToast('error', errorTitle, formatted);
            return { success: false, error: formatted, code };
          }
        }

        if (bundle.medicalRecords.length > 0) {
          const res = await upsertChunked(
            'pet_medical_records',
            bundle.medicalRecords.map((r) => toMedicalRecordDbRow(r, uid)),
            'id'
          );
          if (res.error) {
            const { formatted, code } = formatSupabaseError(res.error);
            showCloudToast('error', errorTitle, formatted);
            return { success: false, error: formatted, code };
          }
        }

        if (bundle.medications.length > 0) {
          const res = await upsertChunked(
            'pet_medications',
            bundle.medications.map((m) => toMedicationDbRow(m, uid)),
            'id'
          );
          if (res.error) {
            const { formatted, code } = formatSupabaseError(res.error);
            showCloudToast('error', errorTitle, formatted);
            return { success: false, error: formatted, code };
          }
        }

        if (bundle.nutritionLogs.length > 0) {
          const resLogs = await upsertChunked(
            'daily_nutrition_logs',
            bundle.nutritionLogs.map((l) => toNutritionLogDbRow(l, uid)),
            'user_id,date'
          );
          if (resLogs.error) {
            const { formatted, code } = formatSupabaseError(resLogs.error);
            showCloudToast('error', errorTitle, formatted);
            return { success: false, error: formatted, code };
          }

          const allMeals = bundle.nutritionLogs.flatMap((l) =>
            (l.meals || []).map((meal) => toMealDbRow(meal, l.date, uid))
          );
          if (allMeals.length > 0) {
            const resMeals = await upsertChunked('meal_items', allMeals, 'id');
            if (resMeals.error) {
              const { formatted, code } = formatSupabaseError(resMeals.error);
              showCloudToast('error', errorTitle, formatted);
              return { success: false, error: formatted, code };
            }
          }
        }

        if (bundle.notes.length > 0) {
          const res = await upsertChunked(
            'notes',
            bundle.notes.map((n) => toNoteDbRow(n, uid)),
            'id'
          );
          if (res.error) {
            const { formatted, code } = formatSupabaseError(res.error);
            showCloudToast('error', errorTitle, formatted);
            return { success: false, error: formatted, code };
          }
        }

        if (bundle.calendarEvents.length > 0) {
          const res = await upsertChunked(
            'calendar_events',
            bundle.calendarEvents.map((e) => toEventDbRow(e, uid)),
            'id'
          );
          if (res.error) {
            const { formatted, code } = formatSupabaseError(res.error);
            showCloudToast('error', errorTitle, formatted);
            return { success: false, error: formatted, code };
          }
        }

        if (bundle.mediaItems.length > 0) {
          const res = await upsertChunked(
            'media_items',
            bundle.mediaItems.map((m) => toMediaDbRow(m, uid)),
            'id'
          );
          if (res.error) {
            const { formatted, code } = formatSupabaseError(res.error);
            showCloudToast('error', errorTitle, formatted);
            return { success: false, error: formatted, code };
          }
        }

        if (bundle.dreamLogs.length > 0) {
          const res = await upsertChunked(
            'dreams',
            bundle.dreamLogs.map((d) => toDreamDbRow(d, uid)),
            'id'
          );
          if (res.error) {
            const { formatted, code } = formatSupabaseError(res.error);
            showCloudToast('error', errorTitle, formatted);
            return { success: false, error: formatted, code };
          }
        }

        if (bundle.musicTracks.length > 0) {
          const res = await upsertChunked(
            'music_tracks',
            bundle.musicTracks.map((t) => toMusicDbRow(t, uid)),
            'id'
          );
          if (res.error) {
            const { formatted, code } = formatSupabaseError(res.error);
            showCloudToast('error', errorTitle, formatted);
            return { success: false, error: formatted, code };
          }
        }

        if (bundle.sportActivities.length > 0) {
          const res = await upsertChunked(
            'sport_activities',
            bundle.sportActivities.map((s) => toSportActivityDbRow(s, uid)),
            'id'
          );
          if (res.error) {
            const { formatted, code } = formatSupabaseError(res.error);
            showCloudToast('error', errorTitle, formatted);
            return { success: false, error: formatted, code };
          }
        }

        showCloudToast('success', successMessage);
        return { success: true };
      } catch (err) {
        const { formatted, code } = formatSupabaseError(err);
        console.error('Supabase bulk sync exception:', err);
        showCloudToast('error', errorTitle, formatted);
        return { success: false, error: formatted, code };
      }
    },
    [resolveCloudSession, showCloudToast]
  );

  // --- BACKUP & RESTORE ---
  const exportAllData = useCallback(async (): Promise<CloudSyncResult> => {
    const currentPrefs = prefsRef.current;
    let exportUid: string | null = null;
    let latestMedia = mediaItemsRef.current;
    let latestNutritionLogs = nutritionLogsRef.current;
    let latestPets = petsRef.current;
    let latestMedicalRecords = medicalRecordsRef.current;
    let latestMedications = medicationsRef.current;
    let latestCalendarEvents = calendarEventsRef.current;
    let latestNotes = notesRef.current;
    let latestDreamLogs = dreamLogsRef.current;
    let latestMusicTracks = musicTracksRef.current;
    let latestSportActivities = sportActivitiesRef.current;

    const ctx = await resolveCloudSession();
    if (ctx) {
      const { client, uid } = ctx;
      exportUid = uid;

      const fetchAllRows = async (
        table: string,
        orderCol: string,
        ascending: boolean
      ): Promise<{ data: any[]; error: any }> => {
        const PAGE_SIZE = 1000;
        const rows: any[] = [];
        let from = 0;

        while (true) {
          const { data, error } = await client
            .from(table)
            .select('*')
            .eq('user_id', uid)
            .order(orderCol, { ascending })
            .range(from, from + PAGE_SIZE - 1);

          if (error) {
            return { data: [], error };
          }
          const page = data || [];
          rows.push(...page);
          if (page.length < PAGE_SIZE) {
            break;
          }
          from += PAGE_SIZE;
        }
        return { data: rows, error: null };
      };

      try {
        const [
          notesRes,
          eventsRes,
          mediaRes,
          mealsRes,
          nutritionRes,
          petsRes,
          medicalRes,
          medsRes,
          dreamsRes,
          musicRes,
          sportsRes,
        ] = await Promise.all([
          fetchAllRows('notes', 'updated_at', false),
          fetchAllRows('calendar_events', 'date', true),
          fetchAllRows('media_items', 'updated_at', false),
          fetchAllRows('meal_items', 'created_at', true),
          fetchAllRows('daily_nutrition_logs', 'date', false),
          fetchAllRows('pet_profiles', 'created_at', true),
          fetchAllRows('pet_medical_records', 'date', false),
          fetchAllRows('pet_medications', 'created_at', false),
          fetchAllRows('dreams', 'dream_date', false),
          fetchAllRows('music_tracks', 'updated_at', false),
          fetchAllRows('sport_activities', 'activity_date', false),
        ]);

        const firstErr = [
          notesRes,
          eventsRes,
          mediaRes,
          mealsRes,
          nutritionRes,
          petsRes,
          medicalRes,
          medsRes,
          dreamsRes,
          musicRes,
          sportsRes,
        ].find((r) => r.error)?.error;

        if (firstErr) {
          const { formatted, code } = formatSupabaseError(firstErr);
          showCloudToast('error', 'Gagal mengambil data terbaru dari cloud', formatted);
          return { success: false, error: formatted, code };
        }

        const targetUid = exportUid ?? userId;
        const targetKeys = getScopedStorageKeys(targetUid);
        const remindersMap = loadEventRemindersMap(targetUid);
        latestNotes = notesRes.data.map(mapNoteRow);
        latestCalendarEvents = eventsRes.data.map((row: any) => mapEventRow(row, remindersMap));
        latestMedia = mediaRes.data.map(mapMediaRow);
        latestNutritionLogs = mapNutritionLogs(
          nutritionRes.data,
          mealsRes.data,
          currentPrefs.defaultCalorieGoal,
          currentPrefs.defaultSugarLimit
        );
        latestPets = petsRes.data.map(mapPetRow);
        latestMedicalRecords = medicalRes.data.map(mapMedicalRecordRow);
        latestMedications = medsRes.data.map(mapMedicationRow);
        latestDreamLogs = dreamsRes.data.map(mapDreamRow);
        latestMusicTracks = musicRes.data.map(mapMusicRow);
        latestSportActivities = sportsRes.data.map(mapSportActivityRow);

        // Keep local cache & state aligned with fresh cloud snapshot
        notesRef.current = latestNotes;
        setNotesState(latestNotes);
        saveStored(targetKeys.NOTES, latestNotes, targetUid);

        calendarEventsRef.current = latestCalendarEvents;
        setCalendarEventsState(latestCalendarEvents);
        saveStored(targetKeys.EVENTS, latestCalendarEvents, targetUid);

        mediaItemsRef.current = latestMedia;
        setMediaItemsState(latestMedia);
        saveStored(targetKeys.MEDIA, latestMedia, targetUid);

        nutritionLogsRef.current = latestNutritionLogs;
        setNutritionLogsState(latestNutritionLogs);
        saveStored(targetKeys.NUTRITION, latestNutritionLogs, targetUid);

        petsRef.current = latestPets;
        setPetsState(latestPets);
        saveStored(targetKeys.PETS, latestPets, targetUid);

        medicalRecordsRef.current = latestMedicalRecords;
        setMedicalRecordsState(latestMedicalRecords);
        saveStored(targetKeys.MEDICAL, latestMedicalRecords, targetUid);

        medicationsRef.current = latestMedications;
        setMedicationsState(latestMedications);
        saveStored(targetKeys.MEDS, latestMedications, targetUid);

        dreamLogsRef.current = latestDreamLogs;
        setDreamLogsState(latestDreamLogs);
        saveStored(targetKeys.DREAMS, latestDreamLogs, targetUid);

        musicTracksRef.current = latestMusicTracks;
        setMusicTracksState(latestMusicTracks);
        saveStored(targetKeys.MUSIC, latestMusicTracks, targetUid);

        sportActivitiesRef.current = latestSportActivities;
        setSportActivitiesState(latestSportActivities);
        saveStored(targetKeys.SPORTS, latestSportActivities, targetUid);
      } catch (err) {
        const { formatted, code } = formatSupabaseError(err);
        showCloudToast('error', 'Gagal mengunduh cadangan cloud', formatted);
        return { success: false, error: formatted, code };
      }
    }

    const flatMealItems = latestNutritionLogs.flatMap((log) =>
      (log.meals || []).map((meal) => ({
        ...meal,
        date: log.date,
      }))
    );

    const bundle = {
      version: '2.0',
      exportedAt: new Date().toISOString(),
      backupUserId: exportUid,
      preferences: currentPrefs,
      nutritionTargets: {
        defaultCalorieGoal: currentPrefs.defaultCalorieGoal,
        defaultSugarLimit: currentPrefs.defaultSugarLimit,
        weightUnit: currentPrefs.weightUnit,
      },
      notes: latestNotes,
      calendarEvents: latestCalendarEvents,
      mediaItems: latestMedia,
      nutritionLogs: latestNutritionLogs,
      mealItems: flatMealItems,
      pets: latestPets,
      medicalRecords: latestMedicalRecords,
      medications: latestMedications,
      dreamLogs: latestDreamLogs,
      musicTracks: latestMusicTracks,
      sportActivities: latestSportActivities,
    };

    const fileName = `notomee-backup-${todayIsoDate()}.json`;
    try {
      const jsonStr = JSON.stringify(bundle, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      anchor.rel = 'noopener noreferrer';
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      window.setTimeout(() => {
        if (anchor.parentNode) {
          anchor.parentNode.removeChild(anchor);
        }
        URL.revokeObjectURL(url);
      }, 1500);

      showCloudToast('success', 'File cadangan berhasil dibuat', fileName);
      return { success: true };
    } catch (err) {
      const { formatted, code } = formatSupabaseError(err);
      showCloudToast('error', 'Gagal membuat file cadangan', formatted);
      return { success: false, error: formatted, code };
    }
  }, [resolveCloudSession, showCloudToast, userId]);

  const importAllData = useCallback(
    async (jsonStr: string): Promise<CloudSyncResult> => {
      let data: any;
      try {
        data = JSON.parse(jsonStr);
      } catch {
        const msg = 'Format file cadangan JSON tidak valid atau rusak.';
        showCloudToast('error', 'Gagal memulihkan data', msg);
        return { success: false, error: msg };
      }

      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        const msg = 'Struktur root file JSON harus berupa objek cadangan Notomee.';
        showCloudToast('error', 'Gagal memulihkan data', msg);
        return { success: false, error: msg };
      }

      const hasKnownCollection = [
        'preferences',
        'nutritionTargets',
        'notes',
        'calendarEvents',
        'calendar_events',
        'mediaItems',
        'media_items',
        'nutritionLogs',
        'daily_nutrition_logs',
        'mealItems',
        'meal_items',
        'pets',
        'pet_profiles',
        'medicalRecords',
        'pet_medical_records',
        'medications',
        'pet_medications',
        'dreamLogs',
        'dreams',
        'musicTracks',
        'music_tracks',
        'sportActivities',
        'sport_activities',
      ].some((key) => Object.prototype.hasOwnProperty.call(data, key));

      if (!hasKnownCollection) {
        const msg = 'File JSON tidak mengenali koleksi data Notomee.';
        showCloudToast('error', 'Gagal memulihkan data', msg);
        return { success: false, error: msg };
      }

      const ctx = await resolveCloudSession();
      const activeUid = ctx?.uid ?? null;

      // Determine source backup user id (check root fields first, then row-level user_id)
      let backupUserId: string | null =
        sanitizeNullableText(data.backupUserId) ??
        sanitizeNullableText(data.userId) ??
        sanitizeNullableText(data.user_id);

      if (!backupUserId) {
        const candidateArrays = [
          data.notes,
          data.calendarEvents,
          data.calendar_events,
          data.mediaItems,
          data.media_items,
          data.nutritionLogs,
          data.daily_nutrition_logs,
          data.mealItems,
          data.meal_items,
          data.pets,
          data.pet_profiles,
          data.medicalRecords,
          data.pet_medical_records,
          data.medications,
          data.pet_medications,
          data.dreamLogs,
          data.dreams,
          data.musicTracks,
          data.music_tracks,
          data.sportActivities,
          data.sport_activities,
        ];
        for (const arr of candidateArrays) {
          if (Array.isArray(arr)) {
            const found = arr.find(
              (row) => row && typeof row === 'object' && (row.user_id || row.userId)
            );
            if (found) {
              backupUserId = sanitizeNullableText(found.user_id ?? found.userId);
              if (backupUserId) break;
            }
          }
        }
      }

      // Regenerate UUIDs when restoring into cloud from a different or unknown account
      const shouldRegenerateIds = Boolean(
        activeUid && (!backupUserId || String(backupUserId) !== String(activeUid))
      );

      const petIdMap = new Map<string, string>();
      const entityIdMap = new Map<string, string>();
      const seenIdsByCollection = new Map<string, Set<string>>();

      const resolveItemId = (collection: string, rawId: unknown): string => {
        let seen = seenIdsByCollection.get(collection);
        if (!seen) {
          seen = new Set<string>();
          seenIdsByCollection.set(collection, seen);
        }
        const rawTrimmed = typeof rawId === 'string' && rawId.trim() ? rawId.trim() : '';
        const requiresStandardUuid = collection === 'notes' || collection === 'dreams';
        const candidateId = requiresStandardUuid
          ? rawTrimmed.replace(/^(note|dream)-/i, '')
          : rawTrimmed;
        const isValidCandidate = requiresStandardUuid
          ? STANDARD_UUID_REGEX.test(candidateId)
          : Boolean(candidateId);

        if (!isValidCandidate || shouldRegenerateIds || seen.has(candidateId)) {
          const freshId = generateUuid();
          seen.add(freshId);
          if (rawTrimmed && !entityIdMap.has(rawTrimmed)) {
            entityIdMap.set(rawTrimmed, freshId);
          }
          return freshId;
        }
        seen.add(candidateId);
        return candidateId;
      };

      // 1. Preferences & Nutrition Targets
      const rawPrefsSource =
        data.preferences || data.nutritionTargets
          ? {
              ...(data.preferences && typeof data.preferences === 'object' ? data.preferences : {}),
              ...(data.nutritionTargets && typeof data.nutritionTargets === 'object'
                ? data.nutritionTargets
                : {}),
            }
          : null;
      const nextPrefs = rawPrefsSource
        ? normalizePreferences({ ...prefsRef.current, ...rawPrefsSource })
        : prefsRef.current;

      // 2. Pets (MUST be processed first so pet_id references in records/medications stay valid)
      const rawPetsArr = Array.isArray(data.pets)
        ? data.pets
        : Array.isArray(data.pet_profiles)
        ? data.pet_profiles
        : null;

      const normalizedPets: PetProfile[] = rawPetsArr
        ? rawPetsArr
            .filter((p: any) => p && typeof p === 'object')
            .map((p: any) => {
              const oldId = typeof p.id === 'string' && p.id.trim() ? p.id.trim() : '';
              const nextId = resolveItemId('pets', oldId);
              if (oldId) {
                petIdMap.set(oldId, nextId);
                entityIdMap.set(oldId, nextId);
              }
              const validSpecies = (
                ['dog', 'cat', 'bird', 'rabbit', 'other'] as const
              ).includes(p.species)
                ? p.species
                : 'other';
              return {
                id: nextId,
                name: String(p.name ?? '').trim() || 'Hewan Peliharaan',
                species: validSpecies,
                breed: String(p.breed ?? '').trim(),
                birthDate: sanitizeRequiredDate(p.birthDate ?? p.birth_date),
                gender: p.gender === 'female' ? 'female' : 'male',
                weightKg: Number(p.weightKg ?? p.weight_kg ?? 0) || 0,
                microchipId: sanitizeNullableText(p.microchipId ?? p.microchip_id) ?? undefined,
                avatarUrl: sanitizeNullableText(p.avatarUrl ?? p.avatar_url) ?? undefined,
                allergies: Array.isArray(p.allergies)
                  ? p.allergies.map((a: any) => String(a).trim()).filter(Boolean)
                  : [],
                dietaryNotes: sanitizeNullableText(p.dietaryNotes ?? p.dietary_notes) ?? undefined,
                vetClinicName: sanitizeNullableText(p.vetClinicName ?? p.vet_clinic_name) ?? undefined,
                emergencyContact:
                  sanitizeNullableText(p.emergencyContact ?? p.emergency_contact) ?? undefined,
              };
            })
        : petsRef.current;

      const validPetIdSet = new Set(normalizedPets.map((p) => p.id));

      // 3. Pet Medical Records (remapped petId, filtered to valid pets)
      const rawMedicalArr = Array.isArray(data.medicalRecords)
        ? data.medicalRecords
        : Array.isArray(data.pet_medical_records)
        ? data.pet_medical_records
        : null;

      const normalizedMedicalRecords: PetMedicalRecord[] = rawMedicalArr
        ? rawMedicalArr
            .filter((r: any) => r && typeof r === 'object')
            .map((r: any) => {
              const rawPetId = String(r.petId ?? r.pet_id ?? '').trim();
              const mappedPetId = petIdMap.get(rawPetId) ?? rawPetId;
              const validType = (
                [
                  'vaccine',
                  'checkup',
                  'medication',
                  'surgery',
                  'deworming',
                  'grooming',
                  'lab',
                  'observation',
                ] as const
              ).includes(r.type)
                ? r.type
                : 'checkup';
              return {
                id: resolveItemId('medicalRecords', r.id),
                petId: mappedPetId,
                type: validType,
                title: String(r.title ?? '').trim() || 'Catatan Medis',
                date: sanitizeRequiredDate(r.date),
                nextDueDate: sanitizeNullableDate(r.nextDueDate ?? r.next_due_date) ?? undefined,
                clinicName: sanitizeNullableText(r.clinicName ?? r.clinic_name) ?? undefined,
                veterinarian: sanitizeNullableText(r.veterinarian) ?? undefined,
                cost:
                  r.cost != null && Number.isFinite(Number(r.cost))
                    ? Number(r.cost)
                    : undefined,
                notes: sanitizeNullableText(r.notes) ?? undefined,
                completed: Boolean(r.completed ?? true),
              };
            })
            .filter((r: PetMedicalRecord) => Boolean(r.petId && validPetIdSet.has(r.petId)))
        : medicalRecordsRef.current;

      // 4. Pet Medications (remapped petId, filtered to valid pets)
      const rawMedsArr = Array.isArray(data.medications)
        ? data.medications
        : Array.isArray(data.pet_medications)
        ? data.pet_medications
        : null;

      const normalizedMedications: PetMedication[] = rawMedsArr
        ? rawMedsArr
            .filter((m: any) => m && typeof m === 'object')
            .map((m: any) => {
              const rawPetId = String(m.petId ?? m.pet_id ?? '').trim();
              const mappedPetId = petIdMap.get(rawPetId) ?? rawPetId;
              return {
                id: resolveItemId('medications', m.id),
                petId: mappedPetId,
                name: String(m.name ?? '').trim() || 'Obat',
                dosage: String(m.dosage ?? '').trim(),
                frequency: String(m.frequency ?? '').trim(),
                startDate: sanitizeRequiredDate(m.startDate ?? m.start_date),
                endDate: sanitizeNullableDate(m.endDate ?? m.end_date) ?? undefined,
                isActive: Boolean(m.isActive ?? m.is_active ?? true),
                notes: sanitizeNullableText(m.notes) ?? undefined,
              };
            })
            .filter((m: PetMedication) => Boolean(m.petId && validPetIdSet.has(m.petId)))
        : medicationsRef.current;

      // 5. Media Items
      const rawMediaArr = Array.isArray(data.mediaItems)
        ? data.mediaItems
        : Array.isArray(data.media_items)
        ? data.media_items
        : null;

      const normalizedMedia: MediaItem[] = rawMediaArr
        ? rawMediaArr
            .filter((m: any) => m && typeof m === 'object')
            .map((m: any) => {
              const rawSeries = m.seriesDetails ?? m.series_details;
              const rawDuration = m.durationNotes ?? m.duration_notes;
              const type = m.type === 'series' ? 'series' : 'movie';
              const status = (['watchlist', 'watching', 'completed', 'dropped'] as const).includes(
                m.status
              )
                ? m.status
                : 'watchlist';
              return {
                id: resolveItemId('mediaItems', m.id),
                title: String(m.title ?? '').trim() || 'Tanpa Judul',
                type,
                status,
                releaseDate: sanitizeNullableDate(m.releaseDate ?? m.release_date) ?? undefined,
                rating: Number(m.rating ?? 0) || 0,
                posterUrl: sanitizeNullableText(m.posterUrl ?? m.poster_url) ?? undefined,
                genres: Array.isArray(m.genres)
                  ? m.genres.map((g: any) => String(g).trim()).filter(Boolean)
                  : [],
                notes: sanitizeNullableText(m.notes) ?? undefined,
                seriesDetails:
                  type === 'series' && rawSeries && typeof rawSeries === 'object'
                    ? {
                        totalSeasons: Math.max(1, Number(rawSeries.totalSeasons ?? 1) || 1),
                        totalEpisodes: Math.max(1, Number(rawSeries.totalEpisodes ?? 1) || 1),
                        currentSeason: Math.max(1, Number(rawSeries.currentSeason ?? 1) || 1),
                        currentEpisode: Math.max(0, Number(rawSeries.currentEpisode ?? 0) || 0),
                      }
                    : undefined,
                scheduledWatchDate:
                  sanitizeNullableDate(m.scheduledWatchDate ?? m.scheduled_watch_date) ?? undefined,
                durationNotes:
                  rawDuration && typeof rawDuration === 'object'
                    ? {
                        hours: Math.max(0, Number(rawDuration.hours ?? 0) || 0),
                        minutes: Math.max(0, Number(rawDuration.minutes ?? 0) || 0),
                        seconds: Math.max(0, Number(rawDuration.seconds ?? 0) || 0),
                      }
                    : undefined,
                updatedAt: sanitizeIsoTimestamp(m.updatedAt ?? m.updated_at ?? m.created_at),
              };
            })
        : mediaItemsRef.current;

      // 6. Nutrition Logs & Meal Items (deduplicated by date and meal signature)
      const rawLogsArr = Array.isArray(data.nutritionLogs)
        ? data.nutritionLogs
        : Array.isArray(data.daily_nutrition_logs)
        ? data.daily_nutrition_logs
        : null;
      const rawMealsArr = Array.isArray(data.mealItems)
        ? data.mealItems
        : Array.isArray(data.meal_items)
        ? data.meal_items
        : null;

      let normalizedNutrition: DailyNutritionLog[];
      if (rawLogsArr || rawMealsArr) {
        const logsByDate = new Map<string, DailyNutritionLog>();
        const seenMealKeysByDate = new Map<string, Set<string>>();

        const normalizeOneMeal = (rawMeal: any): MealItem => {
          const mealType = (['breakfast', 'lunch', 'dinner', 'snack'] as const).includes(
            rawMeal.mealType ?? rawMeal.meal_type
          )
            ? (rawMeal.mealType ?? rawMeal.meal_type)
            : 'snack';
          return {
            id: resolveItemId('mealItems', rawMeal.id),
            mealType,
            name: String(rawMeal.name ?? '').trim() || 'Makanan',
            calories: Math.max(0, Math.round(Number(rawMeal.calories ?? 0) || 0)),
            sugarGrams: Number(rawMeal.sugarGrams ?? rawMeal.sugar_grams ?? 0) || 0,
            proteinGrams:
              (rawMeal.proteinGrams ?? rawMeal.protein_grams) != null
                ? Number(rawMeal.proteinGrams ?? rawMeal.protein_grams)
                : undefined,
            carbsGrams:
              (rawMeal.carbsGrams ?? rawMeal.carbs_grams) != null
                ? Number(rawMeal.carbsGrams ?? rawMeal.carbs_grams)
                : undefined,
            fatGrams:
              (rawMeal.fatGrams ?? rawMeal.fat_grams) != null
                ? Number(rawMeal.fatGrams ?? rawMeal.fat_grams)
                : undefined,
            time: String(rawMeal.time ?? '12:00').trim() || '12:00',
          };
        };

        const appendMealToDate = (dateStr: string, rawMeal: any) => {
          if (!rawMeal || typeof rawMeal !== 'object') return;
          const origMealId =
            typeof rawMeal.id === 'string' && rawMeal.id.trim() ? rawMeal.id.trim() : '';
          const mealSig = origMealId
            ? `id:${origMealId}`
            : `sig:${rawMeal.name}|${rawMeal.time}|${rawMeal.calories}|${rawMeal.mealType ?? rawMeal.meal_type}`;

          let seenSet = seenMealKeysByDate.get(dateStr);
          if (!seenSet) {
            seenSet = new Set<string>();
            seenMealKeysByDate.set(dateStr, seenSet);
          }
          if (seenSet.has(mealSig)) return;
          seenSet.add(mealSig);

          const cleanMeal = normalizeOneMeal(rawMeal);
          const existingLog = logsByDate.get(dateStr);
          if (existingLog) {
            existingLog.meals.push(cleanMeal);
          } else {
            logsByDate.set(dateStr, {
              date: dateStr,
              caloriesConsumed: cleanMeal.calories,
              calorieGoal: nextPrefs.defaultCalorieGoal,
              sugarGrams: cleanMeal.sugarGrams,
              sugarLimitGrams: nextPrefs.defaultSugarLimit,
              waterMl: 0,
              meals: [cleanMeal],
            });
          }
        };

        if (rawLogsArr) {
          for (const rawLog of rawLogsArr) {
            if (!rawLog || typeof rawLog !== 'object') continue;
            const dateStr = sanitizeNullableDate(rawLog.date);
            if (!dateStr) continue;

            if (!logsByDate.has(dateStr)) {
              logsByDate.set(dateStr, {
                date: dateStr,
                caloriesConsumed: Math.max(
                  0,
                  Math.round(Number(rawLog.caloriesConsumed ?? rawLog.calories_consumed ?? 0) || 0)
                ),
                calorieGoal: Math.max(
                  0,
                  Math.round(
                    Number(
                      rawLog.calorieGoal ?? rawLog.calorie_goal ?? nextPrefs.defaultCalorieGoal
                    ) || nextPrefs.defaultCalorieGoal
                  )
                ),
                sugarGrams: Number(rawLog.sugarGrams ?? rawLog.sugar_grams ?? 0) || 0,
                sugarLimitGrams:
                  Number(
                    rawLog.sugarLimitGrams ?? rawLog.sugar_limit_grams ?? nextPrefs.defaultSugarLimit
                  ) || nextPrefs.defaultSugarLimit,
                weightKg:
                  (rawLog.weightKg ?? rawLog.weight_kg) != null
                    ? Number(rawLog.weightKg ?? rawLog.weight_kg)
                    : undefined,
                waterMl: Math.max(
                  0,
                  Math.round(Number(rawLog.waterMl ?? rawLog.water_ml ?? 0) || 0)
                ),
                notes: sanitizeNullableText(rawLog.notes) ?? undefined,
                meals: [],
              });
            }

            if (Array.isArray(rawLog.meals)) {
              for (const m of rawLog.meals) {
                appendMealToDate(dateStr, m);
              }
            }
          }
        }

        if (rawMealsArr) {
          for (const rawMeal of rawMealsArr) {
            if (!rawMeal || typeof rawMeal !== 'object') continue;
            const dateStr = sanitizeNullableDate(rawMeal.date ?? rawMeal.log_date);
            if (!dateStr) continue;
            appendMealToDate(dateStr, rawMeal);
          }
        }

        normalizedNutrition = Array.from(logsByDate.values())
          .map((log) => {
            if (log.meals.length > 0) {
              return {
                ...log,
                caloriesConsumed: log.meals.reduce((s, m) => s + Number(m.calories || 0), 0),
                sugarGrams:
                  Math.round(log.meals.reduce((s, m) => s + Number(m.sugarGrams || 0), 0) * 10) /
                  10,
              };
            }
            return log;
          })
          .sort((a, b) => b.date.localeCompare(a.date));
      } else {
        normalizedNutrition = nutritionLogsRef.current;
      }

      // 7. Notes
      const rawNotesArr = Array.isArray(data.notes) ? data.notes : null;
      const normalizedNotes: NoteItem[] = rawNotesArr
        ? rawNotesArr
            .filter((n: any) => n && typeof n === 'object')
            .map((n: any) =>
              normalizeLocalNoteItem({
                ...n,
                id: resolveItemId('notes', n.id),
              })
            )
        : notesRef.current;

      // 8. Dreams
      const rawDreamsArr = Array.isArray(data.dreamLogs)
        ? data.dreamLogs
        : Array.isArray(data.dreams)
        ? data.dreams
        : null;
      const normalizedDreams: DreamLog[] = rawDreamsArr
        ? rawDreamsArr
            .filter((d: any) => d && typeof d === 'object')
            .map((d: any) =>
              normalizeLocalDreamLog({
                ...d,
                id: resolveItemId('dreams', d.id),
              })
            )
        : dreamLogsRef.current;

      // 9. Music Tracks
      const rawMusicArr = Array.isArray(data.musicTracks)
        ? data.musicTracks
        : Array.isArray(data.music_tracks)
        ? data.music_tracks
        : null;
      const normalizedMusic: MusicTrack[] = rawMusicArr
        ? rawMusicArr
            .filter((t: any) => t && typeof t === 'object')
            .map((t: any) => {
              const now = new Date().toISOString();
              const trackUri = sanitizeNullableText(t.trackUri ?? t.track_uri) ?? '';
              const spotifyUrl = sanitizeNullableText(t.spotifyUrl ?? t.spotify_url) ?? '';
              return {
                id: resolveItemId('musicTracks', t.id),
                trackUri: normalizeSpotifyTrackUri(trackUri || spotifyUrl),
                title: String(t.title ?? '').trim() || 'Untitled Track',
                artist: String(t.artist ?? '').trim() || 'Unknown Artist',
                album: sanitizeNullableText(t.album) ?? '',
                releaseDate: sanitizeNullableText(t.releaseDate ?? t.release_date) ?? '',
                durationMs: Math.max(0, Math.round(Number(t.durationMs ?? t.duration_ms ?? 0) || 0)),
                coverUrl: sanitizeNullableText(t.coverUrl ?? t.cover_url) ?? '',
                spotifyUrl: normalizeSpotifyTrackUrl(spotifyUrl || trackUri) || spotifyUrl,
                playlists: Array.isArray(t.playlists)
                  ? t.playlists.map((p: any) => String(p).trim()).filter(Boolean)
                  : [],
                genres: Array.isArray(t.genres)
                  ? t.genres.map((g: any) => String(g).trim()).filter(Boolean)
                  : [],
                moodTags: Array.isArray(t.moodTags ?? t.mood_tags)
                  ? (t.moodTags ?? t.mood_tags).map((m: any) => String(m).trim()).filter(Boolean)
                  : [],
                rating: Number(t.rating ?? 0) || 0,
                favoriteLyric: sanitizeNullableText(t.favoriteLyric ?? t.favorite_lyric) ?? '',
                memoryNotes: sanitizeNullableText(t.memoryNotes ?? t.memory_notes) ?? '',
                isPinned: Boolean(t.isPinned ?? t.is_pinned ?? false),
                addedAt: sanitizeNullableText(t.addedAt ?? t.added_at) ?? now,
                createdAt: sanitizeIsoTimestamp(t.createdAt ?? t.created_at),
                updatedAt: sanitizeIsoTimestamp(t.updatedAt ?? t.updated_at ?? t.created_at),
              };
            })
        : musicTracksRef.current;

      // 9b. Sport Activities (before Calendar Events so relatedId remapping stays valid)
      const rawSportsArr = Array.isArray(data.sportActivities)
        ? data.sportActivities
        : Array.isArray(data.sport_activities)
        ? data.sport_activities
        : null;
      const normalizedSports: SportActivity[] = rawSportsArr
        ? rawSportsArr
            .filter((s: any) => s && typeof s === 'object')
            .map((s: any) => {
              const oldId = typeof s.id === 'string' && s.id.trim() ? s.id.trim() : '';
              const nextId = resolveItemId('sportActivities', oldId);
              if (oldId && !entityIdMap.has(oldId)) {
                entityIdMap.set(oldId, nextId);
              }
              return normalizeLocalSportActivity({
                ...s,
                id: nextId,
              });
            })
        : sportActivitiesRef.current;

      // 10. Calendar Events (processed after other entities so relatedId can be remapped if needed)
      const rawEventsArr = Array.isArray(data.calendarEvents)
        ? data.calendarEvents
        : Array.isArray(data.calendar_events)
        ? data.calendar_events
        : null;
      const normalizedEvents: CalendarEvent[] = rawEventsArr
        ? rawEventsArr
            .filter((e: any) => e && typeof e === 'object')
            .map((e: any) => {
              const rawRelated = sanitizeNullableText(e.relatedId ?? e.related_id);
              const mappedRelated = rawRelated ? entityIdMap.get(rawRelated) ?? rawRelated : undefined;
              const validCategory = (
                ['media', 'nutrition', 'pet', 'personal'] as const
              ).includes(e.category)
                ? e.category
                : 'personal';
              return {
                id: resolveItemId('calendarEvents', e.id),
                title: String(e.title ?? '').trim() || 'Acara',
                date: sanitizeRequiredDate(e.date),
                time: sanitizeNullableText(e.time) ?? undefined,
                category: validCategory,
                description: sanitizeNullableText(e.description) ?? undefined,
                relatedId: mappedRelated,
                isCompleted:
                  (e.isCompleted ?? e.is_completed) != null
                    ? Boolean(e.isCompleted ?? e.is_completed)
                    : undefined,
                reminderMinutes:
                  e.reminderMinutes !== undefined
                    ? (e.reminderMinutes as number | null)
                    : e.reminder_minutes !== undefined
                    ? (e.reminder_minutes as number | null)
                    : undefined,
              };
            })
        : calendarEventsRef.current;

      // Persist sequentially to Supabase first when authenticated
      if (canSyncCloud && ctx) {
        const cloudResult = await syncBundleToCloud(
          {
            mediaItems: normalizedMedia,
            nutritionLogs: normalizedNutrition,
            pets: normalizedPets,
            medicalRecords: normalizedMedicalRecords,
            medications: normalizedMedications,
            calendarEvents: normalizedEvents,
            notes: normalizedNotes,
            dreamLogs: normalizedDreams,
            musicTracks: normalizedMusic,
            sportActivities: normalizedSports,
          },
          {
            successMessage: 'Data berhasil dipulihkan ke cloud',
            errorTitle: 'Gagal memulihkan data ke cloud',
          }
        );

        if (!cloudResult.success) {
          return cloudResult;
        }
      }

      // Update local state and localStorage after cloud sync succeeds (or immediately in offline mode)
      const targetUserId = userId;
      const targetKeys = getScopedStorageKeys(targetUserId);

      prefsRef.current = nextPrefs;
      setPreferencesState(nextPrefs);
      saveStored(targetKeys.PREFS, nextPrefs, targetUserId);

      mediaItemsRef.current = normalizedMedia;
      setMediaItemsState(normalizedMedia);
      saveStored(targetKeys.MEDIA, normalizedMedia, targetUserId);

      nutritionLogsRef.current = normalizedNutrition;
      setNutritionLogsState(normalizedNutrition);
      saveStored(targetKeys.NUTRITION, normalizedNutrition, targetUserId);

      petsRef.current = normalizedPets;
      setPetsState(normalizedPets);
      saveStored(targetKeys.PETS, normalizedPets, targetUserId);

      medicalRecordsRef.current = normalizedMedicalRecords;
      setMedicalRecordsState(normalizedMedicalRecords);
      saveStored(targetKeys.MEDICAL, normalizedMedicalRecords, targetUserId);

      medicationsRef.current = normalizedMedications;
      setMedicationsState(normalizedMedications);
      saveStored(targetKeys.MEDS, normalizedMedications, targetUserId);

      calendarEventsRef.current = normalizedEvents;
      setCalendarEventsState(normalizedEvents);
      saveStored(targetKeys.EVENTS, normalizedEvents, targetUserId);

      const importedReminders: Record<string, number | null> = {};
      normalizedEvents.forEach((evt) => {
        if (evt.id && evt.reminderMinutes !== undefined) {
          importedReminders[evt.id] = evt.reminderMinutes;
        }
      });
      saveStored(targetKeys.EVENT_REMINDERS, importedReminders, targetUserId);

      notesRef.current = normalizedNotes;
      setNotesState(normalizedNotes);
      saveStored(targetKeys.NOTES, normalizedNotes, targetUserId);

      dreamLogsRef.current = normalizedDreams;
      setDreamLogsState(normalizedDreams);
      saveStored(targetKeys.DREAMS, normalizedDreams, targetUserId);

      musicTracksRef.current = normalizedMusic;
      setMusicTracksState(normalizedMusic);
      saveStored(targetKeys.MUSIC, normalizedMusic, targetUserId);

      sportActivitiesRef.current = normalizedSports;
      setSportActivitiesState(normalizedSports);
      saveStored(targetKeys.SPORTS, normalizedSports, targetUserId);

      if (!canSyncCloud || !ctx) {
        showCloudToast('success', 'Data berhasil dipulihkan ke penyimpanan lokal');
      }

      return { success: true };
    },
    [canSyncCloud, resolveCloudSession, showCloudToast, syncBundleToCloud, userId]
  );

  const clearAllData = useCallback(() => {
    const targetUserId = userId;
    const targetKeys = getScopedStorageKeys(targetUserId);

    // Clean Wipe: empty all content records without injecting sample data
    mediaItemsRef.current = [];
    nutritionLogsRef.current = [];
    petsRef.current = [];
    medicalRecordsRef.current = [];
    medicationsRef.current = [];
    calendarEventsRef.current = [];
    notesRef.current = [];
    dreamLogsRef.current = [];
    musicTracksRef.current = [];
    sportActivitiesRef.current = [];

    setMediaItemsState([]);
    setNutritionLogsState([]);
    setPetsState([]);
    setMedicalRecordsState([]);
    setMedicationsState([]);
    setCalendarEventsState([]);
    setNotesState([]);
    setDreamLogsState([]);
    setMusicTracksState([]);
    setSportActivitiesState([]);

    saveStored(targetKeys.MEDIA, [], targetUserId);
    saveStored(targetKeys.NUTRITION, [], targetUserId);
    saveStored(targetKeys.PETS, [], targetUserId);
    saveStored(targetKeys.MEDICAL, [], targetUserId);
    saveStored(targetKeys.MEDS, [], targetUserId);
    saveStored(targetKeys.EVENTS, [], targetUserId);
    saveStored(targetKeys.EVENT_REMINDERS, {}, targetUserId);
    saveStored(targetKeys.NOTES, [], targetUserId);
    saveStored(targetKeys.DREAMS, [], targetUserId);
    saveStored(targetKeys.MUSIC, [], targetUserId);
    saveStored(targetKeys.SPORTS, [], targetUserId);

    if (canSyncCloud) {
      void syncBundleToCloud({
        mediaItems: [],
        nutritionLogs: [],
        pets: [],
        medicalRecords: [],
        medications: [],
        calendarEvents: [],
        notes: [],
        dreamLogs: [],
        musicTracks: [],
        sportActivities: [],
      });
    }
  }, [canSyncCloud, syncBundleToCloud, userId]);

  const resetToSeed = useCallback(() => {
    clearAllData();
  }, [clearAllData]);

  return {
    cloudToast,
    showCloudToast,
    dismissCloudToast,
    preferences,
    updatePreferences,
    toggleTheme,
    setTheme,
    // Media
    mediaItems,
    addMediaItem,
    updateMediaItem,
    deleteMediaItem,
    incrementEpisode,
    decrementEpisode,
    // Nutrition
    nutritionLogs,
    getLogForDate,
    addMealToDate,
    updateMealInDate,
    deleteMealFromDate,
    updateWeightForDate,
    updateWaterForDate,
    // Pets
    pets,
    addPet,
    updatePet,
    deletePet,
    // Medical
    medicalRecords,
    addMedicalRecord,
    updateMedicalRecord,
    deleteMedicalRecord,
    // Medications
    medications,
    addMedication,
    updateMedication,
    deleteMedication,
    // Events
    calendarEvents,
    addCalendarEvent,
    updateCalendarEvent,
    deleteCalendarEvent,
    // Notes
    notes,
    addNote,
    updateNote,
    deleteNote,
    togglePinNote,
    // Dream Catcher
    dreamLogs,
    addDreamLog,
    updateDreamLog,
    deleteDreamLog,
    // Music Vault
    musicTracks,
    addMusicTrack,
    updateMusicTrack,
    deleteMusicTrack,
    togglePinMusicTrack,
    importMusicTracksBatch,
    // Sport Tracker (Olahraga)
    sportActivities,
    addSportActivity,
    updateSportActivity,
    deleteSportActivity,
    // Backup & Reset
    exportAllData,
    importAllData,
    resetToSeed,
    clearAllData,
  };
}
