-- =============================================================
--  Registro de uso — Parámetros Dragur Florida (instalación desde cero)
--  Si ya lo tenías instalado, ejecutá solo supabase/cuentas.sql
--  Pegar TODO en Supabase → SQL Editor → Run (una sola vez).
-- =============================================================

-- 1) Tabla de usuarios (un registro por cuenta)
create table if not exists public.usuarios (
  id             uuid primary key references auth.users(id) on delete cascade,
  nombre         text not null check (char_length(nombre) between 1 and 60),
  primer_ingreso timestamptz not null default now(),
  ultimo_uso     timestamptz not null default now(),
  usos           integer not null default 1,
  email          text
);
create index if not exists usuarios_ultimo_uso_idx on public.usuarios (ultimo_uso desc);

-- 2) Lista de administradores (solo vos). Nadie la puede leer desde la web.
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

alter table public.usuarios enable row level security;
alter table public.admins   enable row level security;

-- 3) ¿El que consulta es admin? (cuenta con email, nunca anónima)
create or replace function public.es_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
     and exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;

-- 4) Permisos: los visitantes NO pueden escribir directo en la tabla.
--    Solo pueden leer su propio registro; el admin lee todos.
revoke all on public.usuarios from anon, authenticated;
revoke all on public.admins   from anon, authenticated;
grant select on public.usuarios to authenticated;

drop policy if exists "cada uno ve solo su registro" on public.usuarios;
create policy "cada uno ve solo su registro" on public.usuarios
  for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists "el admin ve todos" on public.usuarios;
create policy "el admin ve todos" on public.usuarios
  for select to authenticated
  using ((select public.es_admin()));

-- 5) Única forma de escribir: esta función (solo cuentas con email).
--    Primer ingreso → crea el registro con nombre y email.
--    Siguientes     → actualiza último uso (la fecha la pone el servidor).
create or replace function public.registrar_uso(p_nombre text default null)
returns public.usuarios
language plpgsql security definer set search_path = ''
as $$
declare
  r public.usuarios;
  j jsonb := auth.jwt();
  e text := nullif(btrim(coalesce(j ->> 'email', '')), '');
  n text := left(coalesce(nullif(btrim(p_nombre), ''),
                          nullif(btrim(j -> 'user_metadata' ->> 'nombre'), '')), 60);
begin
  if auth.uid() is null then
    raise exception 'Sin sesión';
  end if;
  if coalesce((j ->> 'is_anonymous')::boolean, false) or e is null then
    raise exception 'Necesitás una cuenta con email';
  end if;

  insert into public.usuarios (id, nombre, email)
  values (auth.uid(), coalesce(n, 'Sin nombre'), lower(e))
  on conflict (id) do update
    set ultimo_uso = now(),
        usos       = public.usuarios.usos + 1,
        email      = excluded.email,
        nombre     = case when public.usuarios.nombre = 'Sin nombre' and n is not null
                          then n else public.usuarios.nombre end
  returning * into r;

  return r;
end;
$$;

revoke execute on function public.registrar_uso(text) from public, anon;
grant  execute on function public.registrar_uso(text) to authenticated;
revoke execute on function public.es_admin() from public, anon;
grant  execute on function public.es_admin() to authenticated;

-- =============================================================
-- 6) DESPUÉS de crear tu usuario admin en Authentication → Users,
--    cambiá el email y ejecutá esta línea:
--
-- insert into public.admins (user_id)
--   select id from auth.users where email = 'TU_EMAIL@ejemplo.com';
-- =============================================================
