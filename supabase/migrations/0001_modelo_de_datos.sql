-- Modelo de datos inicial: perfil y avisos.
-- Cada fila pertenece a un usuario y la seguridad a nivel de fila (RLS)
-- garantiza que cada uno vea y toque solo lo suyo.

-- Perfil: uno por usuario.
create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  cv_text text not null default '',
  preferences text not null default '',
  updated_at timestamptz not null default now()
);

-- Estados posibles de un aviso.
do $$
begin
  if not exists (select 1 from pg_type where typname = 'job_status') then
    create type public.job_status as enum (
      'guardado', 'postulado', 'entrevista', 'oferta', 'rechazado', 'descartado'
    );
  end if;
end $$;

-- Avisos de trabajo.
create table if not exists public.job_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  company text not null check (length(trim(company)) > 0),
  title text not null default '',
  url text not null default '',
  description text not null check (length(trim(description)) > 0),
  status public.job_status not null default 'guardado',
  score int check (score between 0 and 100),
  score_reason text,
  application_draft text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists job_posts_user_score_idx
  on public.job_posts (user_id, score desc nulls last);

-- Mantener updated_at al día.
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists job_posts_updated_at on public.job_posts;
create trigger job_posts_updated_at before update on public.job_posts
  for each row execute function public.set_updated_at();

-- Seguridad: cada usuario solo ve y modifica sus propias filas.
alter table public.profiles enable row level security;
alter table public.job_posts enable row level security;

drop policy if exists "perfil propio" on public.profiles;
create policy "perfil propio" on public.profiles
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "avisos propios" on public.job_posts;
create policy "avisos propios" on public.job_posts
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
