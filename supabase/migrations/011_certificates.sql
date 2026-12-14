-- 011: certificados de aprobación con código verificable.
-- El servidor comprueba que el curso esté aprobado (las mismas reglas que ve el alumno):
-- todas las actividades publicadas completadas, nada pendiente de corrección y cada unidad con promedio >= nota mínima.
begin;

create table if not exists public.certificates(
  code text primary key default upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),
  course_id uuid not null references public.courses on delete cascade,
  student_id uuid not null references auth.users on delete cascade,
  student_name text not null check(length(trim(student_name)) between 1 and 100),
  course_title text not null,
  grade int,
  issued_at timestamptz not null default now(),
  unique(course_id,student_id)
);
alter table public.certificates enable row level security;
revoke all on public.certificates from public,anon,authenticated;
grant select on public.certificates to authenticated;
create policy own_or_taught_certificates on public.certificates for select to authenticated
  using(student_id=(select auth.uid()) or public.teaches(course_id));

-- Estado del curso para un estudiante: null si no aprobó; si aprobó, el promedio final.
create or replace function public.course_result(cid uuid, sid uuid) returns int language plpgsql stable security definer set search_path='' as $$
declare pass int; u record; final_sum int:=0; final_n int:=0; total int:=0;
begin
  select coalesce(passing_score,60) into pass from public.courses where id=cid;
  if pass is null then return null; end if;
  for u in
    select a.module,
      count(*) as total,
      count(*) filter (where s.activity_id is not null or c.activity_id is not null) as done,
      count(*) filter (where a.kind in ('exercise','practice','exam','assignment') and s.activity_id is not null and s.grade is null) as pending,
      round(avg(coalesce(s.grade,c.score)) filter (where a.kind in ('exercise','practice','exam','assignment') and coalesce(s.grade,c.score) is not null))::int as average
    from public.activities a
    left join public.submissions s on s.activity_id=a.id and s.student_id=sid
    left join public.completions c on c.activity_id=a.id and c.student_id=sid
    where a.course_id=cid and (a.available_at is null or a.available_at<=now())
    group by a.module
  loop
    total:=total+1;
    if u.done<u.total or u.pending>0 or (u.average is not null and u.average<pass) then return null; end if;
    if u.average is not null then final_sum:=final_sum+u.average; final_n:=final_n+1; end if;
  end loop;
  if total=0 then return null; end if;
  return case when final_n=0 then 100 else round(final_sum::numeric/final_n)::int end;
end $$;
revoke all on function public.course_result(uuid,uuid) from public,anon,authenticated;

-- Emite (o devuelve el ya emitido) el certificado del estudiante actual.
create or replace function public.issue_certificate(cid uuid, display_name text) returns public.certificates language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); result int; row public.certificates; title text;
begin
  if me is null or not exists(select 1 from public.enrolments where course_id=cid and student_id=me) then
    raise exception 'No estás inscripto en este curso.';
  end if;
  select * into row from public.certificates where course_id=cid and student_id=me;
  if found then return row; end if;
  result:=public.course_result(cid,me);
  if result is null then raise exception 'Todavía no aprobaste el curso completo.'; end if;
  select c.title into title from public.courses c where c.id=cid;
  insert into public.certificates(course_id,student_id,student_name,course_title,grade)
    values(cid,me,coalesce(nullif(trim(display_name),''),'Estudiante'),title,result)
    returning * into row;
  return row;
end $$;
revoke all on function public.issue_certificate(uuid,text) from public,anon;
grant execute on function public.issue_certificate(uuid,text) to authenticated;

-- Verificación pública por código (sin iniciar sesión).
create or replace function public.verify_certificate(cert text) returns table(code text, student_name text, course_title text, grade int, issued_at timestamptz)
language sql stable security definer set search_path='' as $$
  select c.code,c.student_name,c.course_title,c.grade,c.issued_at from public.certificates c where c.code=upper(trim(cert));
$$;
revoke all on function public.verify_certificate(text) from public;
grant execute on function public.verify_certificate(text) to anon,authenticated;

commit;
