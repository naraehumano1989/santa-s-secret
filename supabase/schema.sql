-- =====================================================================
-- Niñ@ Bueno Invisible — esquema para Supabase
-- Pegalo entero en Supabase → SQL Editor → Run.
--
-- Seguridad: las tablas tienen RLS activado y SIN políticas, así que la
-- clave pública (anon/publishable) no puede leerlas directo. La web solo
-- usa las funciones de abajo, que validan el token de cada persona.
-- El worker de GitHub Actions se conecta con la cadena de conexión de la
-- base (rol postgres) y no pasa por RLS.
-- =====================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists unaccent with schema extensions;

-- ---------- Tablas ----------
create table if not exists public.groups (
  id                    text primary key default substr(md5(random()::text || clock_timestamp()::text), 1, 8),
  name                  text not null check (length(trim(name)) between 1 and 80),
  admin_token           text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  draw_requested_at     timestamptz,
  drawn_at              timestamptz,
  draw_error            text,
  reminder_requested_at timestamptz,
  created_at            timestamptz not null default now()
);

create table if not exists public.participants (
  id                      uuid primary key default gen_random_uuid(),
  group_id                text not null references public.groups(id) on delete cascade,
  name                    text not null,
  name_key                text not null,
  phone                   text,
  email                   text,
  channel                 text not null check (channel in ('whatsapp', 'sms', 'email')),
  last_year_name          text,
  token                   text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  assigned_to_id          uuid references public.participants(id),
  notified_assignment_at  timestamptz,
  created_at              timestamptz not null default now(),
  unique (group_id, name_key)
);

create table if not exists public.wishes (
  id              uuid primary key default gen_random_uuid(),
  participant_id  uuid not null references public.participants(id) on delete cascade,
  text            text not null check (length(trim(text)) between 1 and 200),
  link            text,
  created_at      timestamptz not null default now()
);

create table if not exists public.notifications (
  id              bigint generated always as identity primary key,
  participant_id  uuid not null references public.participants(id) on delete cascade,
  kind            text not null,
  status          text not null,
  detail          text,
  created_at      timestamptz not null default now()
);

-- Un registro por mes en que ya salieron los recordatorios automáticos (ej: '2027-06')
create table if not exists public.reminder_runs (
  period  text primary key,
  ran_at  timestamptz not null default now()
);

-- Cambios de niñ@ pedidos por el organizador (los procesa el worker)
alter table public.participants add column if not exists reroll_requested_at timestamptz;
alter table public.participants add column if not exists assignment_changed boolean not null default false;

alter table public.groups        enable row level security;
alter table public.participants  enable row level security;
alter table public.wishes        enable row level security;
alter table public.notifications enable row level security;
alter table public.reminder_runs enable row level security;

-- ---------- Helpers ----------
create or replace function public.normalize_name(p text)
returns text language sql immutable
set search_path = public, extensions
as $$
  select lower(regexp_replace(trim(extensions.unaccent(coalesce(p, ''))), '\s+', ' ', 'g'))
$$;

-- ---------- Funciones públicas (las usa la web) ----------

create or replace function public.create_group(p_name text)
returns json language plpgsql security definer
set search_path = public, extensions
as $$
declare g public.groups;
begin
  if coalesce(trim(p_name), '') = '' then
    raise exception 'El grupo necesita un nombre.';
  end if;
  insert into public.groups (name) values (trim(p_name)) returning * into g;
  return json_build_object('id', g.id, 'adminToken', g.admin_token);
end $$;

create or replace function public.get_group(p_id text)
returns json language plpgsql security definer
set search_path = public, extensions
as $$
declare g public.groups;
begin
  select * into g from public.groups where id = p_id;
  if not found then raise exception 'Grupo no encontrado.'; end if;
  return json_build_object(
    'id', g.id, 'name', g.name, 'drawn', g.drawn_at is not null or g.draw_requested_at is not null,
    'count', (select count(*) from public.participants where group_id = g.id)
  );
end $$;

create or replace function public.join_group(
  p_group text, p_name text, p_channel text,
  p_phone text default null, p_email text default null, p_last_year text default null
)
returns json language plpgsql security definer
set search_path = public, extensions
as $$
declare
  g public.groups;
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[\s()-]', '', 'g');
  v_email text := trim(coalesce(p_email, ''));
  v_name  text := trim(coalesce(p_name, ''));
  v_token text;
