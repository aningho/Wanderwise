-- WanderWise LLM quota + cache tables.
-- Run once in Supabase Dashboard -> SQL Editor, after supabase/schema.sql.
--
-- SECURITY: these tables hold no user data, only model counters and cached
-- model output. They are reachable ONLY with the service role key. Do not add
-- anon/authenticated policies. RLS is enabled with no policies, so the anon and
-- publishable keys cannot read or write them even if a client asks.
--
-- The app falls back to an in-memory store when SUPABASE_SERVICE_ROLE_KEY is
-- absent, which is correct for local development but wrong on serverless.

create table if not exists public.llm_usage (
  model text primary key,
  window_start bigint not null default 0,
  window_requests integer not null default 0,
  window_tokens bigint not null default 0,
  day_start bigint not null default 0,
  day_requests integer not null default 0,
  day_tokens bigint not null default 0,
  cooldown_until bigint not null default 0,
  exhausted_until bigint not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.llm_usage enable row level security;

create table if not exists public.llm_cache (
  key text primary key,
  task text not null,
  prompt_version text not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

alter table public.llm_cache enable row level security;

create index if not exists llm_cache_expires_at_idx on public.llm_cache (expires_at);

-- ---------------------------------------------------------------------------
-- Atomic reserve. One round trip decides "may this model take a request now?"
-- and, if so, increments the counters. Two instances cannot both spend the
-- same last request because the row is locked for the duration.
-- ---------------------------------------------------------------------------

create or replace function public.llm_usage_reserve(
  p_model text,
  p_now bigint,
  p_tokens bigint,
  p_rpm integer,
  p_tpm bigint,
  p_rpd integer,
  p_day_start bigint
)
returns table (
  ok boolean,
  reason text,
  "retryAt" bigint,
  snapshot jsonb
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.llm_usage;
  v_window_requests integer;
  v_window_tokens bigint;
  v_reason text := null;
  v_retry_at bigint := 0;
begin
  insert into public.llm_usage (model)
  values (p_model)
  on conflict (model) do nothing;

  select * into v_row from public.llm_usage where model = p_model for update;

  -- Roll the minute and day windows forward.
  if p_now - v_row.window_start >= 60000 then
    v_row.window_start := p_now;
    v_row.window_requests := 0;
    v_row.window_tokens := 0;
  end if;

  if v_row.day_start <> p_day_start then
    v_row.day_start := p_day_start;
    v_row.day_requests := 0;
    v_row.day_tokens := 0;
  end if;

  if v_row.cooldown_until <= p_now then
    v_row.cooldown_until := 0;
  end if;
  if v_row.exhausted_until <= p_now then
    v_row.exhausted_until := 0;
  end if;

  if v_row.exhausted_until > p_now then
    v_reason := 'exhausted';
    v_retry_at := v_row.exhausted_until;
  elsif v_row.cooldown_until > p_now then
    v_reason := 'cooldown';
    v_retry_at := v_row.cooldown_until;
  elsif p_rpd > 0 and v_row.day_requests >= p_rpd then
    v_reason := 'rpd';
    v_retry_at := p_day_start + 86400000;
  elsif p_rpm > 0 and v_row.window_requests >= p_rpm then
    v_reason := 'rpm';
    v_retry_at := v_row.window_start + 60000;
  elsif p_tpm > 0 and v_row.window_tokens + p_tokens > p_tpm then
    v_reason := 'tpm';
    v_retry_at := v_row.window_start + 60000;
  end if;

  if v_reason is null then
    v_row.window_requests := v_row.window_requests + 1;
    v_row.window_tokens := v_row.window_tokens + p_tokens;
    v_row.day_requests := v_row.day_requests + 1;
    v_row.day_tokens := v_row.day_tokens + p_tokens;
  end if;

  v_row.updated_at := now();
  update public.llm_usage set
    window_start = v_row.window_start,
    window_requests = v_row.window_requests,
    window_tokens = v_row.window_tokens,
    day_start = v_row.day_start,
    day_requests = v_row.day_requests,
    day_tokens = v_row.day_tokens,
    cooldown_until = v_row.cooldown_until,
    exhausted_until = v_row.exhausted_until,
    updated_at = v_row.updated_at
  where model = p_model;

  return query select
    (v_reason is null) as ok,
    v_reason,
    v_retry_at,
    jsonb_build_object(
      'model', v_row.model,
      'windowStart', v_row.window_start,
      'windowRequests', v_row.window_requests,
      'windowTokens', v_row.window_tokens,
      'dayStart', v_row.day_start,
      'dayRequests', v_row.day_requests,
      'dayTokens', v_row.day_tokens,
      'cooldownUntil', v_row.cooldown_until,
      'exhaustedUntil', v_row.exhausted_until
    ) as snapshot;
end;
$$;

-- ---------------------------------------------------------------------------
-- Commit real token usage after the call (actual minus the estimate).
-- ---------------------------------------------------------------------------

create or replace function public.llm_usage_commit(
  p_model text,
  p_delta bigint
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_delta is null or p_delta <= 0 then
    return;
  end if;

  update public.llm_usage
  set
    window_tokens = window_tokens + p_delta,
    day_tokens = day_tokens + p_delta,
    updated_at = now()
  where model = p_model;
end;
$$;

-- ---------------------------------------------------------------------------
-- Mark a model cooling down or exhausted until a given instant.
-- A zero argument leaves that field unchanged.
-- ---------------------------------------------------------------------------

create or replace function public.llm_usage_mark(
  p_model text,
  p_cooldown_until bigint,
  p_exhausted_until bigint
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.llm_usage (model)
  values (p_model)
  on conflict (model) do nothing;

  update public.llm_usage
  set
    cooldown_until = case
      when p_cooldown_until > 0 then greatest(cooldown_until, p_cooldown_until)
      else cooldown_until
    end,
    exhausted_until = case
      when p_exhausted_until > 0 then greatest(exhausted_until, p_exhausted_until)
      else exhausted_until
    end,
    updated_at = now()
  where model = p_model;
end;
$$;

-- Only the service role should ever call these.
revoke all on function public.llm_usage_reserve(text, bigint, bigint, integer, bigint, integer, bigint) from anon, authenticated;
revoke all on function public.llm_usage_commit(text, bigint) from anon, authenticated;
revoke all on function public.llm_usage_mark(text, bigint, bigint) from anon, authenticated;

revoke all on public.llm_usage from anon, authenticated;
revoke all on public.llm_cache from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Google Places daily soft cap, shared by every serverless instance.
-- It lived in process memory before, where it could not hold across instances.
-- ---------------------------------------------------------------------------

create table if not exists public.places_usage (
  day_start bigint primary key,
  requests integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.places_usage enable row level security;

create or replace function public.places_usage_reserve(
  p_day_start bigint,
  p_limit integer
)
returns table (ok boolean, used integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_used integer;
begin
  insert into public.places_usage (day_start, requests)
  values (p_day_start, 0)
  on conflict (day_start) do nothing;

  select requests into v_used
  from public.places_usage
  where day_start = p_day_start
  for update;

  if v_used >= p_limit then
    return query select false, v_used;
    return;
  end if;

  update public.places_usage
  set requests = requests + 1, updated_at = now()
  where day_start = p_day_start;

  return query select true, v_used + 1;
end;
$$;

revoke all on function public.places_usage_reserve(bigint, integer) from anon, authenticated;
revoke all on public.places_usage from anon, authenticated;

-- Optional housekeeping: keep a month of daily counters.
-- delete from public.places_usage where day_start < (extract(epoch from now()) * 1000)::bigint - 30*86400000;
