-- Recuperatorios: varios intentos por examen, cada uno con su tiempo, incidentes y nota.
begin;

-- Configuración por examen.
alter table public.activities
  add column if not exists retakes integer not null default 0 check (retakes between 0 and 5),
  add column if not exists retake_only_failed boolean not null default true;
grant insert(retakes,retake_only_failed),update(retakes,retake_only_failed) on public.activities to authenticated;

-- Un registro por intento (1 = examen, 2+ = recuperatorios).
alter table public.exam_attempts add column if not exists attempt_no integer not null default 1;
alter table public.exam_attempts add column if not exists score integer;
alter table public.exam_attempts drop constraint if exists exam_attempts_pkey;
alter table public.exam_attempts add primary key(activity_id,student_id,attempt_no);
update public.exam_attempts t set score=s.grade from public.submissions s
  where s.activity_id=t.activity_id and s.student_id=t.student_id and t.score is null and t.submitted_at is not null;

create or replace function public.start_exam(aid uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.activities; c public.courses; att public.exam_attempts; lim timestamptz; nxt int:=1;
begin
select * into a from public.activities where id=aid and kind='exam';
if not found or auth.uid() is null or not public.in_course(a.course_id) then raise exception 'Examen no disponible'; end if;
if public.teaches(a.course_id) then
  return jsonb_build_object('items',(select prompts from public.exam_items where activity_id=aid),'started_at',now(),'server_now',now(),'incidents',0,'preview',true,'attempt_no',1,
    'deadline',case when a.time_limit is null then a.due_at else least(now()+make_interval(mins=>a.time_limit),coalesce(a.due_at,'infinity'::timestamptz)) end);
end if;
if a.available_at is not null and now()<a.available_at then raise exception 'El examen todavía no está disponible'; end if;
select * into att from public.exam_attempts where activity_id=aid and student_id=auth.uid() order by attempt_no desc limit 1;
if found and att.submitted_at is null then
  -- Intento en curso: se retoma con el mismo vencimiento.
  return jsonb_build_object('items',(select prompts from public.exam_items where activity_id=aid),'started_at',att.started_at,'deadline',att.deadline,'server_now',now(),'incidents',att.incidents,'attempt_no',att.attempt_no);
end if;
if found then
  select * into c from public.courses where id=a.course_id;
  if att.attempt_no>=1+a.retakes then raise exception 'Ya usaste todos los intentos de este examen'; end if;
  if a.retake_only_failed and coalesce(att.score,0)>=coalesce(c.passing_score,60) then raise exception 'Ya aprobaste este examen: el recuperatorio es solo para quien no aprobó'; end if;
  nxt:=att.attempt_no+1;
end if;
if a.due_at is not null and now()>=a.due_at then raise exception 'El examen ya cerró'; end if;
lim:=case when a.time_limit is null then a.due_at else least(now()+make_interval(mins=>a.time_limit),coalesce(a.due_at,'infinity'::timestamptz)) end;
insert into public.exam_attempts(activity_id,student_id,deadline,attempt_no) values(aid,auth.uid(),lim,nxt) returning * into att;
return jsonb_build_object('items',(select prompts from public.exam_items where activity_id=aid),'started_at',att.started_at,'deadline',att.deadline,'server_now',now(),'incidents',0,'attempt_no',nxt);
end $$;

create or replace function public.log_exam_event(aid uuid, what text) returns jsonb language plpgsql security definer set search_path='' as $$
declare att public.exam_attempts; lim int;
begin
update public.exam_attempts set incidents=incidents+case when coalesce(what,'') like 'fuera:%' then 0 else 1 end,
  log=case when jsonb_array_length(log)<200 then log||jsonb_build_array(jsonb_build_object('at',now(),'kind',left(coalesce(what,'?'),40))) else log end
  where activity_id=aid and student_id=auth.uid() and submitted_at is null returning * into att;
select max_incidents into lim from public.activities where id=aid;
return jsonb_build_object('incidents',coalesce(att.incidents,0),'limit',lim);
end $$;

create or replace function public.evaluate_test(aid uuid, responses int[], display_name text) returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.activities; c public.courses; solutions jsonb; prompts jsonb; feedback jsonb:='[]'; hits int:=0; n int; i int; points int; correct boolean; att public.exam_attempts; teacher boolean; answer text; note text;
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
  select * into att from public.exam_attempts where activity_id=aid and student_id=auth.uid() and submitted_at is null order by attempt_no desc limit 1 for update;
  if not found then raise exception 'Este examen ya fue entregado o no comenzó'; end if;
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
    update public.exam_attempts set submitted_at=now(),score=points where activity_id=aid and student_id=auth.uid() and attempt_no=att.attempt_no;
    answer:=(select string_agg(idx::text||'. '||case when r=-1 then '(sin responder)' else prompts->(idx::int-1)->'options'->>r end,E'\n' order by idx) from unnest(responses) with ordinality x(r,idx));
    note:=case when att.attempt_no>1 then 'Recuperatorio '||(att.attempt_no-1)||': ' else '' end
      ||hits||' de '||n||' respuestas correctas.'||case when att.incidents>0 then ' Incidentes registrados: '||att.incidents||'.' else '' end
      ||case when att.attempt_no>1 then ' Se conserva la mejor nota.' else '' end;
    insert into public.submissions(activity_id,student_id,student_name,answer,grade,feedback)
      values(aid,auth.uid(),coalesce(nullif(trim(display_name),''),'Estudiante'),answer,points,note)
    on conflict(activity_id,student_id) do update
      set answer=excluded.answer,feedback=excluded.feedback,submitted_at=now(),
          grade=greatest(coalesce(public.submissions.grade,0),excluded.grade);
    if att.attempt_no>1 then
      select * into c from public.courses where id=a.course_id;
      insert into public.notifications(user_id,course_id,activity_id,student_id,kind,title,body)
      values(c.owner_id,c.id,a.id,auth.uid(),'exam','Recuperatorio rendido: '||a.title,
        coalesce(nullif(trim(display_name),''),'Estudiante')||' · '||c.title||' · '||points||' / 100');
    end if;
  end if;
  insert into public.completions values(aid,auth.uid(),points) on conflict(activity_id,student_id) do update set score=greatest(public.completions.score,excluded.score);
end if;
return jsonb_build_object('score',points,'feedback',feedback,'attempt_no',coalesce(att.attempt_no,1));
end $$;

-- El aviso "Tu entrega fue corregida" solo sale cuando corrige el docente (no en la nota automática del recuperatorio).
create or replace function public.notify_submission() returns trigger language plpgsql security definer set search_path='' as $$
declare a public.activities; c public.courses;
begin
select * into a from public.activities where id=new.activity_id;
select * into c from public.courses where id=a.course_id;
if tg_op='INSERT' then
  insert into public.notifications(user_id,course_id,activity_id,student_id,kind,title,body)
  values(c.owner_id,c.id,a.id,new.student_id,case when a.kind='exam' then 'exam' else 'submission' end,
    case when a.kind='exam' then 'Examen rendido: ' else 'Nueva entrega para corregir: ' end||a.title,
    new.student_name||' · '||c.title||case when new.file_path is not null then ' · con archivo adjunto' else '' end);
elsif (new.grade is distinct from old.grade or new.feedback is distinct from old.feedback) and auth.uid() is distinct from new.student_id then
  insert into public.notifications(user_id,course_id,activity_id,student_id,kind,title,body)
  values(new.student_id,c.id,a.id,new.student_id,'graded','Tu entrega fue corregida: '||a.title,
    coalesce(new.grade::text||' / 100','')||case when new.feedback is not null and length(new.feedback)>0 then ' · con devolución' else '' end);
end if;
return new;
end $$;

commit;
