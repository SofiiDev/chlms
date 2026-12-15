-- 019: plataforma empresa. Una empresa (organización) tiene responsables que ven el avance de su nómina
-- de empleados en los cursos del campus. Los empleados se cargan por correo; el reporte solo expone
-- avance, promedio, aprobación y último ingreso (nunca respuestas, entregas ni mensajes).
-- Las empresas y sus responsables los da de alta el operador del campus desde el editor SQL (ver README).
begin;

create table if not exists public.organizations(
  id uuid primary key default gen_random_uuid(),
  name text not null check(length(trim(name)) between 1 and 120),
  created_at timestamptz not null default now()
);
create table if not exists public.org_admins(
  org_id uuid not null references public.organizations on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  primary key(org_id,user_id)
);
create table if not exists public.org_members(
  org_id uuid not null references public.organizations on delete cascade,
  email text not null check(email=lower(trim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email)<=200),
  full_name text not null default '' check(length(full_name)<=100),
  area text not null default '' check(length(area)<=80),
  added_at timestamptz not null default now(),
  primary key(org_id,email)
);
create index if not exists org_admins_user on public.org_admins(user_id);

alter table public.organizations enable row level security;
alter table public.org_admins enable row level security;
alter table public.org_members enable row level security;
revoke all on public.organizations,public.org_admins,public.org_members from public,anon,authenticated;
grant select on public.organizations,public.org_admins,public.org_members to authenticated;

create or replace function public.manages_org(oid uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.org_admins where org_id=oid and user_id=(select auth.uid()));
$$;
revoke all on function public.manages_org(uuid) from public,anon;
grant execute on function public.manages_org(uuid) to authenticated;

create policy own_admin_rows on public.org_admins for select to authenticated using(user_id=(select auth.uid()));
create policy managed_orgs on public.organizations for select to authenticated using(public.manages_org(id));
create policy managed_members on public.org_members for select to authenticated using(public.manages_org(org_id));

-- Alta o actualización de un empleado (máximo 5000 por empresa).
create or replace function public.org_add_member(oid uuid, member_email text, member_name text default '', member_area text default '')
returns void language plpgsql security definer set search_path='' as $$
declare mail text:=lower(trim(member_email));
begin
  if not public.manages_org(oid) then raise exception 'No administrás esta empresa'; end if;
  if (select count(*) from public.org_members where org_id=oid)>=5000
     and not exists(select 1 from public.org_members where org_id=oid and email=mail) then
    raise exception 'La empresa ya tiene 5000 empleados cargados';
  end if;
  insert into public.org_members(org_id,email,full_name,area)
  values(oid,mail,left(trim(coalesce(member_name,'')),100),left(trim(coalesce(member_area,'')),80))
  on conflict(org_id,email) do update set
    full_name=case when excluded.full_name<>'' then excluded.full_name else public.org_members.full_name end,
    area=case when excluded.area<>'' then excluded.area else public.org_members.area end;
end $$;

create or replace function public.org_remove_member(oid uuid, member_email text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.manages_org(oid) then raise exception 'No administrás esta empresa'; end if;
  delete from public.org_members where org_id=oid and email=lower(trim(member_email));
end $$;

-- Avance de cada empleado en cada curso en el que está inscripto (una fila sin curso si no tiene ninguno).
create or replace function public.org_report(oid uuid)
returns table(email text, full_name text, area text, has_account boolean, course_id uuid, course_title text,
  enrolled_at timestamptz, total int, done int, average int, approved boolean, last_seen timestamptz)
language plpgsql stable security definer set search_path='' as $$
#variable_conflict use_column
begin
  if not public.manages_org(oid) then raise exception 'No administrás esta empresa'; end if;
  return query
  select m.email, m.full_name, m.area, u.id is not null, c.id, c.title, e.enrolled_at,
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

revoke all on function public.org_add_member(uuid,text,text,text),public.org_remove_member(uuid,text),public.org_report(uuid) from public,anon;
grant execute on function public.org_add_member(uuid,text,text,text),public.org_remove_member(uuid,text),public.org_report(uuid) to authenticated;
commit;