begin
  select * into g from public.groups where id = p_group;
  if not found then raise exception 'Grupo no encontrado.'; end if;
  if g.drawn_at is not null or g.draw_requested_at is not null then
    raise exception 'El sorteo ya se hizo, no se aceptan más inscripciones.';
  end if;
  if v_name = '' or length(v_name) > 60 then raise exception 'Falta tu nombre.'; end if;
  if p_channel not in ('whatsapp', 'sms', 'email') then
    raise exception 'Elegí cómo querés recibir el aviso.';
  end if;
  if p_channel <> 'email' and v_phone !~ '^\+[0-9]{8,15}$' then
    raise exception 'El teléfono tiene que tener código de país, ej: +5491123456789';
  end if;
  if p_channel = 'email' and v_email !~ '^\S+@\S+\.\S+$' then
    raise exception 'El email no es válido.';
  end if;
  if exists (select 1 from public.participants where group_id = g.id and name_key = normalize_name(v_name)) then
    raise exception 'Ya hay alguien anotado como "%". Agregá tu apellido o inicial.', v_name;
  end if;

  insert into public.participants (group_id, name, name_key, phone, email, channel, last_year_name)
  values (
    g.id, v_name, normalize_name(v_name),
    case when p_channel = 'email' then null else v_phone end,
    case when p_channel = 'email' then v_email else null end,
    p_channel, nullif(trim(coalesce(p_last_year, '')), '')
  )
  returning token into v_token;

  return json_build_object('token', v_token);
end $$;

-- El organizador solo ve nombres y el estado del aviso: ni contactos, ni el niñ@ del año pasado, ni asignaciones.
create or replace function public.admin_get(p_admin text)
returns json language plpgsql security definer
set search_path = public, extensions
as $$
declare g public.groups;
begin
  select * into g from public.groups where admin_token = p_admin;
  if not found then raise exception 'Link de administración inválido.'; end if;
  return json_build_object(
    'id', g.id,
    'name', g.name,
    'drawRequestedAt', g.draw_requested_at,
    'drawnAt', g.drawn_at,
    'drawError', g.draw_error,
    'reminderRequestedAt', g.reminder_requested_at,
    'participants', coalesce((
      select json_agg(json_build_object(
        'id', p.id,
        'name', p.name,
        'channel', p.channel,
        'hasPhone', p.phone is not null,
        'hasEmail', p.email is not null,
        'pending', (p.assigned_to_id is not null and p.notified_assignment_at is null) or p.reroll_requested_at is not null,
        'rerollPending', p.reroll_requested_at is not null,
        'lastNotification', (
          select json_build_object('kind', n.kind, 'status', n.status, 'at', n.created_at)
          from public.notifications n where n.participant_id = p.id
          order by n.created_at desc limit 1
        )
      ) order by p.created_at)
      from public.participants p where p.group_id = g.id
    ), '[]'::json)
  );
end $$;

-- Reenvía a un participante el aviso con su niñ@, por el canal que elija el organizador.
-- Si se pasa un contacto nuevo, lo guarda. El organizador nunca ve el contenido.
create or replace function public.admin_resend(p_admin text, p_pid uuid, p_channel text, p_contact text default null)
returns void language plpgsql security definer
set search_path = public, extensions
as $$
declare
  g public.groups; p public.participants;
  v_phone text; v_email text;
begin
  select * into g from public.groups where admin_token = p_admin;
  if not found then raise exception 'Link de administración inválido.'; end if;
  select * into p from public.participants where id = p_pid and group_id = g.id;
  if not found then raise exception 'Participante no encontrado.'; end if;
  if p.assigned_to_id is null then raise exception 'Primero hay que hacer el sorteo.'; end if;
  if p_channel not in ('whatsapp', 'sms', 'email') then raise exception 'Elegí WhatsApp, SMS o email.'; end if;

  if coalesce(trim(p_contact), '') <> '' then
    if p_channel = 'email' then
      v_email := trim(p_contact);
      if v_email !~ '^\S+@\S+\.\S+$' then raise exception 'El email no es válido.'; end if;
    else
      v_phone := regexp_replace(p_contact, '[\s()-]', '', 'g');
      if v_phone !~ '^\+[0-9]{8,15}$' then
        raise exception 'El teléfono tiene que tener código de país, ej: +5491123456789';
      end if;
    end if;
  end if;

  if p_channel = 'email' and coalesce(v_email, p.email) is null then
    raise exception 'No hay email de %. Escribilo para enviarle.', p.name;
  end if;
  if p_channel <> 'email' and coalesce(v_phone, p.phone) is null then
    raise exception 'No hay teléfono de %. Escribilo para enviarle.', p.name;
  end if;

  update public.participants
     set channel = p_channel,
         phone = coalesce(v_phone, phone),
         email = coalesce(v_email, email),
         notified_assignment_at = null
   where id = p.id;
end $$;

-- Pide cambiarle el niñ@ a un santa. El worker elige el nuevo (y ajusta a otros si hace falta) y avisa a los afectados.
create or replace function public.admin_request_reroll(p_admin text, p_pid uuid)
returns void language plpgsql security definer
set search_path = public, extensions
as $$
declare g public.groups; p public.participants;
begin
  select * into g from public.groups where admin_token = p_admin;
  if not found then raise exception 'Link de administración inválido.'; end if;
  select * into p from public.participants where id = p_pid and group_id = g.id;
  if not found then raise exception 'Participante no encontrado.'; end if;
  if p.assigned_to_id is null then raise exception 'Primero hay que hacer el sorteo.'; end if;
  update public.participants set reroll_requested_at = now() where id = p.id;
