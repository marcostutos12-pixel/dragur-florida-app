-- =============================================================
--  Paso 3 — Consejos de pilotos (comunidad)
--  Pegar TODO en Supabase → SQL Editor → Run (una sola vez),
--  DESPUÉS de cuentas.sql.
-- =============================================================

create table if not exists public.consejos (
  id       bigint generated always as identity primary key,
  user_id  uuid not null references auth.users(id) on delete cascade,
  autor    text not null check (char_length(autor) between 1 and 60),
  tema     text not null default 'General'
           check (tema in ('General','Líquidos','Sólidos','Mantenimiento','Clima','Otro')),
  texto    text not null check (char_length(texto) between 3 and 1000),
  oficial  boolean not null default false,   -- publicado por el administrador (Dragur Florida)
  creado   timestamptz not null default now()
);
create index if not exists consejos_creado_idx on public.consejos (creado desc);
create index if not exists consejos_user_idx   on public.consejos (user_id, creado desc);

alter table public.consejos enable row level security;
revoke all on public.consejos from anon, authenticated;
grant select, delete on public.consejos to authenticated;

-- ¿Es una cuenta con email (no anónima)?
create or replace function public.con_cuenta()
returns boolean
language sql stable set search_path = ''
as $$
  select auth.uid() is not null
     and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false;
$$;

-- Leer: cualquier usuario con cuenta.
drop policy if exists "con cuenta lee consejos" on public.consejos;
create policy "con cuenta lee consejos" on public.consejos
  for select to authenticated
  using ((select public.con_cuenta()));

-- Borrar: el autor borra los suyos; el administrador borra cualquiera.
drop policy if exists "borra el autor o el admin" on public.consejos;
create policy "borra el autor o el admin" on public.consejos
  for delete to authenticated
  using ((select public.con_cuenta()) and (user_id = (select auth.uid()) or (select public.es_admin())));

-- Publicar: solo por esta función. El nombre lo pone el servidor (nadie puede
-- publicar con el nombre de otro). Límite: 10 consejos por día por usuario.
create or replace function public.publicar_consejo(p_tema text, p_texto text)
returns public.consejos
language plpgsql security definer set search_path = ''
as $$
declare
  r public.consejos;
  t text := btrim(coalesce(p_texto, ''));
  a text;
begin
  if not public.con_cuenta() then
    raise exception 'Necesitás una cuenta con email';
  end if;
  if char_length(t) < 3 then raise exception 'El consejo es muy corto'; end if;
  if char_length(t) > 1000 then raise exception 'El consejo es muy largo'; end if;
  if (select count(*) from public.consejos
       where user_id = auth.uid() and creado > now() - interval '1 day') >= 10 then
    raise exception 'Llegaste al máximo de 10 consejos por día';
  end if;

  select u.nombre into a from public.usuarios u where u.id = auth.uid();
  a := left(coalesce(nullif(btrim(a), ''), nullif(btrim(auth.jwt() -> 'user_metadata' ->> 'nombre'), ''), 'Usuario'), 60);

  insert into public.consejos (user_id, autor, tema, texto, oficial)
  values (auth.uid(), a,
          case when p_tema in ('General','Líquidos','Sólidos','Mantenimiento','Clima','Otro') then p_tema else 'General' end,
          t, public.es_admin())
  returning * into r;
  return r;
end;
$$;

revoke execute on function public.publicar_consejo(text, text) from public, anon;
grant  execute on function public.publicar_consejo(text, text) to authenticated;
revoke execute on function public.con_cuenta() from public, anon;
grant  execute on function public.con_cuenta() to authenticated;
