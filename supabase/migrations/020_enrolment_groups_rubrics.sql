-- 020: funciones profesionales al estilo Moodle.
--  · Métodos de inscripción por curso: abierta, con clave o cerrada (solo el docente inscribe).
--  · Inscripción manual por correo y baja de estudiantes.
--  · Grupos (comisiones) dentro de cada curso.
--  · Rúbricas para corregir tareas por criterios.
begin;
create extension if not exists pgcrypto with schema extensions;

-- ---------- Métodos de inscripción ----------
alter table public.courses add column if not exists enrol_mode text not null default 'open';
alter table public.courses drop constraint if exists courses_enrol_mode_check;
alter table public.courses add constraint courses_enrol_mode_check check(enrol_mode in ('open','key','closed'));
grant insert(enrol_mode),update(enrol_mode) on public.courses to authenticated;

-- La clave se guarda cifrada y nadie la puede leer (ni el docente): solo se reemplaza.
create table if not exists public.course_keys(
  course_id uuid primary key references public.courses on delete cascade,
  key_hash text not null,
  updated_at timestamptz not null default now()
);
alter table public.course_keys enable row level security;
revoke all on public.course_keys from public,anon,authenticated;

-- Intentos fallidos de clave: más de 10 en una hora bloquean nuevos intentos de esa persona en ese curso.
create table if not exists public.enrol_key_attempts(
  course_id uuid not null references public.courses on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  at timestamptz not null default now()
);
create index if not exists enrol_key_attempts_lookup on public.enrol_key_attempts(course_id,user_id,at);
alter table public.enrol_key_attempts enable row level security;
revoke all on public.enrol_key_attempts from public,anon,authenticated;

-- La autoinscripción directa solo vale en cursos abiertos (y para el alumno de prueba en el curso de su docente).
alter policy self_enrol on public.enrolments with check(
  student_id=(select auth.uid()) and not public.teaches(course_id)
  and (exists(select 1 from public.courses c where c.id=enrolments.course_id and c.enrol_mode='open')
    or exists(select 1 from public.test_students t where t.student_id=(select auth.uid()) and t.course_id=enrolments.course_id)));

