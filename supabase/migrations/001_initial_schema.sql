-- LaurioV4 Initial Schema
-- Migration: 001_initial_schema

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- Profiles table
create table profiles (
  id uuid references auth.users on delete cascade primary key,
  username text unique not null,
  email text unique not null,
  full_name text,
  avatar_url text,
  
  -- Game Stats
  level text not null default 'intern' check (level in ('intern', 'junior', 'mid')),
  xp int not null default 0,
  energy int not null default 100,
  current_streak int not null default 0,
  
  -- Player Personality
  communication_style text check (communication_style in ('informal', 'formal', 'mixed')),
  strengths text[] default '{}',
  weaknesses text[] default '{}',
  behavior_pattern text,
  
  -- Preferences
  preferred_npc_tone text default 'encouraging' check (preferred_npc_tone in ('encouraging', 'strict', 'neutral')),
  difficulty_level text default 'easy' check (difficulty_level in ('easy', 'medium', 'hard')),
  
  -- Metadata
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  last_login_at timestamptz,
  
  constraint valid_xp check (xp >= 0),
  constraint valid_energy check (energy >= 0 and energy <= 100)
);

-- Missions table
create table missions (
  id text primary key,
  title text not null,
  description text not null,
  role_level text not null check (role_level in ('intern', 'junior', 'mid')),
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  
  config jsonb not null,
  
  xp_reward int not null default 100,
  energy_cost int not null default 10,
  
  order_index int not null,
  is_active boolean default true,
  created_at timestamptz default now(),
  
  constraint valid_xp_reward check (xp_reward > 0),
  constraint valid_energy_cost check (energy_cost >= 0)
);

-- User Missions table
create table user_missions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade not null,
  mission_id text references missions(id) on delete cascade not null,
  
  status text not null default 'active' check (status in ('active', 'completed', 'failed', 'abandoned')),
  current_step_index int not null default 0,
  
  step_scores jsonb default '[]',
  score_average float,
  
  started_at timestamptz default now(),
  completed_at timestamptz,
  last_activity_at timestamptz default now(),
  
  constraint unique_user_mission unique(user_id, mission_id),
  constraint valid_step_index check (current_step_index >= 0)
);

-- AI Evaluations table
create table ai_evaluations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade not null,
  mission_id text references missions(id) on delete set null,
  
  action_type text not null,
  user_input text not null,
  context jsonb,
  
  score int check (score >= 0 and score <= 100),
  feedback text,
  detected_skill text,
  detected_issue text,
  suggested_improvement text,
  
  profile_updates_applied jsonb,
  
  model_used text not null,
  temperature float not null,
  tokens_used int,
  duration_ms int,
  
  created_at timestamptz default now()
);

-- Indexes
create index idx_profiles_level on profiles(level);
create index idx_profiles_email on profiles(email);
create index idx_missions_role_level on missions(role_level);
create index idx_missions_order on missions(order_index);
create index idx_user_missions_user_id on user_missions(user_id);
create index idx_user_missions_status on user_missions(status);
create index idx_ai_evaluations_user_id on ai_evaluations(user_id);
create index idx_ai_evaluations_mission_id on ai_evaluations(mission_id);

-- RLS Policies
alter table profiles enable row level security;
alter table missions enable row level security;
alter table user_missions enable row level security;
alter table ai_evaluations enable row level security;

-- Profiles policies
create policy "Users can view own profile"
  on profiles for select
  using (auth.uid() = id);

create policy "Users can update own profile"
  on profiles for update
  using (auth.uid() = id);

-- Missions policies (public read)
create policy "Missions are publicly readable"
  on missions for select
  to authenticated
  using (is_active = true);

-- User missions policies
create policy "Users can view own missions"
  on user_missions for select
  using (auth.uid() = user_id);

create policy "Users can insert own missions"
  on user_missions for insert
  with check (auth.uid() = user_id);

create policy "Users can update own missions"
  on user_missions for update
  using (auth.uid() = user_id);

-- AI evaluations policies
create policy "Users can view own evaluations"
  on ai_evaluations for select
  using (auth.uid() = user_id);

-- Trigger function for updated_at
create or replace function update_updated_at_column()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger update_profiles_updated_at
  before update on profiles
  for each row
  execute function update_updated_at_column();
