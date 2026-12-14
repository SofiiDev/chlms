begin;
alter table public.activities add column resource_provider text, add column resource_id text, add column resource_meta jsonb;
alter table public.activities drop constraint activities_kind_check, drop constraint video_matches_course;
alter table public.activities add constraint activities_kind_check check(kind in ('lesson','assignment','exam','practice','exercise','video','resource'));
alter table public.activities add constraint valid_resource check (case when resource_provider is null then resource_id is null and kind<>'resource' and (kind<>'video' or (video_path is not null and split_part(video_path,'/',1)=course_id::text)) when resource_provider='youtube' then kind='video' and video_path is null and resource_id is not null and resource_id ~ '^[A-Za-z0-9_-]{11}$' when resource_provider='drive' then kind in ('video','resource') and video_path is null and resource_id is not null and resource_id ~ '^[A-Za-z0-9_-]{8,200}$' else false end);
grant insert(resource_provider,resource_id,resource_meta),update(resource_provider,resource_id,resource_meta) on public.activities to authenticated;
alter policy finish_reading on public.completions with check(student_id=auth.uid() and exists(select 1 from public.activities a where a.id=activity_id and a.kind in ('lesson','video','resource') and public.in_course(a.course_id)));
commit;