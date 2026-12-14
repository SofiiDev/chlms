-- Alumno de prueba (el docente prueba su curso con una cuenta anónima real) y examen blindado.
-- Alumno de prueba: el docente prueba su curso con una cuenta anónima real.
-- Requiere activar en Supabase: Authentication → Sign In / Providers → "Allow anonymous sign-ins".
begin;

create table if not exists public.test_students(
  student_id uuid primary key references auth.users on delete cascade,
  course_id uuid not null references public.courses on delete cascade,
  owner_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.test_students enable row level security;
drop policy if exists see_test_students on public.test_students;
create policy see_test_students on public.test_students for select to authenticated
  using(owner_id=(select auth.uid()) or student_id=(select auth.uid()));
revoke all on public.test_students from anon,authenticated;
grant select on public.test_students to authenticated;

-- El docente reclama como "alumno de prueba" una cuenta anónima recién creada.
create or replace function public.claim_test_student(cid uuid, sid uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from public.courses where id=cid and owner_id=(select auth.uid())) then
    raise exception 'Solo quien dicta el curso puede crear un alumno de prueba';
  end if;
  if not exists(select 1 from auth.users where id=sid and is_anonymous) then
    raise exception 'El alumno de prueba debe ser una cuenta anónima';
  end if;
  if exists(select 1 from public.test_students where student_id=sid and owner_id<>(select auth.uid())) then
    raise exception 'Esa cuenta de prueba pertenece a otra persona';
  end if;
  if not exists(select 1 from public.test_students where student_id=sid)
     and (select created_at from auth.users where id=sid) < now()-interval '15 minutes' then
    raise exception 'La cuenta de prueba es demasiado antigua; creá una nueva';
  end if;
  insert into public.test_students(student_id,course_id,owner_id) values(sid,cid,(select auth.uid()))
  on conflict(student_id) do update set course_id=excluded.course_id;
end $$;
revoke all on function public.claim_test_student(uuid,uuid) from public,anon;
grant execute on function public.claim_test_student(uuid,uuid) to authenticated;

-- Borra el alumno de prueba del docente (en todos sus cursos) con todas sus entregas, notas, intentos y mensajes.
create or replace function public.reset_test_student(cid uuid) returns int
language plpgsql security definer set search_path='' as $$
declare gone int;
begin
  if not exists(select 1 from public.courses where id=cid and owner_id=(select auth.uid())) then
    raise exception 'Solo quien dicta el curso puede reiniciar el alumno de prueba';
  end if;
  delete from public.posts where author_id in(select student_id from public.test_students where owner_id=(select auth.uid()));
  with t as(
    delete from auth.users u using public.test_students t
    where t.student_id=u.id and t.owner_id=(select auth.uid()) and u.is_anonymous
    returning u.id)
  select count(*) into gone from t;
  return gone;
end $$;
revoke all on function public.reset_test_student(uuid) from public,anon;
grant execute on function public.reset_test_student(uuid) to authenticated;

-- La lista de estudiantes muestra al alumno de prueba con un nombre reconocible.
drop function if exists public.course_roster(uuid);
create function public.course_roster(cid uuid) returns table(student_id uuid,email text,enrolled_at timestamptz,is_test boolean)
language sql stable security definer set search_path='' as $$
  select e.student_id,
         case when t.student_id is not null then '🧪 Alumno de prueba' else u.email::text end,
         e.enrolled_at, t.student_id is not null
  from public.enrolments e join auth.users u on u.id=e.student_id
  left join public.test_students t on t.student_id=e.student_id
  where e.course_id=cid and public.teaches(cid) order by t.student_id is not null, u.email
$$;
revoke all on function public.course_roster(uuid) from public,anon;
grant execute on function public.course_roster(uuid) to authenticated;

-- Examen blindado: bloqueo de pantalla al salir, tiempo máximo fuera y ventana dividida.
alter table public.activities
  add column if not exists lockdown boolean not null default true,
  add column if not exists block_split boolean not null default true,
  add column if not exists max_away_seconds integer check (max_away_seconds is null or max_away_seconds between 0 and 3600);
grant insert(lockdown,block_split,max_away_seconds),update(lockdown,block_split,max_away_seconds) on public.activities to authenticated;

-- El registro "fuera:Ns" (tiempo fuera al volver) se guarda en el log pero no suma otro incidente.
create or replace function public.log_exam_event(aid uuid, what text) returns jsonb language plpgsql security definer set search_path='' as $$
declare att public.exam_attempts; lim int;
begin
update public.exam_attempts set incidents=incidents+case when coalesce(what,'') like 'fuera:%' then 0 else 1 end,
  log=case when jsonb_array_length(log)<200 then log||jsonb_build_array(jsonb_build_object('at',now(),'kind',left(coalesce(what,'?'),40))) else log end
  where activity_id=aid and student_id=auth.uid() and submitted_at is null returning * into att;
select max_incidents into lim from public.activities where id=aid;
return jsonb_build_object('incidents',coalesce(att.incidents,0),'limit',lim);
end $$;

commit;
