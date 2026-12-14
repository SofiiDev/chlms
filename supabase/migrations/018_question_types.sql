-- 018: tipos de pregunta para exámenes y autoevaluaciones.
--   single  → una opción correcta (también «Verdadero o falso»)
--   multi   → varias opciones correctas (hay que marcar exactamente esas)
--   fill    → completar la frase (huecos con una o más respuestas aceptadas)
--   Las opciones pueden tener imagen (option_images).
-- Las respuestas correctas siguen guardadas aparte (answer_keys) y se corrige en el servidor.
-- Las preguntas ya cargadas (sin «type») son «single» y funcionan igual que antes.
begin;

create or replace function public.norm_answer(t text) returns text language sql immutable set search_path='' as $$
  -- sin distinguir mayúsculas, espacios de más ni tildes (la ñ sí cuenta)
  select translate(lower(regexp_replace(btrim(coalesce(t,'')),'\s+',' ','g')),'áéíóúüàèìòùâêîôûäëïö','aeiouuaeiouaeiouaeio')
$$;

create or replace function public.split_items(cid uuid,items jsonb,out prompts jsonb,out solutions jsonb) language plpgsql immutable set search_path='' as $$
declare item jsonb; kind text; opts jsonb; imgs jsonb; corr jsonb; segs jsonb; ans jsonb; len int; k int; n int:=0; picked int[];
begin
prompts:='[]';solutions:='[]';
if items is null or jsonb_typeof(items)<>'array' or jsonb_array_length(items) not between 1 and 30 then raise exception 'Agregá entre 1 y 30 preguntas'; end if;
for item in select value from jsonb_array_elements(items) loop
  n:=n+1;
  if jsonb_typeof(item)<>'object' then raise exception 'Pregunta % inválida',n; end if;
  kind:=coalesce(item->>'type','single');
  if kind not in ('single','multi','fill') then raise exception 'Pregunta %: tipo no válido',n; end if;
  if coalesce(length(btrim(item->>'prompt')),0)=0 or length(item->>'prompt')>2000 then raise exception 'Pregunta %: falta el enunciado',n; end if;
  if item->>'image' is not null and split_part(item->>'image','/',1)<>cid::text then raise exception 'Imagen fuera del curso'; end if;
  if kind in ('single','multi') then
    opts:=item->'options';
    if coalesce(jsonb_typeof(opts),'')<>'array' or jsonb_array_length(opts) not between 2 and 8 then raise exception 'Pregunta %: se admiten entre 2 y 8 opciones',n; end if;
    len:=jsonb_array_length(opts);
    imgs:=case when jsonb_typeof(item->'option_images')='array' then item->'option_images' else null end;
    if imgs is not null and jsonb_array_length(imgs)<>len then raise exception 'Pregunta %: imágenes de opciones inválidas',n; end if;
    for k in 0..len-1 loop
      if jsonb_typeof(opts->k)<>'string' or length(opts->>k)>500 then raise exception 'Pregunta %: opción inválida',n; end if;
      if imgs is not null and jsonb_typeof(imgs->k) not in ('string','null') then raise exception 'Pregunta %: imagen inválida',n; end if;
      if imgs is not null and jsonb_typeof(imgs->k)='string' and split_part(imgs->>k,'/',1)<>cid::text then raise exception 'Imagen fuera del curso'; end if;
      if length(btrim(opts->>k))=0 and (imgs is null or jsonb_typeof(imgs->k)<>'string') then raise exception 'Pregunta %: hay una opción vacía',n; end if;
    end loop;
    if kind='single' then
      if coalesce(item->>'correct','') !~ '^[0-7]$' or (item->>'correct')::int>=len then raise exception 'Pregunta %: marcá la opción correcta',n; end if;
      corr:=to_jsonb((item->>'correct')::int);
    else
      if coalesce(jsonb_typeof(item->'correct'),'')<>'array' or jsonb_array_length(item->'correct') not between 1 and len then raise exception 'Pregunta %: marcá las opciones correctas',n; end if;
      if exists(select 1 from jsonb_array_elements(item->'correct') x where jsonb_typeof(x)<>'number' or x::text !~ '^[0-7]$' or x::text::int>=len) then raise exception 'Pregunta %: opciones correctas inválidas',n; end if;
      select array_agg(distinct x::text::int order by x::text::int) into picked from jsonb_array_elements(item->'correct') x;
      corr:=to_jsonb(picked);
    end if;
    prompts:=prompts||jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('type',case when kind='multi' then 'multi' end,'prompt',item->>'prompt','options',opts,'image',item->>'image','option_images',imgs)));
    solutions:=solutions||jsonb_build_array(jsonb_build_object('correct',corr,'explanation',item->>'explanation'));
  else
    segs:=item->'segments';ans:=item->'answers';
    if coalesce(jsonb_typeof(segs),'')<>'array' or coalesce(jsonb_typeof(ans),'')<>'array' or jsonb_array_length(ans) not between 1 and 10 or jsonb_array_length(segs)<>jsonb_array_length(ans)+1 then raise exception 'Pregunta %: marcá los huecos entre corchetes',n; end if;
    if exists(select 1 from jsonb_array_elements(segs) s where jsonb_typeof(s)<>'string' or length(s#>>'{}')>2000) then raise exception 'Pregunta %: texto inválido',n; end if;
    if exists(select 1 from jsonb_array_elements(ans) a where jsonb_typeof(a)<>'array' or jsonb_array_length(a) not between 1 and 10
       or exists(select 1 from jsonb_array_elements(a) v where jsonb_typeof(v)<>'string' or length(btrim(v#>>'{}'))=0 or length(v#>>'{}')>200)) then raise exception 'Pregunta %: hay un hueco sin respuesta',n; end if;
    prompts:=prompts||jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('type','fill','prompt',item->>'prompt','segments',segs,'image',item->>'image')));
    solutions:=solutions||jsonb_build_array(jsonb_build_object('answers',ans,'explanation',item->>'explanation'));
  end if;
end loop;
end $$;
revoke all on function public.split_items(uuid,jsonb) from public,anon,authenticated;

-- Corrige respuestas de cualquier tipo. answers: un elemento por pregunta
-- (número para «single», lista de números para «multi», lista de textos para «fill»; null = sin responder).
create or replace function public.evaluate_answers(aid uuid, answers jsonb, display_name text) returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.activities; c public.courses; solutions jsonb; prompts jsonb; feedback jsonb:='[]'; hits int:=0; n int; i int; points int; correct boolean;
  att public.exam_attempts; teacher boolean; answer text; note text; q jsonb; s jsonb; r jsonb; kind text; len int; shown text; lines text[]:='{}'; picked int[];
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
  prompts:=public.exam_served(prompts,att.picks);
  solutions:=public.exam_served(solutions,att.picks);
end if;
n:=jsonb_array_length(solutions);
if jsonb_typeof(answers) is distinct from 'array' or jsonb_array_length(answers)<>n then raise exception 'Respondé todas las preguntas'; end if;
for i in 0..n-1 loop
  q:=prompts->i;s:=solutions->i;r:=answers->i;kind:=coalesce(q->>'type','single');correct:=false;
  if r is null or jsonb_typeof(r)='null' or (jsonb_typeof(r)='array' and jsonb_array_length(r)=0) then
    if a.kind<>'exam' then raise exception 'Respondé todas las preguntas'; end if;
    shown:='(sin responder)';
  elsif kind='single' then
    len:=jsonb_array_length(q->'options');
    if jsonb_typeof(r)<>'number' or r::text !~ '^[0-7]$' or r::text::int>=len then raise exception 'Respuesta inválida'; end if;
    correct:=r::text::int=(s->>'correct')::int;
    shown:=coalesce(nullif(q->'options'->>(r::text::int),''),'Imagen '||(r::text::int+1));
  elsif kind='multi' then
    len:=jsonb_array_length(q->'options');
    if jsonb_typeof(r)<>'array' or exists(select 1 from jsonb_array_elements(r) x where jsonb_typeof(x)<>'number' or x::text !~ '^[0-7]$' or x::text::int>=len) then raise exception 'Respuesta inválida'; end if;
    select array_agg(distinct x::text::int order by x::text::int) into picked from jsonb_array_elements(r) x;
    correct:=to_jsonb(picked)=s->'correct';
    select string_agg(coalesce(nullif(q->'options'->>p,''),'Imagen '||(p+1)),' + ' order by p) into shown from unnest(picked) p;
  else
    len:=jsonb_array_length(s->'answers');
    if jsonb_typeof(r)<>'array' or jsonb_array_length(r)<>len or exists(select 1 from jsonb_array_elements(r) x where jsonb_typeof(x) not in ('string','null') or length(x#>>'{}')>200) then raise exception 'Respuesta inválida'; end if;
    correct:=not exists(select 1 from generate_series(0,len-1) k
      where not exists(select 1 from jsonb_array_elements_text(s->'answers'->k) ok where public.norm_answer(ok)=public.norm_answer(r->>k)));
    select string_agg(coalesce(nullif(btrim(r->>k),''),'—'),' / ' order by k) into shown from generate_series(0,len-1) k;
  end if;
  if correct then hits:=hits+1; end if;
  feedback:=feedback||jsonb_build_array(jsonb_build_object('ok',correct,'text',s->>'explanation'));
  lines:=lines||((i+1)::text||'. '||coalesce(left(q->>'prompt',120)||' → ','')||shown);
end loop;
points:=round(100.0*hits/n);
if not teacher then
  if a.kind='exam' then
    update public.exam_attempts set submitted_at=now(),score=points where activity_id=aid and student_id=auth.uid() and attempt_no=att.attempt_no;
    answer:=array_to_string(lines,E'\n');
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
revoke all on function public.evaluate_answers(uuid,jsonb,text) from public,anon;
grant execute on function public.evaluate_answers(uuid,jsonb,text) to authenticated;

-- La versión anterior (solo números) pasa a usar la nueva: -1 = sin responder.
create or replace function public.evaluate_test(aid uuid, responses int[], display_name text) returns jsonb language sql security definer set search_path='' as $$
  select public.evaluate_answers(aid,
    coalesce((select jsonb_agg(case when r=-1 then 'null'::jsonb else to_jsonb(r) end order by o) from unnest(responses) with ordinality u(r,o)),'[]'::jsonb),
    display_name)
$$;
commit;
