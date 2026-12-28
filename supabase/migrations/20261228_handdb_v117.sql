-- Run once in the target Supabase SQL Editor before deploying the web files.
-- Existing charts remain disabled. Do not change owner RLS or public statistics.
begin;
do $check$
begin
  if not exists (select 1 from pg_class where oid='public.charts'::regclass and relrowsecurity)
     or not exists (select 1 from pg_policies where schemaname='public' and tablename='charts'
         and policyname='charts_update_own' and cmd='UPDATE') then
    raise exception 'Expected charts owner update policy missing. Verify RLS before installing HandDB.';
  end if;
end $check$;

alter table public.charts
  add column if not exists handdb_enabled boolean not null default false,
  add column if not exists handdb_offset_ms integer,
  add column if not exists handdb_ugc_crc bigint,
  add column if not exists handdb_video_url text;

do $constraint$
begin
  if not exists (select 1 from pg_constraint where conrelid='public.charts'::regclass
       and conname='charts_handdb_ready_v117') then
    alter table public.charts add constraint charts_handdb_ready_v117 check (
      not handdb_enabled or (
        youtube_url is not null and handdb_video_url is not null
        and youtube_url=handdb_video_url
        and youtube_url ~* '^https?://(youtu[.]be/[a-z0-9_-]{11}/?([?#].*)?|((www[.]|m[.])?youtube[.]com|www[.]youtube-nocookie[.]com)/((embed|shorts|live)/[a-z0-9_-]{11}/?([?#].*)?|watch[?]([^#]*&)?v=[a-z0-9_-]{11}([&#].*)?))$'
        and package_path is not null and package_path ~* '[.]zip$'
        and handdb_offset_ms is not null and handdb_offset_ms between -1800000 and 1800000
        and handdb_ugc_crc is not null and handdb_ugc_crc between 0 and 4294967295
      )
    );
  end if;
end $constraint$;
grant update(handdb_enabled,handdb_offset_ms,handdb_ugc_crc,handdb_video_url)
  on public.charts to authenticated;
notify pgrst, 'reload schema';
commit;
select column_name, data_type, column_default from information_schema.columns
where table_schema='public' and table_name='charts' and column_name like 'handdb_%'
order by column_name;