create or replace function public.set_enrol_key(cid uuid, new_key text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not public.teaches(cid) then raise exception 'Solo el docente del curso puede cambiar la clave'; end if;
  if length(trim(coalesce(new_key,''))) not between 4 and 64 then raise exception 'La clave debe tener entre 4 y 64 caracteres'; end if;
  insert into public.course_keys(course_id,key_hash) values(cid,extensions.crypt(trim(new_key),extensions.gen_salt('bf')))
  on conflict(course_id) do update set key_hash=excluded.key_hash, updated_at=now();
end $$;

-- Devuelve true si inscribió (o ya estaba inscripto) y false si la clave no coincide.
create or replace function public.enrol_with_key(cid uuid, k text) returns boolean
language plpgsql security definer set search_path='' as $$
declare h text; me uuid:=auth.uid();
begin
  if me is null then raise exception 'Iniciá sesión para inscribirte'; end if;
  if public.teaches(cid) then raise exception 'Sos docente de este curso'; end if;
  if not exists(select 1 from public.courses where id=cid and enrol_mode='key') then raise exception 'Este curso no usa clave de inscripción'; end if;
  if (select count(*) from public.enrol_key_attempts where course_id=cid and user_id=me and at>now()-interval '1 hour')>=10 then
    raise exception 'Demasiados intentos. Probá de nuevo en una hora o pedile la clave a tu docente.';
  end if;
  select key_hash into h from public.course_keys where course_id=cid;
  if h is null or h<>extensions.crypt(trim(coalesce(k,'')),h) then
    insert into public.enrol_key_attempts(course_id,user_id) values(cid,me);
    return false;
  end if;
  insert into public.enrolments(course_id,student_id) values(cid,me) on conflict do nothing;
  return true;
end $$;

-- Inscripción manual por correo (hasta 500 por vez). Informa quién se inscribió y quién no tiene cuenta.
create or replace function public.teacher_enrol(cid uuid, emails text[])
returns table(email text, status text)
language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare mail text; sid uuid;
begin
  if not public.teaches(cid) then raise exception 'Solo el docente del curso puede inscribir'; end if;
  if coalesce(array_length(emails,1),0)>500 then raise exception 'Se pueden inscribir hasta 500 correos por vez'; end if;
  foreach mail in array emails loop
    mail:=lower(trim(mail));
    continue when mail='';
    select u.id into sid from auth.users u where lower(u.email)=mail limit 1;
    if sid is null then email:=mail; status:='missing'; return next; continue; end if;
    if exists(select 1 from public.courses c where c.id=cid and c.owner_id=sid) then email:=mail; status:='teacher'; return next; continue; end if;
    insert into public.enrolments(course_id,student_id) values(cid,sid) on conflict do nothing;
    email:=mail; status:=case when found then 'added' else 'already' end; return next;
  end loop;
end $$;

-- Baja: quita la inscripción y el grupo. Entregas y notas se conservan por si se lo vuelve a inscribir.
create or replace function public.teacher_unenrol(cid uuid, sid uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not public.teaches(cid) then raise exception 'Solo el docente del curso puede dar de baja'; end if;
  delete from public.group_members where course_id=cid and student_id=sid;
  delete from public.enrolments where course_id=cid and student_id=sid;
end $$;

-- ---------- Grupos ----------
create table if not exists public.course_groups(
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses on delete cascade,
  name text not null check(length(trim(name)) between 1 and 80),
  created_at timestamptz not null default now(),
  unique(course_id,name)
);
-- Cada estudiante pertenece a un solo grupo por curso (como las comisiones).
create table if not exists public.group_members(
  course_id uuid not null references public.courses on delete cascade,
  student_id uuid not null references auth.users on delete cascade,
  group_id uuid not null references public.course_groups on delete cascade,
  primary key(course_id,student_id)
);
alter table public.course_groups enable row level security;
alter table public.group_members enable row level security;
revoke all on public.course_groups,public.group_members from public,anon,authenticated;
grant select,delete on public.course_groups to authenticated;
grant insert(course_id,name),update(name) on public.course_groups to authenticated;
grant select on public.group_members to authenticated;
create policy see_groups on public.course_groups for select to authenticated using(
  public.teaches(course_id) or exists(select 1 from public.group_members m where m.group_id=course_groups.id and m.student_id=(select auth.uid())));
create policy add_group on public.course_groups for insert to authenticated with check(public.teaches(course_id));
create policy rename_group on public.course_groups for update to authenticated using(public.teaches(course_id)) with check(public.teaches(course_id));
create policy remove_group on public.course_groups for delete to authenticated using(public.teaches(course_id));
create policy see_members on public.group_members for select to authenticated using(student_id=(select auth.uid()) or public.teaches(course_id));

-- Asigna (o quita, con gid null) el grupo de un estudiante inscripto.
create or replace function public.set_student_group(cid uuid, sid uuid, gid uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not public.teaches(cid) then raise exception 'Solo el docente del curso puede armar los grupos'; end if;
  if gid is null then delete from public.group_members where course_id=cid and student_id=sid; return; end if;
  if not exists(select 1 from public.course_groups where id=gid and course_id=cid) then raise exception 'El grupo no es de este curso'; end if;
  if not exists(select 1 from public.enrolments where course_id=cid and student_id=sid) then raise exception 'La persona no está inscripta en el curso'; end if;
  insert into public.group_members(course_id,student_id,group_id) values(cid,sid,gid)
  on conflict(course_id,student_id) do update set group_id=excluded.group_id;
end $$;

-- ---------- Rúbricas ----------
-- rubric: [{"criterion":"Claridad","levels":[{"label":"Insuficiente","points":0},{"label":"Excelente","points":10}]}]
alter table public.activities add column if not exists rubric jsonb;
alter table public.activities drop constraint if exists activities_rubric_check;
alter table public.activities add constraint activities_rubric_check check(rubric is null or (jsonb_typeof(rubric)='array' and jsonb_array_length(rubric) between 1 and 12 and length(rubric::text)<=20000));
grant insert(rubric),update(rubric) on public.activities to authenticated;
-- rubric_scores: el nivel elegido (índice) en cada criterio, en el mismo orden que la rúbrica.
alter table public.submissions add column if not exists rubric_scores jsonb;
alter table public.submissions drop constraint if exists submissions_rubric_scores_check;
alter table public.submissions add constraint submissions_rubric_scores_check check(rubric_scores is null or (jsonb_typeof(rubric_scores)='array' and jsonb_array_length(rubric_scores)<=12));
grant update(rubric_scores) on public.submissions to authenticated;

revoke all on function public.set_enrol_key(uuid,text),public.enrol_with_key(uuid,text),public.teacher_enrol(uuid,text[]),
  public.teacher_unenrol(uuid,uuid),public.set_student_group(uuid,uuid,uuid) from public,anon;
grant execute on function public.set_enrol_key(uuid,text),public.enrol_with_key(uuid,text),public.teacher_enrol(uuid,text[]),
  public.teacher_unenrol(uuid,uuid),public.set_student_group(uuid,uuid,uuid) to authenticated;
commit;
