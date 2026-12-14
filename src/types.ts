/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type MediaType = 'movie' | 'series';
export type MediaStatus = 'watchlist' | 'watching' | 'completed' | 'dropped';

export interface SeriesDetails {
  totalSeasons: number;
  totalEpisodes: number;
  currentSeason: number;
  currentEpisode: number;
}

export interface MediaItem {
  id: string;
  title: string;
  type: MediaType;
  status: MediaStatus;
  releaseDate?: string; // YYYY-MM-DD
  rating: number; // 1 to 10
  posterUrl?: string;
  genres: string[];
  notes?: string;
  seriesDetails?: SeriesDetails;
  scheduledWatchDate?: string; // YYYY-MM-DD
  durationNotes?: {
    hours: number;
    minutes: number;
    seconds: number;
  };
  updatedAt: string;
}

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface MealItem {
  id: string;
  mealType: MealType;
  name: string;
  calories: number;
  sugarGrams: number;
  proteinGrams?: number;
  carbsGrams?: number;
  fatGrams?: number;
  time: string; // HH:mm
}

export interface DailyNutritionLog {
  date: string; // YYYY-MM-DD
  caloriesConsumed: number;
  calorieGoal: number;
  sugarGrams: number;
  sugarLimitGrams: number;
  weightKg?: number;
  waterMl: number;
  notes?: string;
  meals: MealItem[];
}

export type PetSpecies = 'dog' | 'cat' | 'bird' | 'rabbit' | 'other';
export type PetGender = 'male' | 'female';

export interface PetProfile {
  id: string;
  name: string;
  species: PetSpecies;
  breed: string;
  birthDate: string; // YYYY-MM-DD
  gender: PetGender;
  weightKg: number;
  microchipId?: string;
  avatarUrl?: string;
  allergies: string[];
  dietaryNotes?: string;
  vetClinicName?: string;
  emergencyContact?: string;
}

export type MedicalRecordType = 'vaccine' | 'checkup' | 'medication' | 'surgery' | 'deworming' | 'grooming' | 'lab' | 'observation';

export interface PetMedicalRecord {
  id: string;
  petId: string;
  type: MedicalRecordType;
  title: string;
  date: string; // YYYY-MM-DD
  nextDueDate?: string; // YYYY-MM-DD
  clinicName?: string;
  veterinarian?: string;
  cost?: number;
  notes?: string;
  completed: boolean;
}

export interface PetMedication {
  id: string;
  petId: string;
  name: string;
  dosage: string;
  frequency: string;
  startDate: string;
  endDate?: string;
  isActive: boolean;
  notes?: string;
}

export type EventCategory = 'media' | 'nutrition' | 'pet' | 'personal';

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  category: EventCategory;
  description?: string;
  relatedId?: string; // Id of media, pet record, etc.
  isCompleted?: boolean;
  reminderMinutes?: number | null; // null/undefined = no reminder, 0 = at start, 15/60/1440 = minutes before
}

export interface EventInboxItem {
  id: string;
  eventId: string;
  eventTitle: string;
  eventDate: string; // YYYY-MM-DD
  eventTime: string; // HH:mm (resolved local time, defaults to 08:00 if untimed)
  reminderMinutes: number;
  reminderLabel: string;
  triggeredAt: string; // ISO timestamp
  isRead: boolean;
}

export type ThemeMode = 'light' | 'dark-coffee' | 'christmas';

export type ModuleId = 'notes' | 'calendar' | 'media' | 'nutrition' | 'pet' | 'dream' | 'music' | 'sport';

export interface UserPreferences {
  theme: ThemeMode;
  language: 'id';
  enabledModules: ModuleId[];
  defaultCalorieGoal: number;
  defaultSugarLimit: number; // in grams
  weightUnit: 'kg' | 'lbs';
}

// --- OLAHRAGA (SPORT TRACKER) MODULE TYPES ---
export type SportType = 'run' | 'walk' | 'ride' | 'workout';
export type SportActivitySource = 'gps' | 'manual';
export type RoutePoint = [number, number]; // [lat, lng]

export interface SportActivity {
  id: string;
  sportType: SportType;
  title: string;
  activityDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  durationSeconds: number;
  distanceKm: number;
  avgPaceMinPerKm: number | null;
  caloriesBurned: number;
  notes?: string;
  routePoints: RoutePoint[];
  source: SportActivitySource;
  createdAt: string;
  updatedAt: string;
}

export interface InvitedUser {
  id: string;
  email: string;
  fullName?: string;
  notes?: string;
  role: 'primary_admin' | 'member';
  status: 'active' | 'revoked';
  invitedBy?: string;
  createdAt: string;
  lastLoginAt?: string;
}

