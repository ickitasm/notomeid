-- =========================================================================
-- NOTOME - Supabase Database Schema (with Auth & Gmail Isolation)
-- Run this script in your Supabase SQL Editor:
-- Dashboard -> SQL Editor -> New Query -> Paste & Run
-- =========================================================================

-- 1. Enable UUID Extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. Media Items Table (Movies & TV Series)
CREATE TABLE IF NOT EXISTS public.media_items (
    id TEXT PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    title TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('movie', 'series')),
    status TEXT NOT NULL CHECK (status IN ('watchlist', 'watching', 'completed', 'dropped')),
    release_date DATE,
    rating NUMERIC(3, 1) DEFAULT 0.0,
    poster_url TEXT,
    genres TEXT[] DEFAULT '{}',
    notes TEXT,
    series_details JSONB, -- { totalSeasons, totalEpisodes, currentSeason, currentEpisode }
    scheduled_watch_date DATE,
    duration_notes JSONB, -- { hours, minutes, seconds }
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Daily Nutrition Logs Table
CREATE TABLE IF NOT EXISTS public.daily_nutrition_logs (
    id TEXT PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    date DATE NOT NULL,
    calories_consumed INT DEFAULT 0,
    calorie_goal INT DEFAULT 2100,
    sugar_grams NUMERIC(5, 1) DEFAULT 0,
    sugar_limit_grams NUMERIC(5, 1) DEFAULT 36,
    weight_kg NUMERIC(5, 2),
    water_ml INT DEFAULT 0,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT unique_user_date UNIQUE (user_id, date)
);

