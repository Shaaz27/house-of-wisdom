-- House of Wisdom: initial schema.
-- Catalog (public read), per-user library state (owner only), and the private "books" storage bucket.

-- ---------- catalog ----------
create table public.wings (
  id          text primary key,
  name        text not null,
  note        text not null default '',
  shelf_style text not null default 'ledge' check (shelf_style in ('curve','stagger','ledge','cubby')),
  sort_order  int  not null default 0
);

create table public.books (
  id            text primary key,              -- also the storage object name: <id>.txt
  gutenberg_id  int,
  title         text not null,
  author        text not null,
  year          int,
  wing_id       text not null references public.wings(id),
  blurb         text not null default '',
  words         int  not null default 0,
  bytes         int  not null default 0,
  language      text not null default 'en',
  added_at      timestamptz not null default now(),
  search        tsvector generated always as (
                  setweight(to_tsvector('simple', coalesce(title,'')), 'A') ||
                  setweight(to_tsvector('simple', coalesce(author,'')), 'B') ||
                  setweight(to_tsvector('english', coalesce(blurb,'')), 'C')) stored
);
create index books_wing_idx on public.books (wing_id);
create index books_search_idx on public.books using gin (search);
create extension if not exists pg_trgm;
create index books_title_trgm_idx on public.books using gin (title gin_trgm_ops);

alter table public.wings enable row level security;
alter table public.books enable row level security;
create policy "catalog is public" on public.wings for select using (true);
create policy "catalog is public" on public.books for select using (true);

-- ---------- readers ----------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  reader_name text not null default '',
  created_at  timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "read own profile"   on public.profiles for select using (auth.uid() = id);
create policy "update own profile" on public.profiles for update using (auth.uid() = id);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, reader_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'reader_name', new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Shelves, progress, bookmarks and reading preferences, as one JSON document per reader
-- (src/lib/store.ts). Last write wins across devices.
create table public.library_state (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  state      jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.library_state enable row level security;
create policy "own library: read"   on public.library_state for select using (auth.uid() = user_id);
create policy "own library: insert" on public.library_state for insert with check (auth.uid() = user_id);
create policy "own library: update" on public.library_state for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own library: delete" on public.library_state for delete using (auth.uid() = user_id);

-- ---------- book files ----------
-- Private bucket: the app asks for a short-lived signed URL, so anyone may read
-- (public-domain texts) but nobody can list or write without the service role.
insert into storage.buckets (id, name, public) values ('books', 'books', false)
  on conflict (id) do nothing;
create policy "anyone can read book files" on storage.objects for select
  using (bucket_id = 'books');
