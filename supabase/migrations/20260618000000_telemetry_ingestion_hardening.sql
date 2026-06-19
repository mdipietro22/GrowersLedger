create extension if not exists pgcrypto;

create table if not exists public.user_hardware_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider_brand varchar not null,
  hardware_api_token text not null,
  current_device_id varchar,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now()),
  profile_id uuid references public.profiles(id) on delete cascade,
  revoked_at timestamptz
);

create unique index if not exists idx_user_hardware_tokens_profile_id
  on public.user_hardware_tokens(profile_id);

create index if not exists idx_user_hardware_tokens_token_active
  on public.user_hardware_tokens(hardware_api_token)
  where revoked_at is null and is_active = true;

create unique index if not exists unique_user_provider
  on public.user_hardware_tokens(user_id, provider_brand);

create table if not exists public.telemetry_packets (
  id uuid not null default gen_random_uuid(),
  facility_id text not null,
  room_id text not null,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  recorded_at timestamptz not null default timezone('utc'::text, now()),
  temperature_celsius numeric(4, 2) not null,
  relative_humidity numeric(5, 2) not null,
  calculated_vpd numeric(4, 3) not null,
  runoff_ec numeric(4, 2) default 0.0,
  media_weight_lbs numeric(5, 2),
  source text not null,
  primary key (id, recorded_at)
);

create index if not exists idx_telemetry_recorded_at
  on public.telemetry_packets(recorded_at desc);

create index if not exists idx_telemetry_profile_room_recorded_at
  on public.telemetry_packets(profile_id, room_id, recorded_at desc);

create index if not exists idx_telemetry_facility_room_recorded_at
  on public.telemetry_packets(facility_id, room_id, recorded_at desc);

create or replace function public.rollup_telemetry_packets_to_history_logs(
  p_since timestamptz default now() - interval '15 minutes',
  p_until timestamptz default now()
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted_count integer;
begin
  with bucketed as (
    select
      profile_id,
      case
        when room_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          then room_id::uuid
        else null
      end as ledger_room_id,
      room_id as stream_room_id,
      date_bin('15 minutes', recorded_at, timestamp '2000-01-01') as bucket_start,
      avg(calculated_vpd)::numeric as avg_vpd,
      avg((temperature_celsius::float * 9 / 5) + 32)::float as avg_temperature_f,
      avg(relative_humidity)::float as avg_humidity,
      avg(coalesce(runoff_ec, 0))::numeric as avg_runoff_ec,
      avg(media_weight_lbs)::numeric as avg_media_weight_lbs
    from public.telemetry_packets
    where recorded_at >= p_since
      and recorded_at < p_until
    group by profile_id, stream_room_id, ledger_room_id, bucket_start
  ),
  inserted as (
    insert into public.history_logs (
      user_id,
      room_id,
      created_at,
      stage,
      vpd,
      temperature,
      humidity,
      dry_back,
      runoff_ec,
      notes
    )
    select
      profile_id,
      ledger_room_id,
      bucket_start,
      'Telemetry Rollup',
      round(avg_vpd, 3),
      avg_temperature_f,
      avg_humidity,
      coalesce(avg_media_weight_lbs, 0),
      round(avg_runoff_ec, 2),
      'Automated 15-minute telemetry rollup'
    from bucketed b
    where not exists (
      select 1
      from public.history_logs h
      where h.user_id = b.profile_id
        and h.created_at = b.bucket_start
        and h.stage = 'Telemetry Rollup'
        and coalesce(h.room_id::text, '') = coalesce(b.ledger_room_id::text, '')
    )
    returning 1
  )
  select count(*) into inserted_count from inserted;

  return inserted_count;
end;
$$;
