-- 021: panel de empresa profesional (requiere 019 y 020).
--  · Puesto de cada empleado, además del sector (columna area).
--  · Carga masiva de la nómina en una sola llamada (hasta 1000 filas por vez, 5000 por empresa).
--  · Planes de capacitación: un conjunto de cursos con fecha límite, asignado a toda la empresa,
--    a sectores, a puestos o a personas. Al asignarlo se inscribe a quien ya tiene cuenta; el resto
--    queda inscripto solo al entrar por primera vez al campus con ese correo (claim_org_plans).
--  · Solo se pueden usar cursos con inscripción abierta o dictados por el propio responsable.
begin;

alter table public.org_members add column if not exists role_title text not null default '';
alter table public.org_members drop constraint if exists org_members_role_title_check;
alter table public.org_members add constraint org_members_role_title_check check(length(role_title)<=80);

create table if not exists public.org_plans(
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  name text not null check(length(trim(name)) between 1 and 120),
  description text not null default '' check(length(description)<=1000),
  due_on date,
  all_members boolean not null default false,
  areas text[] not null default '{}' check(cardinality(areas)<=200),
  roles text[] not null default '{}' check(cardinality(roles)<=200),
  emails text[] not null default '{}' check(cardinality(emails)<=5000),
  created_by uuid references auth.users on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists org_plans_org on public.org_plans(org_id);
create table if not exists public.org_plan_courses(
  plan_id uuid not null references public.org_plans on delete cascade,
  course_id uuid not null references public.courses on delete cascade,
  position int not null default 0,
  primary key(plan_id,course_id)
);
create index if not exists org_plan_courses_course on public.org_plan_courses(course_id);

alter table public.org_plans enable row level security;
alter table public.org_plan_courses enable row level security;
revoke all on public.org_plans,public.org_plan_courses from public,anon,authenticated;
grant select on public.org_plans,public.org_plan_courses to authenticated;
drop policy if exists managed_plans on public.org_plans;
create policy managed_plans on public.org_plans for select to authenticated using(public.manages_org(org_id));
drop policy if exists managed_plan_courses on public.org_plan_courses;
create policy managed_plan_courses on public.org_plan_courses for select to authenticated
  using(exists(select 1 from public.org_plans p where p.id=org_plan_courses.plan_id and public.manages_org(p.org_id)));

-- ¿Este empleado está alcanzado por el plan?
create or replace function public.plan_targets(p public.org_plans, m public.org_members) returns boolean
language sql immutable set search_path='' as $$
  select p.org_id=m.org_id and (p.all_members or m.area=any(p.areas) or m.role_title=any(p.roles) or m.email=any(p.emails));
$$;
revoke all on function public.plan_targets(public.org_plans,public.org_members) from public,anon,authenticated;

-- ---------- Nómina ----------
-- Mantiene la firma de 019 y agrega el puesto.
create or replace function public.org_add_member(oid uuid, member_email text, member_name text default '', member_area text default '', member_role text default '')
returns void language plpgsql security definer set search_path='' as $$
declare mail text:=lower(trim(member_email));
begin
  if not public.manages_org(oid) then raise exception 'No administrás esta empresa'; end if;
  if (select count(*) from public.org_members where org_id=oid)>=5000
     and not exists(select 1 from public.org_members where org_id=oid and email=mail) then
    raise exception 'La empresa ya tiene 5000 empleados cargados';
  end if;
  insert into public.org_members(org_id,email,full_name,area,role_title)
  values(oid,mail,left(trim(coalesce(member_name,'')),100),left(trim(coalesce(member_area,'')),80),left(trim(coalesce(member_role,'')),80))
  on conflict(org_id,email) do update set
    full_name=case when excluded.full_name<>'' then excluded.full_name else public.org_members.full_name end,
    area=case when excluded.area<>'' then excluded.area else public.org_members.area end,
    role_title=case when excluded.role_title<>'' then excluded.role_title else public.org_members.role_title end;
end $$;
drop function if exists public.org_add_member(uuid,text,text,text);

-- Carga masiva: rows = [{"email":"…","name":"…","area":"…","role":"…"}, …]. Devuelve el resultado de cada fila.
create or replace function public.org_add_members(oid uuid, rows jsonb)
returns table(email text, status text)
language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare r jsonb; mail text; total int; existed boolean;
begin
  if not public.manages_org(oid) then raise exception 'No administrás esta empresa'; end if;
  if jsonb_typeof(rows)<>'array' then raise exception 'Formato inválido'; end if;
  if jsonb_array_length(rows)>1000 then raise exception 'Cargá hasta 1000 personas por vez'; end if;
  select count(*) into total from public.org_members m where m.org_id=oid;
  for r in select * from jsonb_array_elements(rows) loop
    mail:=lower(trim(coalesce(r->>'email','')));
    if mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(mail)>200 then
      email:=left(coalesce(r->>'email',''),200); status:='invalid'; return next; continue;
    end if;
    existed:=exists(select 1 from public.org_members m where m.org_id=oid and m.email=mail);
    if not existed and total>=5000 then email:=mail; status:='full'; return next; continue; end if;
    insert into public.org_members(org_id,email,full_name,area,role_title)
    values(oid,mail,left(trim(coalesce(r->>'name','')),100),left(trim(coalesce(r->>'area','')),80),left(trim(coalesce(r->>'role','')),80))
    on conflict(org_id,email) do update set
      full_name=case when excluded.full_name<>'' then excluded.full_name else public.org_members.full_name end,
      area=case when excluded.area<>'' then excluded.area else public.org_members.area end,
      role_title=case when excluded.role_title<>'' then excluded.role_title else public.org_members.role_title end;
    if not existed then total:=total+1; end if;
    email:=mail; status:=case when existed then 'updated' else 'added' end; return next;
  end loop;
end $$;

-- Mismo reporte de 019, con el puesto.
drop function if exists public.org_report(uuid);
create function public.org_report(oid uuid)
returns table(email text, full_name text, area text, role_title text, has_account boolean, course_id uuid, course_title text,
  enrolled_at timestamptz, total int, done int, average int, approved boolean, last_seen timestamptz)
language plpgsql stable security definer set search_path='' as $$
#variable_conflict use_column
begin
  if not public.manages_org(oid) then raise exception 'No administrás esta empresa'; end if;
  return query
  select m.email, m.full_name, m.area, m.role_title, u.id is not null, c.id, c.title, e.enrolled_at,
    (select count(*)::int from public.activities a
      where a.course_id=c.id and (a.available_at is null or a.available_at<=now())),
    (select count(*)::int from public.activities a
      where a.course_id=c.id and (a.available_at is null or a.available_at<=now())
        and (exists(select 1 from public.submissions s where s.activity_id=a.id and s.student_id=u.id)
          or exists(select 1 from public.completions k where k.activity_id=a.id and k.student_id=u.id))),
    (select round(avg(coalesce(s.grade,k.score)))::int from public.activities a
      left join public.submissions s on s.activity_id=a.id and s.student_id=u.id
      left join public.completions k on k.activity_id=a.id and k.student_id=u.id
      where a.course_id=c.id and a.kind in ('exercise','practice','exam','assignment') and coalesce(s.grade,k.score) is not null),
    case when c.id is null then false else public.course_result(c.id,u.id) is not null end,
    v.last_seen
  from public.org_members m
  left join auth.users u on lower(u.email)=m.email
  left join public.enrolments e on e.student_id=u.id
  left join public.courses c on c.id=e.course_id
  left join public.course_visits v on v.course_id=c.id and v.student_id=u.id
  where m.org_id=oid
  order by m.full_name, m.email, c.title;
end $$;

-- Cursos que el responsable puede incluir en un plan.
create or replace function public.org_plan_courses_available(oid uuid)
returns table(id uuid, title text, summary text, activities int)
language plpgsql stable security definer set search_path='' as $$
#variable_conflict use_column
begin
  if not public.manages_org(oid) then raise exception 'No administrás esta empresa'; end if;
  return query
  select c.id, c.title, left(c.summary,200), (select count(*)::int from public.activities a where a.course_id=c.id)
  from public.courses c
  where c.enrol_mode='open' or c.owner_id=(select auth.uid())
  order by c.title;
end $$;

-- ---------- Planes ----------
-- Inscribe en los cursos del plan a los empleados alcanzados que ya tienen cuenta. Devuelve cuántas inscripciones nuevas hizo.
create or replace function public.org_plan_enrol(pid uuid) returns int
language plpgsql security definer set search_path='' as $$
declare p public.org_plans; n int;
begin
  select * into p from public.org_plans where id=pid;
  if p.id is null or not public.manages_org(p.org_id) then raise exception 'No administrás este plan'; end if;
  with ins as (
    insert into public.enrolments(course_id,student_id)
    select pc.course_id, u.id
    from public.org_plan_courses pc
    join public.courses c on c.id=pc.course_id
    join public.org_members m on m.org_id=p.org_id and public.plan_targets(p,m)
    join auth.users u on lower(u.email)=m.email
    where pc.plan_id=pid and c.owner_id<>u.id
      and not exists(select 1 from public.test_students t where t.student_id=u.id)
    on conflict do nothing
    returning 1)
  select count(*) into n from ins;
  return n;
end $$;

create or replace function public.org_save_plan(oid uuid, pid uuid, plan_name text, plan_description text, plan_due date,
  plan_all boolean, plan_areas text[], plan_roles text[], plan_emails text[], course_ids uuid[])
returns uuid language plpgsql security definer set search_path='' as $$
declare id_ uuid:=pid; bad int; i int;
begin
  if not public.manages_org(oid) then raise exception 'No administrás esta empresa'; end if;
  if length(trim(coalesce(plan_name,''))) not between 1 and 120 then raise exception 'Poné un nombre al plan (hasta 120 caracteres)'; end if;
  if coalesce(cardinality(course_ids),0)=0 then raise exception 'Elegí al menos un curso'; end if;
  if cardinality(course_ids)>50 then raise exception 'Un plan puede tener hasta 50 cursos'; end if;
  if not coalesce(plan_all,false) and coalesce(cardinality(plan_areas),0)+coalesce(cardinality(plan_roles),0)+coalesce(cardinality(plan_emails),0)=0 then
    raise exception 'Elegí a quién se asigna: toda la empresa, sectores, puestos o personas';
  end if;
  select count(*) into bad from unnest(course_ids) x
    where not exists(select 1 from public.courses c where c.id=x and (c.enrol_mode='open' or c.owner_id=(select auth.uid())));
  if bad>0 then raise exception 'Solo podés usar cursos con inscripción abierta o que dictes vos'; end if;
  if (select count(*) from public.org_plans where org_id=oid)>=200 and pid is null then raise exception 'La empresa ya tiene 200 planes'; end if;
  if pid is null then
    insert into public.org_plans(org_id,name,description,due_on,all_members,areas,roles,emails)
    values(oid,trim(plan_name),left(coalesce(plan_description,''),1000),plan_due,coalesce(plan_all,false),
      coalesce(plan_areas,'{}'),coalesce(plan_roles,'{}'),(select coalesce(array_agg(distinct lower(trim(e))),'{}') from unnest(coalesce(plan_emails,'{}')) e))
    returning id into id_;
  else
    update public.org_plans set name=trim(plan_name),description=left(coalesce(plan_description,''),1000),due_on=plan_due,
      all_members=coalesce(plan_all,false),areas=coalesce(plan_areas,'{}'),roles=coalesce(plan_roles,'{}'),
      emails=(select coalesce(array_agg(distinct lower(trim(e))),'{}') from unnest(coalesce(plan_emails,'{}')) e),updated_at=now()
    where id=pid and org_id=oid;
    if not found then raise exception 'No existe ese plan en esta empresa'; end if;
    delete from public.org_plan_courses where plan_id=pid;
  end if;
  for i in 1..cardinality(course_ids) loop
    insert into public.org_plan_courses(plan_id,course_id,position) values(id_,course_ids[i],i) on conflict do nothing;
  end loop;
  perform public.org_plan_enrol(id_);
  return id_;
end $$;

-- Borra el plan. Las inscripciones ya hechas se conservan (el avance de cada persona no se pierde).
create or replace function public.org_delete_plan(pid uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from public.org_plans where id=pid and public.manages_org(org_id)) then raise exception 'No administrás este plan'; end if;
  delete from public.org_plans where id=pid;
end $$;

-- El empleado que entra al campus queda inscripto en los cursos de los planes que le asignaron.
create or replace function public.claim_org_plans() returns int
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); mail text; n int;
begin
  if me is null then return 0; end if;
  select lower(email) into mail from auth.users where id=me;
  if mail is null or mail='' then return 0; end if;
  with ins as (
    insert into public.enrolments(course_id,student_id)
    select distinct pc.course_id, me
    from public.org_members m
    join public.org_plans p on p.org_id=m.org_id and public.plan_targets(p,m)
    join public.org_plan_courses pc on pc.plan_id=p.id
    join public.courses c on c.id=pc.course_id
    where m.email=mail and c.owner_id<>me
    on conflict do nothing
    returning 1)
  select count(*) into n from ins;
  return n;
end $$;

revoke all on function public.org_add_member(uuid,text,text,text,text),public.org_add_members(uuid,jsonb),public.org_report(uuid),
  public.org_plan_courses_available(uuid),public.org_plan_enrol(uuid),
  public.org_save_plan(uuid,uuid,text,text,date,boolean,text[],text[],text[],uuid[]),public.org_delete_plan(uuid),public.claim_org_plans() from public,anon;
grant execute on function public.org_add_member(uuid,text,text,text,text),public.org_add_members(uuid,jsonb),public.org_report(uuid),
  public.org_plan_courses_available(uuid),public.org_plan_enrol(uuid),
  public.org_save_plan(uuid,uuid,text,text,date,boolean,text[],text[],text[],uuid[]),public.org_delete_plan(uuid),public.claim_org_plans() to authenticated;
commit;
