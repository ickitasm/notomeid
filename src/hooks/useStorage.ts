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

const STORAGE_KEYS = {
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
};

export const ALL_MODULE_IDS: ModuleId[] = [
  'notes',
  'calendar',
  'media',
  'nutrition',
  'pet',
  'dream',
  'music',
];

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'light',
  language: 'id',
  enabledModules: [...ALL_MODULE_IDS],
  defaultCalorieGoal: 2100,
  defaultSugarLimit: 36,
  weightUnit: 'kg',
};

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
    enabledModules: validModules.length > 0 ? validModules : [...ALL_MODULE_IDS],
    defaultCalorieGoal: Number(raw?.defaultCalorieGoal) || DEFAULT_PREFERENCES.defaultCalorieGoal,
    defaultSugarLimit: Number(raw?.defaultSugarLimit) || DEFAULT_PREFERENCES.defaultSugarLimit,
    weightUnit: raw?.weightUnit === 'lbs' ? 'lbs' : 'kg',
  };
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

function saveStored<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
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

function sanitizeNullableDate(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return trimmed ? trimmed : null;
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

function loadEventRemindersMap(): Record<string, number | null> {
  return loadStored<Record<string, number | null>>(STORAGE_KEYS.EVENT_REMINDERS, {});
}

function saveEventReminder(eventId: string, reminderMinutes: number | null | undefined) {
  const map = loadEventRemindersMap();
  if (reminderMinutes === undefined) {
    delete map[eventId];
  } else {
    map[eventId] = reminderMinutes;
  }
  saveStored(STORAGE_KEYS.EVENT_REMINDERS, map);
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
    id: String(raw?.id || generateClientId('note')),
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
    id: String(raw?.id || generateClientId('dream')),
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

  return {
    id: item.id,
    user_id: userId,
    title: String(item.title ?? '').trim(),
    type: item.type,
    status: item.status,
    release_date: sanitizeNullableDate(item.releaseDate),
    rating: Number.isFinite(Number(item.rating)) ? Number(item.rating) : 0,
    poster_url: sanitizeNullableText(item.posterUrl),
    genres: Array.isArray(item.genres) ? item.genres : [],
    notes: sanitizeNullableText(item.notes),
    series_details: cleanSeriesDetails,
    scheduled_watch_date: sanitizeNullableDate(item.scheduledWatchDate),
    duration_notes: cleanDurationNotes,
    updated_at: item.updatedAt || new Date().toISOString(),
  };
}

function toNutritionLogDbRow(log: DailyNutritionLog, userId: string) {
  return {
    id: `${userId}_${log.date}`,
    user_id: userId,
    date: sanitizeNullableDate(log.date),
    calories_consumed: Math.round(Number(log.caloriesConsumed ?? 0) || 0),
    calorie_goal: Math.round(Number(log.calorieGoal ?? 2100) || 2100),
    sugar_grams: Number(log.sugarGrams ?? 0) || 0,
    sugar_limit_grams: Number(log.sugarLimitGrams ?? 36) || 36,
    weight_kg: log.weightKg != null && !Number.isNaN(Number(log.weightKg)) ? Number(log.weightKg) : null,
    water_ml: Math.round(Number(log.waterMl ?? 0) || 0),
    notes: sanitizeNullableText(log.notes),
    updated_at: new Date().toISOString(),
  };
}

function toMealDbRow(meal: MealItem, dateStr: string, userId: string) {
  return {
    id: meal.id,
    user_id: userId,
    date: sanitizeNullableDate(dateStr),
    meal_type: meal.mealType,
    name: String(meal.name ?? '').trim(),
    calories: Math.round(Number(meal.calories ?? 0) || 0),
    sugar_grams: Number(meal.sugarGrams ?? 0) || 0,
    protein_grams: meal.proteinGrams != null && !Number.isNaN(Number(meal.proteinGrams)) ? Number(meal.proteinGrams) : null,
    carbs_grams: meal.carbsGrams != null && !Number.isNaN(Number(meal.carbsGrams)) ? Number(meal.carbsGrams) : null,
    fat_grams: meal.fatGrams != null && !Number.isNaN(Number(meal.fatGrams)) ? Number(meal.fatGrams) : null,
    time: String(meal.time ?? '12:00').trim() || '12:00',
  };
}

function toPetDbRow(pet: PetProfile, userId: string) {
  return {
    id: pet.id,
    user_id: userId,
    name: String(pet.name ?? '').trim(),
    species: pet.species,
    breed: String(pet.breed ?? '').trim(),
    birth_date: sanitizeNullableDate(pet.birthDate),
    gender: pet.gender,
    weight_kg: Number(pet.weightKg ?? 0) || 0,
    microchip_id: sanitizeNullableText(pet.microchipId),
    avatar_url: sanitizeNullableText(pet.avatarUrl),
    allergies: Array.isArray(pet.allergies) ? pet.allergies : [],
    dietary_notes: sanitizeNullableText(pet.dietaryNotes),
    vet_clinic_name: sanitizeNullableText(pet.vetClinicName),
    emergency_contact: sanitizeNullableText(pet.emergencyContact),
    updated_at: new Date().toISOString(),
  };
}

function toMedicalRecordDbRow(record: PetMedicalRecord, userId: string) {
  return {
    id: record.id,
    user_id: userId,
    pet_id: record.petId,
    type: record.type,
    title: String(record.title ?? '').trim(),
    date: sanitizeNullableDate(record.date),
    next_due_date: sanitizeNullableDate(record.nextDueDate),
    clinic_name: sanitizeNullableText(record.clinicName),
    veterinarian: sanitizeNullableText(record.veterinarian),
    cost: record.cost != null && !Number.isNaN(Number(record.cost)) ? Number(record.cost) : null,
    notes: sanitizeNullableText(record.notes),
    completed: Boolean(record.completed),
  };
}

function toMedicationDbRow(med: PetMedication, userId: string) {
  return {
    id: med.id,
    user_id: userId,
    pet_id: med.petId,
    name: String(med.name ?? '').trim(),
    dosage: String(med.dosage ?? '').trim(),
    frequency: String(med.frequency ?? '').trim(),
    start_date: sanitizeNullableDate(med.startDate),
    end_date: sanitizeNullableDate(med.endDate),
    is_active: Boolean(med.isActive),
    notes: sanitizeNullableText(med.notes),
  };
}

function toEventDbRow(evt: CalendarEvent, userId: string) {
  return {
    id: evt.id,
    user_id: userId,
    title: String(evt.title ?? '').trim(),
    date: sanitizeNullableDate(evt.date),
    time: sanitizeNullableText(evt.time),
    category: evt.category,
    description: sanitizeNullableText(evt.description),
    related_id: sanitizeNullableText(evt.relatedId),
    is_completed: Boolean(evt.isCompleted ?? false),
  };
}

function toNoteDbRow(note: NoteItem, userId: string) {
  return {
    id: note.id,
    user_id: userId,
    title: String(note.title ?? '').trim() || 'Catatan Tanpa Judul',
    category: normalizeNoteCategory(note.category),
    content: String(note.content ?? ''),
    footnotes: normalizeNoteFootnotes(note.footnotes),
    is_pinned: Boolean(note.isPinned),
    created_at: note.createdAt || new Date().toISOString(),
    updated_at: note.updatedAt || new Date().toISOString(),
  };
}

function toDreamDbRow(dream: DreamLog, userId: string) {
  const clarity = Math.min(5, Math.max(1, Math.round(Number(dream.clarityLevel ?? 3) || 3)));
  const rawRating = Number(dream.rating ?? 0);
  const cleanRating = Number.isFinite(rawRating) ? Math.min(10, Math.max(0, rawRating)) : 0;

  return {
    id: dream.id,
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
    created_at: dream.createdAt || new Date().toISOString(),
    updated_at: dream.updatedAt || new Date().toISOString(),
  };
}

function toMusicDbRow(track: MusicTrack, userId: string) {
  return {
    id: track.id,
    user_id: userId,
    track_uri: sanitizeNullableText(track.trackUri),
    title: String(track.title ?? '').trim(),
    artist: String(track.artist ?? '').trim(),
    album: sanitizeNullableText(track.album),
    release_date: sanitizeNullableText(track.releaseDate),
    duration_ms: Math.round(Number(track.durationMs ?? 0) || 0),
    cover_url: sanitizeNullableText(track.coverUrl),
    spotify_url: sanitizeNullableText(track.spotifyUrl),
    playlists: Array.isArray(track.playlists) ? track.playlists : [],
    genres: Array.isArray(track.genres) ? track.genres : [],
    mood_tags: Array.isArray(track.moodTags) ? track.moodTags : [],
    rating: Number(track.rating ?? 0) || 0,
    favorite_lyric: sanitizeNullableText(track.favoriteLyric),
    memory_notes: sanitizeNullableText(track.memoryNotes),
    is_pinned: Boolean(track.isPinned),
    added_at: sanitizeNullableText(track.addedAt),
    created_at: track.createdAt || new Date().toISOString(),
    updated_at: track.updatedAt || new Date().toISOString(),
  };
}

export function useStorage(userId?: string | null, forceWarmPaperDom = false) {
  const [preferences, setPreferencesState] = useState<UserPreferences>(() =>
    normalizePreferences(loadStored<Partial<UserPreferences>>(STORAGE_KEYS.PREFS, DEFAULT_PREFERENCES))
  );

  const [mediaItems, setMediaItemsState] = useState<MediaItem[]>(() =>
    loadStored<MediaItem[]>(STORAGE_KEYS.MEDIA, [])
  );

  const [nutritionLogs, setNutritionLogsState] = useState<DailyNutritionLog[]>(() =>
    loadStored<DailyNutritionLog[]>(STORAGE_KEYS.NUTRITION, [])
  );

  const [pets, setPetsState] = useState<PetProfile[]>(() =>
    loadStored<PetProfile[]>(STORAGE_KEYS.PETS, [])
  );

  const [medicalRecords, setMedicalRecordsState] = useState<PetMedicalRecord[]>(() =>
    loadStored<PetMedicalRecord[]>(STORAGE_KEYS.MEDICAL, [])
  );

  const [medications, setMedicationsState] = useState<PetMedication[]>(() =>
    loadStored<PetMedication[]>(STORAGE_KEYS.MEDS, [])
  );

  const [calendarEvents, setCalendarEventsState] = useState<CalendarEvent[]>(() =>
    loadStored<CalendarEvent[]>(STORAGE_KEYS.EVENTS, [])
  );

  const [notes, setNotesState] = useState<NoteItem[]>(() =>
    loadStored<any[]>(STORAGE_KEYS.NOTES, []).map(normalizeLocalNoteItem)
  );

  const [dreamLogs, setDreamLogsState] = useState<DreamLog[]>(() =>
    loadStored<any[]>(STORAGE_KEYS.DREAMS, []).map(normalizeLocalDreamLog)
  );

  const [musicTracks, setMusicTracksState] = useState<MusicTrack[]>(() =>
    loadStored<MusicTrack[]>(STORAGE_KEYS.MUSIC, [])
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
    } catch {
      // Fallback to active userId
    }
    return { client: supabase, uid: userId };
  }, [userId]);

  const executeCloudWrite = useCallback(
    async (
      label: string,
      op: (ctx: { client: NonNullable<typeof supabase>; uid: string }) => PromiseLike<{ error: any }>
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
        showCloudToast('success', 'Tersimpan ke cloud');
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

  // Hydrate all user tables from Supabase when authenticated
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !userId) return;

    const client = supabase;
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
        ] = await Promise.all([
          client.from('media_items').select('*').eq('user_id', userId).order('updated_at', { ascending: false }),
          client.from('daily_nutrition_logs').select('*').eq('user_id', userId).order('date', { ascending: false }),
          client.from('meal_items').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
          client.from('pet_profiles').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
          client.from('pet_medical_records').select('*').eq('user_id', userId).order('date', { ascending: false }),
          client.from('pet_medications').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
          client.from('calendar_events').select('*').eq('user_id', userId).order('date', { ascending: true }),
          client.from('notes').select('*').eq('user_id', userId).order('updated_at', { ascending: false }),
          client.from('dreams').select('*').eq('user_id', userId).order('dream_date', { ascending: false, nullsFirst: false }),
          client.from('music_tracks').select('*').eq('user_id', userId).order('updated_at', { ascending: false }),
        ]);

        if (cancelled) return;

        if (mediaRes.error) {
          console.warn('Supabase fetch media_items note:', mediaRes.error.message);
        } else if (mediaRes.data) {
          const mapped = mediaRes.data.map(mapMediaRow);
          mediaItemsRef.current = mapped;
          setMediaItemsState(mapped);
          saveStored(STORAGE_KEYS.MEDIA, mapped);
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
          saveStored(STORAGE_KEYS.NUTRITION, mapped);
        }

        if (petsRes.error) {
          console.warn('Supabase fetch pet_profiles note:', petsRes.error.message);
        } else if (petsRes.data) {
          const mapped = petsRes.data.map(mapPetRow);
          petsRef.current = mapped;
          setPetsState(mapped);
          saveStored(STORAGE_KEYS.PETS, mapped);
        }

        if (medicalRes.error) {
          console.warn('Supabase fetch pet_medical_records note:', medicalRes.error.message);
        } else if (medicalRes.data) {
          const mapped = medicalRes.data.map(mapMedicalRecordRow);
          medicalRecordsRef.current = mapped;
          setMedicalRecordsState(mapped);
          saveStored(STORAGE_KEYS.MEDICAL, mapped);
        }

        if (medsRes.error) {
          console.warn('Supabase fetch pet_medications note:', medsRes.error.message);
        } else if (medsRes.data) {
          const mapped = medsRes.data.map(mapMedicationRow);
          medicationsRef.current = mapped;
          setMedicationsState(mapped);
          saveStored(STORAGE_KEYS.MEDS, mapped);
        }

        if (eventsRes.error) {
          console.warn('Supabase fetch calendar_events note:', eventsRes.error.message);
        } else if (eventsRes.data) {
          const remindersMap = loadEventRemindersMap();
          const mapped = eventsRes.data.map((row: any) => mapEventRow(row, remindersMap));
          calendarEventsRef.current = mapped;
          setCalendarEventsState(mapped);
          saveStored(STORAGE_KEYS.EVENTS, mapped);
        }

        if (notesRes.error) {
          console.warn('Supabase fetch notes note:', notesRes.error.message);
        } else if (notesRes.data) {
          const mapped = notesRes.data.map(mapNoteRow);
          notesRef.current = mapped;
          setNotesState(mapped);
          saveStored(STORAGE_KEYS.NOTES, mapped);
        }

        if (dreamsRes.error) {
          console.warn('Supabase fetch dreams note:', dreamsRes.error.message);
        } else if (dreamsRes.data) {
          const mapped = dreamsRes.data.map(mapDreamRow);
          dreamLogsRef.current = mapped;
          setDreamLogsState(mapped);
          saveStored(STORAGE_KEYS.DREAMS, mapped);
        }

        if (musicRes.error) {
          console.warn('Supabase fetch music_tracks note:', musicRes.error.message);
        } else if (musicRes.data) {
          const mapped = musicRes.data.map(mapMusicRow);
          musicTracksRef.current = mapped;
          setMusicTracksState(mapped);
          saveStored(STORAGE_KEYS.MUSIC, mapped);
        }
      } catch (err) {
        console.error('Supabase hydration exception:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Sync theme with HTML data-theme attribute and dark class (allow non-destructive Warm Paper lock)
  useEffect(() => {
    const effectiveTheme: ThemeMode = forceWarmPaperDom ? 'light' : preferences.theme;
    document.documentElement.setAttribute('data-theme', effectiveTheme);
    if (effectiveTheme === 'dark-coffee' || effectiveTheme === 'christmas') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    saveStored(STORAGE_KEYS.PREFS, preferences);
  }, [preferences, forceWarmPaperDom]);

  // Persist handlers
  const updatePreferences = useCallback((updates: Partial<UserPreferences>) => {
    setPreferencesState((prev) => {
      const next = normalizePreferences({ ...prev, ...updates });
      saveStored(STORAGE_KEYS.PREFS, next);
      return next;
    });
  }, []);

  const setTheme = useCallback((newTheme: ThemeMode) => {
    setPreferencesState((prev) => {
      const next = normalizePreferences({ ...prev, theme: newTheme });
      saveStored(STORAGE_KEYS.PREFS, next);
      return next;
    });
  }, []);

  const toggleTheme = useCallback(() => {
    setPreferencesState((prev) => {
      const themes: ThemeMode[] = ['light', 'dark-coffee', 'christmas'];
      const currentIndex = themes.indexOf(prev.theme);
      const nextTheme = themes[(currentIndex + 1) % themes.length];
      const next = normalizePreferences({ ...prev, theme: nextTheme });
      saveStored(STORAGE_KEYS.PREFS, next);
      return next;
    });
  }, []);

  // --- MEDIA OPERATIONS ---
  const addMediaItem = useCallback(
    async (item: Omit<MediaItem, 'id' | 'updatedAt'>): Promise<CloudSyncResult<MediaItem>> => {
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
      saveStored(STORAGE_KEYS.MEDIA, next);
      return { success: true, data: newItem };
    },
    [executeCloudWrite]
  );

  const updateMediaItem = useCallback(
    async (id: string, updates: Partial<MediaItem>): Promise<CloudSyncResult<MediaItem>> => {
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
      saveStored(STORAGE_KEYS.MEDIA, next);
      return { success: true, data: updatedItem };
    },
    [executeCloudWrite]
  );

  const deleteMediaItem = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
      const prev = mediaItemsRef.current;
      const next = prev.filter((item) => item.id !== id);
      mediaItemsRef.current = next;
      setMediaItemsState(next);
      saveStored(STORAGE_KEYS.MEDIA, next);

      const res = await executeCloudWrite('delete media_items', ({ client, uid }) =>
        client.from('media_items').delete().eq('id', id).eq('user_id', uid)
      );
      if (!res.success) {
        mediaItemsRef.current = prev;
        setMediaItemsState(prev);
        saveStored(STORAGE_KEYS.MEDIA, prev);
      }
      return res;
    },
    [executeCloudWrite]
  );

  const incrementEpisode = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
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
      saveStored(STORAGE_KEYS.MEDIA, next);

      const res = await executeCloudWrite('upsert media_items incrementEpisode', ({ client, uid }) =>
        client.from('media_items').upsert([toMediaDbRow(target, uid)], { onConflict: 'id' })
      );
      if (!res.success) {
        mediaItemsRef.current = prev;
        setMediaItemsState(prev);
        saveStored(STORAGE_KEYS.MEDIA, prev);
      }
      return res;
    },
    [executeCloudWrite]
  );

  const decrementEpisode = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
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
      saveStored(STORAGE_KEYS.MEDIA, next);

      const res = await executeCloudWrite('upsert media_items decrementEpisode', ({ client, uid }) =>
        client.from('media_items').upsert([toMediaDbRow(target, uid)], { onConflict: 'id' })
      );
      if (!res.success) {
        mediaItemsRef.current = prev;
        setMediaItemsState(prev);
        saveStored(STORAGE_KEYS.MEDIA, prev);
      }
      return res;
    },
    [executeCloudWrite]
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
      saveStored(STORAGE_KEYS.NUTRITION, nextLogs);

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
        saveStored(STORAGE_KEYS.NUTRITION, prev);
      }
      return res;
    },
    [executeCloudWrite, preferences.defaultCalorieGoal, preferences.defaultSugarLimit]
  );

  const deleteMealFromDate = useCallback(
    async (dateStr: string, mealId: string): Promise<CloudSyncResult> => {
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
      saveStored(STORAGE_KEYS.NUTRITION, nextLogs);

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
        saveStored(STORAGE_KEYS.NUTRITION, prev);
      }
      return res;
    },
    [executeCloudWrite]
  );

  const updateMealInDate = useCallback(
    async (dateStr: string, mealId: string, updates: Partial<MealItem>): Promise<CloudSyncResult> => {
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
      saveStored(STORAGE_KEYS.NUTRITION, nextLogs);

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
        saveStored(STORAGE_KEYS.NUTRITION, prev);
      }
      return res;
    },
    [executeCloudWrite]
  );

  const updateWeightForDate = useCallback(
    async (dateStr: string, weightKg: number): Promise<CloudSyncResult> => {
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
      saveStored(STORAGE_KEYS.NUTRITION, nextLogs);

      const res = await executeCloudWrite('updateWeightForDate', ({ client, uid }) =>
        client
          .from('daily_nutrition_logs')
          .upsert([toNutritionLogDbRow(targetLog, uid)], { onConflict: 'user_id,date' })
      );
      if (!res.success) {
        nutritionLogsRef.current = prev;
        setNutritionLogsState(prev);
        saveStored(STORAGE_KEYS.NUTRITION, prev);
      }
      return res;
    },
    [executeCloudWrite, preferences.defaultCalorieGoal, preferences.defaultSugarLimit]
  );

  const updateWaterForDate = useCallback(
    async (dateStr: string, amountDeltaMl: number): Promise<CloudSyncResult> => {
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
      saveStored(STORAGE_KEYS.NUTRITION, nextLogs);

      const res = await executeCloudWrite('updateWaterForDate', ({ client, uid }) =>
        client
          .from('daily_nutrition_logs')
          .upsert([toNutritionLogDbRow(targetLog, uid)], { onConflict: 'user_id,date' })
      );
      if (!res.success) {
        nutritionLogsRef.current = prev;
        setNutritionLogsState(prev);
        saveStored(STORAGE_KEYS.NUTRITION, prev);
      }
      return res;
    },
    [executeCloudWrite, preferences.defaultCalorieGoal, preferences.defaultSugarLimit]
  );

  // --- PET OPERATIONS ---
  const addPet = useCallback(
    (pet: Omit<PetProfile, 'id'>): PetProfile => {
      const prev = petsRef.current;
      const newPet: PetProfile = {
        ...pet,
        id: generateClientId('pet'),
      };
      const next = [...prev, newPet];
      petsRef.current = next;
      setPetsState(next);
      saveStored(STORAGE_KEYS.PETS, next);

      void (async () => {
        const res = await executeCloudWrite('insert pet_profiles', ({ client, uid }) =>
          client.from('pet_profiles').insert([toPetDbRow(newPet, uid)])
        );
        if (!res.success) {
          petsRef.current = prev;
          setPetsState(prev);
          saveStored(STORAGE_KEYS.PETS, prev);
        }
      })();

      return newPet;
    },
    [executeCloudWrite]
  );

  const updatePet = useCallback(
    async (id: string, updates: Partial<PetProfile>): Promise<CloudSyncResult> => {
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
      saveStored(STORAGE_KEYS.PETS, next);

      const res = await executeCloudWrite('upsert pet_profiles', ({ client, uid }) =>
        client.from('pet_profiles').upsert([toPetDbRow(target, uid)], { onConflict: 'id' })
      );
      if (!res.success) {
        petsRef.current = prev;
        setPetsState(prev);
        saveStored(STORAGE_KEYS.PETS, prev);
      }
      return res;
    },
    [executeCloudWrite]
  );

  const deletePet = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
      const prevPets = petsRef.current;
      const prevRecords = medicalRecordsRef.current;
      const prevMeds = medicationsRef.current;

      const nextPets = prevPets.filter((p) => p.id !== id);
      petsRef.current = nextPets;
      setPetsState(nextPets);
      saveStored(STORAGE_KEYS.PETS, nextPets);

      const nextRecords = prevRecords.filter((r) => r.petId !== id);
      medicalRecordsRef.current = nextRecords;
      setMedicalRecordsState(nextRecords);
      saveStored(STORAGE_KEYS.MEDICAL, nextRecords);

      const nextMeds = prevMeds.filter((m) => m.petId !== id);
      medicationsRef.current = nextMeds;
      setMedicationsState(nextMeds);
      saveStored(STORAGE_KEYS.MEDS, nextMeds);

      const res = await executeCloudWrite('delete pet_profiles', ({ client, uid }) =>
        client.from('pet_profiles').delete().eq('id', id).eq('user_id', uid)
      );
      if (!res.success) {
        petsRef.current = prevPets;
        setPetsState(prevPets);
        saveStored(STORAGE_KEYS.PETS, prevPets);
        medicalRecordsRef.current = prevRecords;
        setMedicalRecordsState(prevRecords);
        saveStored(STORAGE_KEYS.MEDICAL, prevRecords);
        medicationsRef.current = prevMeds;
        setMedicationsState(prevMeds);
        saveStored(STORAGE_KEYS.MEDS, prevMeds);
      }
      return res;
    },
    [executeCloudWrite]
  );

  // --- MEDICAL RECORDS ---
  const addMedicalRecord = useCallback(
    (record: Omit<PetMedicalRecord, 'id'>): PetMedicalRecord => {
      const prev = medicalRecordsRef.current;
      const newRecord: PetMedicalRecord = {
        ...record,
        id: generateClientId('med'),
      };
      const next = [newRecord, ...prev];
      medicalRecordsRef.current = next;
      setMedicalRecordsState(next);
      saveStored(STORAGE_KEYS.MEDICAL, next);

      void (async () => {
        const res = await executeCloudWrite('insert pet_medical_records', ({ client, uid }) =>
          client.from('pet_medical_records').insert([toMedicalRecordDbRow(newRecord, uid)])
        );
        if (!res.success) {
          medicalRecordsRef.current = prev;
          setMedicalRecordsState(prev);
          saveStored(STORAGE_KEYS.MEDICAL, prev);
        }
      })();

      return newRecord;
    },
    [executeCloudWrite]
  );

  const updateMedicalRecord = useCallback(
    async (id: string, updates: Partial<PetMedicalRecord>): Promise<CloudSyncResult> => {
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
      saveStored(STORAGE_KEYS.MEDICAL, next);

      const res = await executeCloudWrite('upsert pet_medical_records', ({ client, uid }) =>
        client
          .from('pet_medical_records')
          .upsert([toMedicalRecordDbRow(target, uid)], { onConflict: 'id' })
      );
      if (!res.success) {
        medicalRecordsRef.current = prev;
        setMedicalRecordsState(prev);
        saveStored(STORAGE_KEYS.MEDICAL, prev);
      }
      return res;
    },
    [executeCloudWrite]
  );

  const deleteMedicalRecord = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
      const prev = medicalRecordsRef.current;
      const next = prev.filter((r) => r.id !== id);
      medicalRecordsRef.current = next;
      setMedicalRecordsState(next);
      saveStored(STORAGE_KEYS.MEDICAL, next);

      const res = await executeCloudWrite('delete pet_medical_records', ({ client, uid }) =>
        client.from('pet_medical_records').delete().eq('id', id).eq('user_id', uid)
      );
      if (!res.success) {
        medicalRecordsRef.current = prev;
        setMedicalRecordsState(prev);
        saveStored(STORAGE_KEYS.MEDICAL, prev);
      }
      return res;
    },
    [executeCloudWrite]
  );

  // --- MEDICATIONS ---
  const addMedication = useCallback(
    (med: Omit<PetMedication, 'id'>): PetMedication => {
      const prev = medicationsRef.current;
      const newMed: PetMedication = {
        ...med,
        id: generateClientId('rx'),
      };
      const next = [newMed, ...prev];
      medicationsRef.current = next;
      setMedicationsState(next);
      saveStored(STORAGE_KEYS.MEDS, next);

      void (async () => {
        const res = await executeCloudWrite('insert pet_medications', ({ client, uid }) =>
          client.from('pet_medications').insert([toMedicationDbRow(newMed, uid)])
        );
        if (!res.success) {
          medicationsRef.current = prev;
          setMedicationsState(prev);
          saveStored(STORAGE_KEYS.MEDS, prev);
        }
      })();

      return newMed;
    },
    [executeCloudWrite]
  );

  const updateMedication = useCallback(
    async (id: string, updates: Partial<PetMedication>): Promise<CloudSyncResult> => {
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
      saveStored(STORAGE_KEYS.MEDS, next);

      const res = await executeCloudWrite('upsert pet_medications', ({ client, uid }) =>
        client.from('pet_medications').upsert([toMedicationDbRow(target, uid)], { onConflict: 'id' })
      );
      if (!res.success) {
        medicationsRef.current = prev;
        setMedicationsState(prev);
        saveStored(STORAGE_KEYS.MEDS, prev);
      }
      return res;
    },
    [executeCloudWrite]
  );

  const deleteMedication = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
      const prev = medicationsRef.current;
      const next = prev.filter((m) => m.id !== id);
      medicationsRef.current = next;
      setMedicationsState(next);
      saveStored(STORAGE_KEYS.MEDS, next);

      const res = await executeCloudWrite('delete pet_medications', ({ client, uid }) =>
        client.from('pet_medications').delete().eq('id', id).eq('user_id', uid)
      );
      if (!res.success) {
        medicationsRef.current = prev;
        setMedicationsState(prev);
        saveStored(STORAGE_KEYS.MEDS, prev);
      }
      return res;
    },
    [executeCloudWrite]
  );

  // --- CALENDAR EVENTS ---
  const addCalendarEvent = useCallback(
    async (event: Omit<CalendarEvent, 'id'>): Promise<CloudSyncResult<CalendarEvent>> => {
      const prev = calendarEventsRef.current;
      const newEvent: CalendarEvent = {
        ...event,
        id: generateClientId('evt'),
      };
      const next = [newEvent, ...prev];
      calendarEventsRef.current = next;
      setCalendarEventsState(next);
      saveStored(STORAGE_KEYS.EVENTS, next);
      saveEventReminder(newEvent.id, newEvent.reminderMinutes);

      const res = await executeCloudWrite('insert calendar_events', ({ client, uid }) =>
        client.from('calendar_events').insert([toEventDbRow(newEvent, uid)])
      );
      if (!res.success) {
        calendarEventsRef.current = prev;
        setCalendarEventsState(prev);
        saveStored(STORAGE_KEYS.EVENTS, prev);
        saveEventReminder(newEvent.id, undefined);
        return { success: false, error: res.error, code: res.code };
      }

      return { success: true, data: newEvent };
    },
    [executeCloudWrite]
  );

  const updateCalendarEvent = useCallback(
    async (id: string, updates: Partial<CalendarEvent>): Promise<CloudSyncResult> => {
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
      saveStored(STORAGE_KEYS.EVENTS, next);
      if (Object.prototype.hasOwnProperty.call(updates, 'reminderMinutes')) {
        saveEventReminder(id, target.reminderMinutes);
      }

      const res = await executeCloudWrite('upsert calendar_events', ({ client, uid }) =>
        client.from('calendar_events').upsert([toEventDbRow(target, uid)], { onConflict: 'id' })
      );
      if (!res.success) {
        calendarEventsRef.current = prev;
        setCalendarEventsState(prev);
        saveStored(STORAGE_KEYS.EVENTS, prev);
        if (Object.prototype.hasOwnProperty.call(updates, 'reminderMinutes')) {
          saveEventReminder(id, prevReminder);
        }
      }
      return res;
    },
    [executeCloudWrite]
  );

  const deleteCalendarEvent = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
      const prev = calendarEventsRef.current;
      const deletedTarget = prev.find((e) => e.id === id);
      const next = prev.filter((e) => e.id !== id);
      calendarEventsRef.current = next;
      setCalendarEventsState(next);
      saveStored(STORAGE_KEYS.EVENTS, next);
      saveEventReminder(id, undefined);

      const res = await executeCloudWrite('delete calendar_events', ({ client, uid }) =>
        client.from('calendar_events').delete().eq('id', id).eq('user_id', uid)
      );
      if (!res.success) {
        calendarEventsRef.current = prev;
        setCalendarEventsState(prev);
        saveStored(STORAGE_KEYS.EVENTS, prev);
        if (deletedTarget) {
          saveEventReminder(id, deletedTarget.reminderMinutes);
        }
      }
      return res;
    },
    [executeCloudWrite]
  );

  // --- NOTES OPERATIONS ---
  const addNote = useCallback(
    async (note: Omit<NoteItem, 'id' | 'createdAt' | 'updatedAt'>): Promise<CloudSyncResult<NoteItem>> => {
      const now = new Date().toISOString();
      const newNote: NoteItem = normalizeLocalNoteItem({
        ...note,
        id: generateClientId('note'),
        createdAt: now,
        updatedAt: now,
      });

      const res = await executeCloudWrite('insert notes', ({ client, uid }) =>
        client.from('notes').insert([toNoteDbRow(newNote, uid)])
      );
      if (!res.success) {
        return { success: false, error: res.error, code: res.code };
      }

      const next = [newNote, ...notesRef.current];
      notesRef.current = next;
      setNotesState(next);
      saveStored(STORAGE_KEYS.NOTES, next);
      return { success: true, data: newNote };
    },
    [executeCloudWrite]
  );

  const updateNote = useCallback(
    async (id: string, updates: Partial<NoteItem>): Promise<CloudSyncResult<NoteItem>> => {
      const existing = notesRef.current.find((item) => item.id === id);
      if (!existing) return { success: false, error: 'Catatan tidak ditemukan.' };
      const target: NoteItem = normalizeLocalNoteItem({
        ...existing,
        ...updates,
        id: existing.id,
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
      saveStored(STORAGE_KEYS.NOTES, next);
      return { success: true, data: target };
    },
    [executeCloudWrite]
  );

  const deleteNote = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
      const prev = notesRef.current;
      const next = prev.filter((item) => item.id !== id);
      notesRef.current = next;
      setNotesState(next);
      saveStored(STORAGE_KEYS.NOTES, next);

      const res = await executeCloudWrite('delete notes', ({ client, uid }) =>
        client.from('notes').delete().eq('id', id).eq('user_id', uid)
      );
      if (!res.success) {
        notesRef.current = prev;
        setNotesState(prev);
        saveStored(STORAGE_KEYS.NOTES, prev);
      }
      return res;
    },
    [executeCloudWrite]
  );

  const togglePinNote = useCallback(
    async (id: string): Promise<CloudSyncResult<NoteItem>> => {
      const prev = notesRef.current;
      let updatedNote: NoteItem | null = null;
      const next = prev.map((item) => {
        if (item.id !== id) return item;
        updatedNote = { ...item, isPinned: !item.isPinned, updatedAt: new Date().toISOString() };
        return updatedNote;
      });
      if (!updatedNote) return { success: false, error: 'Catatan tidak ditemukan.' };
      const target: NoteItem = updatedNote;

      notesRef.current = next;
      setNotesState(next);
      saveStored(STORAGE_KEYS.NOTES, next);

      const res = await executeCloudWrite('togglePinNote', ({ client, uid }) =>
        client.from('notes').upsert([toNoteDbRow(target, uid)], { onConflict: 'id' })
      );
      if (!res.success) {
        notesRef.current = prev;
        setNotesState(prev);
        saveStored(STORAGE_KEYS.NOTES, prev);
        return { success: false, error: res.error, code: res.code };
      }
      return { success: true, data: target };
    },
    [executeCloudWrite]
  );

  // --- DREAM CATCHER OPERATIONS ---
  const addDreamLog = useCallback(
    async (log: Omit<DreamLog, 'id' | 'createdAt' | 'updatedAt'>): Promise<CloudSyncResult<DreamLog>> => {
      const now = new Date().toISOString();
      const newLog: DreamLog = normalizeLocalDreamLog({
        ...log,
        id: generateClientId('dream'),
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
      saveStored(STORAGE_KEYS.DREAMS, next);
      return { success: true, data: newLog };
    },
    [executeCloudWrite]
  );

  const updateDreamLog = useCallback(
    async (id: string, updates: Partial<DreamLog>): Promise<CloudSyncResult<DreamLog>> => {
      const existing = dreamLogsRef.current.find((item) => item.id === id);
      if (!existing) return { success: false, error: 'Catatan mimpi tidak ditemukan.' };
      const target: DreamLog = normalizeLocalDreamLog({
        ...existing,
        ...updates,
        id: existing.id,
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
      saveStored(STORAGE_KEYS.DREAMS, next);
      return { success: true, data: target };
    },
    [executeCloudWrite]
  );

  const deleteDreamLog = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
      const prev = dreamLogsRef.current;
      const next = prev.filter((item) => item.id !== id);
      dreamLogsRef.current = next;
      setDreamLogsState(next);
      saveStored(STORAGE_KEYS.DREAMS, next);

      const res = await executeCloudWrite('delete dreams', ({ client, uid }) =>
        client.from('dreams').delete().eq('id', id).eq('user_id', uid)
      );
      if (!res.success) {
        dreamLogsRef.current = prev;
        setDreamLogsState(prev);
        saveStored(STORAGE_KEYS.DREAMS, prev);
      }
      return res;
    },
    [executeCloudWrite]
  );

  // --- MUSIC VAULT OPERATIONS ---
  const addMusicTrack = useCallback(
    async (track: Omit<MusicTrack, 'id' | 'createdAt' | 'updatedAt'>): Promise<CloudSyncResult<MusicTrack>> => {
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
      saveStored(STORAGE_KEYS.MUSIC, next);

      const res = await executeCloudWrite('insert music_tracks', ({ client, uid }) =>
        client.from('music_tracks').insert([toMusicDbRow(newTrack, uid)])
      );
      if (!res.success) {
        musicTracksRef.current = prev;
        setMusicTracksState(prev);
        saveStored(STORAGE_KEYS.MUSIC, prev);
        return { success: false, error: res.error, code: res.code };
      }

      return { success: true, data: newTrack };
    },
    [executeCloudWrite]
  );

  const updateMusicTrack = useCallback(
    async (id: string, updates: Partial<MusicTrack>): Promise<CloudSyncResult> => {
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
      saveStored(STORAGE_KEYS.MUSIC, next);

      const res = await executeCloudWrite('upsert music_tracks', ({ client, uid }) =>
        client.from('music_tracks').upsert([toMusicDbRow(target, uid)], { onConflict: 'id' })
      );
      if (!res.success) {
        musicTracksRef.current = prev;
        setMusicTracksState(prev);
        saveStored(STORAGE_KEYS.MUSIC, prev);
      }
      return res;
    },
    [executeCloudWrite]
  );

  const deleteMusicTrack = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
      const prev = musicTracksRef.current;
      const next = prev.filter((item) => item.id !== id);
      musicTracksRef.current = next;
      setMusicTracksState(next);
      saveStored(STORAGE_KEYS.MUSIC, next);

      const res = await executeCloudWrite('delete music_tracks', ({ client, uid }) =>
        client.from('music_tracks').delete().eq('id', id).eq('user_id', uid)
      );
      if (!res.success) {
        musicTracksRef.current = prev;
        setMusicTracksState(prev);
        saveStored(STORAGE_KEYS.MUSIC, prev);
      }
      return res;
    },
    [executeCloudWrite]
  );

  const togglePinMusicTrack = useCallback(
    async (id: string): Promise<CloudSyncResult> => {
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
      saveStored(STORAGE_KEYS.MUSIC, next);

      const res = await executeCloudWrite('togglePinMusicTrack', ({ client, uid }) =>
        client.from('music_tracks').upsert([toMusicDbRow(target, uid)], { onConflict: 'id' })
      );
      if (!res.success) {
        musicTracksRef.current = prev;
        setMusicTracksState(prev);
        saveStored(STORAGE_KEYS.MUSIC, prev);
      }
      return res;
    },
    [executeCloudWrite]
  );

  const importMusicTracksBatch = useCallback(
    (parsedFiles: ParsedExportifyFileResult[]): MusicBatchImportSummary => {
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
      saveStored(STORAGE_KEYS.MUSIC, nextAll);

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
            saveStored(STORAGE_KEYS.MUSIC, prevAll);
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
    [executeCloudWrite]
  );

  // --- CLOUD BULK SYNC HELPERS (for import / reset / wipe) ---
  const syncBundleToCloud = useCallback(
    async (bundle: {
      mediaItems: MediaItem[];
      nutritionLogs: DailyNutritionLog[];
      pets: PetProfile[];
      medicalRecords: PetMedicalRecord[];
      medications: PetMedication[];
      calendarEvents: CalendarEvent[];
      notes: NoteItem[];
      dreamLogs: DreamLog[];
      musicTracks: MusicTrack[];
    }) => {
      if (!canSyncCloud) return;

      await executeCloudWrite('bulk sync', async ({ client, uid }) => {
        const delResults = await Promise.all([
          client.from('meal_items').delete().eq('user_id', uid),
          client.from('daily_nutrition_logs').delete().eq('user_id', uid),
          client.from('pet_medical_records').delete().eq('user_id', uid),
          client.from('pet_medications').delete().eq('user_id', uid),
          client.from('pet_profiles').delete().eq('user_id', uid),
          client.from('media_items').delete().eq('user_id', uid),
          client.from('calendar_events').delete().eq('user_id', uid),
          client.from('notes').delete().eq('user_id', uid),
          client.from('dreams').delete().eq('user_id', uid),
          client.from('music_tracks').delete().eq('user_id', uid),
        ]);
        const firstDelErr = delResults.find((r) => r.error)?.error;
        if (firstDelErr) return { error: firstDelErr };

        if (bundle.mediaItems.length > 0) {
          const { error } = await client
            .from('media_items')
            .upsert(bundle.mediaItems.map((m) => toMediaDbRow(m, uid)), { onConflict: 'id' });
          if (error) return { error };
        }
        if (bundle.nutritionLogs.length > 0) {
          const { error: logErr } = await client
            .from('daily_nutrition_logs')
            .upsert(bundle.nutritionLogs.map((l) => toNutritionLogDbRow(l, uid)), {
              onConflict: 'user_id,date',
            });
          if (logErr) return { error: logErr };
          const allMeals = bundle.nutritionLogs.flatMap((l) =>
            (l.meals || []).map((meal) => toMealDbRow(meal, l.date, uid))
          );
          if (allMeals.length > 0) {
            const { error: mealErr } = await client.from('meal_items').upsert(allMeals, { onConflict: 'id' });
            if (mealErr) return { error: mealErr };
          }
        }
        if (bundle.pets.length > 0) {
          const { error } = await client
            .from('pet_profiles')
            .upsert(bundle.pets.map((p) => toPetDbRow(p, uid)), { onConflict: 'id' });
          if (error) return { error };
        }
        if (bundle.medicalRecords.length > 0) {
          const { error } = await client
            .from('pet_medical_records')
            .upsert(bundle.medicalRecords.map((r) => toMedicalRecordDbRow(r, uid)), { onConflict: 'id' });
          if (error) return { error };
        }
        if (bundle.medications.length > 0) {
          const { error } = await client
            .from('pet_medications')
            .upsert(bundle.medications.map((m) => toMedicationDbRow(m, uid)), { onConflict: 'id' });
          if (error) return { error };
        }
        if (bundle.calendarEvents.length > 0) {
          const { error } = await client
            .from('calendar_events')
            .upsert(bundle.calendarEvents.map((e) => toEventDbRow(e, uid)), { onConflict: 'id' });
          if (error) return { error };
        }
        if (bundle.notes.length > 0) {
          const { error } = await client
            .from('notes')
            .upsert(bundle.notes.map((n) => toNoteDbRow(n, uid)), { onConflict: 'id' });
          if (error) return { error };
        }
        if (bundle.dreamLogs.length > 0) {
          const { error } = await client
            .from('dreams')
            .upsert(bundle.dreamLogs.map((d) => toDreamDbRow(d, uid)), { onConflict: 'id' });
          if (error) return { error };
        }
        if (bundle.musicTracks.length > 0) {
          const CHUNK_SIZE = 200;
          const rows = bundle.musicTracks.map((t) => toMusicDbRow(t, uid));
          for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
            const { error } = await client
              .from('music_tracks')
              .upsert(rows.slice(i, i + CHUNK_SIZE), { onConflict: 'id' });
            if (error) return { error };
          }
        }
        return { error: null };
      });
    },
    [canSyncCloud, executeCloudWrite]
  );

  // --- BACKUP & RESTORE ---
  const exportAllData = useCallback(() => {
    const bundle = {
      version: '1.2',
      exportedAt: new Date().toISOString(),
      preferences,
      mediaItems,
      nutritionLogs,
      pets,
      medicalRecords,
      medications,
      calendarEvents,
      notes,
      dreamLogs,
      musicTracks,
    };
    const jsonStr = JSON.stringify(bundle, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `notome_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [preferences, mediaItems, nutritionLogs, pets, medicalRecords, medications, calendarEvents, notes, dreamLogs, musicTracks]);

  const importAllData = useCallback(
    (jsonStr: string): boolean => {
      try {
        const data = JSON.parse(jsonStr);
        let normalizedPrefs: UserPreferences | null = null;
        if (data.preferences) {
          normalizedPrefs = normalizePreferences(data.preferences);
          prefsRef.current = normalizedPrefs;
          setPreferencesState(normalizedPrefs);
        }
        if (Array.isArray(data.mediaItems)) {
          mediaItemsRef.current = data.mediaItems;
          setMediaItemsState(data.mediaItems);
        }
        if (Array.isArray(data.nutritionLogs)) {
          nutritionLogsRef.current = data.nutritionLogs;
          setNutritionLogsState(data.nutritionLogs);
        }
        if (Array.isArray(data.pets)) {
          petsRef.current = data.pets;
          setPetsState(data.pets);
        }
        if (Array.isArray(data.medicalRecords)) {
          medicalRecordsRef.current = data.medicalRecords;
          setMedicalRecordsState(data.medicalRecords);
        }
        if (Array.isArray(data.medications)) {
          medicationsRef.current = data.medications;
          setMedicationsState(data.medications);
        }
        if (Array.isArray(data.calendarEvents)) {
          calendarEventsRef.current = data.calendarEvents;
          setCalendarEventsState(data.calendarEvents);
        }
        const normalizedNotes = Array.isArray(data.notes)
          ? data.notes.map(normalizeLocalNoteItem)
          : null;
        if (normalizedNotes) {
          notesRef.current = normalizedNotes;
          setNotesState(normalizedNotes);
        }
        const normalizedDreams = Array.isArray(data.dreamLogs)
          ? data.dreamLogs.map(normalizeLocalDreamLog)
          : null;
        if (normalizedDreams) {
          dreamLogsRef.current = normalizedDreams;
          setDreamLogsState(normalizedDreams);
        }
        if (Array.isArray(data.musicTracks)) {
          musicTracksRef.current = data.musicTracks;
          setMusicTracksState(data.musicTracks);
        }

        if (normalizedPrefs) saveStored(STORAGE_KEYS.PREFS, normalizedPrefs);
        if (data.mediaItems) saveStored(STORAGE_KEYS.MEDIA, data.mediaItems);
        if (data.nutritionLogs) saveStored(STORAGE_KEYS.NUTRITION, data.nutritionLogs);
        if (data.pets) saveStored(STORAGE_KEYS.PETS, data.pets);
        if (data.medicalRecords) saveStored(STORAGE_KEYS.MEDICAL, data.medicalRecords);
        if (data.medications) saveStored(STORAGE_KEYS.MEDS, data.medications);
        if (data.calendarEvents) {
          saveStored(STORAGE_KEYS.EVENTS, data.calendarEvents);
          const importedReminders: Record<string, number | null> = {};
          (data.calendarEvents as CalendarEvent[]).forEach((evt) => {
            if (evt.id && evt.reminderMinutes !== undefined) {
              importedReminders[evt.id] = evt.reminderMinutes;
            }
          });
          saveStored(STORAGE_KEYS.EVENT_REMINDERS, importedReminders);
        }
        if (normalizedNotes) saveStored(STORAGE_KEYS.NOTES, normalizedNotes);
        if (normalizedDreams) saveStored(STORAGE_KEYS.DREAMS, normalizedDreams);
        if (data.musicTracks) saveStored(STORAGE_KEYS.MUSIC, data.musicTracks);

        if (canSyncCloud) {
          void syncBundleToCloud({
            mediaItems: Array.isArray(data.mediaItems) ? data.mediaItems : mediaItems,
            nutritionLogs: Array.isArray(data.nutritionLogs) ? data.nutritionLogs : nutritionLogs,
            pets: Array.isArray(data.pets) ? data.pets : pets,
            medicalRecords: Array.isArray(data.medicalRecords) ? data.medicalRecords : medicalRecords,
            medications: Array.isArray(data.medications) ? data.medications : medications,
            calendarEvents: Array.isArray(data.calendarEvents) ? data.calendarEvents : calendarEvents,
            notes: normalizedNotes ?? notes,
            dreamLogs: normalizedDreams ?? dreamLogs,
            musicTracks: Array.isArray(data.musicTracks) ? data.musicTracks : musicTracks,
          });
        }
        return true;
      } catch (e) {
        console.error('Import failed:', e);
        return false;
      }
    },
    [
      canSyncCloud,
      syncBundleToCloud,
      mediaItems,
      nutritionLogs,
      pets,
      medicalRecords,
      medications,
      calendarEvents,
      notes,
      dreamLogs,
      musicTracks,
    ]
  );

  const clearAllData = useCallback(() => {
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

    setMediaItemsState([]);
    setNutritionLogsState([]);
    setPetsState([]);
    setMedicalRecordsState([]);
    setMedicationsState([]);
    setCalendarEventsState([]);
    setNotesState([]);
    setDreamLogsState([]);
    setMusicTracksState([]);

    saveStored(STORAGE_KEYS.MEDIA, []);
    saveStored(STORAGE_KEYS.NUTRITION, []);
    saveStored(STORAGE_KEYS.PETS, []);
    saveStored(STORAGE_KEYS.MEDICAL, []);
    saveStored(STORAGE_KEYS.MEDS, []);
    saveStored(STORAGE_KEYS.EVENTS, []);
    saveStored(STORAGE_KEYS.EVENT_REMINDERS, {});
    saveStored(STORAGE_KEYS.NOTES, []);
    saveStored(STORAGE_KEYS.DREAMS, []);
    saveStored(STORAGE_KEYS.MUSIC, []);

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
      });
    }
  }, [canSyncCloud, syncBundleToCloud]);

  const resetToSeed = useCallback(() => {
    clearAllData();
  }, [clearAllData]);

  return {
    cloudToast,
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
    // Backup & Reset
    exportAllData,
    importAllData,
    resetToSeed,
    clearAllData,
  };
}
