-- 015: banco de preguntas. El docente carga más preguntas de las que se toman y cada estudiante
-- recibe N al azar (otra selección en cada recuperatorio). Se corrige solo lo que se le mostró.
begin;
alter table public.activities add column if not exists draw_count integer check (draw_count is null or draw_count between 1 and 500);
grant insert(draw_count),update(draw_count) on public.activities to authenticated;
alter table public.exam_attempts add column if not exists picks int[];

create or replace function public.start_exam(aid uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.activities; c public.courses; att public.exam_attempts; lim timestamptz; nxt int:=1; bank jsonb; total int; sel int[];
begin
select * into a from public.activities where id=aid and kind='exam';
if not found or auth.uid() is null or not public.in_course(a.course_id) then raise exception 'Examen no disponible'; end if;
select prompts into bank from public.exam_items where activity_id=aid;
total:=coalesce(jsonb_array_length(bank),0);
if public.teaches(a.course_id) then
  return jsonb_build_object('items',bank,'started_at',now(),'server_now',now(),'incidents',0,'preview',true,'attempt_no',1,'bank',total,
    'deadline',case when a.time_limit is null then a.due_at else least(now()+make_interval(mins=>a.time_limit),coalesce(a.due_at,'infinity'::timestamptz)) end);
end if;
if a.available_at is not null and now()<a.available_at then raise exception 'El examen todavía no está disponible'; end if;
select * into att from public.exam_attempts where activity_id=aid and student_id=auth.uid() order by attempt_no desc limit 1;
if found and att.submitted_at is null then
  -- Intento en curso: se retoma con el mismo vencimiento y las mismas preguntas.
  return jsonb_build_object('items',public.exam_served(bank,att.picks),'started_at',att.started_at,'deadline',att.deadline,'server_now',now(),'incidents',att.incidents,'attempt_no',att.attempt_no);
end if;
if found then
  select * into c from public.courses where id=a.course_id;
  if att.attempt_no>=1+a.retakes then raise exception 'Ya usaste todos los intentos de este examen'; end if;
  if a.retake_only_failed and coalesce(att.score,0)>=coalesce(c.passing_score,60) then raise exception 'Ya aprobaste este examen: el recuperatorio es solo para quien no aprobó'; end if;
  nxt:=att.attempt_no+1;
end if;
if a.due_at is not null and now()>=a.due_at then raise exception 'El examen ya cerró'; end if;
if a.draw_count is not null and a.draw_count<total then
  select array_agg(i) into sel from (select i from generate_series(0,total-1) i order by random() limit a.draw_count) s;
end if;
lim:=case when a.time_limit is null then a.due_at else least(now()+make_interval(mins=>a.time_limit),coalesce(a.due_at,'infinity'::timestamptz)) end;
insert into public.exam_attempts(activity_id,student_id,deadline,attempt_no,picks) values(aid,auth.uid(),lim,nxt,sel) returning * into att;
return jsonb_build_object('items',public.exam_served(bank,sel),'started_at',att.started_at,'deadline',att.deadline,'server_now',now(),'incidents',0,'attempt_no',nxt);
end $$;

-- Devuelve solo los elementos elegidos del banco (o el banco entero si no hay selección).
create or replace function public.exam_served(bank jsonb, sel int[]) returns jsonb language sql immutable set search_path='' as $$
  select case when sel is null then bank else (select coalesce(jsonb_agg(bank->p order by o),'[]'::jsonb) from unnest(sel) with ordinality u(p,o)) end
$$;
revoke all on function public.exam_served(jsonb,int[]) from public,anon,authenticated;

create or replace function public.evaluate_test(aid uuid, responses int[], display_name text) returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.activities; c public.courses; solutions jsonb; prompts jsonb; feedback jsonb:='[]'; hits int:=0; n int; i int; points int; correct boolean; att public.exam_attempts; teacher boolean; answer text; note text;
begin
select * into strict a from public.activities where id=aid;
if auth.uid() is null or not public.in_course(a.course_id) or a.kind not in ('exam','practice','exercise') then raise exception 'Actividad no disponible'; end if;
teacher:=public.teaches(a.course_id);
if not teacher and a.available_at is not null and now()<a.available_at then raise exception 'La actividad todavía no está disponible'; end if;
select keys into strict solutions from public.answer_keys where activity_id=aid;
prompts:=case when a.kind='exam' then (select e.prompts from public.exam_items e where e.activity_id=aid) else a.questions end;
if a.kind='exam' and not teacher then
  select * into att from public.exam_attempts where activity_id=aid and student_id=auth.uid() and submitted_at is null order by attempt_no desc limit 1 for update;
  if not found then raise exception 'Este examen ya fue entregado o no comenzó'; end if;
  if att.deadline is not null and now()>att.deadline+interval '90 seconds' then raise exception 'El tiempo del examen terminó'; end if;
  -- Banco de preguntas: se corrigen solo las que recibió este intento.
  prompts:=public.exam_served(prompts,att.picks);
  solutions:=public.exam_served(solutions,att.picks);
end if;
n:=jsonb_array_length(solutions);
if cardinality(responses) is distinct from n then raise exception 'Respondé todas las preguntas'; end if;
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
    answer:=(select string_agg(idx::text||'. '||coalesce(left(prompts->(idx::int-1)->>'prompt',120)||' → ','')||case when r=-1 then '(sin responder)' else prompts->(idx::int-1)->'options'->>r end,E'\n' order by idx) from unnest(responses) with ordinality x(r,idx));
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
commit;
