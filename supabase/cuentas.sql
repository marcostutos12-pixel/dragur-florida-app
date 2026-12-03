-- =============================================================
--  Paso 2 — Cuentas con email y contraseña
--  Pegar TODO en Supabase → SQL Editor → Run (una sola vez).
--  No borra nada: los usuarios viejos (solo nombre) quedan en el panel
--  marcados como "sin cuenta".
-- =============================================================

-- 1) Guardar el email de cada usuario.
alter table public.usuarios add column if not exists email text;

-- 2) Registro de uso: ahora solo para cuentas con email (no anónimas).
--    El email lo toma de la sesión (no lo puede inventar el celular).
--    El nombre: el que manda la app o el que puso al crear la cuenta.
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
