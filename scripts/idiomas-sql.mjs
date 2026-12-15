// Genera supabase/seed/cursos_idiomas.sql a partir de content/idiomas.js.
// Uso: node scripts/idiomas-sql.mjs
import {writeFileSync} from 'node:fs';
import {LANGUAGE_COURSES} from '../content/idiomas.js';

const lit=s=>"'"+String(s).replace(/'/g,"''")+"'";
const json=v=>lit(JSON.stringify(v))+'::jsonb';
const arr=xs=>'array['+xs.map(lit).join(',')+']::text[]';
const L=[];
L.push(`-- Cursos de idiomas para Cheap LMS (generado por scripts/idiomas-sql.mjs: no editar a mano).
-- Requiere las migraciones hasta la 023. Pegalo en el editor SQL de Supabase,
-- cambiá el correo de la línea «docente» por el de la cuenta docente que va a dictar los cursos y ejecutalo.
-- Se puede correr más de una vez: si ese docente ya tiene un curso con el mismo título, lo saltea.
do $$
declare
  docente text := 'CAMBIAR@correo-del-docente.com';
  uid uuid; cid uuid; aid uuid; p jsonb; s jsonb; n int := 0;
begin
  select id into uid from auth.users where lower(email)=lower(trim(docente));
  if uid is null then raise exception 'No hay ninguna cuenta con el correo %: cambiá la variable docente', docente; end if;
  if not exists(select 1 from public.teachers t where t.user_id=uid) then raise exception 'La cuenta % no es docente del campus', docente; end if;`);
for(const c of LANGUAGE_COURSES){
  L.push(`
  -- ${c.title}
  if not exists(select 1 from public.courses where owner_id=uid and title=${lit(c.title)}) then
    insert into public.courses(owner_id,title,summary,intro_body,category,level,hours,enrol_mode,sequential,passing_score,module_order)
      values(uid,${lit(c.title)},${lit(c.summary)},${lit(c.intro)},${lit(c.category)},${lit(c.level)},${c.hours},'open',true,60,${arr(c.units.map(u=>u.name))})
      returning id into cid;`);
  for(const u of c.units)u.activities.forEach((a,pos)=>{
    const head=`cid,${lit(a.kind)},${lit(u.name)},${lit(a.title)},${lit(a.body||'')}`;
    if(a.kind==='lesson')L.push(`    insert into public.activities(course_id,kind,module,title,body,position) values(${head},${pos});`);
    else if(a.kind==='cards')L.push(`    insert into public.activities(course_id,kind,module,title,body,cards,position) values(${head},${json(a.cards)},${pos});`);
    else{
      L.push(`    select x.prompts,x.solutions into p,s from public.split_items(cid,${json(a.items)}) x;`);
      if(a.kind==='exam')L.push(`    insert into public.activities(course_id,kind,module,title,body,question_count,position) values(${head},jsonb_array_length(p),${pos}) returning id into aid;
    insert into public.exam_items values(aid,p);`);
      else L.push(`    insert into public.activities(course_id,kind,module,title,body,questions,question_count,position${a.kind==='exercise'?',exercise_mode':''}) values(${head},p,jsonb_array_length(p),${pos}${a.kind==='exercise'?",'blanks'":''}) returning id into aid;`);
      L.push(`    insert into public.answer_keys values(aid,s);`);
    }
  });
  L.push(`    n := n + 1;
  end if;`);
}
L.push(`
  raise notice 'Cursos de idiomas creados: %', n;
end $$;
`);
writeFileSync(new URL('../supabase/seed/cursos_idiomas.sql',import.meta.url),L.join('\n'));
console.log('supabase/seed/cursos_idiomas.sql listo');
