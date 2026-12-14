begin;

-- Todas las tareas aceptan un archivo adjunto (PDF, Word, etc.), también las creadas antes de la migración 005.
update public.activities set accepts_files=true where kind='assignment';
alter table public.activities alter column accepts_files set default true;

alter policy submit_assignment on public.submissions with check(
  student_id=(select auth.uid())
  and exists(select 1 from public.activities a where a.id=activity_id and a.kind='assignment'
    and not public.teaches(a.course_id) and public.in_course(a.course_id)
    and (a.due_at is null or now()<=a.due_at)
    and (file_path is null or split_part(file_path,'/',1)=a.course_id::text)));

commit;
