begin;

-- Avance por módulos: el curso puede exigir aprobar cada unidad para desbloquear la siguiente.
alter table public.courses
  add column sequential boolean not null default false,
  add column passing_score integer not null default 60 check (passing_score between 0 and 100),
  add column module_order text[] not null default '{}';
grant insert(sequential,passing_score,module_order),update(sequential,passing_score,module_order) on public.courses to authenticated;

-- Repaso, tarjetas de estudio y tareas con archivo.
alter table public.activities drop constraint activities_kind_check;
alter table public.activities add constraint activities_kind_check check(kind in ('lesson','assignment','exam','practice','exercise','video','resource','cards'));
alter table public.activities
  add column review_id uuid references public.activities on delete set null,
  add column cards jsonb check (cards is null or (jsonb_typeof(cards)='array' and jsonb_array_length(cards) between 1 and 60)),
  add column accepts_files boolean not null default false;
alter table public.activities add constraint cards_match_kind check ((kind='cards')=(cards is not null));
alter table public.activities add constraint review_not_self check (review_id is distinct from id);
grant insert(review_id,cards,accepts_files),update(review_id,cards,accepts_files) on public.activities to authenticated;

alter policy finish_reading on public.completions with check(student_id=auth.uid() and exists(select 1 from public.activities a where a.id=activity_id and a.kind in ('lesson','video','resource','cards') and public.in_course(a.course_id)));

alter table public.enrolments add column enrolled_at timestamptz not null default now();

alter table public.submissions
  add column file_path text,
  add column submitted_at timestamptz not null default now();
alter table public.submissions add constraint submission_file_owner check (file_path is null or (split_part(file_path,'/',2)=activity_id::text and split_part(file_path,'/',3)=student_id::text));
grant insert(file_path) on public.submissions to authenticated;
alter policy submit_assignment on public.submissions with check(student_id=(select auth.uid()) and exists(select 1 from public.activities a where a.id=activity_id and a.kind='assignment' and not public.teaches(a.course_id) and public.in_course(a.course_id) and (a.due_at is null or now()<=a.due_at) and (file_path is null or (a.accepts_files and split_part(file_path,'/',1)=a.course_id::text))));

-- Listado de estudiantes para el panel de calificaciones (solo para el docente del curso).
create function public.course_roster(cid uuid) returns table(student_id uuid,email text,enrolled_at timestamptz) language sql stable security definer set search_path='' as $$
  select e.student_id,u.email::text,e.enrolled_at from public.enrolments e join auth.users u on u.id=e.student_id
  where e.course_id=cid and public.teaches(cid) order by u.email
$$;
revoke all on function public.course_roster(uuid) from public,anon;
grant execute on function public.course_roster(uuid) to authenticated;

-- Las preguntas conservan una imagen opcional guardada en el curso.
create or replace function public.publish_test(cid uuid, unit_name text, heading text, instructions text, mode text, items jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid; item jsonb; prompts jsonb:='[]'; solutions jsonb:='[]';
begin
if not public.teaches(cid) or mode not in ('exam','practice','exercise') then raise exception 'Permiso o tipo inválido'; end if;
if items is null or jsonb_typeof(items)<>'array' or jsonb_array_length(items) not between 1 and 30 then raise exception 'Agregá entre 1 y 30 preguntas'; end if;
for item in select value from jsonb_array_elements(items) loop
if coalesce(length(trim(item->>'prompt')),0)=0 or coalesce(jsonb_typeof(item->'options'),'')<>'array' or jsonb_array_length(item->'options') not between 2 and 8 or coalesce(item->>'correct','') !~ '^[0-7]$' or (item->>'correct')::int>=jsonb_array_length(item->'options') then raise exception 'Pregunta incompleta'; end if;
if item->>'image' is not null and split_part(item->>'image','/',1)<>cid::text then raise exception 'Imagen fuera del curso'; end if;
prompts:=prompts||jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('prompt',item->>'prompt','options',item->'options','image',item->>'image')));
solutions:=solutions||jsonb_build_array(jsonb_build_object('correct',(item->>'correct')::int,'explanation',item->>'explanation'));
end loop;
insert into public.activities(course_id,module,title,body,kind,questions) values(cid,unit_name,heading,instructions,mode,prompts) returning id into result;
insert into public.answer_keys values(result,solutions); return result;
end $$;

