begin;

-- ===== Edición total del curso =====
alter table public.activities
  add column position integer not null default 0,
  add column attachments jsonb not null default '[]' check (jsonb_typeof(attachments)='array' and jsonb_array_length(attachments)<=20),
  add column video_gate boolean not null default true,
  add column time_limit integer check (time_limit is null or time_limit between 1 and 600),
  add column max_incidents integer not null default 3 check (max_incidents between 0 and 50),
  add column require_fullscreen boolean not null default false,
  add column shuffle_items boolean not null default true,
  add column question_count integer;
grant insert(position,attachments,video_gate,time_limit,max_incidents,require_fullscreen,shuffle_items),
      update(position,attachments,video_gate,time_limit,max_incidents,require_fullscreen,shuffle_items) on public.activities to authenticated;
create index activities_order on public.activities(course_id,position,created_at);

grant delete on public.activities to authenticated;
create policy remove_activity on public.activities for delete to authenticated using(public.teaches(course_id));
grant delete on public.courses to authenticated;
create policy remove_course on public.courses for delete to authenticated using(owner_id=(select auth.uid()));

-- Material descargable del curso (PDF, Word, presentaciones…). Carpeta = id del curso.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('course-files','course-files',false,52428800,array[
  'application/pdf','application/zip','application/x-zip-compressed','text/plain','text/csv','image/png','image/jpeg','image/webp','image/gif','audio/mpeg',
  'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation']);
create policy upload_course_file on storage.objects for insert to authenticated with check(bucket_id='course-files' and public.teaches(((storage.foldername(name))[1])::uuid));
create policy read_course_file on storage.objects for select to authenticated using(bucket_id='course-files' and public.in_course(((storage.foldername(name))[1])::uuid));
create policy remove_course_file on storage.objects for delete to authenticated using(bucket_id='course-files' and public.teaches(((storage.foldername(name))[1])::uuid));

-- ===== Exámenes protegidos =====
-- Las preguntas de los exámenes ya no viajan con la actividad: se entregan al comenzar el intento.
create table public.exam_items(activity_id uuid primary key references public.activities on delete cascade, prompts jsonb not null);
alter table public.exam_items enable row level security;
revoke all on public.exam_items from public,anon,authenticated;
insert into public.exam_items select id,questions from public.activities where kind='exam' and questions is not null;
update public.activities set question_count=jsonb_array_length(questions) where questions is not null;
update public.activities set questions=null where kind='exam';

create table public.exam_attempts(
  activity_id uuid references public.activities on delete cascade,
  student_id uuid references auth.users on delete cascade,
  started_at timestamptz not null default now(),
  deadline timestamptz,
  submitted_at timestamptz,
  incidents integer not null default 0,
  log jsonb not null default '[]',
  primary key(activity_id,student_id)
);
alter table public.exam_attempts enable row level security;
revoke all on public.exam_attempts from public,anon,authenticated;
grant select on public.exam_attempts to authenticated;
create policy see_attempts on public.exam_attempts for select to authenticated using(student_id=(select auth.uid()) or exists(select 1 from public.activities a where a.id=activity_id and public.teaches(a.course_id)));

-- Valida y separa preguntas y respuestas correctas.
create function public.split_items(cid uuid,items jsonb,out prompts jsonb,out solutions jsonb) language plpgsql immutable set search_path='' as $$
declare item jsonb;
begin
prompts:='[]';solutions:='[]';
if items is null or jsonb_typeof(items)<>'array' or jsonb_array_length(items) not between 1 and 30 then raise exception 'Agregá entre 1 y 30 preguntas'; end if;
for item in select value from jsonb_array_elements(items) loop
if coalesce(length(trim(item->>'prompt')),0)=0 or coalesce(jsonb_typeof(item->'options'),'')<>'array' or jsonb_array_length(item->'options') not between 2 and 8 or coalesce(item->>'correct','') !~ '^[0-7]$' or (item->>'correct')::int>=jsonb_array_length(item->'options') then raise exception 'Pregunta incompleta'; end if;
if item->>'image' is not null and split_part(item->>'image','/',1)<>cid::text then raise exception 'Imagen fuera del curso'; end if;
prompts:=prompts||jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('prompt',item->>'prompt','options',item->'options','image',item->>'image')));
solutions:=solutions||jsonb_build_array(jsonb_build_object('correct',(item->>'correct')::int,'explanation',item->>'explanation'));
end loop;
end $$;

