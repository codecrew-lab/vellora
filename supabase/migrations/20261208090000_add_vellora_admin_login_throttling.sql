-- VELLORA Admin Hub: atomic, privacy-preserving login throttling.
-- Apply to the MAIN VELLORA Supabase project before deploying vellora-admin-.

create table if not exists public.vellora_admin_login_limits (
  fingerprint text primary key check (fingerprint ~ '^[0-9a-f]{64}$'),
  failed_attempts integer not null default 0 check (failed_attempts between 0 and 5),
  window_started_at timestamptz not null default now(),
  blocked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.vellora_admin_login_limits enable row level security;
revoke all on table public.vellora_admin_login_limits from public, anon, authenticated;
grant all on table public.vellora_admin_login_limits to service_role;

create or replace function public.vellora_admin_login_gate(p_fingerprint text, p_result text)
returns table(allowed boolean, retry_after integer)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_row public.vellora_admin_login_limits%rowtype;
  v_now timestamptz := now();
begin
  if p_fingerprint is null or p_fingerprint !~ '^[0-9a-f]{64}$'
     or p_result not in ('check','fail','success') then
    raise exception 'Invalid admin login gate input';
  end if;

  insert into public.vellora_admin_login_limits(fingerprint)
  values (p_fingerprint)
  on conflict (fingerprint) do nothing;

  select * into v_row
  from public.vellora_admin_login_limits
  where fingerprint = p_fingerprint
  for update;

  if v_row.window_started_at < v_now - interval '15 minutes' then
    update public.vellora_admin_login_limits
       set failed_attempts = 0, window_started_at = v_now,
           blocked_until = null, updated_at = v_now
     where fingerprint = p_fingerprint;
    v_row.failed_attempts := 0;
    v_row.blocked_until := null;
  end if;

  if p_result = 'success' then
    update public.vellora_admin_login_limits
       set failed_attempts = 0, window_started_at = v_now,
           blocked_until = null, updated_at = v_now
     where fingerprint = p_fingerprint;
    return query select true, 0;
    return;
  end if;

  if v_row.blocked_until is not null and v_row.blocked_until > v_now then
    return query select false,
      greatest(1, ceil(extract(epoch from (v_row.blocked_until - v_now)))::integer);
    return;
  end if;

  if p_result = 'fail' then
    update public.vellora_admin_login_limits
       set failed_attempts = least(failed_attempts + 1, 5),
           blocked_until = case when failed_attempts + 1 >= 5
             then v_now + interval '15 minutes' else null end,
           updated_at = v_now
     where fingerprint = p_fingerprint
     returning * into v_row;
    if v_row.blocked_until is not null and v_row.blocked_until > v_now then
      return query select false,
        greatest(1, ceil(extract(epoch from (v_row.blocked_until - v_now)))::integer);
      return;
    end if;
  end if;

  return query select true, 0;
end;
$$;

revoke all on function public.vellora_admin_login_gate(text,text) from public, anon, authenticated;
grant execute on function public.vellora_admin_login_gate(text,text) to service_role;

delete from public.vellora_admin_login_limits
where updated_at < now() - interval '30 days';