// --- UPDATE LOG TYPES ---
export type UpdateLogCategory = 'fitur_baru' | 'perbaikan' | 'peningkatan' | 'rencana';

export interface UpdateLog {
  id: string;
  title: string;
  version: string;
  date: string; // YYYY-MM-DD
  category: UpdateLogCategory;
  description: string;
  likesCount: number;
  likedBy: string[]; // user email or identifier
  createdBy?: string;
  authorName?: string;
  createdAt: string;
  updatedAt?: string;
}

// --- TO CENTER (APP LOGS & FEEDBACK) TYPES ---
export type ToCenterPageId = 'qna' | 'guide' | 'privacy' | 'log' | 'feedback';

export type AppLogPortal = 'notomee' | 'notomedia';

export type AppLogCategory = 'Fitur Baru' | 'Perbaikan' | 'Tampilan' | 'Keamanan';

export interface AppLog {
  id: string;
  portal: AppLogPortal;
  version: string;
  category: AppLogCategory;
  releaseDate: string; // YYYY-MM-DD
  title: string;
  description: string;
  createdBy?: string;
  createdAt: string;
  updatedAt?: string;
}

export type AppFeedbackCategory = 'Laporan Bug' | 'Saran Fitur' | 'Pertanyaan' | 'Lainnya';

export type AppFeedbackStatus = 'unread' | 'read' | 'resolved';

export interface AppFeedback {
  id: string;
  userId: string;
  senderEmail: string;
  senderName?: string;
  portal: AppLogPortal;
  category: AppFeedbackCategory;
  subject: string;
  message: string;
  status: AppFeedbackStatus;
  createdAt: string;
  updatedAt?: string;
}

// --- NOTE MODULE TYPES ---
export interface FootnoteItem {
  id: string;
  index: number;
  label: string;
  content: string;
}

export type NoteCategory = 'idea' | 'project' | 'personal' | 'research' | 'archive';

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  category: NoteCategory;
  isPinned: boolean;
  footnotes: FootnoteItem[];
  createdAt: string;
  updatedAt: string;
}

// --- DREAM CATCHER MODULE TYPES ---
export type DreamLucidityLevel = 'biasa' | 'semi' | 'lucid';

export interface DreamLog {
  id: string;
  title: string;
  story: string;
  dreamDate?: string; // YYYY-MM-DD (nullable)
  rating: number; // 0 to 10
  clarityLevel: number; // 1 to 5
  lucidityLevel: DreamLucidityLevel;
  isRecurring: boolean;
  isNightmare: boolean;
  tags: string[];
  privateNotes?: string;
  createdAt: string;
  updatedAt: string;
}

// --- MUSIC VAULT MODULE TYPES ---
export interface MusicTrack {
  id: string;
  trackUri?: string; // e.g. spotify:track:xxx (used for deduplication)
  title: string;
  artist: string;
  album?: string;
  releaseDate?: string;
  durationMs?: number;
  coverUrl?: string;
  spotifyUrl?: string;
  playlists: string[];
  genres: string[];
  moodTags: string[];
  rating: number; // 0 (unrated) or 1 to 10
  favoriteLyric?: string;
  memoryNotes?: string;
  isPinned: boolean;
  addedAt?: string;
  createdAt: string;
  updatedAt: string;
}

// --- NOTOMEDIA SOCIAL PORTAL TYPES ---
export type AppDimension = 'notomee' | 'notomedia';

export type SocialPostType = 'photo' | 'note';

export type SocialNoteTag = 'Catatan' | 'Kutipan' | 'Momen' | 'Ulasan';

export type NoteBackgroundId =
  | 'default'
  | 'sand'
  | 'sage'
  | 'mist'
  | 'rose'
  | 'sunrise'
  | 'morning'
  | 'dusk'
  | 'matcha_latte'
  | 'toasted_almond'
  | 'paper_kraft'
  | 'terracotta_clay'
  | 'blueberry_milk'
  | 'honey_butter'
  | 'midnight_espresso'
  | 'sakura_parchment'
  | 'retro_blueprint'
  | 'aurora_silk'
  | 'obsidian_gold_foil'
  | 'winter_frost'
  | 'vanilla_cream'
  | 'mint_breeze'
  | 'peach_sorbet'
  | 'lavender_mist'
  | 'pistachio_gelato'
  | 'caramel_macchiato'
  | 'sunset_rose'
  | 'starlight_indigo'
  | 'velvet_crimson'
  | 'hologram_pearl';

