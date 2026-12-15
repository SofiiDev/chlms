-- 023: catálogo de cursos para el panel de empresa (requiere 021).
--  · Cada curso puede tener categoría (por ejemplo «Idiomas»), nivel y duración estimada en horas.
--  · org_course_catalog: los cursos que una empresa puede usar en sus planes (inscripción abierta o dictados
--    por el propio responsable) con su presentación y su temario: unidades y títulos de actividades.
--    No expone contenido de las actividades, respuestas ni datos de alumnos.
begin;

alter table public.courses
  add column if not exists category text not null default '' check (length(category)<=60),
  add column if not exists level text not null default '' check (length(level)<=40),
  add column if not exists hours numeric(5,1) check (hours is null or hours between 0.5 and 999);
grant insert(category,level,hours),update(category,level,hours) on public.courses to authenticated;

create or replace function public.org_course_catalog(oid uuid)
returns table(id uuid, title text, summary text, intro text, category text, level text, hours numeric,
              activities int, assessments int, units jsonb)
language plpgsql stable security definer set search_path='' as $$
#variable_conflict use_column
begin
  if not public.manages_org(oid) then raise exception 'No administrás esta empresa'; end if;
  return query
  select c.id, c.title, c.summary, coalesce(c.intro_body,''), c.category, c.level, c.hours,
    (select count(*)::int from public.activities a where a.course_id=c.id),
    (select count(*)::int from public.activities a where a.course_id=c.id and a.kind in ('exam','practice','assignment')),
    coalesce((
      select jsonb_agg(jsonb_build_object('name',m.module,'items',m.items) order by m.ord)
      from (
        select a.module,
          min(coalesce(array_position(c.module_order,a.module),100000+a.position)) as ord,
          jsonb_agg(jsonb_build_object('title',a.title,'kind',a.kind) order by a.position,a.created_at) as items
        from public.activities a where a.course_id=c.id group by a.module
      ) m),'[]'::jsonb)
  from public.courses c
  where c.enrol_mode='open' or c.owner_id=(select auth.uid())
  order by c.category, c.title;
end $$;

revoke all on function public.org_course_catalog(uuid) from public,anon;
grant execute on function public.org_course_catalog(uuid) to authenticated;
commit;
