-- Run on the separate VELLORA Analytics Supabase project (ossyryzkucqgybztuecj).
-- Backward-compatible: existing events remain valid; exact timestamps are populated for new reader sessions.
alter table public.analytics_events
  add column if not exists client_event_id text,
  add column if not exists started_at timestamptz,
  add column if not exists ended_at timestamptz;

create unique index if not exists analytics_events_client_event_id_uidx
  on public.analytics_events (client_event_id)
  where client_event_id is not null;

create index if not exists analytics_events_reading_sessions_time_idx
  on public.analytics_events (occurred_at desc)
  where event_type = 'reading_session';

create or replace function public.analytics_dashboard_data(p_from date, p_to date, p_section text)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare
  v_start timestamptz;
  v_end timestamptz;
  v_prev_start timestamptz;
  v_prev_end timestamptz;
  v_result jsonb;
  v_days integer;
begin
  if p_from is null or p_to is null or p_from > p_to then raise exception 'Invalid date range'; end if;
  v_days := p_to - p_from + 1;
  if v_days > 366 then raise exception 'Date range too large'; end if;
  v_start := p_from::timestamp at time zone 'Asia/Kolkata';
  v_end := (p_to + 1)::timestamp at time zone 'Asia/Kolkata';
  v_prev_start := (p_from - v_days)::timestamp at time zone 'Asia/Kolkata';
  v_prev_end := p_from::timestamp at time zone 'Asia/Kolkata';

  if p_section = 'overview' then
    with cur as (
      select count(*) filter (where event_type='page_view') page_views,
             count(distinct visitor_key) visitors,
             count(*) filter (where event_type='reading_session') sessions,
             coalesce(sum(duration_seconds) filter (where event_type='reading_session'),0) total_seconds
      from public.analytics_events where occurred_at >= v_start and occurred_at < v_end
    ), prev as (
      select count(*) filter (where event_type='page_view') page_views,
             count(distinct visitor_key) visitors,
             count(*) filter (where event_type='reading_session') sessions,
             coalesce(sum(duration_seconds) filter (where event_type='reading_session'),0) total_seconds
      from public.analytics_events where occurred_at >= v_prev_start and occurred_at < v_prev_end
    )
    select jsonb_build_object(
      'current',jsonb_build_object('pageViews',cur.page_views,'visitors',cur.visitors,'returning',null,'readingSessions',cur.sessions,'totalReadingSeconds',cur.total_seconds),
      'previous',jsonb_build_object('pageViews',prev.page_views,'visitors',prev.visitors,'returning',null,'readingSessions',prev.sessions,'totalReadingSeconds',prev.total_seconds)
    ) into v_result from cur cross join prev;

  elsif p_section = 'traffic' then
    select jsonb_build_object(
      'daily',coalesce((select jsonb_agg(jsonb_build_object('date',x.event_date::text,'visitors',x.visitors,'pageViews',x.views) order by x.event_date)
        from (select (occurred_at at time zone 'Asia/Kolkata')::date event_date,
          count(distinct visitor_key) visitors,count(*) filter(where event_type='page_view') views
          from public.analytics_events where occurred_at>=v_start and occurred_at<v_end group by 1) x),'[]'::jsonb),
      'sources',coalesce((select jsonb_agg(jsonb_build_object('name',x.source,'visitors',x.visitors) order by x.visitors desc)
        from (select coalesce(referrer_host,'Direct') source,count(distinct visitor_key) visitors from public.analytics_events
          where event_type='page_view' and occurred_at>=v_start and occurred_at<v_end group by 1 order by 2 desc limit 12) x),'[]'::jsonb),
      'pages',coalesce((select jsonb_agg(jsonb_build_object('path',x.page_path,'title',coalesce(x.page_title,x.page_path),'pageViews',x.views) order by x.views desc)
        from (select page_path,max(page_title) page_title,count(*) views from public.analytics_events
          where event_type='page_view' and occurred_at>=v_start and occurred_at<v_end and page_path is not null group by page_path order by 3 desc limit 20) x),'[]'::jsonb)
    ) into v_result;

  elsif p_section = 'reading' then
    select jsonb_build_object(
      'books',coalesce((select jsonb_agg(jsonb_build_object('id',x.book_id,'title',coalesce(x.book_title,x.book_id),'opens',x.opens,'completions',x.completions) order by x.opens desc)
        from (select book_id,max(book_title) book_title,count(*) filter(where event_type='book_open') opens,
          count(*) filter(where event_type='reading_complete') completions from public.analytics_events
          where occurred_at>=v_start and occurred_at<v_end and book_id is not null group by book_id) x),'[]'::jsonb),
      'categories',coalesce((select jsonb_agg(jsonb_build_object('name',x.category,'opens',x.opens) order by x.opens desc)
        from (select category,count(*) opens from public.analytics_events where event_type='book_open' and occurred_at>=v_start and occurred_at<v_end
          and category is not null group by category order by 2 desc limit 15) x),'[]'::jsonb),
      'sessionsDaily',coalesce((select jsonb_agg(jsonb_build_object('date',x.event_date::text,'sessions',x.sessions,'totalSeconds',x.total_seconds) order by x.event_date)
        from (select (occurred_at at time zone 'Asia/Kolkata')::date event_date,count(*) sessions,
          coalesce(sum(duration_seconds),0)::bigint total_seconds
          from public.analytics_events where event_type='reading_session' and occurred_at>=v_start and occurred_at<v_end group by 1) x),'[]'::jsonb),
      'sessions',coalesce((select jsonb_agg(jsonb_build_object(
          'id',x.id,'bookTitle',coalesce(x.book_title,'Untitled book'),
          'startedAt',x.started_at,'endedAt',x.ended_at,'occurredAt',x.occurred_at,
          'durationSeconds',x.duration_seconds
        ) order by x.occurred_at desc)
        from (select id,book_title,started_at,ended_at,occurred_at,duration_seconds
          from public.analytics_events where event_type='reading_session'
            and occurred_at>=v_start and occurred_at<v_end
          order by occurred_at desc limit 500) x),'[]'::jsonb),
      'completionRate',(select case when count(*) filter(where event_type='book_open')=0 then null else round(count(*) filter(where event_type='reading_complete')::numeric / count(*) filter(where event_type='book_open'),4) end
        from public.analytics_events where occurred_at>=v_start and occurred_at<v_end and event_type in ('book_open','reading_complete'))
    ) into v_result;

  elsif p_section = 'audience' then
    select jsonb_build_object(
      'devices',coalesce((select jsonb_agg(jsonb_build_object('name',x.device,'visitors',x.visitors) order by x.visitors desc)
        from (select coalesce(device_type,'unknown') device,count(distinct visitor_key) visitors from public.analytics_events
          where occurred_at>=v_start and occurred_at<v_end group by 1) x),'[]'::jsonb),
      'browsers',coalesce((select jsonb_agg(jsonb_build_object('name',x.browser,'visitors',x.visitors) order by x.visitors desc)
        from (select coalesce(browser,'unknown') browser,count(distinct visitor_key) visitors from public.analytics_events
          where occurred_at>=v_start and occurred_at<v_end group by 1) x),'[]'::jsonb),
      'countries',null,'newReturningDaily',null
    ) into v_result;

  elsif p_section = 'activity' then
    select coalesce(jsonb_agg(jsonb_build_object('at',x.occurred_at,'type',x.event_type,
      'label',case x.event_type when 'page_view' then coalesce(x.page_title,x.page_path,'Page view')
        when 'book_open' then coalesce(x.book_title,'Book opened')
        when 'reading_complete' then coalesce(x.book_title,'Reading completed')
        else coalesce(x.book_title,'Reading session') end,
      'detail',coalesce(x.page_path,x.book_id,'')) order by x.occurred_at desc),'[]'::jsonb)
    into v_result from (select * from public.analytics_events order by occurred_at desc limit 50) x;
  else
    raise exception 'Unknown analytics section';
  end if;
  return coalesce(v_result,'{}'::jsonb);
end;
$function$;
