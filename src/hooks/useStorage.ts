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
  DreamLog,
  MusicTrack,
} from '../types';
import {
  initialPreferences,
  initialMediaItems,
  initialNutritionLogs,
  initialPets,
  initialMedicalRecords,
  initialMedications,
  initialEvents,
  initialNotes,
  initialDreamLogs,
  initialMusicTracks,
} from '../data/seedData';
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
  NOTES: 'chronolife_notes_v1',
  DREAMS: 'chronolife_dreams_v1',
  MUSIC: 'chronolife_music_v1',
};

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

function generateClientId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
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

function mapEventRow(row: any): CalendarEvent {
  return {
    id: String(row.id),
    title: String(row.title ?? ''),
    date: String(row.date ?? ''),
    time: row.time ?? undefined,
    category: row.category,
    description: row.description ?? undefined,
    relatedId: row.related_id ?? undefined,
    isCompleted: row.is_completed != null ? Boolean(row.is_completed) : undefined,
  };
}

function mapNoteRow(row: any): NoteItem {
  return {
    id: String(row.id),
    title: String(row.title ?? ''),
    content: String(row.content ?? ''),
    category: row.category,
    tags: Array.isArray(row.tags) ? row.tags : [],
    isPinned: Boolean(row.is_pinned ?? false),
    color: row.color ?? '#D97706',
    footnotes: Array.isArray(row.footnotes) ? row.footnotes : [],
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
  };
}

