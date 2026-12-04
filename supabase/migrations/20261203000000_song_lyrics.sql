-- Reusable song lyrics organized by ministry folders -> service dates -> songs.
-- Each folder has a permanent unique slug used for its single shareable QR code
-- (/songlyrics/<slug>), which always opens the most recent date in that folder.

create table if not exists public.song_lyrics_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.song_lyrics_folders (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint song_lyrics_folders_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')
);

create table if not exists public.song_lyrics_dates (
  id uuid primary key default gen_random_uuid(),
  folder_id uuid not null references public.song_lyrics_folders (id) on delete cascade,
  service_date date not null,
  label text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists song_lyrics_dates_folder_date_idx
  on public.song_lyrics_dates (folder_id, service_date desc, created_at desc);

create table if not exists public.song_lyrics_songs (
  id uuid primary key default gen_random_uuid(),
  date_id uuid not null references public.song_lyrics_dates (id) on delete cascade,
  title text not null,
  lyrics text not null default '',
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists song_lyrics_songs_date_pos_idx
  on public.song_lyrics_songs (date_id, position asc, created_at asc);

alter table public.song_lyrics_admins enable row level security;
alter table public.song_lyrics_folders enable row level security;
alter table public.song_lyrics_dates enable row level security;
alter table public.song_lyrics_songs enable row level security;

grant select on public.song_lyrics_folders to anon, authenticated;
grant insert, update, delete on public.song_lyrics_folders to authenticated;

grant select on public.song_lyrics_dates to anon, authenticated;
grant insert, update, delete on public.song_lyrics_dates to authenticated;

grant select on public.song_lyrics_songs to anon, authenticated;
grant insert, update, delete on public.song_lyrics_songs to authenticated;

create or replace function public.is_song_lyrics_admin(user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() = $1 and exists (
    select 1 from public.song_lyrics_admins
    where song_lyrics_admins.user_id = $1
  );
$$;

revoke all on function public.is_song_lyrics_admin(uuid) from public;
grant execute on function public.is_song_lyrics_admin(uuid) to authenticated;

drop policy if exists "Anyone can read song lyrics folders" on public.song_lyrics_folders;
create policy "Anyone can read song lyrics folders"
on public.song_lyrics_folders for select to anon, authenticated using (true);

drop policy if exists "Song lyrics admins can manage folders" on public.song_lyrics_folders;
create policy "Song lyrics admins can manage folders"
on public.song_lyrics_folders for all to authenticated
using (public.is_song_lyrics_admin(auth.uid()))
with check (public.is_song_lyrics_admin(auth.uid()));

drop policy if exists "Anyone can read song lyrics dates" on public.song_lyrics_dates;
create policy "Anyone can read song lyrics dates"
on public.song_lyrics_dates for select to anon, authenticated using (true);

drop policy if exists "Song lyrics admins can manage dates" on public.song_lyrics_dates;
create policy "Song lyrics admins can manage dates"
on public.song_lyrics_dates for all to authenticated
using (public.is_song_lyrics_admin(auth.uid()))
with check (public.is_song_lyrics_admin(auth.uid()));

drop policy if exists "Anyone can read song lyrics songs" on public.song_lyrics_songs;
create policy "Anyone can read song lyrics songs"
on public.song_lyrics_songs for select to anon, authenticated using (true);

drop policy if exists "Song lyrics admins can manage songs" on public.song_lyrics_songs;
create policy "Song lyrics admins can manage songs"
on public.song_lyrics_songs for all to authenticated
using (public.is_song_lyrics_admin(auth.uid()))
with check (public.is_song_lyrics_admin(auth.uid()));

-- Add admin account UUID(s) in Supabase to grant access to /songlyrics admin mode:
-- insert into public.song_lyrics_admins (user_id)
-- values ('YOUR-ADMIN-USER-UUID');

notify pgrst, 'reload schema';