create or replace function public.publish_test(cid uuid, unit_name text, heading text, instructions text, mode text, items jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid; p jsonb; s jsonb;
begin
if not public.teaches(cid) or mode not in ('exam','practice','exercise') then raise exception 'Permiso o tipo inválido'; end if;
select x.prompts,x.solutions into p,s from public.split_items(cid,items) x;
insert into public.activities(course_id,module,title,body,kind,questions,question_count,position)
  values(cid,unit_name,heading,instructions,mode,case when mode='exam' then null else p end,jsonb_array_length(p),
         coalesce((select max(position)+1 from public.activities where course_id=cid and module=unit_name),0))
  returning id into result;
if mode='exam' then insert into public.exam_items values(result,p); end if;
insert into public.answer_keys values(result,s); return result;
end $$;

-- El docente puede reescribir las preguntas de cualquier evaluación o ejercicio.
create function public.update_test(aid uuid, items jsonb, style text default null) returns void language plpgsql security definer set search_path='' as $$
declare a public.activities; p jsonb; s jsonb;
begin
select * into strict a from public.activities where id=aid;
if not public.teaches(a.course_id) or a.kind not in ('exam','practice','exercise') then raise exception 'Permiso inválido'; end if;
if style is not null and (a.kind<>'exercise' or style not in ('pairs','order','blanks')) then raise exception 'Formato no válido'; end if;
select x.prompts,x.solutions into p,s from public.split_items(a.course_id,items) x;
if a.kind='exam' then
  insert into public.exam_items values(aid,p) on conflict(activity_id) do update set prompts=excluded.prompts;
  update public.activities set question_count=jsonb_array_length(p) where id=aid;
else
  update public.activities set questions=p,question_count=jsonb_array_length(p),exercise_mode=coalesce(style,exercise_mode) where id=aid;
end if;
update public.answer_keys set keys=s where activity_id=aid;
end $$;

-- Preguntas con sus respuestas, solo para el docente (para editarlas).
create function public.test_items(aid uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a public.activities; p jsonb; s jsonb;
begin
select * into strict a from public.activities where id=aid;
if not public.teaches(a.course_id) then raise exception 'Permiso inválido'; end if;
p:=case when a.kind='exam' then (select prompts from public.exam_items where activity_id=aid) else a.questions end;
select keys into s from public.answer_keys where activity_id=aid;
return (select jsonb_agg(p->(i-1)||coalesce(s->(i-1),'{}')) from generate_series(1,jsonb_array_length(p)) i);
end $$;

create function public.start_exam(aid uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.activities; att public.exam_attempts; lim timestamptz;
begin
select * into a from public.activities where id=aid and kind='exam';
if not found or auth.uid() is null or not public.in_course(a.course_id) then raise exception 'Examen no disponible'; end if;
if public.teaches(a.course_id) then
  return jsonb_build_object('items',(select prompts from public.exam_items where activity_id=aid),'started_at',now(),'server_now',now(),'incidents',0,'preview',true,
    'deadline',case when a.time_limit is null then null else now()+make_interval(mins=>a.time_limit) end);
end if;
if a.available_at is not null and now()<a.available_at then raise exception 'El examen todavía no está disponible'; end if;
select * into att from public.exam_attempts where activity_id=aid and student_id=auth.uid();
if found and att.submitted_at is not null then raise exception 'Este examen ya fue entregado'; end if;
if not found then
  if a.due_at is not null and now()>=a.due_at then raise exception 'El examen ya cerró'; end if;
  lim:=case when a.time_limit is null then a.due_at else least(now()+make_interval(mins=>a.time_limit),coalesce(a.due_at,'infinity'::timestamptz)) end;
  insert into public.exam_attempts(activity_id,student_id,deadline) values(aid,auth.uid(),lim) returning * into att;
end if;
return jsonb_build_object('items',(select prompts from public.exam_items where activity_id=aid),'started_at',att.started_at,'deadline',att.deadline,'server_now',now(),'incidents',att.incidents);
end $$;

-- Registra salidas de pestaña, pérdida de foco, salida de pantalla completa, etc.
create function public.log_exam_event(aid uuid, what text) returns jsonb language plpgsql security definer set search_path='' as $$
declare att public.exam_attempts; lim int;
begin
update public.exam_attempts set incidents=incidents+1,
  log=case when jsonb_array_length(log)<200 then log||jsonb_build_array(jsonb_build_object('at',now(),'kind',left(coalesce(what,'?'),40))) else log end
  where activity_id=aid and student_id=auth.uid() and submitted_at is null returning * into att;
select max_incidents into lim from public.activities where id=aid;
return jsonb_build_object('incidents',coalesce(att.incidents,0),'limit',lim);
end $$;

-- Permite que un estudiante rinda de nuevo (borra intento, entrega y nota).
create function public.reset_exam(aid uuid, sid uuid) returns void language plpgsql security definer set search_path='' as $$
begin
if not exists(select 1 from public.activities a where a.id=aid and public.teaches(a.course_id)) then raise exception 'Permiso inválido'; end if;
delete from public.exam_attempts where activity_id=aid and student_id=sid;
delete from public.submissions where activity_id=aid and student_id=sid;
delete from public.completions where activity_id=aid and student_id=sid;
end $$;

create or replace function public.evaluate_test(aid uuid, responses int[], display_name text) returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.activities; solutions jsonb; prompts jsonb; feedback jsonb:='[]'; hits int:=0; n int; i int; points int; correct boolean; att public.exam_attempts; teacher boolean;
begin
select * into strict a from public.activities where id=aid;
if auth.uid() is null or not public.in_course(a.course_id) or a.kind not in ('exam','practice','exercise') then raise exception 'Actividad no disponible'; end if;
teacher:=public.teaches(a.course_id);
if not teacher and a.available_at is not null and now()<a.available_at then raise exception 'La actividad todavía no está disponible'; end if;
select keys into strict solutions from public.answer_keys where activity_id=aid;
prompts:=case when a.kind='exam' then (select e.prompts from public.exam_items e where e.activity_id=aid) else a.questions end;
n:=jsonb_array_length(solutions);
if cardinality(responses) is distinct from n then raise exception 'Respondé todas las preguntas'; end if;
if a.kind='exam' and not teacher then
  select * into att from public.exam_attempts where activity_id=aid and student_id=auth.uid() for update;
  if not found then raise exception 'Primero comenzá el examen'; end if;
  if att.submitted_at is not null then raise exception 'Este examen ya fue entregado'; end if;
  if att.deadline is not null and now()>att.deadline+interval '90 seconds' then raise exception 'El tiempo del examen terminó'; end if;
end if;
for i in 1..n loop
  if responses[i] is null or responses[i]<-1 or responses[i]>=jsonb_array_length(prompts->(i-1)->'options') or (responses[i]=-1 and a.kind<>'exam') then raise exception 'Respuesta inválida'; end if;
  correct:=responses[i]=(solutions->(i-1)->>'correct')::int;
  if correct then hits:=hits+1; end if;
  feedback:=feedback||jsonb_build_array(jsonb_build_object('ok',correct,'text',solutions->(i-1)->>'explanation'));
end loop;
points:=round(100.0*hits/n);
if not teacher then
  if a.kind='exam' then
    update public.exam_attempts set submitted_at=now() where activity_id=aid and student_id=auth.uid();
    insert into public.submissions(activity_id,student_id,student_name,answer,grade,feedback)
      values(aid,auth.uid(),coalesce(nullif(trim(display_name),''),'Estudiante'),
        (select string_agg(idx::text||'. '||case when r=-1 then '(sin responder)' else prompts->(idx::int-1)->'options'->>r end,E'\n' order by idx) from unnest(responses) with ordinality x(r,idx)),
        points,hits||' de '||n||' respuestas correctas.'||case when att.incidents>0 then ' Incidentes registrados: '||att.incidents||'.' else '' end);
  end if;
  insert into public.completions values(aid,auth.uid(),points) on conflict(activity_id,student_id) do update set score=greatest(public.completions.score,excluded.score);
end if;
return jsonb_build_object('score',points,'feedback',feedback);
exception when unique_violation then raise exception 'Este examen ya fue entregado';
end $$;

revoke all on function public.split_items(uuid,jsonb),public.update_test(uuid,jsonb,text),public.test_items(uuid),public.start_exam(uuid),public.log_exam_event(uuid,text),public.reset_exam(uuid,uuid) from public,anon;
grant execute on function public.update_test(uuid,jsonb,text),public.test_items(uuid),public.start_exam(uuid),public.log_exam_event(uuid,text),public.reset_exam(uuid,uuid) to authenticated;

-- ===== Notificaciones =====
create table public.notifications(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  course_id uuid references public.courses on delete cascade,
  activity_id uuid references public.activities on delete cascade,
  student_id uuid references auth.users on delete set null,
  kind text not null,
  title text not null,
  body text not null default '',
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_user on public.notifications(user_id,created_at desc);
alter table public.notifications enable row level security;
revoke all on public.notifications from public,anon,authenticated;
grant select,delete on public.notifications to authenticated;
grant update(read_at) on public.notifications to authenticated;
create policy own_notifications on public.notifications for select to authenticated using(user_id=(select auth.uid()));
create policy read_notifications on public.notifications for update to authenticated using(user_id=(select auth.uid()));
create policy clear_notifications on public.notifications for delete to authenticated using(user_id=(select auth.uid()));

-- Aviso al docente por cada entrega (tareas y exámenes) y al estudiante cuando recibe la corrección.
create function public.notify_submission() returns trigger language plpgsql security definer set search_path='' as $$
declare a public.activities; c public.courses;
begin
select * into a from public.activities where id=new.activity_id;
select * into c from public.courses where id=a.course_id;
if tg_op='INSERT' then
  insert into public.notifications(user_id,course_id,activity_id,student_id,kind,title,body)
  values(c.owner_id,c.id,a.id,new.student_id,case when a.kind='exam' then 'exam' else 'submission' end,
    case when a.kind='exam' then 'Examen rendido: ' else 'Nueva entrega para corregir: ' end||a.title,
    new.student_name||' · '||c.title||case when new.file_path is not null then ' · con archivo adjunto' else '' end);
elsif new.grade is distinct from old.grade or new.feedback is distinct from old.feedback then
  insert into public.notifications(user_id,course_id,activity_id,student_id,kind,title,body)
  values(new.student_id,c.id,a.id,new.student_id,'graded','Tu entrega fue corregida: '||a.title,
    coalesce(new.grade::text||' / 100','')||case when new.feedback is not null and length(new.feedback)>0 then ' · con devolución' else '' end);
end if;
return new;
end $$;
create trigger submissions_notify after insert or update of grade,feedback on public.submissions for each row execute function public.notify_submission();

alter publication supabase_realtime add table public.notifications;

commit;