end $$;

create or replace function public.admin_remove(p_admin text, p_pid uuid)
returns void language plpgsql security definer
set search_path = public, extensions
as $$
declare g public.groups;
begin
  select * into g from public.groups where admin_token = p_admin;
  if not found then raise exception 'Link de administración inválido.'; end if;
  if g.drawn_at is not null or g.draw_requested_at is not null then
    raise exception 'No se puede quitar gente después del sorteo.';
  end if;
  delete from public.participants where id = p_pid and group_id = g.id;
end $$;

create or replace function public.admin_request_draw(p_admin text)
returns void language plpgsql security definer
set search_path = public, extensions
as $$
declare g public.groups;
begin
  select * into g from public.groups where admin_token = p_admin for update;
  if not found then raise exception 'Link de administración inválido.'; end if;
  if g.drawn_at is not null then raise exception 'El sorteo ya se hizo.'; end if;
  if (select count(*) from public.participants where group_id = g.id) < 3 then
    raise exception 'Se necesitan al menos 3 participantes para sortear.';
  end if;
  update public.groups set draw_requested_at = now(), draw_error = null where id = g.id;
end $$;

create or replace function public.admin_request_reminder(p_admin text)
returns void language plpgsql security definer
set search_path = public, extensions
as $$
declare g public.groups;
begin
  select * into g from public.groups where admin_token = p_admin;
  if not found then raise exception 'Link de administración inválido.'; end if;
  if g.drawn_at is null then raise exception 'Primero hay que hacer el sorteo.'; end if;
  update public.groups set reminder_requested_at = now() where id = g.id;
end $$;

create or replace function public.me_get(p_token text)
returns json language plpgsql security definer
set search_path = public, extensions
as $$
declare p public.participants; g public.groups; k public.participants;
begin
  select * into p from public.participants where token = p_token;
  if not found then raise exception 'Link personal inválido.'; end if;
  select * into g from public.groups where id = p.group_id;
  select * into k from public.participants where id = p.assigned_to_id;
  return json_build_object(
    'group', json_build_object('id', g.id, 'name', g.name,
                               'drawn', g.drawn_at is not null,
                               'drawPending', g.draw_requested_at is not null and g.drawn_at is null),
    'me', json_build_object('name', p.name, 'wishes', coalesce((
      select json_agg(json_build_object('id', w.id, 'text', w.text, 'link', w.link) order by w.created_at)
      from public.wishes w where w.participant_id = p.id), '[]'::json)),
    'kid', case when k.id is null then null else json_build_object('name', k.name, 'wishes', coalesce((
      select json_agg(json_build_object('id', w.id, 'text', w.text, 'link', w.link) order by w.created_at)
      from public.wishes w where w.participant_id = k.id), '[]'::json)) end
  );
end $$;

create or replace function public.add_wish(p_token text, p_text text, p_link text default null)
returns json language plpgsql security definer
set search_path = public, extensions
as $$
declare p public.participants; w public.wishes;
begin
  select * into p from public.participants where token = p_token;
  if not found then raise exception 'Link personal inválido.'; end if;
  if coalesce(trim(p_text), '') = '' then raise exception 'Escribí qué te gustaría recibir.'; end if;
  if coalesce(trim(p_link), '') <> '' and trim(p_link) !~* '^https?://' then
    raise exception 'El link tiene que empezar con http:// o https://';
  end if;
  if (select count(*) from public.wishes where participant_id = p.id) >= 30 then
    raise exception 'Llegaste al máximo de 30 deseos.';
  end if;
  insert into public.wishes (participant_id, text, link)
  values (p.id, trim(p_text), nullif(trim(coalesce(p_link, '')), ''))
  returning * into w;
  return json_build_object('id', w.id, 'text', w.text, 'link', w.link);
end $$;

create or replace function public.remove_wish(p_token text, p_wid uuid)
returns void language plpgsql security definer
set search_path = public, extensions
as $$
begin
  delete from public.wishes w
  using public.participants p
  where w.id = p_wid and w.participant_id = p.id and p.token = p_token;
end $$;

-- ---------- Permisos ----------
revoke all on function public.create_group(text), public.get_group(text),
  public.join_group(text, text, text, text, text, text), public.admin_get(text),
  public.admin_remove(text, uuid), public.admin_resend(text, uuid, text, text), public.admin_request_reroll(text, uuid), public.admin_request_draw(text),
  public.admin_request_reminder(text), public.me_get(text),
  public.add_wish(text, text, text), public.remove_wish(text, uuid) from public;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    grant usage on schema public to anon;
    grant execute on function public.create_group(text), public.get_group(text),
      public.join_group(text, text, text, text, text, text), public.admin_get(text),
      public.admin_remove(text, uuid), public.admin_resend(text, uuid, text, text), public.admin_request_reroll(text, uuid), public.admin_request_draw(text),
      public.admin_request_reminder(text), public.me_get(text),
      public.add_wish(text, text, text), public.remove_wish(text, uuid) to anon;
  end if;
end $$;
