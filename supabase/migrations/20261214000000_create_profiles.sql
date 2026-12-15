-- Perfil de cada usuario: el texto del CV y sus preferencias de búsqueda.
-- El agente lo va a usar para puntuar avisos.
-- Hay una sola fila por usuario (la clave es el id del usuario).

create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  cv_text text not null default '',
  desired_role text not null default '',
  salary_expectation text not null default '',
  work_mode text not null default ''
    check (work_mode in ('', 'remoto', 'hibrido', 'presencial', 'indistinto')),
  location text not null default '',
  updated_at timestamptz not null default now()
);

-- Cada usuario solo puede ver y cambiar su propio perfil.
alter table public.profiles enable row level security;

create policy "Ver mi perfil"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Crear mi perfil"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Editar mi perfil"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
