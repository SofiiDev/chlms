begin;
alter table public.activities add column exercise_mode text check(exercise_mode is null or (exercise_mode in ('pairs','order','blanks') and kind='exercise'));
create function public.publish_drill(cid uuid,unit_name text,heading text,instructions text,style text,items jsonb) returns uuid language plpgsql security invoker set search_path='' as $$
declare aid uuid;
begin
if style is null or style not in ('pairs','order','blanks') then raise exception 'Formato no válido'; end if;
aid:=public.publish_test(cid,unit_name,heading,instructions,'exercise',items);
update public.activities set exercise_mode=style where id=aid;
return aid;
end $$;
grant update(exercise_mode) on public.activities to authenticated;
create function public.check_drill(aid uuid,step_no integer,choice integer) returns boolean language sql stable security definer set search_path='' as $$
select coalesce((select (k.keys->step_no->>'correct')::int=choice from public.activities a join public.answer_keys k on k.activity_id=a.id where a.id=aid and a.kind='exercise' and a.exercise_mode is not null and public.in_course(a.course_id) and step_no>=0 and step_no<jsonb_array_length(k.keys)),false)
$$;
revoke all on function public.publish_drill(uuid,text,text,text,text,jsonb),public.check_drill(uuid,int,int) from public,anon;
grant execute on function public.publish_drill(uuid,text,text,text,text,jsonb),public.check_drill(uuid,int,int) to authenticated;
commit;