function mapDreamRow(row: any): DreamLog {
  return {
    id: String(row.id),
    title: String(row.title ?? ''),
    description: String(row.description ?? ''),
    date: String(row.date ?? ''),
    wakeTime: row.wake_time ?? undefined,
    tags: Array.isArray(row.tags) ? row.tags : [],
    emotion: row.emotion,
    clarityScore: Number(row.clarity_score ?? 3),
    lucidityScore: Number(row.lucidity_score ?? 1),
    isRecurring: Boolean(row.is_recurring ?? false),
    isNightmare: Boolean(row.is_nightmare ?? false),
    interpretationNotes: row.interpretation_notes ?? undefined,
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

// --- Supabase Payload Builders (Client TS -> PostgreSQL columns) ---

function toMediaDbRow(item: MediaItem, userId: string) {
  return {
    id: item.id,
    user_id: userId,
    title: item.title,
    type: item.type,
    status: item.status,
    release_date: item.releaseDate || null,
    rating: Number(item.rating ?? 0),
    poster_url: item.posterUrl || null,
    genres: item.genres || [],
    notes: item.notes || null,
    series_details: item.seriesDetails ?? null,
    scheduled_watch_date: item.scheduledWatchDate || null,
    duration_notes: item.durationNotes ?? null,
    updated_at: item.updatedAt,
  };
}

function toNutritionLogDbRow(log: DailyNutritionLog, userId: string) {
  return {
    id: `${userId}_${log.date}`,
    user_id: userId,
    date: log.date,
    calories_consumed: Number(log.caloriesConsumed ?? 0),
    calorie_goal: Number(log.calorieGoal ?? 2100),
    sugar_grams: Number(log.sugarGrams ?? 0),
    sugar_limit_grams: Number(log.sugarLimitGrams ?? 36),
    weight_kg: log.weightKg != null ? Number(log.weightKg) : null,
    water_ml: Number(log.waterMl ?? 0),
    notes: log.notes || null,
    updated_at: new Date().toISOString(),
  };
}

function toMealDbRow(meal: MealItem, dateStr: string, userId: string) {
  return {
    id: meal.id,
    user_id: userId,
    date: dateStr,
    meal_type: meal.mealType,
    name: meal.name,
    calories: Number(meal.calories ?? 0),
    sugar_grams: Number(meal.sugarGrams ?? 0),
    protein_grams: meal.proteinGrams != null ? Number(meal.proteinGrams) : null,
    carbs_grams: meal.carbsGrams != null ? Number(meal.carbsGrams) : null,
    fat_grams: meal.fatGrams != null ? Number(meal.fatGrams) : null,
    time: meal.time,
  };
}

function toPetDbRow(pet: PetProfile, userId: string) {
  return {
    id: pet.id,
    user_id: userId,
    name: pet.name,
    species: pet.species,
    breed: pet.breed,
    birth_date: pet.birthDate,
    gender: pet.gender,
    weight_kg: Number(pet.weightKg ?? 0),
    microchip_id: pet.microchipId || null,
    avatar_url: pet.avatarUrl || null,
    allergies: pet.allergies || [],
    dietary_notes: pet.dietaryNotes || null,
    vet_clinic_name: pet.vetClinicName || null,
    emergency_contact: pet.emergencyContact || null,
    updated_at: new Date().toISOString(),
  };
}

function toMedicalRecordDbRow(record: PetMedicalRecord, userId: string) {
  return {
    id: record.id,
    user_id: userId,
    pet_id: record.petId,
    type: record.type,
    title: record.title,
    date: record.date,
    next_due_date: record.nextDueDate || null,
    clinic_name: record.clinicName || null,
    veterinarian: record.veterinarian || null,
    cost: record.cost != null ? Number(record.cost) : null,
    notes: record.notes || null,
    completed: Boolean(record.completed),
  };
}

function toMedicationDbRow(med: PetMedication, userId: string) {
  return {
    id: med.id,
    user_id: userId,
    pet_id: med.petId,
    name: med.name,
    dosage: med.dosage,
    frequency: med.frequency,
    start_date: med.startDate,
    end_date: med.endDate || null,
    is_active: Boolean(med.isActive),
    notes: med.notes || null,
  };
}

function toEventDbRow(evt: CalendarEvent, userId: string) {
  return {
    id: evt.id,
    user_id: userId,
    title: evt.title,
    date: evt.date,
    time: evt.time || null,
    category: evt.category,
    description: evt.description || null,
    related_id: evt.relatedId || null,
    is_completed: Boolean(evt.isCompleted ?? false),
  };
}

function toNoteDbRow(note: NoteItem, userId: string) {
  return {
    id: note.id,
    user_id: userId,
    title: note.title,
    content: note.content,
    category: note.category,
    tags: note.tags || [],
    is_pinned: Boolean(note.isPinned),
    color: note.color || '#D97706',
    footnotes: note.footnotes || [],
    created_at: note.createdAt,
    updated_at: note.updatedAt,
  };
}

function toDreamDbRow(dream: DreamLog, userId: string) {
  return {
    id: dream.id,
    user_id: userId,
    title: dream.title,
    description: dream.description,
    date: dream.date,
    wake_time: dream.wakeTime || null,
    tags: dream.tags || [],
    emotion: dream.emotion,
    clarity_score: Number(dream.clarityScore ?? 3),
    lucidity_score: Number(dream.lucidityScore ?? 1),
    is_recurring: Boolean(dream.isRecurring),
    is_nightmare: Boolean(dream.isNightmare),
    interpretation_notes: dream.interpretationNotes || null,
    created_at: dream.createdAt,
    updated_at: dream.updatedAt,
  };
}

function toMusicDbRow(track: MusicTrack, userId: string) {
  return {
    id: track.id,
    user_id: userId,
    track_uri: track.trackUri || null,
    title: track.title,
    artist: track.artist,
    album: track.album || null,
    release_date: track.releaseDate || null,
    duration_ms: Number(track.durationMs ?? 0),
    cover_url: track.coverUrl || null,
    spotify_url: track.spotifyUrl || null,
    playlists: track.playlists || [],
    genres: track.genres || [],
    mood_tags: track.moodTags || [],
    rating: Number(track.rating ?? 0),
    favorite_lyric: track.favoriteLyric || null,
    memory_notes: track.memoryNotes || null,
    is_pinned: Boolean(track.isPinned),
    added_at: track.addedAt || null,
    created_at: track.createdAt,
    updated_at: track.updatedAt,
  };
}

export function useStorage(userId?: string | null) {
  const [preferences, setPreferencesState] = useState<UserPreferences>(() =>
    loadStored(STORAGE_KEYS.PREFS, initialPreferences)
  );

  const [mediaItems, setMediaItemsState] = useState<MediaItem[]>(() =>
    loadStored(STORAGE_KEYS.MEDIA, initialMediaItems)
  );

  const [nutritionLogs, setNutritionLogsState] = useState<DailyNutritionLog[]>(() =>
    loadStored(STORAGE_KEYS.NUTRITION, initialNutritionLogs)
  );

  const [pets, setPetsState] = useState<PetProfile[]>(() =>
    loadStored(STORAGE_KEYS.PETS, initialPets)
  );

  const [medicalRecords, setMedicalRecordsState] = useState<PetMedicalRecord[]>(() =>
    loadStored(STORAGE_KEYS.MEDICAL, initialMedicalRecords)
  );

  const [medications, setMedicationsState] = useState<PetMedication[]>(() =>
    loadStored(STORAGE_KEYS.MEDS, initialMedications)
  );

  const [calendarEvents, setCalendarEventsState] = useState<CalendarEvent[]>(() =>
    loadStored(STORAGE_KEYS.EVENTS, initialEvents)
  );

  const [notes, setNotesState] = useState<NoteItem[]>(() =>
    loadStored(STORAGE_KEYS.NOTES, initialNotes)
  );

  const [dreamLogs, setDreamLogsState] = useState<DreamLog[]>(() =>
    loadStored(STORAGE_KEYS.DREAMS, initialDreamLogs)
  );

  const [musicTracks, setMusicTracksState] = useState<MusicTrack[]>(() =>
    loadStored(STORAGE_KEYS.MUSIC, initialMusicTracks)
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
          client.from('dream_logs').select('*').eq('user_id', userId).order('date', { ascending: false }),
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
          const mapped = eventsRes.data.map(mapEventRow);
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
          console.warn('Supabase fetch dream_logs note:', dreamsRes.error.message);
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

  // Sync theme with HTML data-theme attribute and dark class
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', preferences.theme);
    if (
      preferences.theme === 'dark' ||
      preferences.theme === 'cinema' ||
      preferences.theme === 'christmas' ||
      preferences.theme === 'halloween' ||
      preferences.theme === 'retro'
    ) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    saveStored(STORAGE_KEYS.PREFS, preferences);
  }, [preferences]);

  // Persist handlers
  const updatePreferences = useCallback((updates: Partial<UserPreferences>) => {
    setPreferencesState((prev) => {
      const next = { ...prev, ...updates };
      saveStored(STORAGE_KEYS.PREFS, next);
      return next;
    });
  }, []);

  const setTheme = useCallback((newTheme: ThemeMode) => {
    setPreferencesState((prev) => {
      const next: UserPreferences = { ...prev, theme: newTheme };
      saveStored(STORAGE_KEYS.PREFS, next);
      return next;
    });
  }, []);

  const toggleTheme = useCallback(() => {
    setPreferencesState((prev) => {
      const themes: ThemeMode[] = ['light', 'dark', 'cinema', 'romantic', 'christmas', 'halloween', 'retro'];
      const currentIndex = themes.indexOf(prev.theme);
      const nextTheme = themes[(currentIndex + 1) % themes.length];
      const next: UserPreferences = { ...prev, theme: nextTheme };
      saveStored(STORAGE_KEYS.PREFS, next);
      return next;
    });
  }, []);

  // --- MEDIA OPERATIONS ---
  const addMediaItem = useCallback(
    (item: Omit<MediaItem, 'id' | 'updatedAt'>) => {
      const newItem: MediaItem = {
        ...item,
        id: generateClientId('media'),
        updatedAt: new Date().toISOString(),
      };
      const next = [newItem, ...mediaItemsRef.current];
      mediaItemsRef.current = next;
      setMediaItemsState(next);
      saveStored(STORAGE_KEYS.MEDIA, next);

      if (canSyncCloud && supabase && userId) {
        void supabase
          .from('media_items')
          .insert([toMediaDbRow(newItem, userId)])
          .then(({ error }) => {
            if (error) console.warn('Supabase insert media_items note:', error.message);
          });
      }

      return newItem;
    },
    [canSyncCloud, userId]
  );

  const updateMediaItem = useCallback(
    (id: string, updates: Partial<MediaItem>) => {
      let updatedItem: MediaItem | null = null;
      const next = mediaItemsRef.current.map((item) => {
        if (item.id !== id) return item;
        updatedItem = { ...item, ...updates, updatedAt: new Date().toISOString() };
        return updatedItem;
      });
      mediaItemsRef.current = next;
      setMediaItemsState(next);
      saveStored(STORAGE_KEYS.MEDIA, next);

      if (canSyncCloud && supabase && userId && updatedItem) {
        const payload = toMediaDbRow(updatedItem, userId);
        void supabase
          .from('media_items')
          .upsert([payload], { onConflict: 'id' })
          .then(({ error }) => {
            if (error) console.warn('Supabase update media_items note:', error.message);
          });
      }
    },
    [canSyncCloud, userId]
  );

  const deleteMediaItem = useCallback(
    (id: string) => {
      const next = mediaItemsRef.current.filter((item) => item.id !== id);
      mediaItemsRef.current = next;
      setMediaItemsState(next);
      saveStored(STORAGE_KEYS.MEDIA, next);

      if (canSyncCloud && supabase && userId) {
        void supabase
          .from('media_items')
          .delete()
          .eq('id', id)
          .eq('user_id', userId)
          .then(({ error }) => {
            if (error) console.warn('Supabase delete media_items note:', error.message);
          });
      }
    },
    [canSyncCloud, userId]
  );

  const incrementEpisode = useCallback(
    (id: string) => {
      let updatedItem: MediaItem | null = null;
      const next = mediaItemsRef.current.map((item) => {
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
      mediaItemsRef.current = next;
      setMediaItemsState(next);
      saveStored(STORAGE_KEYS.MEDIA, next);

      if (canSyncCloud && supabase && userId && updatedItem) {
        const target: MediaItem = updatedItem;
        void supabase
          .from('media_items')
          .update({
            status: target.status,
            series_details: target.seriesDetails ?? null,
            updated_at: target.updatedAt,
          })
          .eq('id', id)
          .eq('user_id', userId)
          .then(({ error }) => {
            if (error) console.warn('Supabase incrementEpisode note:', error.message);
          });
      }
    },
    [canSyncCloud, userId]
  );

  const decrementEpisode = useCallback(
    (id: string) => {
      let updatedItem: MediaItem | null = null;
      const next = mediaItemsRef.current.map((item) => {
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
      mediaItemsRef.current = next;
      setMediaItemsState(next);
      saveStored(STORAGE_KEYS.MEDIA, next);

      if (canSyncCloud && supabase && userId && updatedItem) {
        const target: MediaItem = updatedItem;
        void supabase
          .from('media_items')
          .update({
            status: target.status,
            series_details: target.seriesDetails ?? null,
            updated_at: target.updatedAt,
          })
          .eq('id', id)
          .eq('user_id', userId)
          .then(({ error }) => {
            if (error) console.warn('Supabase decrementEpisode note:', error.message);
          });
      }
    },
    [canSyncCloud, userId]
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
    (dateStr: string, meal: Omit<MealItem, 'id'>) => {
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

      if (canSyncCloud && supabase && userId) {
        const client = supabase;
        const logPayload = toNutritionLogDbRow(targetLog, userId);
        const mealPayload = toMealDbRow(newMeal, dateStr, userId);

        void client
          .from('daily_nutrition_logs')
          .upsert([logPayload], { onConflict: 'user_id,date' })
          .then(({ error }) => {
            if (error) console.warn('Supabase upsert daily_nutrition_logs note:', error.message);
          });

        void client
          .from('meal_items')
          .insert([mealPayload])
          .then(({ error }) => {
            if (error) console.warn('Supabase insert meal_items note:', error.message);
          });
      }
    },
    [canSyncCloud, preferences.defaultCalorieGoal, preferences.defaultSugarLimit, userId]
  );

  const deleteMealFromDate = useCallback(
    (dateStr: string, mealId: string) => {
      let targetLog: DailyNutritionLog | null = null;
      const nextLogs = nutritionLogsRef.current.map((log) => {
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

      if (canSyncCloud && supabase && userId) {
        const client = supabase;
        void client
          .from('meal_items')
          .delete()
          .eq('id', mealId)
          .eq('user_id', userId)
          .then(({ error }) => {
            if (error) console.warn('Supabase delete meal_items note:', error.message);
          });

        if (targetLog) {
          void client
            .from('daily_nutrition_logs')
            .upsert([toNutritionLogDbRow(targetLog, userId)], { onConflict: 'user_id,date' })
            .then(({ error }) => {
              if (error) console.warn('Supabase update daily_nutrition_logs note:', error.message);
            });
        }
      }
    },
    [canSyncCloud, userId]
  );

  const updateMealInDate = useCallback(
    (dateStr: string, mealId: string, updates: Partial<MealItem>) => {
      let targetLog: DailyNutritionLog | null = null;
      let targetMeal: MealItem | null = null;
      const nextLogs = nutritionLogsRef.current.map((log) => {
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

      if (canSyncCloud && supabase && userId) {
        const client = supabase;
        if (targetMeal) {
          void client
            .from('meal_items')
            .upsert([toMealDbRow(targetMeal, dateStr, userId)], { onConflict: 'id' })
            .then(({ error }) => {
              if (error) console.warn('Supabase update meal_items note:', error.message);
            });
        }
        if (targetLog) {
          void client
            .from('daily_nutrition_logs')
            .upsert([toNutritionLogDbRow(targetLog, userId)], { onConflict: 'user_id,date' })
            .then(({ error }) => {
              if (error) console.warn('Supabase update daily_nutrition_logs note:', error.message);
            });
        }
      }
    },
    [canSyncCloud, userId]
  );

  const updateWeightForDate = useCallback(
    (dateStr: string, weightKg: number) => {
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

      if (canSyncCloud && supabase && userId) {
        void supabase
          .from('daily_nutrition_logs')
          .upsert([toNutritionLogDbRow(targetLog, userId)], { onConflict: 'user_id,date' })
          .then(({ error }) => {
            if (error) console.warn('Supabase updateWeight note:', error.message);
          });
      }
    },
    [canSyncCloud, preferences.defaultCalorieGoal, preferences.defaultSugarLimit, userId]
  );

  const updateWaterForDate = useCallback(
    (dateStr: string, amountDeltaMl: number) => {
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

      if (canSyncCloud && supabase && userId) {
        void supabase
          .from('daily_nutrition_logs')
          .upsert([toNutritionLogDbRow(targetLog, userId)], { onConflict: 'user_id,date' })
          .then(({ error }) => {
            if (error) console.warn('Supabase updateWater note:', error.message);
          });
      }
    },
    [canSyncCloud, preferences.defaultCalorieGoal, preferences.defaultSugarLimit, userId]
  );

  // --- PET OPERATIONS ---
  const addPet = useCallback(
    (pet: Omit<PetProfile, 'id'>) => {
      const newPet: PetProfile = {
        ...pet,
        id: generateClientId('pet'),
      };
      const next = [...petsRef.current, newPet];
      petsRef.current = next;
      setPetsState(next);
      saveStored(STORAGE_KEYS.PETS, next);

      if (canSyncCloud && supabase && userId) {
        void supabase
          .from('pet_profiles')
          .insert([toPetDbRow(newPet, userId)])
          .then(({ error }) => {
            if (error) console.warn('Supabase insert pet_profiles note:', error.message);
          });
      }

      return newPet;
    },
    [canSyncCloud, userId]
  );

  const updatePet = useCallback(
    (id: string, updates: Partial<PetProfile>) => {
      let updatedPet: PetProfile | null = null;
      const next = petsRef.current.map((p) => {
        if (p.id !== id) return p;
        updatedPet = { ...p, ...updates };
        return updatedPet;
      });
      petsRef.current = next;
      setPetsState(next);
      saveStored(STORAGE_KEYS.PETS, next);

      if (canSyncCloud && supabase && userId && updatedPet) {
        void supabase
          .from('pet_profiles')
          .upsert([toPetDbRow(updatedPet, userId)], { onConflict: 'id' })
          .then(({ error }) => {
            if (error) console.warn('Supabase update pet_profiles note:', error.message);
          });
      }
    },
    [canSyncCloud, userId]
  );

  const deletePet = useCallback(
    (id: string) => {
      const nextPets = petsRef.current.filter((p) => p.id !== id);
      petsRef.current = nextPets;
      setPetsState(nextPets);
      saveStored(STORAGE_KEYS.PETS, nextPets);

      const nextRecords = medicalRecordsRef.current.filter((r) => r.petId !== id);
      medicalRecordsRef.current = nextRecords;
      setMedicalRecordsState(nextRecords);
      saveStored(STORAGE_KEYS.MEDICAL, nextRecords);

      const nextMeds = medicationsRef.current.filter((m) => m.petId !== id);
      medicationsRef.current = nextMeds;
      setMedicationsState(nextMeds);
      saveStored(STORAGE_KEYS.MEDS, nextMeds);

      if (canSyncCloud && supabase && userId) {
        void supabase
          .from('pet_profiles')
          .delete()
          .eq('id', id)
          .eq('user_id', userId)
          .then(({ error }) => {
            if (error) console.warn('Supabase delete pet_profiles note:', error.message);
          });
      }
    },
    [canSyncCloud, userId]
  );

  // --- MEDICAL RECORDS ---
  const addMedicalRecord = useCallback(
    (record: Omit<PetMedicalRecord, 'id'>) => {
      const newRecord: PetMedicalRecord = {
        ...record,
        id: generateClientId('med'),
      };
      const next = [newRecord, ...medicalRecordsRef.current];
      medicalRecordsRef.current = next;
      setMedicalRecordsState(next);
      saveStored(STORAGE_KEYS.MEDICAL, next);

      if (canSyncCloud && supabase && userId) {
        void supabase
          .from('pet_medical_records')
          .insert([toMedicalRecordDbRow(newRecord, userId)])
          .then(({ error }) => {
            if (error) console.warn('Supabase insert pet_medical_records note:', error.message);
          });
      }

      return newRecord;
    },
    [canSyncCloud, userId]
  );

  const updateMedicalRecord = useCallback(
    (id: string, updates: Partial<PetMedicalRecord>) => {
      let updatedRecord: PetMedicalRecord | null = null;
      const next = medicalRecordsRef.current.map((r) => {
        if (r.id !== id) return r;
        updatedRecord = { ...r, ...updates };
        return updatedRecord;
      });
      medicalRecordsRef.current = next;
      setMedicalRecordsState(next);
      saveStored(STORAGE_KEYS.MEDICAL, next);

      if (canSyncCloud && supabase && userId && updatedRecord) {
        void supabase
          .from('pet_medical_records')
          .upsert([toMedicalRecordDbRow(updatedRecord, userId)], { onConflict: 'id' })
          .then(({ error }) => {
            if (error) console.warn('Supabase update pet_medical_records note:', error.message);
          });
      }
    },
    [canSyncCloud, userId]
  );

  const deleteMedicalRecord = useCallback(
    (id: string) => {
      const next = medicalRecordsRef.current.filter((r) => r.id !== id);
      medicalRecordsRef.current = next;
      setMedicalRecordsState(next);
      saveStored(STORAGE_KEYS.MEDICAL, next);

      if (canSyncCloud && supabase && userId) {
        void supabase
          .from('pet_medical_records')
          .delete()
          .eq('id', id)
          .eq('user_id', userId)
          .then(({ error }) => {
            if (error) console.warn('Supabase delete pet_medical_records note:', error.message);
          });
      }
    },
    [canSyncCloud, userId]
  );

  // --- MEDICATIONS ---
  const addMedication = useCallback(
    (med: Omit<PetMedication, 'id'>) => {
      const newMed: PetMedication = {
        ...med,
        id: generateClientId('rx'),
      };
      const next = [newMed, ...medicationsRef.current];
      medicationsRef.current = next;
      setMedicationsState(next);
      saveStored(STORAGE_KEYS.MEDS, next);

      if (canSyncCloud && supabase && userId) {
        void supabase
          .from('pet_medications')
          .insert([toMedicationDbRow(newMed, userId)])
          .then(({ error }) => {
            if (error) console.warn('Supabase insert pet_medications note:', error.message);
          });
      }

      return newMed;
    },
    [canSyncCloud, userId]
  );

  const updateMedication = useCallback(
    (id: string, updates: Partial<PetMedication>) => {
      let updatedMed: PetMedication | null = null;
      const next = medicationsRef.current.map((m) => {
        if (m.id !== id) return m;
        updatedMed = { ...m, ...updates };
        return updatedMed;
      });
      medicationsRef.current = next;
      setMedicationsState(next);
      saveStored(STORAGE_KEYS.MEDS, next);

      if (canSyncCloud && supabase && userId && updatedMed) {
        void supabase
          .from('pet_medications')
          .upsert([toMedicationDbRow(updatedMed, userId)], { onConflict: 'id' })
          .then(({ error }) => {
            if (error) console.warn('Supabase update pet_medications note:', error.message);
          });
      }
    },
    [canSyncCloud, userId]
  );

  const deleteMedication = useCallback(
    (id: string) => {
      const next = medicationsRef.current.filter((m) => m.id !== id);
      medicationsRef.current = next;
      setMedicationsState(next);
      saveStored(STORAGE_KEYS.MEDS, next);

      if (canSyncCloud && supabase && userId) {
        void supabase
          .from('pet_medications')
          .delete()
          .eq('id', id)
          .eq('user_id', userId)
          .then(({ error }) => {
            if (error) console.warn('Supabase delete pet_medications note:', error.message);
          });
      }
    },
    [canSyncCloud, userId]
  );

  // --- CALENDAR EVENTS ---
  const addCalendarEvent = useCallback(
    (event: Omit<CalendarEvent, 'id'>) => {
      const newEvent: CalendarEvent = {
        ...event,
        id: generateClientId('evt'),
      };
      const next = [newEvent, ...calendarEventsRef.current];
      calendarEventsRef.current = next;
      setCalendarEventsState(next);
      saveStored(STORAGE_KEYS.EVENTS, next);

      if (canSyncCloud && supabase && userId) {
        void supabase
          .from('calendar_events')
          .insert([toEventDbRow(newEvent, userId)])
          .then(({ error }) => {
            if (error) console.warn('Supabase insert calendar_events note:', error.message);
          });
      }

      return newEvent;
    },
    [canSyncCloud, userId]
  );

  const updateCalendarEvent = useCallback(
    (id: string, updates: Partial<CalendarEvent>) => {
      let updatedEvent: CalendarEvent | null = null;
      const next = calendarEventsRef.current.map((e) => {
        if (e.id !== id) return e;
        updatedEvent = { ...e, ...updates };
        return updatedEvent;
      });
      calendarEventsRef.current = next;
      setCalendarEventsState(next);
      saveStored(STORAGE_KEYS.EVENTS, next);

      if (canSyncCloud && supabase && userId && updatedEvent) {
        void supabase
          .from('calendar_events')
          .upsert([toEventDbRow(updatedEvent, userId)], { onConflict: 'id' })
          .then(({ error }) => {
            if (error) console.warn('Supabase update calendar_events note:', error.message);
          });
      }
    },
    [canSyncCloud, userId]
  );

  const deleteCalendarEvent = useCallback(
    (id: string) => {
      const next = calendarEventsRef.current.filter((e) => e.id !== id);
      calendarEventsRef.current = next;
      setCalendarEventsState(next);
      saveStored(STORAGE_KEYS.EVENTS, next);

      if (canSyncCloud && supabase && userId) {
        void supabase
          .from('calendar_events')
          .delete()
          .eq('id', id)
          .eq('user_id', userId)
          .then(({ error }) => {
            if (error) console.warn('Supabase delete calendar_events note:', error.message);
          });
      }
    },
    [canSyncCloud, userId]
  );

  // --- NOTES OPERATIONS ---
  const addNote = useCallback(
    (note: Omit<NoteItem, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const newNote: NoteItem = {
        ...note,
        id: generateClientId('note'),
        createdAt: now,
        updatedAt: now,
      };
      const next = [newNote, ...notesRef.current];
      notesRef.current = next;
      setNotesState(next);
      saveStored(STORAGE_KEYS.NOTES, next);

      if (canSyncCloud && supabase && userId) {
        void supabase
          .from('notes')
          .insert([toNoteDbRow(newNote, userId)])
          .then(({ error }) => {
            if (error) console.warn('Supabase insert notes note:', error.message);
          });
      }

      return newNote;
    },
    [canSyncCloud, userId]
  );

  const updateNote = useCallback(
    (id: string, updates: Partial<NoteItem>) => {
      let updatedNote: NoteItem | null = null;
      const next = notesRef.current.map((item) => {
        if (item.id !== id) return item;
        updatedNote = { ...item, ...updates, updatedAt: new Date().toISOString() };
        return updatedNote;
      });
      notesRef.current = next;
      setNotesState(next);
      saveStored(STORAGE_KEYS.NOTES, next);

      if (canSyncCloud && supabase && userId && updatedNote) {
        void supabase
          .from('notes')
          .upsert([toNoteDbRow(updatedNote, userId)], { onConflict: 'id' })
          .then(({ error }) => {
            if (error) console.warn('Supabase update notes note:', error.message);
          });
      }
    },
    [canSyncCloud, userId]
  );

  const deleteNote = useCallback(
    (id: string) => {
      const next = notesRef.current.filter((item) => item.id !== id);
      notesRef.current = next;
      setNotesState(next);
      saveStored(STORAGE_KEYS.NOTES, next);

      if (canSyncCloud && supabase && userId) {
        void supabase
          .from('notes')
          .delete()
          .eq('id', id)
          .eq('user_id', userId)
          .then(({ error }) => {
            if (error) console.warn('Supabase delete notes note:', error.message);
          });
      }
    },
    [canSyncCloud, userId]
  );

  const togglePinNote = useCallback(
    (id: string) => {
      let updatedNote: NoteItem | null = null;
      const next = notesRef.current.map((item) => {
        if (item.id !== id) return item;
        updatedNote = { ...item, isPinned: !item.isPinned, updatedAt: new Date().toISOString() };
        return updatedNote;
      });
      notesRef.current = next;
      setNotesState(next);
      saveStored(STORAGE_KEYS.NOTES, next);

      if (canSyncCloud && supabase && userId && updatedNote) {
        const target: NoteItem = updatedNote;
        void supabase
          .from('notes')
          .update({ is_pinned: target.isPinned, updated_at: target.updatedAt })
          .eq('id', id)
          .eq('user_id', userId)
          .then(({ error }) => {
            if (error) console.warn('Supabase togglePinNote note:', error.message);
          });
      }
    },
    [canSyncCloud, userId]
  );

  // --- DREAM CATCHER OPERATIONS ---
  const addDreamLog = useCallback(
    (log: Omit<DreamLog, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const newLog: DreamLog = {
        ...log,
        id: generateClientId('dream'),
        createdAt: now,
        updatedAt: now,
      };
      const next = [newLog, ...dreamLogsRef.current];
      dreamLogsRef.current = next;
      setDreamLogsState(next);
      saveStored(STORAGE_KEYS.DREAMS, next);

      if (canSyncCloud && supabase && userId) {
        void supabase
          .from('dream_logs')
          .insert([toDreamDbRow(newLog, userId)])
          .then(({ error }) => {
            if (error) console.warn('Supabase insert dream_logs note:', error.message);
          });
      }

      return newLog;
    },
    [canSyncCloud, userId]
  );

  const updateDreamLog = useCallback(
    (id: string, updates: Partial<DreamLog>) => {
      let updatedDream: DreamLog | null = null;
      const next = dreamLogsRef.current.map((item) => {
        if (item.id !== id) return item;
        updatedDream = { ...item, ...updates, updatedAt: new Date().toISOString() };
        return updatedDream;
      });
      dreamLogsRef.current = next;
      setDreamLogsState(next);
      saveStored(STORAGE_KEYS.DREAMS, next);

      if (canSyncCloud && supabase && userId && updatedDream) {
        void supabase
          .from('dream_logs')
          .upsert([toDreamDbRow(updatedDream, userId)], { onConflict: 'id' })
          .then(({ error }) => {
            if (error) console.warn('Supabase update dream_logs note:', error.message);
          });
      }
    },
    [canSyncCloud, userId]
  );

  const deleteDreamLog = useCallback(
    (id: string) => {
      const next = dreamLogsRef.current.filter((item) => item.id !== id);
      dreamLogsRef.current = next;
      setDreamLogsState(next);
      saveStored(STORAGE_KEYS.DREAMS, next);

      if (canSyncCloud && supabase && userId) {
        void supabase
          .from('dream_logs')
          .delete()
          .eq('id', id)
          .eq('user_id', userId)
          .then(({ error }) => {
            if (error) console.warn('Supabase delete dream_logs note:', error.message);
          });
      }
    },
    [canSyncCloud, userId]
  );

  // --- MUSIC VAULT OPERATIONS ---
  const addMusicTrack = useCallback(
    (track: Omit<MusicTrack, 'id' | 'createdAt' | 'updatedAt'>) => {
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
      const next = [newTrack, ...musicTracksRef.current];
      musicTracksRef.current = next;
      setMusicTracksState(next);
      saveStored(STORAGE_KEYS.MUSIC, next);

      if (canSyncCloud && supabase && userId) {
        void supabase
          .from('music_tracks')
          .insert([toMusicDbRow(newTrack, userId)])
          .then(({ error }) => {
            if (error) console.warn('Supabase insert music_tracks note:', error.message);
          });
      }

      return newTrack;
    },
    [canSyncCloud, userId]
  );

  const updateMusicTrack = useCallback(
    (id: string, updates: Partial<MusicTrack>) => {
      let updatedTrack: MusicTrack | null = null;
      const next = musicTracksRef.current.map((item) => {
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
      musicTracksRef.current = next;
      setMusicTracksState(next);
      saveStored(STORAGE_KEYS.MUSIC, next);

      if (canSyncCloud && supabase && userId && updatedTrack) {
        void supabase
          .from('music_tracks')
          .upsert([toMusicDbRow(updatedTrack, userId)], { onConflict: 'id' })
          .then(({ error }) => {
            if (error) console.warn('Supabase update music_tracks note:', error.message);
          });
      }
    },
    [canSyncCloud, userId]
  );

  const deleteMusicTrack = useCallback(
    (id: string) => {
      const next = musicTracksRef.current.filter((item) => item.id !== id);
      musicTracksRef.current = next;
      setMusicTracksState(next);
      saveStored(STORAGE_KEYS.MUSIC, next);

      if (canSyncCloud && supabase && userId) {
        void supabase
          .from('music_tracks')
          .delete()
          .eq('id', id)
          .eq('user_id', userId)
          .then(({ error }) => {
            if (error) console.warn('Supabase delete music_tracks note:', error.message);
          });
      }
    },
    [canSyncCloud, userId]
  );

  const togglePinMusicTrack = useCallback(
    (id: string) => {
      let updatedTrack: MusicTrack | null = null;
      const next = musicTracksRef.current.map((item) => {
        if (item.id !== id) return item;
        updatedTrack = { ...item, isPinned: !item.isPinned, updatedAt: new Date().toISOString() };
        return updatedTrack;
      });
      musicTracksRef.current = next;
      setMusicTracksState(next);
      saveStored(STORAGE_KEYS.MUSIC, next);

      if (canSyncCloud && supabase && userId && updatedTrack) {
        const target: MusicTrack = updatedTrack;
        void supabase
          .from('music_tracks')
          .update({ is_pinned: target.isPinned, updated_at: target.updatedAt })
          .eq('id', id)
          .eq('user_id', userId)
          .then(({ error }) => {
            if (error) console.warn('Supabase togglePinMusicTrack note:', error.message);
          });
      }
    },
    [canSyncCloud, userId]
  );

  const importMusicTracksBatch = useCallback(
    (parsedFiles: ParsedExportifyFileResult[]): MusicBatchImportSummary => {
      const now = new Date().toISOString();
      const existingList = [...musicTracksRef.current];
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

      if (canSyncCloud && supabase && userId && changedIds.size > 0) {
        const client = supabase;
        const rowsToSync = nextAll
          .filter((t) => changedIds.has(t.id))
          .map((t) => toMusicDbRow(t, userId));

        void (async () => {
          const CHUNK_SIZE = 200;
          for (let i = 0; i < rowsToSync.length; i += CHUNK_SIZE) {
            const chunk = rowsToSync.slice(i, i + CHUNK_SIZE);
            const { error } = await client
              .from('music_tracks')
              .upsert(chunk, { onConflict: 'id' });
            if (error) {
              console.warn('Supabase batch upsert music_tracks note:', error.message);
            }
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
    [canSyncCloud, userId]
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
      if (!canSyncCloud || !supabase || !userId) return;
      const client = supabase;

      try {
        await Promise.all([
          client.from('meal_items').delete().eq('user_id', userId),
          client.from('daily_nutrition_logs').delete().eq('user_id', userId),
          client.from('pet_medical_records').delete().eq('user_id', userId),
          client.from('pet_medications').delete().eq('user_id', userId),
          client.from('pet_profiles').delete().eq('user_id', userId),
          client.from('media_items').delete().eq('user_id', userId),
          client.from('calendar_events').delete().eq('user_id', userId),
          client.from('notes').delete().eq('user_id', userId),
          client.from('dream_logs').delete().eq('user_id', userId),
          client.from('music_tracks').delete().eq('user_id', userId),
        ]);

        if (bundle.mediaItems.length > 0) {
          await client.from('media_items').upsert(bundle.mediaItems.map((m) => toMediaDbRow(m, userId)));
        }
        if (bundle.nutritionLogs.length > 0) {
          await client
            .from('daily_nutrition_logs')
            .upsert(bundle.nutritionLogs.map((l) => toNutritionLogDbRow(l, userId)), {
              onConflict: 'user_id,date',
            });
          const allMeals = bundle.nutritionLogs.flatMap((l) =>
            (l.meals || []).map((meal) => toMealDbRow(meal, l.date, userId))
          );
          if (allMeals.length > 0) {
            await client.from('meal_items').upsert(allMeals);
          }
        }
        if (bundle.pets.length > 0) {
          await client.from('pet_profiles').upsert(bundle.pets.map((p) => toPetDbRow(p, userId)));
        }
        if (bundle.medicalRecords.length > 0) {
          await client
            .from('pet_medical_records')
            .upsert(bundle.medicalRecords.map((r) => toMedicalRecordDbRow(r, userId)));
        }
        if (bundle.medications.length > 0) {
          await client.from('pet_medications').upsert(bundle.medications.map((m) => toMedicationDbRow(m, userId)));
        }
        if (bundle.calendarEvents.length > 0) {
          await client
            .from('calendar_events')
            .upsert(bundle.calendarEvents.map((e) => toEventDbRow(e, userId)));
        }
        if (bundle.notes.length > 0) {
          await client.from('notes').upsert(bundle.notes.map((n) => toNoteDbRow(n, userId)));
        }
        if (bundle.dreamLogs.length > 0) {
          await client.from('dream_logs').upsert(bundle.dreamLogs.map((d) => toDreamDbRow(d, userId)));
        }
        if (bundle.musicTracks.length > 0) {
          const CHUNK_SIZE = 200;
          const rows = bundle.musicTracks.map((t) => toMusicDbRow(t, userId));
          for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
            await client.from('music_tracks').upsert(rows.slice(i, i + CHUNK_SIZE));
          }
        }
      } catch (err) {
        console.warn('Supabase bulk sync note:', err);
      }
    },
    [canSyncCloud, userId]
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
        if (data.preferences) {
          prefsRef.current = data.preferences;
          setPreferencesState(data.preferences);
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
        if (Array.isArray(data.notes)) {
          notesRef.current = data.notes;
          setNotesState(data.notes);
        }
        if (Array.isArray(data.dreamLogs)) {
          dreamLogsRef.current = data.dreamLogs;
          setDreamLogsState(data.dreamLogs);
        }
        if (Array.isArray(data.musicTracks)) {
          musicTracksRef.current = data.musicTracks;
          setMusicTracksState(data.musicTracks);
        }

        if (data.preferences) saveStored(STORAGE_KEYS.PREFS, data.preferences);
        if (data.mediaItems) saveStored(STORAGE_KEYS.MEDIA, data.mediaItems);
        if (data.nutritionLogs) saveStored(STORAGE_KEYS.NUTRITION, data.nutritionLogs);
        if (data.pets) saveStored(STORAGE_KEYS.PETS, data.pets);
        if (data.medicalRecords) saveStored(STORAGE_KEYS.MEDICAL, data.medicalRecords);
        if (data.medications) saveStored(STORAGE_KEYS.MEDS, data.medications);
        if (data.calendarEvents) saveStored(STORAGE_KEYS.EVENTS, data.calendarEvents);
        if (data.notes) saveStored(STORAGE_KEYS.NOTES, data.notes);
        if (data.dreamLogs) saveStored(STORAGE_KEYS.DREAMS, data.dreamLogs);
        if (data.musicTracks) saveStored(STORAGE_KEYS.MUSIC, data.musicTracks);

        if (canSyncCloud) {
          void syncBundleToCloud({
            mediaItems: Array.isArray(data.mediaItems) ? data.mediaItems : mediaItems,
            nutritionLogs: Array.isArray(data.nutritionLogs) ? data.nutritionLogs : nutritionLogs,
            pets: Array.isArray(data.pets) ? data.pets : pets,
            medicalRecords: Array.isArray(data.medicalRecords) ? data.medicalRecords : medicalRecords,
            medications: Array.isArray(data.medications) ? data.medications : medications,
            calendarEvents: Array.isArray(data.calendarEvents) ? data.calendarEvents : calendarEvents,
            notes: Array.isArray(data.notes) ? data.notes : notes,
            dreamLogs: Array.isArray(data.dreamLogs) ? data.dreamLogs : dreamLogs,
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

  const resetToSeed = useCallback(() => {
    const scopeId = (rawId: string) => (userId ? `${userId.slice(0, 8)}-${rawId}` : rawId);

    const scopedMedia = initialMediaItems.map((m) => ({ ...m, id: scopeId(m.id) }));
    const scopedNutrition = initialNutritionLogs.map((l) => ({
      ...l,
      meals: l.meals.map((meal) => ({ ...meal, id: scopeId(meal.id) })),
    }));
    const scopedPets = initialPets.map((p) => ({ ...p, id: scopeId(p.id) }));
    const scopedMedical = initialMedicalRecords.map((r) => ({
      ...r,
      id: scopeId(r.id),
      petId: scopeId(r.petId),
    }));
    const scopedMeds = initialMedications.map((m) => ({
      ...m,
      id: scopeId(m.id),
      petId: scopeId(m.petId),
    }));
    const scopedEvents = initialEvents.map((e) => ({
      ...e,
      id: scopeId(e.id),
      relatedId: e.relatedId ? scopeId(e.relatedId) : undefined,
    }));
    const scopedNotes = initialNotes.map((n) => ({ ...n, id: scopeId(n.id) }));
    const scopedDreams = initialDreamLogs.map((d) => ({ ...d, id: scopeId(d.id) }));
    const scopedMusic = initialMusicTracks.map((t) => ({ ...t, id: scopeId(t.id) }));

    prefsRef.current = initialPreferences;
    mediaItemsRef.current = scopedMedia;
    nutritionLogsRef.current = scopedNutrition;
    petsRef.current = scopedPets;
    medicalRecordsRef.current = scopedMedical;
    medicationsRef.current = scopedMeds;
    calendarEventsRef.current = scopedEvents;
    notesRef.current = scopedNotes;
    dreamLogsRef.current = scopedDreams;
    musicTracksRef.current = scopedMusic;

    setPreferencesState(initialPreferences);
    setMediaItemsState(scopedMedia);
    setNutritionLogsState(scopedNutrition);
    setPetsState(scopedPets);
    setMedicalRecordsState(scopedMedical);
    setMedicationsState(scopedMeds);
    setCalendarEventsState(scopedEvents);
    setNotesState(scopedNotes);
    setDreamLogsState(scopedDreams);
    setMusicTracksState(scopedMusic);

    saveStored(STORAGE_KEYS.PREFS, initialPreferences);
    saveStored(STORAGE_KEYS.MEDIA, scopedMedia);
    saveStored(STORAGE_KEYS.NUTRITION, scopedNutrition);
    saveStored(STORAGE_KEYS.PETS, scopedPets);
    saveStored(STORAGE_KEYS.MEDICAL, scopedMedical);
    saveStored(STORAGE_KEYS.MEDS, scopedMeds);
    saveStored(STORAGE_KEYS.EVENTS, scopedEvents);
    saveStored(STORAGE_KEYS.NOTES, scopedNotes);
    saveStored(STORAGE_KEYS.DREAMS, scopedDreams);
    saveStored(STORAGE_KEYS.MUSIC, scopedMusic);

    if (canSyncCloud) {
      void syncBundleToCloud({
        mediaItems: scopedMedia,
        nutritionLogs: scopedNutrition,
        pets: scopedPets,
        medicalRecords: scopedMedical,
        medications: scopedMeds,
        calendarEvents: scopedEvents,
        notes: scopedNotes,
        dreamLogs: scopedDreams,
        musicTracks: scopedMusic,
      });
    }
  }, [canSyncCloud, syncBundleToCloud, userId]);

  const clearAllData = useCallback(
    (mode: 'empty' | 'seed') => {
      if (mode === 'seed') {
        resetToSeed();
        return;
      }

      // Clean Wipe: empty all content records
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
    },
    [canSyncCloud, resetToSeed, syncBundleToCloud]
  );

  return {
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
