-- ==========================================================
-- FLAMENGO TPS - ESQUEMA DO BANCO DE DADOS (SUPABASE / POSTGRESQL)
-- ==========================================================

create extension if not exists "pgcrypto";

-- 1. IDENTIDADE DO CLUBE E TEMPORADA ATUAL
create table if not exists public.club_settings (
    id uuid primary key default gen_random_uuid(),
    club_name text not null default 'Clube de Regatas do Flamengo',
    president_nick text not null default 'Koee_annaa',
    modality text not null default 'TPS Futebol de Rua',
    country text not null default 'Brasil',
    founder text not null default 'Dark',
    current_season text not null default 'S1',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 2. ELENCO (PROFISSIONAL E BASE)
create table if not exists public.players (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    shirt_number integer not null default 0 check (shirt_number >= 0),
    position text not null check (position in ('goleiro', 'zagueiro', 'ala', 'meio', 'centroavante')),
    category text not null default 'professional' check (category in ('professional', 'youth')),
    games integer not null default 0 check (games >= 0),
    goals integer not null default 0 check (goals >= 0),
    assists integer not null default 0 check (assists >= 0),
    status text not null default 'active' check (status in ('active', 'inactive', 'absent')),
    season_code text not null default 'S1',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 3. ESTATÍSTICAS COLETIVAS POR TEMPORADA
create table if not exists public.team_statistics (
    id uuid primary key default gen_random_uuid(),
    season_code text not null unique,
    games_played integer not null default 0 check (games_played >= 0),
    goals_scored integer not null default 0 check (goals_scored >= 0),
    goals_conceded integer not null default 0 check (goals_conceded >= 0),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 4. FINANCEIRO (MOVIMENTAÇÕES EM EUROS)
create table if not exists public.transactions (
    id uuid primary key default gen_random_uuid(),
    type text not null check (type in ('income', 'expense')),
    description text not null,
    amount numeric(14, 2) not null default 0 check (amount >= 0),
    currency text not null default 'EUR',
    transaction_date date not null default current_date,
    season_code text not null default 'S1',
    created_at timestamptz not null default now()
);

-- 5. TEMPORADAS E HISTÓRICO
create table if not exists public.seasons (
    id uuid primary key default gen_random_uuid(),
    code text not null unique,
    name text not null,
    status text not null default 'active' check (status in ('active', 'finished')),
    result_type text not null default 'other',
    summary text not null default '',
    top_scorer text,
    top_assister text,
    best_goalkeeper text,
    snapshot jsonb,
    finished_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 6. COMPETIÇÕES DA TEMPORADA E RESUMOS
create table if not exists public.competitions (
    id uuid primary key default gen_random_uuid(),
    season_code text not null default 'S1',
    name text not null,
    result text not null default 'other',
    summary text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 7. SALA DE TROFÉUS
create table if not exists public.trophies (
    id uuid primary key default gen_random_uuid(),
    competition_name text not null,
    image_url text,
    titles_count integer not null default 1 check (titles_count >= 0),
    seasons_won text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- DADOS INICIAIS (PRIMEIRA TEMPORADA = 'other')
insert into public.club_settings (
    club_name, president_nick, modality, country, founder, current_season
)
select
    'Clube de Regatas do Flamengo', 'Koee_annaa', 'TPS Futebol de Rua', 'Brasil', 'Dark', 'S1'
where not exists (select 1 from public.club_settings);

insert into public.seasons (code, name, status, result_type)
values ('S1', 'Temporada S1', 'active', 'other')
on conflict (code) do nothing;

insert into public.team_statistics (season_code, games_played, goals_scored, goals_conceded)
values ('S1', 0, 0, 0)
on conflict (season_code) do nothing;

-- PRIVILÉGIOS DE SCHEMA E TABELAS PARA ACESSO DA APLICAÇÃO
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated;
alter default privileges in schema public grant usage, select on sequences to anon, authenticated;

-- REALTIME NAS TABELAS DO CLUBE
alter publication supabase_realtime add table public.club_settings;
alter publication supabase_realtime add table public.players;
alter publication supabase_realtime add table public.team_statistics;
alter publication supabase_realtime add table public.transactions;
alter publication supabase_realtime add table public.seasons;
alter publication supabase_realtime add table public.competitions;
alter publication supabase_realtime add table public.trophies;

-- RLS E POLÍTICAS DE ACESSO
alter table public.club_settings enable row level security;
alter table public.players enable row level security;
alter table public.team_statistics enable row level security;
alter table public.transactions enable row level security;
alter table public.seasons enable row level security;
alter table public.competitions enable row level security;
alter table public.trophies enable row level security;

drop policy if exists "allow_all_club_settings" on public.club_settings;
create policy "allow_all_club_settings" on public.club_settings for all using (true) with check (true);

drop policy if exists "allow_all_players" on public.players;
create policy "allow_all_players" on public.players for all using (true) with check (true);

drop policy if exists "allow_all_team_statistics" on public.team_statistics;
create policy "allow_all_team_statistics" on public.team_statistics for all using (true) with check (true);

drop policy if exists "allow_all_transactions" on public.transactions;
create policy "allow_all_transactions" on public.transactions for all using (true) with check (true);

drop policy if exists "allow_all_seasons" on public.seasons;
create policy "allow_all_seasons" on public.seasons for all using (true) with check (true);

drop policy if exists "allow_all_competitions" on public.competitions;
create policy "allow_all_competitions" on public.competitions for all using (true) with check (true);

drop policy if exists "allow_all_trophies" on public.trophies;
create policy "allow_all_trophies" on public.trophies for all using (true) with check (true);

-- BUCKET PÚBLICO PARA IMAGENS DE TROFÉUS
insert into storage.buckets (id, name, public)
values ('trophies', 'trophies', true)
on conflict (id) do nothing;

drop policy if exists "public_read_trophies_bucket" on storage.objects;
create policy "public_read_trophies_bucket"
on storage.objects for select
using (bucket_id = 'trophies');

drop policy if exists "public_insert_trophies_bucket" on storage.objects;
create policy "public_insert_trophies_bucket"
on storage.objects for insert
with check (bucket_id = 'trophies');

drop policy if exists "public_update_trophies_bucket" on storage.objects;
create policy "public_update_trophies_bucket"
on storage.objects for update
using (bucket_id = 'trophies')
with check (bucket_id = 'trophies');

drop policy if exists "public_delete_trophies_bucket" on storage.objects;
create policy "public_delete_trophies_bucket"
on storage.objects for delete
using (bucket_id = 'trophies');