-- Límite diario de preguntas al agente por usuario (40 por día).
-- Cada pregunta gasta saldo de la API de Claude y cualquiera puede crear una
-- cuenta: sin esto, una sola persona podría gastarlo todo.

create table if not exists public.agent_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  questions int not null default 0,
  primary key (user_id, day)
);

-- Nadie lee ni escribe esta tabla directamente, ni siquiera lo propio: así
-- no se puede volver el contador a cero.
alter table public.agent_usage enable row level security;
revoke all on public.agent_usage from public, anon, authenticated;

-- Suma una pregunta a quien está usando la app y dice si todavía puede
-- preguntar. Cuenta y controla en un solo paso, así no se puede esquivar
-- mandando muchas preguntas a la vez. El límite está fijo acá adentro.
create or replace function public.registrar_pregunta_agente()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  usuario uuid := auth.uid();
begin
  if usuario is null then
    return false;
  end if;

  insert into public.agent_usage as u (user_id, day, questions)
  values (usuario, (now() at time zone 'America/Argentina/Buenos_Aires')::date, 1)
  on conflict (user_id, day)
    do update set questions = u.questions + 1
    where u.questions < 40;

  -- Si ya llegó al límite no se actualiza ninguna fila.
  return found;
end $$;

revoke all on function public.registrar_pregunta_agente() from public, anon;
grant execute on function public.registrar_pregunta_agente() to authenticated;
