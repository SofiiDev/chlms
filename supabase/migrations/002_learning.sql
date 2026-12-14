begin;
alter table public.activities drop constraint activities_kind_check;
alter table public.activities add constraint activities_kind_check check(kind in ('lesson','assignment','exam','practice','exercise','video'));
alter table public.activities add column questions jsonb, add column video_path text;
create table public.answer_keys(activity_id uuid primary key references public.activities on delete cascade, keys jsonb not null);
alter table public.answer_keys enable row level security;
revoke all on public.answer_keys from public,anon,authenticated;
create table public.completions(activity_id uuid references public.activities on delete cascade,student_id uuid default auth.uid() references auth.users on delete cascade,score int,primary key(activity_id,student_id));
alter table public.completions enable row level security;
revoke all on public.completions from public,anon,authenticated;
grant select on public.completions to authenticated;
grant insert(activity_id) on public.completions to authenticated;
create policy view_progress on public.completions for select to authenticated using(student_id=auth.uid() or exists(select 1 from public.activities a where a.id=activity_id and public.teaches(a.course_id)));
create policy finish_reading on public.completions for insert to authenticated with check(student_id=auth.uid() and exists(select 1 from public.activities a where a.id=activity_id and a.kind in ('lesson','video') and public.in_course(a.course_id)));
create function public.publish_test(cid uuid, unit_name text, heading text, instructions text, mode text, items jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid; item jsonb; prompts jsonb:='[]'; solutions jsonb:='[]';
begin
if not public.teaches(cid) or mode not in ('exam','practice','exercise') then raise exception 'Permiso o tipo inválido'; end if;
if items is null or jsonb_typeof(items)<>'array' or jsonb_array_length(items) not between 1 and 30 then raise exception 'Agregá entre 1 y 30 preguntas'; end if;
for item in select value from jsonb_array_elements(items) loop
if coalesce(length(trim(item->>'prompt')),0)=0 or coalesce(jsonb_typeof(item->'options'),'')<>'array' or jsonb_array_length(item->'options') not between 2 and 8 or coalesce(item->>'correct','') !~ '^[0-7]$' or (item->>'correct')::int>=jsonb_array_length(item->'options') then raise exception 'Pregunta incompleta'; end if;
prompts:=prompts||jsonb_build_array(jsonb_build_object('prompt',item->>'prompt','options',item->'options'));
solutions:=solutions||jsonb_build_array(jsonb_build_object('correct',(item->>'correct')::int,'explanation',item->>'explanation'));
end loop;
insert into public.activities(course_id,module,title,body,kind,questions) values(cid,unit_name,heading,instructions,mode,prompts) returning id into result;
insert into public.answer_keys values(result,solutions); return result;
end $$;
create function public.evaluate_test(aid uuid, responses int[], display_name text) returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.activities; solutions jsonb; feedback jsonb:='[]'; hits int:=0; n int; i int; points int; correct boolean;
begin
select * into strict a from public.activities where id=aid;
if auth.uid() is null or not public.in_course(a.course_id) or a.kind not in ('exam','practice','exercise') then raise exception 'Actividad no disponible'; end if;
select keys into strict solutions from public.answer_keys where activity_id=aid;
n:=jsonb_array_length(solutions);
if cardinality(responses) is distinct from n then raise exception 'Respondé todas las preguntas'; end if;
for i in 1..n loop
if responses[i] is null or responses[i]<0 or responses[i]>=jsonb_array_length(a.questions->(i-1)->'options') then raise exception 'Respuesta inválida'; end if;
correct:=responses[i]=(solutions->(i-1)->>'correct')::int;
if correct then hits:=hits+1; end if;
feedback:=feedback||jsonb_build_array(jsonb_build_object('ok',correct,'text',solutions->(i-1)->>'explanation'));
end loop;
points:=round(100.0*hits/n);
if not public.teaches(a.course_id) then
if a.kind='exam' then
insert into public.submissions(activity_id,student_id,student_name,answer,grade,feedback) values(aid,auth.uid(),display_name,(select string_agg((idx::text)||'. '||(a.questions->(idx::int-1)->'options'->>r),E'\n' order by idx) from unnest(responses) with ordinality x(r,idx)),points,hits||' de '||n||' respuestas correctas.');
end if;
insert into public.completions values(aid,auth.uid(),points) on conflict(activity_id,student_id) do update set score=greatest(public.completions.score,excluded.score);
end if;
return jsonb_build_object('score',points,'feedback',feedback);
exception when unique_violation then raise exception 'Este examen ya fue entregado';
end $$;
revoke all on function public.publish_test(uuid,text,text,text,text,jsonb),public.evaluate_test(uuid,int[],text) from public,anon;
grant execute on function public.publish_test(uuid,text,text,text,text,jsonb),public.evaluate_test(uuid,int[],text) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('course-videos','course-videos',false,52428800,array['video/mp4','video/webm']);
create policy upload_course_video on storage.objects for insert to authenticated with check(bucket_id='course-videos' and public.teaches(((storage.foldername(name))[1])::uuid));
create policy watch_course_video on storage.objects for select to authenticated using(bucket_id='course-videos' and public.in_course(((storage.foldername(name))[1])::uuid));
create policy remove_course_video on storage.objects for delete to authenticated using(bucket_id='course-videos' and public.teaches(((storage.foldername(name))[1])::uuid));
grant insert(video_path) on public.activities to authenticated;
alter table public.activities add constraint video_matches_course check(kind<>'video' or (video_path is not null and split_part(video_path,'/',1)=course_id::text));
commit;