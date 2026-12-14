-- 012: último ingreso de cada estudiante a cada curso (para las alertas de alumnos atrasados).
begin;
create table if not exists public.course_visits(
  course_id uuid not null references public.courses on delete cascade,
  student_id uuid not null references auth.users on delete cascade,
  last_seen timestamptz not null default now(),
  primary key(course_id,student_id)
);
alter table public.course_visits enable row level security;
revoke all on public.course_visits from public,anon,authenticated;
grant select on public.course_visits to authenticated;
create policy visits_visible on public.course_visits for select to authenticated
  using(student_id=(select auth.uid()) or public.teaches(course_id));

-- Registra el ingreso del estudiante actual (como mucho una vez cada 10 minutos).
create or replace function public.touch_course(cid uuid) returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not exists(select 1 from public.enrolments where course_id=cid and student_id=auth.uid()) then return; end if;
  insert into public.course_visits(course_id,student_id) values(cid,auth.uid())
  on conflict(course_id,student_id) do update set last_seen=now()
  where public.course_visits.last_seen<now()-interval '10 minutes';
end $$;
revoke all on function public.touch_course(uuid) from public,anon;
grant execute on function public.touch_course(uuid) to authenticated;
commit;