-- 4. Meal Items Table
CREATE TABLE IF NOT EXISTS public.meal_items (
    id TEXT PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    date DATE NOT NULL,
    meal_type TEXT NOT NULL CHECK (meal_type IN ('breakfast', 'lunch', 'dinner', 'snack')),
    name TEXT NOT NULL,
    calories INT NOT NULL,
    sugar_grams NUMERIC(5, 1) DEFAULT 0,
    protein_grams NUMERIC(5, 1) DEFAULT 0,
    carbs_grams NUMERIC(5, 1) DEFAULT 0,
    fat_grams NUMERIC(5, 1) DEFAULT 0,
    time TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Pet Profiles Table
CREATE TABLE IF NOT EXISTS public.pet_profiles (
    id TEXT PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    name TEXT NOT NULL,
    species TEXT NOT NULL CHECK (species IN ('dog', 'cat', 'bird', 'rabbit', 'other')),
    breed TEXT NOT NULL,
    birth_date DATE NOT NULL,
    gender TEXT NOT NULL CHECK (gender IN ('male', 'female')),
    weight_kg NUMERIC(5, 2) NOT NULL,
    microchip_id TEXT,
    avatar_url TEXT,
    allergies TEXT[] DEFAULT '{}',
    dietary_notes TEXT,
    vet_clinic_name TEXT,
    emergency_contact TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. Pet Medical Records Table
CREATE TABLE IF NOT EXISTS public.pet_medical_records (
    id TEXT PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    pet_id TEXT NOT NULL REFERENCES public.pet_profiles(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('vaccine', 'checkup', 'medication', 'surgery', 'deworming', 'grooming', 'lab', 'observation')),
    title TEXT NOT NULL,
    date DATE NOT NULL,
    next_due_date DATE,
    clinic_name TEXT,
    veterinarian TEXT,
    cost NUMERIC(8, 2),
    notes TEXT,
    completed BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ensure existing pet_medical_records CHECK constraint allows 'observation'
ALTER TABLE public.pet_medical_records
    DROP CONSTRAINT IF EXISTS pet_medical_records_type_check;
ALTER TABLE public.pet_medical_records
    ADD CONSTRAINT pet_medical_records_type_check
    CHECK (type IN ('vaccine', 'checkup', 'medication', 'surgery', 'deworming', 'grooming', 'lab', 'observation'));

-- 7. Pet Medications Table
CREATE TABLE IF NOT EXISTS public.pet_medications (
    id TEXT PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    pet_id TEXT NOT NULL REFERENCES public.pet_profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    dosage TEXT NOT NULL,
    frequency TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE,
    is_active BOOLEAN DEFAULT TRUE,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. Calendar Events Table
CREATE TABLE IF NOT EXISTS public.calendar_events (
    id TEXT PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    title TEXT NOT NULL,
    date DATE NOT NULL,
    time TEXT,
    category TEXT NOT NULL CHECK (category IN ('media', 'nutrition', 'pet', 'personal')),
    description TEXT,
    related_id TEXT,
    is_completed BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_media_user ON public.media_items(user_id);
CREATE INDEX IF NOT EXISTS idx_nutrition_user_date ON public.daily_nutrition_logs(user_id, date);
CREATE INDEX IF NOT EXISTS idx_meals_user_date ON public.meal_items(user_id, date);
CREATE INDEX IF NOT EXISTS idx_pets_user ON public.pet_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_pet_records_user ON public.pet_medical_records(user_id);
CREATE INDEX IF NOT EXISTS idx_pet_meds_user ON public.pet_medications(user_id);
CREATE INDEX IF NOT EXISTS idx_events_user ON public.calendar_events(user_id);

-- Enable Row Level Security (RLS)
ALTER TABLE public.media_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_nutrition_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meal_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pet_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pet_medical_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pet_medications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;

-- Per-User RLS Policies (Active members / Primary Admin can only see and manipulate their own records)
-- Note: public.is_active_member() is defined right after public.invited_users below; if running top-to-bottom on a fresh DB,
-- re-run the policy hardening block in Section 9b or run the full script.
DROP POLICY IF EXISTS "Users access own media" ON public.media_items;
CREATE POLICY "Users access own media" ON public.media_items 
    FOR ALL USING (auth.uid() = user_id) 
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users access own nutrition" ON public.daily_nutrition_logs;
CREATE POLICY "Users access own nutrition" ON public.daily_nutrition_logs 
    FOR ALL USING (auth.uid() = user_id) 
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users access own meals" ON public.meal_items;
CREATE POLICY "Users access own meals" ON public.meal_items 
    FOR ALL USING (auth.uid() = user_id) 
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users access own pets" ON public.pet_profiles;
CREATE POLICY "Users access own pets" ON public.pet_profiles 
    FOR ALL USING (auth.uid() = user_id) 
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users access own pet records" ON public.pet_medical_records;
CREATE POLICY "Users access own pet records" ON public.pet_medical_records 
    FOR ALL USING (auth.uid() = user_id) 
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users access own pet meds" ON public.pet_medications;
CREATE POLICY "Users access own pet meds" ON public.pet_medications 
    FOR ALL USING (auth.uid() = user_id) 
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users access own events" ON public.calendar_events;
CREATE POLICY "Users access own events" ON public.calendar_events 
    FOR ALL USING (auth.uid() = user_id) 
    WITH CHECK (auth.uid() = user_id);

-- =========================================================================
-- 9. Whitelist / Invited Users Table (Invite-Only Access Control)
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.invited_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    full_name TEXT,
    notes TEXT,
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('primary_admin', 'member')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
    invited_by TEXT DEFAULT 'mike777rafael@gmail.com',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    last_login_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_invited_users_email ON public.invited_users(email);

-- Helper function (SECURITY DEFINER) to check primary_admin role without RLS infinite recursion
CREATE OR REPLACE FUNCTION public.is_primary_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT (
        LOWER(COALESCE(auth.jwt() ->> 'email', '')) IN (
            'mike777rafael@gmail.com',
            'michael777rafael@gmail.com'
        )
        OR EXISTS (
            SELECT 1
            FROM public.invited_users
            WHERE LOWER(email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
              AND role = 'primary_admin'
              AND status = 'active'
        )
    );
$$;

GRANT EXECUTE ON FUNCTION public.is_primary_admin() TO authenticated, anon;

-- Helper function (SECURITY DEFINER) to verify caller is an active invited user or Primary Admin
CREATE OR REPLACE FUNCTION public.is_active_member()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT (
        auth.uid() IS NOT NULL
        AND (
            LOWER(COALESCE(auth.jwt() ->> 'email', '')) IN (
                'mike777rafael@gmail.com',
                'michael777rafael@gmail.com'
            )
            OR EXISTS (
                SELECT 1
                FROM public.invited_users
                WHERE LOWER(email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
                  AND status = 'active'
            )
        )
    );
$$;

GRANT EXECUTE ON FUNCTION public.is_active_member() TO authenticated;

-- Enable RLS on invited_users
ALTER TABLE public.invited_users ENABLE ROW LEVEL SECURITY;

-- Policy: Authenticated users can verify their own invitation status (including revoked); Primary Admin can view all
DROP POLICY IF EXISTS "Users can check own invite status" ON public.invited_users;
CREATE POLICY "Users can check own invite status" ON public.invited_users
    FOR SELECT USING (
        LOWER(email) = LOWER(auth.jwt() ->> 'email')
        OR public.is_primary_admin()
    );

-- Policy: Authenticated active users can update their own last_login_at
DROP POLICY IF EXISTS "Users can update own last_login_at" ON public.invited_users;
CREATE POLICY "Users can update own last_login_at" ON public.invited_users
    FOR UPDATE USING (
        LOWER(email) = LOWER(auth.jwt() ->> 'email')
        AND status = 'active'
    )
    WITH CHECK (
        LOWER(email) = LOWER(auth.jwt() ->> 'email')
        AND status = 'active'
    );

-- Trigger guard: prevent non-admin self-updates from altering role, status, email, or metadata
CREATE OR REPLACE FUNCTION public.guard_invited_users_self_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF COALESCE(auth.role(), '') = 'authenticated' AND NOT public.is_primary_admin() THEN
        IF NEW.id IS DISTINCT FROM OLD.id
           OR LOWER(NEW.email) IS DISTINCT FROM LOWER(OLD.email)
           OR NEW.full_name IS DISTINCT FROM OLD.full_name
           OR NEW.notes IS DISTINCT FROM OLD.notes
           OR NEW.role IS DISTINCT FROM OLD.role
           OR NEW.status IS DISTINCT FROM OLD.status
           OR NEW.invited_by IS DISTINCT FROM OLD.invited_by
           OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
            RAISE EXCEPTION 'Only last_login_at can be updated by non-admin users';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_invited_users_self_update ON public.invited_users;
CREATE TRIGGER trg_guard_invited_users_self_update
    BEFORE UPDATE ON public.invited_users
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_invited_users_self_update();

-- Policy: Primary Admin (role = 'primary_admin') has full control over whitelist
DROP POLICY IF EXISTS "Primary Admin full control on invites" ON public.invited_users;
CREATE POLICY "Primary Admin full control on invites" ON public.invited_users
    FOR ALL USING (
        public.is_primary_admin()
    )
    WITH CHECK (
        public.is_primary_admin()
    );

-- Seed Primary Admins permanently
INSERT INTO public.invited_users (email, full_name, notes, role, status, invited_by)
VALUES
    (
        'mike777rafael@gmail.com',
        'Mike Rafael',
        'Primary Admin Permanen',
        'primary_admin',
        'active',
        'system'
    ),
    (
        'michael777rafael@gmail.com',
        'Michael Rafael',
        'Primary Admin Permanen',
        'primary_admin',
        'active',
        'system'
    )
ON CONFLICT (email) DO UPDATE 
SET role = 'primary_admin', status = 'active';

-- =========================================================================
-- 10. Notes & Footnotes Table
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.notes (
    id TEXT PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    title TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('idea', 'project', 'personal', 'research', 'archive')),
    content TEXT NOT NULL,
    footnotes JSONB DEFAULT '[]', -- [ { id, index, label, content } ]
    is_pinned BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notes_user ON public.notes(user_id);
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users access own notes" ON public.notes;
CREATE POLICY "Users access own notes" ON public.notes
    FOR ALL USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

-- =========================================================================
-- 11. Dream Catcher & Sleep Journal Table
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.dreams (
    id TEXT PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    title TEXT NOT NULL,
    story TEXT NOT NULL,
    dream_date DATE,
    rating NUMERIC(3, 1) DEFAULT 0.0,
    clarity_level INT DEFAULT 3 CHECK (clarity_level BETWEEN 1 AND 5),
    lucidity_level TEXT NOT NULL DEFAULT 'biasa' CHECK (lucidity_level IN ('biasa', 'semi', 'lucid')),
    is_recurring BOOLEAN DEFAULT FALSE,
    is_nightmare BOOLEAN DEFAULT FALSE,
    tags TEXT[] DEFAULT '{}',
    private_notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dreams_user ON public.dreams(user_id);
CREATE INDEX IF NOT EXISTS idx_dreams_user_date ON public.dreams(user_id, dream_date);
ALTER TABLE public.dreams ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users access own dreams" ON public.dreams;
CREATE POLICY "Users access own dreams" ON public.dreams
    FOR ALL USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

-- =========================================================================
-- 12. Update Logs Table (Changelog & Roadmap)
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.update_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    version TEXT NOT NULL DEFAULT 'v1.0.0',
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    category TEXT NOT NULL CHECK (category IN ('fitur_baru', 'perbaikan', 'peningkatan', 'rencana')),
    description TEXT NOT NULL,
    likes_count INT NOT NULL DEFAULT 0,
    liked_by TEXT[] NOT NULL DEFAULT '{}',
    created_by TEXT,
    author_name TEXT DEFAULT 'Mike Rafael (Admin)',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_update_logs_date ON public.update_logs(date DESC);
CREATE INDEX IF NOT EXISTS idx_update_logs_category ON public.update_logs(category);

ALTER TABLE public.update_logs ENABLE ROW LEVEL SECURITY;

-- Policy: Active authenticated users can read all update logs
DROP POLICY IF EXISTS "Authenticated users can read update logs" ON public.update_logs;
CREATE POLICY "Authenticated users can read update logs" ON public.update_logs
    FOR SELECT USING (auth.role() = 'authenticated' AND public.is_active_member());

-- Policy: Primary Admin can insert and delete update logs
DROP POLICY IF EXISTS "Primary Admin can manage update logs" ON public.update_logs;
CREATE POLICY "Primary Admin can manage update logs" ON public.update_logs
    FOR ALL USING (public.is_primary_admin())
    WITH CHECK (public.is_primary_admin());

-- Policy: Active authenticated users can update like counters on update logs
DROP POLICY IF EXISTS "Authenticated users can toggle update log likes" ON public.update_logs;
CREATE POLICY "Authenticated users can toggle update log likes" ON public.update_logs
    FOR UPDATE USING (auth.role() = 'authenticated' AND public.is_active_member())
    WITH CHECK (auth.role() = 'authenticated' AND public.is_active_member());

-- Trigger guard: non-admin updates on update_logs may only alter likes_count & liked_by
CREATE OR REPLACE FUNCTION public.guard_update_logs_like_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF COALESCE(auth.role(), '') = 'authenticated' AND NOT public.is_primary_admin() THEN
        IF NEW.id IS DISTINCT FROM OLD.id
           OR NEW.title IS DISTINCT FROM OLD.title
           OR NEW.version IS DISTINCT FROM OLD.version
           OR NEW.date IS DISTINCT FROM OLD.date
           OR NEW.category IS DISTINCT FROM OLD.category
           OR NEW.description IS DISTINCT FROM OLD.description
           OR NEW.created_by IS DISTINCT FROM OLD.created_by
           OR NEW.author_name IS DISTINCT FROM OLD.author_name
           OR NEW.created_at IS DISTINCT FROM OLD.created_at
           OR NEW.updated_at IS DISTINCT FROM OLD.updated_at THEN
            RAISE EXCEPTION 'Only likes_count and liked_by can be updated by non-admin users';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_update_logs_like_update ON public.update_logs;
CREATE TRIGGER trg_guard_update_logs_like_update
    BEFORE UPDATE ON public.update_logs
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_update_logs_like_update();

-- =========================================================================
-- 13. Music Vault Table (Arsip & Jurnal Musik)
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.music_tracks (
    id TEXT PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    track_uri TEXT,
    title TEXT NOT NULL,
    artist TEXT NOT NULL,
    album TEXT,
    release_date TEXT,
    duration_ms INT DEFAULT 0,
    cover_url TEXT,
    spotify_url TEXT,
    playlists TEXT[] DEFAULT '{}',
    genres TEXT[] DEFAULT '{}',
    mood_tags TEXT[] DEFAULT '{}',
    rating NUMERIC(3, 1) DEFAULT 0.0,
    favorite_lyric TEXT,
    memory_notes TEXT,
    is_pinned BOOLEAN DEFAULT FALSE,
    added_at TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_music_tracks_user
    ON public.music_tracks(user_id);

CREATE INDEX IF NOT EXISTS idx_music_tracks_user_uri
    ON public.music_tracks(user_id, track_uri)
    WHERE track_uri IS NOT NULL AND track_uri <> '';

ALTER TABLE public.music_tracks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users access own music tracks" ON public.music_tracks;
CREATE POLICY "Users access own music tracks" ON public.music_tracks
    FOR ALL
    USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

-- =========================================================================
-- 14. Enforce Active-Member RLS Across Core User Data Tables
-- =========================================================================
DROP POLICY IF EXISTS "Users access own media" ON public.media_items;
CREATE POLICY "Users access own media" ON public.media_items
    FOR ALL
    USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Users access own nutrition" ON public.daily_nutrition_logs;
CREATE POLICY "Users access own nutrition" ON public.daily_nutrition_logs
    FOR ALL
    USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Users access own meals" ON public.meal_items;
CREATE POLICY "Users access own meals" ON public.meal_items
    FOR ALL
    USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Users access own pets" ON public.pet_profiles;
CREATE POLICY "Users access own pets" ON public.pet_profiles
    FOR ALL
    USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Users access own pet records" ON public.pet_medical_records;
CREATE POLICY "Users access own pet records" ON public.pet_medical_records
    FOR ALL
    USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Users access own pet meds" ON public.pet_medications;
CREATE POLICY "Users access own pet meds" ON public.pet_medications
    FOR ALL
    USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Users access own events" ON public.calendar_events;
CREATE POLICY "Users access own events" ON public.calendar_events
    FOR ALL
    USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

-- =========================================================================
-- 15. Notomedia Social Portal Tables & Storage Bucket (Active-Member RLS)
-- =========================================================================

CREATE TABLE IF NOT EXISTS public.social_profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    username TEXT UNIQUE NOT NULL CHECK (username ~ '^[a-z0-9_]{3,24}$'),
    display_name TEXT NOT NULL,
    avatar_url TEXT,
    bio TEXT NOT NULL DEFAULT '' CHECK (char_length(bio) <= 140),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.social_posts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    post_type TEXT NOT NULL CHECK (post_type IN ('photo', 'note')),
    content TEXT NOT NULL DEFAULT '',
    image_url TEXT,
    image_path TEXT,
    media_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
    youtube_video_id TEXT,
    music_track JSONB,
    note_tag TEXT CHECK (note_tag IN ('Catatan', 'Kutipan', 'Momen', 'Ulasan')),
    moderation_status TEXT NOT NULL DEFAULT 'pending' CHECK (moderation_status IN ('pending', 'approved', 'quarantined')),
    moderation_reason TEXT,
    report_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.social_posts
    ADD COLUMN IF NOT EXISTS media_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS youtube_video_id TEXT,
    ADD COLUMN IF NOT EXISTS music_track JSONB,
    ADD COLUMN IF NOT EXISTS moderation_status TEXT NOT NULL DEFAULT 'approved',
    ADD COLUMN IF NOT EXISTS moderation_reason TEXT,
    ADD COLUMN IF NOT EXISTS report_count INT NOT NULL DEFAULT 0;

ALTER TABLE public.social_posts
    DROP CONSTRAINT IF EXISTS social_posts_moderation_status_check;

ALTER TABLE public.social_posts
    ADD CONSTRAINT social_posts_moderation_status_check
    CHECK (moderation_status IN ('pending', 'approved', 'quarantined'));

CREATE TABLE IF NOT EXISTS public.social_likes (
    post_id UUID NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.social_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    content TEXT NOT NULL,
    moderation_status TEXT NOT NULL DEFAULT 'approved' CHECK (moderation_status IN ('pending', 'approved', 'quarantined')),
    moderation_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.social_comments
    ADD COLUMN IF NOT EXISTS moderation_status TEXT NOT NULL DEFAULT 'approved',
    ADD COLUMN IF NOT EXISTS moderation_reason TEXT;

ALTER TABLE public.social_comments
    DROP CONSTRAINT IF EXISTS social_comments_moderation_status_check;

ALTER TABLE public.social_comments
    ADD CONSTRAINT social_comments_moderation_status_check
    CHECK (moderation_status IN ('pending', 'approved', 'quarantined'));

CREATE TABLE IF NOT EXISTS public.social_follows (
    follower_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    following_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (follower_id, following_id),
    CHECK (follower_id <> following_id)
);

CREATE TABLE IF NOT EXISTS public.notomedia_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    actor_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    actor_name TEXT NOT NULL DEFAULT '',
    type TEXT NOT NULL CHECK (type IN ('like', 'comment', 'mention', 'follow')),
    post_id UUID REFERENCES public.social_posts(id) ON DELETE CASCADE,
    content_preview TEXT DEFAULT '',
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.notomedia_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
    reporter_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    reason TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_notomedia_report_per_user UNIQUE (post_id, reporter_id)
);

CREATE INDEX IF NOT EXISTS idx_social_profiles_username ON public.social_profiles(username);
CREATE INDEX IF NOT EXISTS idx_social_posts_created_at ON public.social_posts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_social_posts_user_created ON public.social_posts(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_social_posts_moderation ON public.social_posts(moderation_status, report_count DESC);
CREATE INDEX IF NOT EXISTS idx_social_comments_post_created ON public.social_comments(post_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_social_follows_following ON public.social_follows(following_id);
CREATE INDEX IF NOT EXISTS idx_notomedia_notifications_recipient ON public.notomedia_notifications(recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notomedia_reports_post ON public.notomedia_reports(post_id, created_at DESC);

ALTER TABLE public.social_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notomedia_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notomedia_reports ENABLE ROW LEVEL SECURITY;

-- Policies for social_profiles
DROP POLICY IF EXISTS "Active members can view social profiles" ON public.social_profiles;
CREATE POLICY "Active members can view social profiles" ON public.social_profiles
    FOR SELECT USING (public.is_active_member());

DROP POLICY IF EXISTS "Users can create own social profile" ON public.social_profiles;
CREATE POLICY "Users can create own social profile" ON public.social_profiles
    FOR INSERT WITH CHECK (auth.uid() = id AND public.is_active_member());

DROP POLICY IF EXISTS "Users can update own social profile" ON public.social_profiles;
CREATE POLICY "Users can update own social profile" ON public.social_profiles
    FOR UPDATE USING (auth.uid() = id AND public.is_active_member())
    WITH CHECK (auth.uid() = id AND public.is_active_member());

DROP POLICY IF EXISTS "Primary Admin can update any social profile" ON public.social_profiles;
CREATE POLICY "Primary Admin can update any social profile" ON public.social_profiles
    FOR UPDATE USING (public.is_primary_admin())
    WITH CHECK (public.is_primary_admin());

-- Policies for social_posts
DROP POLICY IF EXISTS "Active members can view social posts" ON public.social_posts;
CREATE POLICY "Active members can view social posts" ON public.social_posts
    FOR SELECT USING (
        public.is_active_member()
        AND (
            moderation_status = 'approved'
            OR moderation_status IS NULL
            OR auth.uid() = user_id
            OR public.is_primary_admin()
        )
    );

DROP POLICY IF EXISTS "Active members can create own social posts" ON public.social_posts;
CREATE POLICY "Active members can create own social posts" ON public.social_posts
    FOR INSERT WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Owners can delete own social posts" ON public.social_posts;
CREATE POLICY "Owners can delete own social posts" ON public.social_posts
    FOR DELETE USING (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Primary Admin can update any social post" ON public.social_posts;
CREATE POLICY "Primary Admin can update any social post" ON public.social_posts
    FOR UPDATE USING (public.is_primary_admin())
    WITH CHECK (public.is_primary_admin());

DROP POLICY IF EXISTS "Primary Admin can delete any social post" ON public.social_posts;
CREATE POLICY "Primary Admin can delete any social post" ON public.social_posts
    FOR DELETE USING (public.is_primary_admin());

-- Policies for notomedia_reports + Automatic Report Tally / Auto-Quarantine Trigger
DROP POLICY IF EXISTS "Reporters and Primary Admin can view reports" ON public.notomedia_reports;
CREATE POLICY "Reporters and Primary Admin can view reports" ON public.notomedia_reports
    FOR SELECT USING (
        (auth.uid() = reporter_id AND public.is_active_member())
        OR public.is_primary_admin()
    );

DROP POLICY IF EXISTS "Active members can report posts" ON public.notomedia_reports;
CREATE POLICY "Active members can report posts" ON public.notomedia_reports
    FOR INSERT WITH CHECK (auth.uid() = reporter_id AND public.is_active_member());

DROP POLICY IF EXISTS "Primary Admin can delete reports" ON public.notomedia_reports;
CREATE POLICY "Primary Admin can delete reports" ON public.notomedia_reports
    FOR DELETE USING (public.is_primary_admin());

CREATE OR REPLACE FUNCTION public.sync_notomedia_post_report_count()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    target_post_id UUID;
    total_reports INT;
BEGIN
    target_post_id := COALESCE(NEW.post_id, OLD.post_id);
    SELECT COUNT(*)::INT INTO total_reports
    FROM public.notomedia_reports
    WHERE post_id = target_post_id;

    UPDATE public.social_posts
    SET
        report_count = total_reports,
        moderation_status = CASE
            WHEN TG_OP = 'INSERT' AND total_reports >= 3 THEN 'quarantined'
            ELSE moderation_status
        END,
        moderation_reason = CASE
            WHEN TG_OP = 'INSERT' AND total_reports >= 3 AND COALESCE(TRIM(moderation_reason), '') = ''
                THEN 'Ditahan sementara setelah menerima beberapa laporan komunitas untuk ditinjau admin.'
            ELSE moderation_reason
        END,
        updated_at = NOW()
    WHERE id = target_post_id;

    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_notomedia_post_report_count ON public.notomedia_reports;
CREATE TRIGGER trg_sync_notomedia_post_report_count
    AFTER INSERT OR DELETE ON public.notomedia_reports
    FOR EACH ROW
    EXECUTE FUNCTION public.sync_notomedia_post_report_count();

-- Policies for social_likes
DROP POLICY IF EXISTS "Active members can view social likes" ON public.social_likes;
CREATE POLICY "Active members can view social likes" ON public.social_likes
    FOR SELECT USING (public.is_active_member());

DROP POLICY IF EXISTS "Active members can toggle own social likes" ON public.social_likes;
CREATE POLICY "Active members can toggle own social likes" ON public.social_likes
    FOR INSERT WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Users can remove own social likes" ON public.social_likes;
CREATE POLICY "Users can remove own social likes" ON public.social_likes
    FOR DELETE USING (auth.uid() = user_id AND public.is_active_member());

-- Policies for social_comments
DROP POLICY IF EXISTS "Active members can view social comments" ON public.social_comments;
CREATE POLICY "Active members can view social comments" ON public.social_comments
    FOR SELECT USING (
        public.is_active_member()
        AND (
            moderation_status IS NULL
            OR moderation_status = 'approved'
            OR auth.uid() = user_id
            OR public.is_primary_admin()
        )
    );

DROP POLICY IF EXISTS "Active members can add own social comments" ON public.social_comments;
CREATE POLICY "Active members can add own social comments" ON public.social_comments
    FOR INSERT WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Owners can delete own social comments" ON public.social_comments;
CREATE POLICY "Owners can delete own social comments" ON public.social_comments
    FOR DELETE USING (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Primary Admin can update any social comment" ON public.social_comments;
CREATE POLICY "Primary Admin can update any social comment" ON public.social_comments
    FOR UPDATE USING (public.is_primary_admin())
    WITH CHECK (public.is_primary_admin());

DROP POLICY IF EXISTS "Primary Admin can delete any social comment" ON public.social_comments;
CREATE POLICY "Primary Admin can delete any social comment" ON public.social_comments
    FOR DELETE USING (public.is_primary_admin());

-- Policies for social_follows
DROP POLICY IF EXISTS "Active members can view social follows" ON public.social_follows;
CREATE POLICY "Active members can view social follows" ON public.social_follows
    FOR SELECT USING (public.is_active_member());

DROP POLICY IF EXISTS "Users can follow other active members" ON public.social_follows;
CREATE POLICY "Users can follow other active members" ON public.social_follows
    FOR INSERT WITH CHECK (auth.uid() = follower_id AND follower_id <> following_id AND public.is_active_member());

DROP POLICY IF EXISTS "Users can unfollow own social follows" ON public.social_follows;
CREATE POLICY "Users can unfollow own social follows" ON public.social_follows
    FOR DELETE USING (auth.uid() = follower_id AND public.is_active_member());

-- Policies for notomedia_notifications
DROP POLICY IF EXISTS "Users can view own notomedia notifications" ON public.notomedia_notifications;
CREATE POLICY "Users can view own notomedia notifications" ON public.notomedia_notifications
    FOR SELECT USING (auth.uid() = recipient_id AND public.is_active_member());

DROP POLICY IF EXISTS "Active members can send notomedia notifications" ON public.notomedia_notifications;
CREATE POLICY "Active members can send notomedia notifications" ON public.notomedia_notifications
    FOR INSERT WITH CHECK (auth.uid() = actor_id AND actor_id <> recipient_id AND public.is_active_member());

DROP POLICY IF EXISTS "Recipients can mark own notifications read" ON public.notomedia_notifications;
CREATE POLICY "Recipients can mark own notifications read" ON public.notomedia_notifications
    FOR UPDATE USING (auth.uid() = recipient_id AND public.is_active_member())
    WITH CHECK (auth.uid() = recipient_id AND public.is_active_member());

-- Storage Bucket for Notomedia WebP Photos & Avatars
INSERT INTO storage.buckets (id, name, public)
VALUES ('social-uploads', 'social-uploads', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Active members can read social uploads" ON storage.objects;
CREATE POLICY "Active members can read social uploads" ON storage.objects
    FOR SELECT USING (bucket_id = 'social-uploads' AND public.is_active_member());

DROP POLICY IF EXISTS "Active members can upload own social files" ON storage.objects;
CREATE POLICY "Active members can upload own social files" ON storage.objects
    FOR INSERT WITH CHECK (
        bucket_id = 'social-uploads'
        AND auth.uid()::text = (storage.foldername(name))[1]
        AND public.is_active_member()
    );

DROP POLICY IF EXISTS "Owners can update own social files" ON storage.objects;
CREATE POLICY "Owners can update own social files" ON storage.objects
    FOR UPDATE USING (
        bucket_id = 'social-uploads'
        AND auth.uid()::text = (storage.foldername(name))[1]
        AND public.is_active_member()
    );

DROP POLICY IF EXISTS "Owners can delete own social files" ON storage.objects;
CREATE POLICY "Owners can delete own social files" ON storage.objects
    FOR DELETE USING (
        bucket_id = 'social-uploads'
        AND auth.uid()::text = (storage.foldername(name))[1]
        AND public.is_active_member()
    );

DROP POLICY IF EXISTS "Primary Admin can delete any social files" ON storage.objects;
CREATE POLICY "Primary Admin can delete any social files" ON storage.objects
    FOR DELETE USING (
        bucket_id = 'social-uploads'
        AND public.is_primary_admin()
    );

-- =========================================================================
-- 16. Sport Activities Table (Olahraga Tracker + Route Points + Active-Member RLS)
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.sport_activities (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    sport_type TEXT NOT NULL CHECK (sport_type IN ('run', 'walk', 'ride', 'workout')),
    title TEXT NOT NULL,
    activity_date DATE NOT NULL,
    start_time TEXT NOT NULL DEFAULT '06:00',
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    distance_km NUMERIC(9, 3) NOT NULL DEFAULT 0,
    avg_pace_min_per_km NUMERIC(6, 2),
    calories_burned INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    route_points JSONB NOT NULL DEFAULT '[]'::jsonb,
    source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('gps', 'manual')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sport_activities_user_date
    ON public.sport_activities(user_id, activity_date DESC, created_at DESC);

ALTER TABLE public.sport_activities ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users access own sport activities" ON public.sport_activities;
CREATE POLICY "Users access own sport activities" ON public.sport_activities
    FOR ALL
    USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

-- =========================================================================
-- 17. Notoplay Tables (Config, Wallets & Cosmetics, Daily WIB Sessions)
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.notoplay_config (
    id TEXT PRIMARY KEY DEFAULT 'global',
    wordie_override TEXT NOT NULL DEFAULT 'schedule' CHECK (wordie_override IN ('schedule', 'force_open', 'force_closed')),
    memory_override TEXT NOT NULL DEFAULT 'schedule' CHECK (memory_override IN ('schedule', 'force_open', 'force_closed')),
    math_override TEXT NOT NULL DEFAULT 'schedule' CHECK (math_override IN ('schedule', 'force_open', 'force_closed')),
    crossword_override TEXT NOT NULL DEFAULT 'schedule' CHECK (crossword_override IN ('schedule', 'force_open', 'force_closed')),
    gacha_cost_single INTEGER NOT NULL DEFAULT 25,
    gacha_cost_multi INTEGER NOT NULL DEFAULT 100,
    drop_rates JSONB NOT NULL DEFAULT '{"zonk":30,"common":35,"uncommon":20,"rare":10,"very_rare":5}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.notoplay_config
    ADD COLUMN IF NOT EXISTS crossword_override TEXT NOT NULL DEFAULT 'schedule';

ALTER TABLE public.notoplay_config
    DROP CONSTRAINT IF EXISTS notoplay_config_crossword_override_check;
ALTER TABLE public.notoplay_config
    ADD CONSTRAINT notoplay_config_crossword_override_check
    CHECK (crossword_override IN ('schedule', 'force_open', 'force_closed'));

INSERT INTO public.notoplay_config (id)
VALUES ('global')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.notoplay_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active members can read notoplay config" ON public.notoplay_config;
CREATE POLICY "Active members can read notoplay config" ON public.notoplay_config
    FOR SELECT
    USING (public.is_active_member());

DROP POLICY IF EXISTS "Primary Admin can manage notoplay config" ON public.notoplay_config;
CREATE POLICY "Primary Admin can manage notoplay config" ON public.notoplay_config
    FOR ALL
    USING (public.is_primary_admin())
    WITH CHECK (public.is_primary_admin());

CREATE TABLE IF NOT EXISTS public.notoplay_wallets (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    play_coins INTEGER NOT NULL DEFAULT 0,
    unlocked_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    equipped_frame TEXT,
    equipped_note_theme TEXT,
    equipped_mini_badge TEXT,
    equipped_pet TEXT,
    game_stats JSONB NOT NULL DEFAULT '{}'::jsonb,
    daily_streak INTEGER NOT NULL DEFAULT 0,
    last_daily_claim_wib TEXT,
    advent_claimed_days JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.notoplay_wallets ADD COLUMN IF NOT EXISTS daily_streak INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.notoplay_wallets ADD COLUMN IF NOT EXISTS last_daily_claim_wib TEXT;
ALTER TABLE public.notoplay_wallets ADD COLUMN IF NOT EXISTS advent_claimed_days JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.notoplay_wallets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active members can view notoplay wallets cosmetics" ON public.notoplay_wallets;
CREATE POLICY "Active members can view notoplay wallets cosmetics" ON public.notoplay_wallets
    FOR SELECT
    USING (public.is_active_member());

DROP POLICY IF EXISTS "Users can insert own notoplay wallet" ON public.notoplay_wallets;
CREATE POLICY "Users can insert own notoplay wallet" ON public.notoplay_wallets
    FOR INSERT
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Users can update own notoplay wallet" ON public.notoplay_wallets;
CREATE POLICY "Users can update own notoplay wallet" ON public.notoplay_wallets
    FOR UPDATE
    USING (auth.uid() = user_id AND public.is_active_member())
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Primary Admin can manage any notoplay wallet" ON public.notoplay_wallets;
CREATE POLICY "Primary Admin can manage any notoplay wallet" ON public.notoplay_wallets
    FOR ALL
    USING (public.is_primary_admin())
    WITH CHECK (public.is_primary_admin());

CREATE TABLE IF NOT EXISTS public.notoplay_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    game_type TEXT NOT NULL CHECK (game_type IN ('wordie', 'memory', 'math', 'crossword')),
    score INTEGER NOT NULL DEFAULT 0,
    won BOOLEAN NOT NULL DEFAULT FALSE,
    coins_earned INTEGER NOT NULL DEFAULT 0 CHECK (coins_earned >= 0 AND coins_earned <= 100),
    play_date_wib TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.notoplay_sessions
    DROP CONSTRAINT IF EXISTS notoplay_sessions_game_type_check;
ALTER TABLE public.notoplay_sessions
    ADD CONSTRAINT notoplay_sessions_game_type_check
    CHECK (game_type IN ('wordie', 'memory', 'math', 'crossword'));

ALTER TABLE public.notoplay_sessions
    DROP CONSTRAINT IF EXISTS notoplay_sessions_coins_earned_check;
ALTER TABLE public.notoplay_sessions
    ADD CONSTRAINT notoplay_sessions_coins_earned_check
    CHECK (coins_earned >= 0 AND coins_earned <= 100);

CREATE INDEX IF NOT EXISTS idx_notoplay_sessions_user_date
    ON public.notoplay_sessions(user_id, play_date_wib, game_type);

ALTER TABLE public.notoplay_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own notoplay sessions" ON public.notoplay_sessions;
CREATE POLICY "Users can read own notoplay sessions" ON public.notoplay_sessions
    FOR SELECT
    USING (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Users can insert own notoplay sessions" ON public.notoplay_sessions;
CREATE POLICY "Users can insert own notoplay sessions" ON public.notoplay_sessions
    FOR INSERT
    WITH CHECK (auth.uid() = user_id AND public.is_active_member());

DROP POLICY IF EXISTS "Primary Admin can manage any notoplay sessions" ON public.notoplay_sessions;
CREATE POLICY "Primary Admin can manage any notoplay sessions" ON public.notoplay_sessions
    FOR ALL
    USING (public.is_primary_admin())
    WITH CHECK (public.is_primary_admin());

-- =========================================================================
-- 18. Notoplay Direct Trade (Member-to-Member Item & Coin Swaps)
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.notoplay_trades (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
    receiver_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    offered_item_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    requested_item_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    offered_coins INTEGER NOT NULL DEFAULT 0 CHECK (offered_coins >= 0),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    responded_at TIMESTAMPTZ,
    CONSTRAINT chk_notoplay_trades_diff_users CHECK (sender_id <> receiver_id),
    CONSTRAINT chk_notoplay_trades_max_items CHECK (
        jsonb_typeof(offered_item_ids) = 'array'
        AND jsonb_typeof(requested_item_ids) = 'array'
        AND jsonb_array_length(offered_item_ids) <= 3
        AND jsonb_array_length(requested_item_ids) <= 3
    )
);

CREATE INDEX IF NOT EXISTS idx_notoplay_trades_participants
    ON public.notoplay_trades(receiver_id, sender_id, status, created_at DESC);

ALTER TABLE public.notoplay_trades ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Participants can view own notoplay trades" ON public.notoplay_trades;
CREATE POLICY "Participants can view own notoplay trades" ON public.notoplay_trades
    FOR SELECT
    USING (
        public.is_active_member()
        AND (auth.uid() = sender_id OR auth.uid() = receiver_id)
    );

DROP POLICY IF EXISTS "Sender can create pending notoplay trade" ON public.notoplay_trades;
CREATE POLICY "Sender can create pending notoplay trade" ON public.notoplay_trades
    FOR INSERT
    WITH CHECK (
        public.is_active_member()
        AND auth.uid() = sender_id
        AND sender_id <> receiver_id
        AND status = 'pending'
        AND offered_coins >= 0
        AND jsonb_typeof(offered_item_ids) = 'array'
        AND jsonb_typeof(requested_item_ids) = 'array'
        AND jsonb_array_length(offered_item_ids) <= 3
        AND jsonb_array_length(requested_item_ids) <= 3
    );

DROP POLICY IF EXISTS "Sender can cancel pending notoplay trade" ON public.notoplay_trades;
CREATE POLICY "Sender can cancel pending notoplay trade" ON public.notoplay_trades
    FOR UPDATE
    USING (
        public.is_active_member()
        AND auth.uid() = sender_id
        AND status = 'pending'
    )
    WITH CHECK (
        public.is_active_member()
        AND auth.uid() = sender_id
        AND status = 'cancelled'
    );

DROP POLICY IF EXISTS "Receiver can decline pending notoplay trade" ON public.notoplay_trades;
CREATE POLICY "Receiver can decline pending notoplay trade" ON public.notoplay_trades
    FOR UPDATE
    USING (
        public.is_active_member()
        AND auth.uid() = receiver_id
        AND status = 'pending'
    )
    WITH CHECK (
        public.is_active_member()
        AND auth.uid() = receiver_id
        AND status = 'declined'
    );

DROP POLICY IF EXISTS "Primary Admin can manage any notoplay trades" ON public.notoplay_trades;
CREATE POLICY "Primary Admin can manage any notoplay trades" ON public.notoplay_trades
    FOR ALL
    USING (public.is_primary_admin())
    WITH CHECK (public.is_primary_admin());

CREATE OR REPLACE FUNCTION public.accept_notoplay_trade(p_trade_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_trade public.notoplay_trades%ROWTYPE;
    v_sender_wallet public.notoplay_wallets%ROWTYPE;
    v_receiver_wallet public.notoplay_wallets%ROWTYPE;
    v_offered TEXT[];
    v_requested TEXT[];
    v_sender_unlocked TEXT[];
    v_receiver_unlocked TEXT[];
    v_sender_next TEXT[];
    v_receiver_next TEXT[];
    v_item TEXT;
BEGIN
    IF v_uid IS NULL OR NOT public.is_active_member() THEN
        RETURN jsonb_build_object('success', false, 'error', 'Akses tidak sah atau akun belum aktif.');
    END IF;

    SELECT * INTO v_trade
    FROM public.notoplay_trades
    WHERE id = p_trade_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Penawaran trade tidak ditemukan.');
    END IF;

    IF v_trade.status <> 'pending' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Penawaran trade sudah tidak berstatus menunggu.');
    END IF;

    IF v_trade.receiver_id <> v_uid THEN
        RETURN jsonb_build_object('success', false, 'error', 'Hanya penerima penawaran yang dapat menyetujui trade ini.');
    END IF;

    IF v_trade.sender_id = v_trade.receiver_id THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tidak dapat bertukar dengan diri sendiri.');
    END IF;

    SELECT COALESCE(array_agg(DISTINCT elem), ARRAY[]::TEXT[])
    INTO v_offered
    FROM jsonb_array_elements_text(COALESCE(v_trade.offered_item_ids, '[]'::jsonb)) AS elem
    WHERE length(trim(elem)) > 0;

    SELECT COALESCE(array_agg(DISTINCT elem), ARRAY[]::TEXT[])
    INTO v_requested
    FROM jsonb_array_elements_text(COALESCE(v_trade.requested_item_ids, '[]'::jsonb)) AS elem
    WHERE length(trim(elem)) > 0;

    IF COALESCE(array_length(v_offered, 1), 0) > 3 OR COALESCE(array_length(v_requested, 1), 0) > 3 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Maksimal 3 item per sisi dalam satu trade.');
    END IF;

    IF COALESCE(array_length(v_offered, 1), 0) = 0
       AND COALESCE(array_length(v_requested, 1), 0) = 0
       AND COALESCE(v_trade.offered_coins, 0) <= 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Penawaran trade kosong.');
    END IF;

    -- Ensure wallet rows exist, then lock in deterministic user_id order to prevent deadlocks
    INSERT INTO public.notoplay_wallets (user_id)
    VALUES (v_trade.sender_id), (v_trade.receiver_id)
    ON CONFLICT (user_id) DO NOTHING;

    PERFORM 1
    FROM public.notoplay_wallets
    WHERE user_id IN (v_trade.sender_id, v_trade.receiver_id)
    ORDER BY user_id ASC
    FOR UPDATE;

    SELECT * INTO v_sender_wallet FROM public.notoplay_wallets WHERE user_id = v_trade.sender_id;
    SELECT * INTO v_receiver_wallet FROM public.notoplay_wallets WHERE user_id = v_trade.receiver_id;

    IF COALESCE(v_trade.offered_coins, 0) < 0 OR v_sender_wallet.play_coins < COALESCE(v_trade.offered_coins, 0) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Saldo Play Coins pengirim tidak lagi mencukupi.');
    END IF;

    SELECT COALESCE(array_agg(elem), ARRAY[]::TEXT[])
    INTO v_sender_unlocked
    FROM jsonb_array_elements_text(COALESCE(v_sender_wallet.unlocked_items, '[]'::jsonb)) AS elem;

    SELECT COALESCE(array_agg(elem), ARRAY[]::TEXT[])
    INTO v_receiver_unlocked
    FROM jsonb_array_elements_text(COALESCE(v_receiver_wallet.unlocked_items, '[]'::jsonb)) AS elem;

    FOREACH v_item IN ARRAY v_offered LOOP
        IF NOT (v_item = ANY(v_sender_unlocked)) THEN
            RETURN jsonb_build_object('success', false, 'error', 'Sebagian item yang ditawarkan pengirim sudah tidak tersedia.');
        END IF;
        IF v_item = ANY(v_receiver_unlocked) THEN
            RETURN jsonb_build_object('success', false, 'error', 'Anda sudah memiliki salah satu item yang ditawarkan.');
        END IF;
    END LOOP;

    FOREACH v_item IN ARRAY v_requested LOOP
        IF NOT (v_item = ANY(v_receiver_unlocked)) THEN
            RETURN jsonb_build_object('success', false, 'error', 'Sebagian item yang diminta sudah tidak Anda miliki.');
        END IF;
        IF v_item = ANY(v_sender_unlocked) THEN
            RETURN jsonb_build_object('success', false, 'error', 'Pengirim sudah memiliki salah satu item yang diminta.');
        END IF;
    END LOOP;

    SELECT COALESCE(array_agg(DISTINCT x), ARRAY[]::TEXT[])
    INTO v_sender_next
    FROM (
        SELECT elem AS x FROM unnest(v_sender_unlocked) AS elem WHERE NOT (elem = ANY(v_offered))
        UNION ALL
        SELECT elem AS x FROM unnest(v_requested) AS elem
    ) s;

    SELECT COALESCE(array_agg(DISTINCT x), ARRAY[]::TEXT[])
    INTO v_receiver_next
    FROM (
        SELECT elem AS x FROM unnest(v_receiver_unlocked) AS elem WHERE NOT (elem = ANY(v_requested))
        UNION ALL
        SELECT elem AS x FROM unnest(v_offered) AS elem
    ) r;

    UPDATE public.notoplay_wallets
    SET
        play_coins = play_coins - COALESCE(v_trade.offered_coins, 0),
        unlocked_items = to_jsonb(v_sender_next),
        equipped_frame = CASE WHEN equipped_frame = ANY(v_offered) THEN NULL ELSE equipped_frame END,
        equipped_note_theme = CASE WHEN equipped_note_theme = ANY(v_offered) THEN NULL ELSE equipped_note_theme END,
        equipped_mini_badge = CASE WHEN equipped_mini_badge = ANY(v_offered) THEN NULL ELSE equipped_mini_badge END,
        equipped_pet = CASE WHEN equipped_pet = ANY(v_offered) THEN NULL ELSE equipped_pet END,
        updated_at = NOW()
    WHERE user_id = v_trade.sender_id;

    UPDATE public.notoplay_wallets
    SET
        play_coins = play_coins + COALESCE(v_trade.offered_coins, 0),
        unlocked_items = to_jsonb(v_receiver_next),
        equipped_frame = CASE WHEN equipped_frame = ANY(v_requested) THEN NULL ELSE equipped_frame END,
        equipped_note_theme = CASE WHEN equipped_note_theme = ANY(v_requested) THEN NULL ELSE equipped_note_theme END,
        equipped_mini_badge = CASE WHEN equipped_mini_badge = ANY(v_requested) THEN NULL ELSE equipped_mini_badge END,
        equipped_pet = CASE WHEN equipped_pet = ANY(v_requested) THEN NULL ELSE equipped_pet END,
        updated_at = NOW()
    WHERE user_id = v_trade.receiver_id;

    UPDATE public.notoplay_trades
    SET status = 'accepted',
        responded_at = NOW()
    WHERE id = p_trade_id;

    RETURN jsonb_build_object('success', true, 'trade_id', p_trade_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.accept_notoplay_trade(UUID) TO authenticated;
