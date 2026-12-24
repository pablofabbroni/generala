-- ============================================================================
-- Generala Club - Esquema PostgreSQL Puro (sin dependencia de Supabase)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Tipos ENUM (idempotentes)
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('user', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE user_status AS ENUM ('active', 'suspended');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE transaction_type AS ENUM (
    'register_bonus',
    'daily_bonus',
    'ad_reward',
    'referral_bonus',
    'game_entry',
    'game_prize',
    'rake',
    'purchase',
    'refund',
    'admin_adjustment'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TYPE transaction_type ADD VALUE IF NOT EXISTS 'referral_bonus';
EXCEPTION WHEN OTHERS THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE feedback_category AS ENUM ('bug', 'idea', 'ux', 'otro');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE feedback_status AS ENUM ('new', 'in_review', 'resolved');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE friendship_status AS ENUM ('pending', 'accepted', 'rejected', 'blocked');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TYPE friendship_status ADD VALUE IF NOT EXISTS 'rejected';
EXCEPTION WHEN OTHERS THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE tournament_status AS ENUM ('scheduled', 'running', 'finished', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE notification_type AS ENUM ('friend_request', 'room_invite', 'system');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Tablas Principales

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT,
  google_id TEXT UNIQUE,
  reset_token_hash TEXT,
  reset_token_expires_at TIMESTAMPTZ,
  name TEXT,
  image TEXT,
  role user_role DEFAULT 'user' NOT NULL,
  credits INT DEFAULT 200 NOT NULL,
  usd_balance NUMERIC(10,2) DEFAULT 0.00 NOT NULL,
  status user_status DEFAULT 'active' NOT NULL,
  alias TEXT UNIQUE,
  invite_code TEXT UNIQUE,
  referred_by_code TEXT,
  is_public BOOLEAN DEFAULT TRUE NOT NULL,
  last_login_at TIMESTAMPTZ,
  last_daily_bonus_at TIMESTAMPTZ,
  last_ad_reward_at TIMESTAMPTZ,
  ad_reward_count_today INT DEFAULT 0 NOT NULL,
  ad_reward_count_date DATE,
  last_seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Asegurar columnas en bases existentes
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS google_id TEXT UNIQUE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS reset_token_hash TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS reset_token_expires_at TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS usd_balance NUMERIC(10,2) DEFAULT 0.00 NOT NULL;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS referred_by_code TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_public BOOLEAN DEFAULT TRUE NOT NULL;

CREATE TABLE IF NOT EXISTS public.player_stats (
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE PRIMARY KEY,
  games_played INT DEFAULT 0 NOT NULL,
  games_won INT DEFAULT 0 NOT NULL,
  games_lost INT DEFAULT 0 NOT NULL,
  win_rate DOUBLE PRECISION DEFAULT 0 NOT NULL,
  last_match_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  type transaction_type NOT NULL,
  amount NUMERIC(10,2) NOT NULL,
  currency TEXT DEFAULT 'CREDITS',
  money_amount INT,
  provider TEXT,
  status TEXT,
  meta JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.rooms (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  creator_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  name TEXT NOT NULL DEFAULT 'Nueva Sala',
  level TEXT NOT NULL DEFAULT 'casual',
  variant TEXT NOT NULL DEFAULT 'standard',
  rules JSONB DEFAULT '{}'::jsonb,
  players_allowed INT NOT NULL DEFAULT 4,
  max_players INT NOT NULL DEFAULT 4,
  min_participants INT NOT NULL DEFAULT 2,
  table_size INT NOT NULL DEFAULT 2,
  entry_fee INT NOT NULL DEFAULT 0,
  rake_pct INT NOT NULL DEFAULT 10,
  status TEXT NOT NULL DEFAULT 'waiting',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_private BOOLEAN NOT NULL DEFAULT FALSE,
  invite_code TEXT,
  password TEXT,
  start_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

ALTER TABLE public.rooms ADD COLUMN IF NOT EXISTS creator_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.rooms ADD COLUMN IF NOT EXISTS rules JSONB DEFAULT '{}'::jsonb;
ALTER TABLE public.rooms ADD COLUMN IF NOT EXISTS min_participants INT NOT NULL DEFAULT 2;
ALTER TABLE public.rooms ADD COLUMN IF NOT EXISTS table_size INT NOT NULL DEFAULT 2;
ALTER TABLE public.rooms ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'waiting';

CREATE TABLE IF NOT EXISTS public.room_participants (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  joined_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  is_ready BOOLEAN DEFAULT FALSE NOT NULL,
  UNIQUE(room_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.tournaments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ,
  status tournament_status DEFAULT 'scheduled' NOT NULL,
  registration_open BOOLEAN DEFAULT TRUE NOT NULL,
  entry_fee INT NOT NULL DEFAULT 0,
  max_players INT,
  min_participants INT DEFAULT 2 NOT NULL,
  table_size INT DEFAULT 2 NOT NULL,
  prize_pool_type TEXT NOT NULL DEFAULT 'fixed',
  prize_pool_amount INT DEFAULT 0,
  rake_pct INT DEFAULT 10 NOT NULL,
  rules JSONB DEFAULT '{}'::jsonb,
  variants JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

ALTER TABLE public.tournaments ALTER COLUMN end_at DROP NOT NULL;
ALTER TABLE public.tournaments ADD COLUMN IF NOT EXISTS registration_open BOOLEAN DEFAULT TRUE NOT NULL;
ALTER TABLE public.tournaments ADD COLUMN IF NOT EXISTS min_participants INT DEFAULT 2 NOT NULL;
ALTER TABLE public.tournaments ADD COLUMN IF NOT EXISTS table_size INT DEFAULT 2 NOT NULL;
ALTER TABLE public.tournaments ADD COLUMN IF NOT EXISTS variants JSONB DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS public.tournament_entries (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  tournament_id UUID REFERENCES public.tournaments(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  paid_entry BOOLEAN DEFAULT FALSE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  UNIQUE(tournament_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.feedback (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  category feedback_category NOT NULL,
  message TEXT NOT NULL,
  page TEXT,
  rating INT CHECK (rating >= 1 AND rating <= 5),
  status feedback_status DEFAULT 'new' NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.friends (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  requester_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  addressee_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  status friendship_status DEFAULT 'pending' NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  UNIQUE(requester_id, addressee_id),
  CHECK (requester_id != addressee_id)
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  receiver_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  sender_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  type notification_type NOT NULL,
  title TEXT NOT NULL,
  message TEXT,
  payload JSONB,
  is_read BOOLEAN DEFAULT FALSE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.messages (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  type TEXT DEFAULT 'global' NOT NULL,
  receiver_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- 3. Índices (Foreign Keys y columnas de filtrado frecuentes)
CREATE INDEX IF NOT EXISTS profiles_last_seen_at_idx ON public.profiles(last_seen_at DESC);
CREATE INDEX IF NOT EXISTS transactions_user_id_created_at_idx ON public.transactions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS rooms_active_created_at_idx ON public.rooms(is_active, created_at DESC);
CREATE INDEX IF NOT EXISTS rooms_invite_code_idx ON public.rooms(invite_code);
CREATE INDEX IF NOT EXISTS room_participants_room_id_idx ON public.room_participants(room_id);
CREATE INDEX IF NOT EXISTS room_participants_user_id_idx ON public.room_participants(user_id);
CREATE INDEX IF NOT EXISTS tournaments_status_start_at_idx ON public.tournaments(status, start_at);
CREATE INDEX IF NOT EXISTS tournament_entries_user_id_idx ON public.tournament_entries(user_id);
CREATE INDEX IF NOT EXISTS friends_requester_id_idx ON public.friends(requester_id);
CREATE INDEX IF NOT EXISTS friends_addressee_id_idx ON public.friends(addressee_id);
CREATE INDEX IF NOT EXISTS notifications_receiver_unread_idx ON public.notifications(receiver_id, created_at DESC) WHERE is_read = false;
CREATE INDEX IF NOT EXISTS messages_type_created_at_idx ON public.messages(type, created_at DESC);
CREATE INDEX IF NOT EXISTS feedback_created_at_idx ON public.feedback(created_at DESC);

-- 4. Funciones y Triggers

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_profiles_updated_at ON public.profiles;
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_rooms_updated_at ON public.rooms;
CREATE TRIGGER update_rooms_updated_at BEFORE UPDATE ON public.rooms FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_tournaments_updated_at ON public.tournaments;
CREATE TRIGGER update_tournaments_updated_at BEFORE UPDATE ON public.tournaments FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_friends_updated_at ON public.friends;
CREATE TRIGGER update_friends_updated_at BEFORE UPDATE ON public.friends FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Limpieza de salas inactivas
CREATE OR REPLACE FUNCTION public.cleanup_stale_rooms()
RETURNS void AS $$
BEGIN
  DELETE FROM public.rooms
  WHERE is_active = true
    AND created_at < NOW() - INTERVAL '10 minutes'
    AND NOT EXISTS (
      SELECT 1 FROM public.room_participants rp WHERE rp.room_id = public.rooms.id
    );
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.cleanup_inactive_rooms()
RETURNS void AS $$
BEGIN
  PERFORM public.cleanup_stale_rooms();
END;
$$ LANGUAGE plpgsql;

-- Trigger LISTEN/NOTIFY nativo de Postgres para eventos en tiempo real (sin Redis)
CREATE OR REPLACE FUNCTION public.notify_realtime_event()
RETURNS TRIGGER AS $$
DECLARE
  rec RECORD;
BEGIN
  IF TG_OP = 'DELETE' THEN
    rec := OLD;
  ELSE
    rec := NEW;
  END IF;

  PERFORM pg_notify(
    'generala_events',
    json_build_object(
      'table', TG_TABLE_NAME,
      'event', TG_OP,
      'record', row_to_json(rec)
    )::text
  );
  RETURN rec;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_notify_messages ON public.messages;
CREATE TRIGGER trg_notify_messages AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.notify_realtime_event();

DROP TRIGGER IF EXISTS trg_notify_notifications ON public.notifications;
CREATE TRIGGER trg_notify_notifications AFTER INSERT ON public.notifications FOR EACH ROW EXECUTE FUNCTION public.notify_realtime_event();

DROP TRIGGER IF EXISTS trg_notify_rooms ON public.rooms;
CREATE TRIGGER trg_notify_rooms AFTER INSERT OR UPDATE OR DELETE ON public.rooms FOR EACH ROW EXECUTE FUNCTION public.notify_realtime_event();

DROP TRIGGER IF EXISTS trg_notify_room_participants ON public.room_participants;
CREATE TRIGGER trg_notify_room_participants AFTER INSERT OR UPDATE OR DELETE ON public.room_participants FOR EACH ROW EXECUTE FUNCTION public.notify_realtime_event();