-- Imágenes de tarjetas y ejercicios: carpeta = id del curso.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('course-images','course-images',false,5242880,array['image/png','image/jpeg','image/webp','image/gif']);
create policy upload_course_image on storage.objects for insert to authenticated with check(bucket_id='course-images' and public.teaches(((storage.foldername(name))[1])::uuid));
create policy view_course_image on storage.objects for select to authenticated using(bucket_id='course-images' and public.in_course(((storage.foldername(name))[1])::uuid));
create policy remove_course_image on storage.objects for delete to authenticated using(bucket_id='course-images' and public.teaches(((storage.foldername(name))[1])::uuid));

-- Entregables: curso/actividad/estudiante/archivo.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('submissions','submissions',false,20971520,array[
  'application/pdf','application/zip','application/x-zip-compressed','text/plain','image/png','image/jpeg','image/webp',
  'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation']);
create policy upload_submission_file on storage.objects for insert to authenticated with check(bucket_id='submissions' and (storage.foldername(name))[3]=(select auth.uid())::text and public.in_course(((storage.foldername(name))[1])::uuid) and not public.teaches(((storage.foldername(name))[1])::uuid));
create policy read_submission_file on storage.objects for select to authenticated using(bucket_id='submissions' and ((storage.foldername(name))[3]=(select auth.uid())::text or public.teaches(((storage.foldername(name))[1])::uuid)));

-- Calendario: publicación programada, fechas de apertura por unidad y eventos.
alter table public.activities add column available_at timestamptz;
grant insert(available_at),update(available_at) on public.activities to authenticated;
alter table public.courses add column unit_dates jsonb not null default '{}' check (jsonb_typeof(unit_dates)='object');
grant insert(unit_dates),update(unit_dates) on public.courses to authenticated;

create table public.calendar_events(
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses on delete cascade,
  author_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (length(trim(title)) between 1 and 160),
  notes text not null default '' check (length(notes)<=2000),
  starts_at timestamptz not null,
  private boolean not null default true,
  created_at timestamptz not null default now()
);
create index calendar_course on public.calendar_events(course_id,starts_at);
alter table public.calendar_events enable row level security;
revoke all on public.calendar_events from public,anon,authenticated;
grant select,delete on public.calendar_events to authenticated;
grant insert(course_id,title,notes,starts_at,private) on public.calendar_events to authenticated;
create policy see_events on public.calendar_events for select to authenticated using(public.in_course(course_id) and (not private or author_id=(select auth.uid())));
create policy add_event on public.calendar_events for insert to authenticated with check(author_id=(select auth.uid()) and public.in_course(course_id) and (private or public.teaches(course_id)));
create policy remove_event on public.calendar_events for delete to authenticated using(author_id=(select auth.uid()));

-- Foro con hilos: respuestas y temas destacados por el docente.
alter table public.posts add column parent_id uuid references public.posts on delete cascade, add column pinned boolean not null default false;
create index posts_thread on public.posts(parent_id,created_at);
grant insert(parent_id) on public.posts to authenticated;
grant update(pinned) on public.posts to authenticated;
create policy pin_post on public.posts for update to authenticated using(public.teaches(course_id));
create policy moderate_post on public.posts for delete to authenticated using(author_id=(select auth.uid()) or public.teaches(course_id));
grant delete on public.posts to authenticated;

-- Chat privado entre el docente y cada estudiante del curso.
create table public.messages(
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses on delete cascade,
  student_id uuid not null references auth.users on delete cascade,
  sender_id uuid not null default auth.uid() references auth.users on delete cascade,
  body text not null check (length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index messages_thread on public.messages(course_id,student_id,created_at);
alter table public.messages enable row level security;
revoke all on public.messages from public,anon,authenticated;
grant select on public.messages to authenticated;
grant insert(course_id,student_id,body),update(read_at) on public.messages to authenticated;
create policy read_messages on public.messages for select to authenticated using(student_id=(select auth.uid()) or public.teaches(course_id));
create policy send_message on public.messages for insert to authenticated with check(sender_id=(select auth.uid()) and exists(select 1 from public.enrolments e where e.course_id=messages.course_id and e.student_id=messages.student_id) and (student_id=(select auth.uid()) or public.teaches(course_id)));
create policy mark_read on public.messages for update to authenticated using(sender_id<>(select auth.uid()) and (student_id=(select auth.uid()) or public.teaches(course_id)));
alter publication supabase_realtime add table public.messages;

commit;
