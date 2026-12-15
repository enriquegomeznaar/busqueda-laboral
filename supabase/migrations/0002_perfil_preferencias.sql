-- Agrega a la tabla de perfil los campos de preferencias separados
-- (rol, sueldo, modalidad, ubicación). No borra nada de lo que ya existe.
alter table public.profiles
  add column if not exists desired_role text not null default '',
  add column if not exists salary_expectation text not null default '',
  add column if not exists work_mode text not null default ''
    check (work_mode in ('', 'remoto', 'hibrido', 'presencial', 'indistinto')),
  add column if not exists location text not null default '';