export type AchievementBadgeId =
  | 'notomee'
  | 'first_note'
  | 'socinote'
  | 'apprenote'
  | 'fednote'
  | 'highnote'
  | 'highnotees'
  | 'note_bucket'
  | 'note_factory'
  | 'the_editor'
  | 'play_first_game'
  | 'crossword_starter'
  | 'first_victory'
  | 'wordie_winner'
  | 'gacha_spinner_3'
  | 'memory_master'
  | 'math_rookie'
  | 'gacha_collector'
  | 'pet_keeper'
  | 'daily_devotee'
  | 'arena_champion'
  | 'crossword_master'
  | 'math_lightning'
  | 'gacha_master'
  | 'very_rare_finder'
  | 'kyawthuite_conqueror'
  | 'grand_archivist'
  | 'notoplay_legend';

export type AchievementMetricType =
  | 'account_active'
  | 'posts_uploaded'
  | 'external_interactions'
  | 'likes_received'
  | 'comments_received'
  | 'notoplay_total_played'
  | 'crossword_played'
  | 'notoplay_total_wins'
  | 'wordie_wins'
  | 'gacha_spins'
  | 'memory_wins'
  | 'math_high_score'
  | 'gacha_unlocked_count'
  | 'pet_unlocked_count'
  | 'daily_streak_best'
  | 'arena_total_wins'
  | 'crossword_wins'
  | 'very_rare_unlocked_count'
  | 'kyawthuite_wins';

export interface AchievementDefinition {
  id: AchievementBadgeId;
  code: string;
  category?: 'notomedia' | 'notoplay';
  title: string;
  description: string;
  target: number;
  metric: AchievementMetricType;
  accentColor: string;
}

export interface SocialAchievementMetrics {
  postsUploaded: number;
  externalInteractions: number;
  likesReceived: number;
  commentsReceived: number;
  notoplayTotalPlayed?: number;
  crosswordPlayed?: number;
  notoplayTotalWins?: number;
  wordieWins?: number;
  gachaSpins?: number;
  memoryWins?: number;
  mathHighScore?: number;
  gachaUnlockedCount?: number;
  petUnlockedCount?: number;
  dailyStreakBest?: number;
  arenaTotalWins?: number;
  crosswordWins?: number;
  veryRareUnlockedCount?: number;
  kyawthuiteWins?: number;
}

export interface SocialProfile {
  id: string; // auth.users UUID
  username: string;
  displayName: string;
  avatarUrl?: string;
  bio: string;
  equippedBadges?: AchievementBadgeId[];
  createdAt: string;
  updatedAt: string;
}

export interface SocialComment {
  id: string;
  postId: string;
  userId: string;
  content: string;
  moderationStatus?: SocialModerationStatus;
  moderationReason?: string | null;
  createdAt: string;
  author?: SocialProfile;
}

export interface SocialPollData {
  question: string;
  options: string[];
}

export interface SocialMusicTrack {
  title: string;
  artist: string;
  artworkUrl: string;
  previewUrl: string;
  trackViewUrl: string;
}

export type SocialModerationStatus = 'pending' | 'approved' | 'quarantined';

export type NotomediaReportReason =
  | 'Konten Tidak Senonoh'
  | 'Spam / Penipuan'
  | 'Perundungan / Ujaran Kebencian'
  | 'Video Bermasalah';

export interface NotomediaReportRecord {
  id: string;
  postId: string;
  reporterId: string;
  reason: NotomediaReportReason | string;
  createdAt: string;
}

export interface SocialPost {
  id: string;
  userId: string;
  postType: SocialPostType;
  content: string;
  imageUrl?: string;
  imagePath?: string;
  mediaUrls?: string[];
  mediaPaths?: string[];
  youtubeVideoId?: string | null;
  musicTrack?: SocialMusicTrack | null;
  noteTag?: SocialNoteTag;
  moderationStatus?: SocialModerationStatus;
  moderationReason?: string | null;
  reportCount?: number;
  reports?: NotomediaReportRecord[];
  createdAt: string;
  updatedAt: string;
  author: SocialProfile;
  likesCount: number;
  likedByMe: boolean;
  comments: SocialComment[];
  commentsDisabled?: boolean;
  likesDisabled?: boolean;
  poll?: SocialPollData;
  pollVotes?: Record<number, number>;
  totalPollVotes?: number;
  myPollVote?: number | null;
}

export type NotomediaNotificationType = 'like' | 'comment' | 'mention' | 'follow';

export interface NotomediaNotification {
  id: string;
  recipientId: string;
  actorId: string;
  actorName: string;
  actorProfile?: SocialProfile;
  type: NotomediaNotificationType;
  postId?: string | null;
  contentPreview: string;
  isRead: boolean;
  createdAt: string;
}

export type NotomediaInboxKind =
  | 'social_comment'
  | 'social_reply'
  | 'social_like'
  | 'log_post_created'
  | 'log_post_deleted'
  | 'admin_quota_updated'
  | 'moderation_warning'
  | 'moderation_deleted';

