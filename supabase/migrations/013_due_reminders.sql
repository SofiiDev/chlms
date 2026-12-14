-- 013: recordatorios automáticos 24 h antes de que cierre una tarea, ejercicio o examen.
-- Cada media hora, pg_cron busca actividades que cierran en las próximas 24 h y avisa (campana y,
-- si está configurado, email) a quien todavía no la hizo. Cada estudiante recibe un solo aviso por actividad.
--
-- Requisito: la extensión pg_cron. Si este script falla en "create extension", activala en
-- Supabase → Database → Extensions → pg_cron y volvé a correrlo.
begin;

create extension if not exists pg_cron;

insert into public.app_config(key,value) values('timezone','America/Argentina/Buenos_Aires')
  on conflict(key) do nothing;

create table if not exists public.reminders_sent(
  activity_id uuid not null references public.activities on delete cascade,
  student_id uuid not null references auth.users on delete cascade,
  sent_at timestamptz not null default now(),
  primary key(activity_id,student_id)
);
alter table public.reminders_sent enable row level security;
revoke all on public.reminders_sent from public,anon,authenticated;

create or replace function public.send_due_reminders() returns int language plpgsql security definer set search_path='' as $$
declare tz text; n int;
begin
  select coalesce((select value from public.app_config where key='timezone'),'UTC') into tz;
  with due as (
    select a.id,a.title,a.kind,a.due_at,c.id as course_id,c.title as course_title,e.student_id
    from public.activities a
    join public.courses c on c.id=a.course_id
    join public.enrolments e on e.course_id=a.course_id
    where a.due_at>now() and a.due_at<=now()+interval '24 hours'
      and (a.available_at is null or a.available_at<=now())
      and not exists(select 1 from public.submissions s where s.activity_id=a.id and s.student_id=e.student_id)
      and not exists(select 1 from public.completions x where x.activity_id=a.id and x.student_id=e.student_id)
      and not exists(select 1 from public.reminders_sent r where r.activity_id=a.id and r.student_id=e.student_id)
      and not exists(select 1 from public.test_students t where t.student_id=e.student_id)
  ), marked as (
    insert into public.reminders_sent(activity_id,student_id) select id,student_id from due
    on conflict do nothing returning activity_id,student_id
  )
  insert into public.notifications(user_id,course_id,activity_id,student_id,kind,title,body)
  select d.student_id,d.course_id,d.id,d.student_id,'reminder',
    'Cierra pronto: '||d.title,
    case when d.kind='exam' then 'El examen' else 'La entrega' end||' cierra el '||
      to_char(d.due_at at time zone tz,'DD/MM "a las" HH24:MI')||' · '||d.course_title
  from due d join marked m on m.activity_id=d.id and m.student_id=d.student_id;
  get diagnostics n=row_count;
  return n;
end $$;
revoke all on function public.send_due_reminders() from public,anon,authenticated;

-- Cada 30 minutos (si ya existía, se reemplaza).
select cron.unschedule(jobid) from cron.job where jobname='chlms-recordatorios';
select cron.schedule('chlms-recordatorios','*/30 * * * *','select public.send_due_reminders()');

commit;