export interface NotomediaInboxItem {
  id: string;
  kind: NotomediaInboxKind;
  category: 'activity' | 'personal_log';
  createdAt: string;
  actorProfile?: SocialProfile;
  postId?: string;
  postType?: SocialPostType;
  previewText: string;
  targetSnippet?: string;
  badgeLabel?: string;
  isRead: boolean;
}

export interface QuotaOverrideRecord {
  limit: number;
  cycleStartedAt: string;
  updatedAt: string;
  updatedBy?: string;
  userId?: string;
  email?: string;
}

export interface ModeratedPostRecord {
  postId: string;
  ownerUserId: string;
  reason: string;
  category?: string;
  moderatedAt: string;
  moderatedBy: string;
}

export interface AdminNoticeRecord {
  id: string;
  targetUserId: string;
  targetEmail?: string;
  kind: 'admin_quota_updated' | 'moderation_warning' | 'moderation_deleted';
  createdAt: string;
  category?: string;
  reason?: string;
  quotaLimit?: number;
  postId?: string;
  postType?: SocialPostType;
  targetSnippet?: string;
  actorName?: string;
}

export interface AdminQuotaMember {
  key: string;
  userId?: string;
  email?: string;
  hasSocialProfile: boolean;
  displayName: string;
  username?: string;
  avatarUrl?: string;
  inviteStatus?: 'active' | 'revoked';
  role?: 'primary_admin' | 'member';
}

export interface AdminQuarantinedComment {
  id: string;
  postId: string;
  userId: string;
  authorName: string;
  authorUsername: string;
  content: string;
  moderationReason: string | null;
  createdAt: string;
  postPreview: string;
}

// =========================================================================
// Notoplay Mini-Games, Gachapon & Cosmetics Types
// =========================================================================

export type NotoplayGameType = 'wordie' | 'memory' | 'math' | 'crossword';
export type NotoplayDifficulty = 'easy' | 'normal' | 'hard';
export type NotoplayOverrideMode = 'schedule' | 'force_open' | 'force_closed';
export type NotoplayRarity = 'common' | 'uncommon' | 'rare' | 'very_rare';
export type NotoplayItemCategory = 'frame' | 'note_theme' | 'mini_badge' | 'pet';

export interface NotoplayDropRates {
  zonk: number;
  common: number;
  uncommon: number;
  rare: number;
  very_rare: number;
}

export interface NotoplayConfig {
  id?: string | number;
  wordie_override: NotoplayOverrideMode;
  memory_override: NotoplayOverrideMode;
  math_override: NotoplayOverrideMode;
  crossword_override: NotoplayOverrideMode;
  gacha_cost_single: number;
  gacha_cost_multi: number;
  drop_rates: NotoplayDropRates;
}

export interface NotoplayGameStats {
  wordie_played: number;
  wordie_won: number;
  wordie_streak: number;
  memory_played: number;
  memory_won: number;
  memory_best_moves: number | null;
  math_played: number;
  math_won: number;
  math_high_score: number;
  crossword_played: number;
  crossword_won: number;
  crossword_best_time_sec: number | null;
  gacha_spins: number;
  kyawthuite_won?: number;
  best_daily_streak?: number;
}

export interface NotoplayWallet {
  user_id: string;
  play_coins: number;
  unlocked_items: string[];
  equipped_frame: string | null;
  equipped_note_theme: string | null;
  equipped_mini_badge: string | null;
  equipped_pet: string | null;
  game_stats: NotoplayGameStats;
  daily_streak: number;
  last_daily_claim_wib: string | null;
  advent_claimed_days: number[];
}

export interface NotoplayPublicCosmetics {
  user_id: string;
  equipped_frame: string | null;
  equipped_note_theme: string | null;
  equipped_mini_badge: string | null;
  equipped_pet: string | null;
  unlocked_items: string[];
  game_stats: NotoplayGameStats;
  daily_streak?: number;
}

export interface NotoplaySession {
  id?: string;
  user_id: string;
  game_type: NotoplayGameType;
  score: number;
  won: boolean;
  coins_earned: number;
  play_date_wib: string;
  created_at?: string;
}

export interface NotoplayCatalogItem {
  id: string;
  name: string;
  description: string;
  category: NotoplayItemCategory;
  rarity: NotoplayRarity;
  accentColor: string;
  noteBackgroundId?: NoteBackgroundId;
  eventOnly?: boolean;
}

export type NotoplayTradeStatus = 'pending' | 'accepted' | 'declined' | 'cancelled';

export interface NotoplayTrade {
  id: string;
  sender_id: string;
  receiver_id: string;
  offered_item_ids: string[];
  requested_item_ids: string[];
  offered_coins: number;
  status: NotoplayTradeStatus;
  created_at: string;
  responded_at?: string | null;
}
