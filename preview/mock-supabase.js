// Supabase simulado para la vista previa: base de datos en memoria (guardada en localStorage),
// usuarios de prueba, funciones RPC y almacenamiento. NO se usa en producción.
import {seed,USERS,SEED_VERSION} from './seed.js';

const KEY='chlms-preview-db';
const load=()=>{try{return JSON.parse(localStorage.getItem(KEY))}catch{return null}};
let data=load();
if(data?.seed_version!==SEED_VERSION)data=seed();
for(const k of ['email_prefs','test_students','notifications','exam_attempts','course_groups','group_members'])data[k]??=[];
const save=()=>localStorage.setItem(KEY,JSON.stringify(data));
save();
export function resetPreview(){localStorage.removeItem(KEY);localStorage.removeItem('mock-chlms-alumno-prueba');data=seed();save()}

const role=new URLSearchParams(location.search).get('as')||'docente';
const me=USERS[role]||USERS.docente;
let actor=me;
const uid=()=>actor.id;
const wait=(ms=120)=>new Promise(r=>setTimeout(r,ms));
const ok=d=>({data:d,error:null});
const fail=m=>({data:null,error:{message:m}});
const now=()=>new Date().toISOString();
const teaches=cid=>data.courses.some(c=>c.id===cid&&c.owner_id===uid());
const manages=oid=>data.org_admins.some(a=>a.org_id===oid&&a.user_id===uid());
const inCourse=cid=>teaches(cid)||data.enrolments.some(e=>e.course_id===cid&&e.student_id===uid());
const listeners=[];
function notify(row){
 const n={...defaults.notifications(),...row};data.notifications.push(n);
 for(const l of listeners)setTimeout(()=>l({new:n,table:'notifications'}),30);
}
function onSubmission(sub,old){
 const a=data.activities.find(x=>x.id===sub.activity_id),c=data.courses.find(x=>x.id===a.course_id);
 if(!old)notify({user_id:c.owner_id,course_id:c.id,activity_id:a.id,student_id:sub.student_id,kind:a.kind==='exam'?'exam':'submission',title:(a.kind==='exam'?'Examen rendido: ':'Nueva entrega para corregir: ')+a.title,body:sub.student_name+' · '+c.title+(sub.file_path?' · con archivo adjunto':'')});
 else if(old.grade!==sub.grade||old.feedback!==sub.feedback)notify({user_id:sub.student_id,course_id:c.id,activity_id:a.id,student_id:sub.student_id,kind:'graded',title:'Tu entrega fue corregida: '+a.title,body:(sub.grade!=null?sub.grade+' / 100':'')+(sub.feedback?' · con devolución':'')});
}

const defaults={
 courses:()=>({id:crypto.randomUUID(),owner_id:uid(),summary:'',enrol_mode:'open',created_at:now(),sequential:false,step_lock:true,passing_score:60,module_order:[],unit_dates:{}}),
 enrolments:()=>({student_id:uid(),enrolled_at:now()}),
 activities:()=>({id:crypto.randomUUID(),created_at:now(),module:'General',body:'',accepts_files:true,position:0,attachments:[],video_gate:true,time_limit:null,max_incidents:3,require_fullscreen:false,shuffle_items:true,lockdown:true,block_split:true,max_away_seconds:null,retakes:0,retake_only_failed:true}),
 notifications:()=>({id:crypto.randomUUID(),created_at:now(),read_at:null}),
 email_prefs:()=>({user_id:uid(),enabled:true}),
 submissions:()=>({student_id:uid(),submitted_at:now(),grade:null,feedback:null,file_path:null}),
 completions:()=>({student_id:uid(),score:null}),
 posts:()=>({id:crypto.randomUUID(),author_id:uid(),created_at:now(),pinned:false,parent_id:null}),
 calendar_events:()=>({id:crypto.randomUUID(),author_id:uid(),created_at:now(),notes:'',private:true}),
 messages:()=>({id:crypto.randomUUID(),sender_id:uid(),created_at:now(),read_at:null}),
 teachers:()=>({}),
 course_groups:()=>({id:crypto.randomUUID(),created_at:now()})
};
// Reglas de lectura mínimas, equivalentes a las políticas RLS.
function visible(table,row){
 switch(table){
   case 'teachers':return row.user_id===uid();
   case 'enrolments':return row.student_id===uid()||teaches(row.course_id);
   case 'activities':return inCourse(row.course_id);
   case 'submissions':case 'completions':{const a=data.activities.find(x=>x.id===row.activity_id);return row.student_id===uid()||(a&&teaches(a.course_id))}
   case 'posts':return inCourse(row.course_id);
   case 'calendar_events':return inCourse(row.course_id)&&(!row.private||row.author_id===uid());
   case 'messages':return row.student_id===uid()||teaches(row.course_id);
   case 'notifications':return row.user_id===uid();
   case 'email_prefs':return row.user_id===uid();
   case 'course_visits':return row.student_id===uid()||teaches(row.course_id);
   case 'certificates':return row.student_id===uid()||teaches(row.course_id);
   case 'org_admins':return row.user_id===uid();
   case 'course_groups':return teaches(row.course_id)||data.group_members.some(m=>m.group_id===row.id&&m.student_id===uid());
   case 'group_members':return row.student_id===uid()||teaches(row.course_id);
   case 'organizations':return manages(row.id);
   case 'org_members':return manages(row.org_id);
   case 'org_plans':return manages(row.org_id);
   case 'org_plan_courses':{const p=(data.org_plans||[]).find(x=>x.id===row.plan_id);return !!p&&manages(p.org_id)}
   case 'exam_attempts':{const a=data.activities.find(x=>x.id===row.activity_id);return row.student_id===uid()||(a&&teaches(a.course_id))}
   default:return true;
 }
}
const get=(row,path)=>path.split('.').reduce((v,k)=>v?.[k],row);

class Query{
 constructor(table){this.who=actor;this.table=table;this.filters=[];this.sorts=[];this.op='select';this.join=null}
 select(cols=''){if(this.op!=='select')this.returning=true;if(/activities!inner/.test(cols))this.join='activities';return this}
 insert(rows){this.op='insert';this.rows=Array.isArray(rows)?rows:[rows];return this}
 update(values){this.op='update';this.values=values;return this}
 delete(){this.op='delete';return this}
 eq(c,v){this.filters.push(r=>get(r,c)===v);return this}
 neq(c,v){this.filters.push(r=>get(r,c)!==v);return this}
 is(c,v){this.filters.push(r=>(get(r,c)??null)===v);return this}
 in(c,list){this.filters.push(r=>list.includes(get(r,c)));return this}
 order(c,{ascending=true}={}){this.sorts.push([c,ascending]);return this}
 range(a,b){this.from=a;this.to=b;return this}
 limit(n){this.max=n;return this}
 single(){this.one=true;return this}
 then(res,rej){return this.run().then(res,rej)}
 rowsOf(){
   let rows=(data[this.table]||[]).filter(r=>visible(this.table,r));
   if(this.join)rows=rows.map(r=>({...r,activities:data.activities.find(a=>a.id===r.activity_id)})).filter(r=>r.activities);
   return rows.filter(r=>this.filters.every(f=>f(r)));
 }
 async run(){
   await wait();
   actor=this.who;
   const t=this.table;
   if(this.op==='insert'){
     const out=[];
     for(const r of this.rows){
       const row={...defaults[t](),...r};
       if(t==='submissions'&&data.submissions.some(s=>s.activity_id===row.activity_id&&s.student_id===row.student_id))return fail('Ya entregaste esta tarea.');
       if(t==='enrolments'&&(data.courses.find(c=>c.id===row.course_id)?.enrol_mode||'open')!=='open'&&!data.test_students.some(x=>x.student_id===row.student_id&&x.course_id===row.course_id))return fail('new row violates row-level security policy for table "enrolments"');
       if(t==='course_groups'&&!teaches(row.course_id))return fail('Permiso inválido');
       if(t==='enrolments'&&data.enrolments.some(e=>e.course_id===row.course_id&&e.student_id===row.student_id))return fail('Ya estás inscripto.');
       if(t==='completions'){if(data.completions.some(c=>c.activity_id===row.activity_id&&c.student_id===row.student_id))return fail('Ya estaba completada.')}
       data[t].push(row);out.push(row);
       if(t==='messages')for(const l of listeners)setTimeout(()=>l({new:row,table:'messages'}),30);
       if(t==='submissions')onSubmission(row,null);
     }
     save();return ok(this.returning?(this.one?out[0]:out):null);
   }
   if(this.op==='update'){
     const rows=this.rowsOf();
     for(const r of rows){const real=data[t].find(x=>x===r||(x.id&&x.id===r.id)||(x.activity_id===r.activity_id&&x.student_id===r.student_id&&!x.id));const old={...real};Object.assign(real,this.values);if(t==='submissions')onSubmission(real,old)}
     save();return ok(null);
   }
   if(this.op==='delete'){
     const gone=new Set(this.rowsOf().map(r=>r.id));
     data[t]=data[t].filter(r=>!gone.has(r.id)&&!(t==='posts'&&gone.has(r.parent_id)));
     if(t==='activities')for(const k of ['submissions','completions','exam_attempts'])data[k]=data[k].filter(r=>!gone.has(r.activity_id));
     if(t==='course_groups')data.group_members=data.group_members.filter(m=>!gone.has(m.group_id));
     if(t==='courses')data.activities=data.activities.filter(a=>!gone.has(a.course_id));
     save();return ok(null);
   }
   let rows=this.rowsOf();
   for(const [c,asc] of [...this.sorts].reverse())rows=[...rows].sort((a,b)=>{const x=get(a,c),y=get(b,c);return (x>y?1:x<y?-1:0)*(asc?1:-1)});
   if(this.from!=null)rows=rows.slice(this.from,this.to+1);
   if(this.max)rows=rows.slice(0,this.max);
   if(this.one)return rows[0]?ok(structuredClone(rows[0])):fail('No encontrado');
   return ok(structuredClone(rows));
 }
}

// Igual que split_items (migración 018): el ítem servido no lleva la respuesta.
const mockPrompt=({type,prompt,options,image,option_images,segments})=>Object.fromEntries(Object.entries({type:type==='single'?undefined:type,prompt,options,image,option_images,segments}).filter(([,v])=>v!=null));
const mockKey=({type,correct,answers,explanation})=>type==='fill'?{answers,explanation}:{correct:type==='multi'?[...correct].sort((x,y)=>x-y):correct,explanation};
const mockNorm=s=>String(s??'').trim().replace(/\s+/g,' ').toLowerCase().replace(/[áéíóúüàèìòùâêîôûäëïö]/g,c=>'aeiouuaeiouaeiouaeio'['áéíóúüàèìòùâêîôûäëïö'.indexOf(c)]);
function mockGrade(q,k,r){
 if(r==null||(Array.isArray(r)&&!r.length))return [false,'(sin responder)'];
 const t=q.type||'single',name=i=>q.options[i]||('Imagen '+(i+1));
 if(t==='fill')return [k.answers.every((ok,i)=>ok.map(mockNorm).includes(mockNorm(r[i]))),r.map(x=>x||'—').join(' / ')];
 if(t==='multi'){const p=[...new Set(r)].sort((x,y)=>x-y);return [JSON.stringify(p)===JSON.stringify(k.correct),p.map(name).join(' + ')]}
 return [r===k.correct,name(r)];
}
const rpc={
 // Inscripción, bajas y grupos (migración 020). La clave se guarda aparte y no se devuelve nunca.
 set_enrol_key({cid,new_key}){if(!teaches(cid))return fail('Solo el docente del curso puede cambiar la clave');const k=String(new_key||'').trim();if(k.length<4||k.length>64)return fail('La clave debe tener entre 4 y 64 caracteres');data.course_keys??={};data.course_keys[cid]=k;save();return ok(null)},
 enrol_with_key({cid,k}){
   const c=data.courses.find(x=>x.id===cid);if(!c||c.enrol_mode!=='key')return fail('Este curso no usa clave de inscripción');
   if(teaches(cid))return fail('Sos docente de este curso');
   if((data.course_keys?.[cid]||'')!==String(k||'').trim())return ok(false);
   if(!data.enrolments.some(e=>e.course_id===cid&&e.student_id===uid()))data.enrolments.push({course_id:cid,student_id:uid(),enrolled_at:now()});
   save();return ok(true);
 },
 teacher_enrol({cid,emails}){
   if(!teaches(cid))return fail('Solo el docente del curso puede inscribir');
   const ids=new Map([...Object.values(USERS).map(u=>[u.email,u.id]),...Object.entries(data.extraUsers||{}).map(([id,e])=>[e,id])]);
   const out=[];
   for(const raw of emails){const email=String(raw).trim().toLowerCase();if(!email)continue;const sid=ids.get(email);
     if(!sid){out.push({email,status:'missing'});continue}
     if(data.courses.find(c=>c.id===cid).owner_id===sid){out.push({email,status:'teacher'});continue}
     if(data.enrolments.some(e=>e.course_id===cid&&e.student_id===sid)){out.push({email,status:'already'});continue}
     data.enrolments.push({course_id:cid,student_id:sid,enrolled_at:now()});out.push({email,status:'added'});
   }
   save();return ok(out);
 },
 teacher_unenrol({cid,sid}){if(!teaches(cid))return fail('Solo el docente del curso puede dar de baja');data.group_members=data.group_members.filter(m=>!(m.course_id===cid&&m.student_id===sid));data.enrolments=data.enrolments.filter(e=>!(e.course_id===cid&&e.student_id===sid));save();return ok(null)},
 set_student_group({cid,sid,gid}){
   if(!teaches(cid))return fail('Solo el docente del curso puede armar los grupos');
   data.group_members=data.group_members.filter(m=>!(m.course_id===cid&&m.student_id===sid));
   if(gid){if(!data.course_groups.some(g=>g.id===gid&&g.course_id===cid))return fail('El grupo no es de este curso');data.group_members.push({course_id:cid,student_id:sid,group_id:gid})}
   save();return ok(null);
 },
 // Plataforma empresa (migración 019).
 org_report({oid}){
   if(!manages(oid))return fail('No administrás esta empresa');
   const ids=new Map([...Object.values(USERS).map(u=>[u.email,u.id]),...Object.entries(data.extraUsers||{}).map(([id,e])=>[e,id])]);
   const published=a=>!a.available_at||Date.parse(a.available_at)<=Date.now();
   const rows=[];
   for(const m of data.org_members.filter(x=>x.org_id===oid)){
     const sid=ids.get(m.email)||null,base={email:m.email,full_name:m.full_name,area:m.area,role_title:m.role_title||'',has_account:!!sid};
     const enrol=sid?data.enrolments.filter(e=>e.student_id===sid):[];
     if(!enrol.length){rows.push({...base,course_id:null,course_title:null,enrolled_at:null,total:0,done:0,average:null,approved:false,last_seen:null});continue}
     for(const e of enrol){
       const c=data.courses.find(x=>x.id===e.course_id);if(!c)continue;
       const acts=data.activities.filter(a=>a.course_id===c.id&&published(a));
       const sub=a=>data.submissions.find(s=>s.activity_id===a.id&&s.student_id===sid),com=a=>data.completions.find(k=>k.activity_id===a.id&&k.student_id===sid);
       const done=acts.filter(a=>sub(a)||com(a)).length;
       const scores=acts.filter(a=>['exercise','practice','exam','assignment'].includes(a.kind)).map(a=>sub(a)?.grade??com(a)?.score).filter(v=>v!=null);
       const average=scores.length?Math.round(scores.reduce((x,y)=>x+y,0)/scores.length):null;
       const pending=acts.some(a=>sub(a)&&sub(a).grade==null);
       rows.push({...base,course_id:c.id,course_title:c.title,enrolled_at:e.enrolled_at,total:acts.length,done,average,
         approved:acts.length>0&&done===acts.length&&!pending&&(average==null||average>=(c.passing_score??60)),
         last_seen:data.course_visits.find(v=>v.course_id===c.id&&v.student_id===sid)?.last_seen||null});
     }
   }
   return ok(rows.sort((a,b)=>a.full_name.localeCompare(b.full_name)||(a.course_title||'').localeCompare(b.course_title||'')));
 },
 org_add_member({oid,member_email,member_name='',member_area=''}){
   if(!manages(oid))return fail('No administrás esta empresa');
   const email=String(member_email).trim().toLowerCase();
   if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return fail('Correo inválido: '+email);
   const old=data.org_members.find(m=>m.org_id===oid&&m.email===email);
   if(old){if(member_name.trim())old.full_name=member_name.trim();if(member_area.trim())old.area=member_area.trim()}
   else data.org_members.push({org_id:oid,email,full_name:member_name.trim(),area:member_area.trim(),added_at:now()});
   save();return ok(null);
 },
 // Migración 021: carga masiva y planes de capacitación.
 org_add_members({oid,rows}){
   if(!manages(oid))return fail('No administrás esta empresa');
   if(!Array.isArray(rows)||rows.length>1000)return fail('Cargá hasta 1000 personas por vez');
   const out=[];
   for(const r of rows){
     const email=String(r.email||'').trim().toLowerCase();
     if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){out.push({email,status:'invalid'});continue}
     const old=data.org_members.find(m=>m.org_id===oid&&m.email===email),v=k=>String(r[k]||'').trim();
     if(old){if(v('name'))old.full_name=v('name');if(v('area'))old.area=v('area');if(v('role'))old.role_title=v('role');out.push({email,status:'updated'})}
     else if(data.org_members.filter(m=>m.org_id===oid).length>=5000)out.push({email,status:'full'});
     else{data.org_members.push({org_id:oid,email,full_name:v('name'),area:v('area'),role_title:v('role'),added_at:now()});out.push({email,status:'added'})}
   }
   save();return ok(out);
 },
 org_plan_courses_available({oid}){
   if(!manages(oid))return fail('No administrás esta empresa');
   return ok(data.courses.filter(c=>(c.enrol_mode||'open')==='open'||c.owner_id===uid()).map(c=>({id:c.id,title:c.title,summary:(c.summary||'').slice(0,200),activities:data.activities.filter(a=>a.course_id===c.id).length})).sort((a,b)=>a.title.localeCompare(b.title)));
 },
 // Migración 023: catálogo con temario.
 org_course_catalog({oid}){
   if(!manages(oid))return fail('No administrás esta empresa');
   return ok(data.courses.filter(c=>(c.enrol_mode||'open')==='open'||c.owner_id===uid()).map(c=>{
     const acts=data.activities.filter(a=>a.course_id===c.id).sort((x,y)=>(x.position??0)-(y.position??0));
     const order=c.module_order||[],names=[...new Set(acts.map(a=>a.module))];
     const rank=m=>{const i=order.indexOf(m);return i>=0?i:1000+names.indexOf(m)};
     return {id:c.id,title:c.title,summary:c.summary||'',intro:c.intro_body||'',category:c.category||'',level:c.level||'',hours:c.hours??null,
       activities:acts.length,assessments:acts.filter(a=>['exam','practice','assignment'].includes(a.kind)).length,
       units:names.sort((x,y)=>rank(x)-rank(y)).map(name=>({name,items:acts.filter(a=>a.module===name).map(a=>({title:a.title,kind:a.kind}))}))};
   }).sort((a,b)=>a.category.localeCompare(b.category)||a.title.localeCompare(b.title)));
 },
 org_plan_enrol({pid}){
   const p=(data.org_plans||[]).find(x=>x.id===pid);if(!p||!manages(p.org_id))return fail('No administrás este plan');
   const ids=new Map([...Object.values(USERS).map(u=>[u.email,u.id]),...Object.entries(data.extraUsers||{}).map(([id,e])=>[e,id])]);
   let n=0;
   for(const m of data.org_members.filter(m=>m.org_id===p.org_id&&(p.all_members||p.areas.includes(m.area)||p.roles.includes(m.role_title)||p.emails.includes(m.email)))){
     const sid=ids.get(m.email);if(!sid)continue;
     for(const pc of data.org_plan_courses.filter(x=>x.plan_id===pid)){
       const c=data.courses.find(x=>x.id===pc.course_id);if(!c||c.owner_id===sid)continue;
       if(!data.enrolments.some(e=>e.course_id===pc.course_id&&e.student_id===sid)){data.enrolments.push({course_id:pc.course_id,student_id:sid,enrolled_at:now()});n++}
     }
   }
   save();return ok(n);
 },
 org_save_plan({oid,pid,plan_name,plan_description,plan_due,plan_all,plan_areas,plan_roles,plan_emails,course_ids}){
   if(!manages(oid))return fail('No administrás esta empresa');
   if(!String(plan_name||'').trim())return fail('Poné un nombre al plan');
   if(!course_ids?.length)return fail('Elegí al menos un curso');
   if(!plan_all&&!plan_areas.length&&!plan_roles.length&&!plan_emails.length)return fail('Elegí a quién se asigna');
   if(course_ids.some(id=>{const c=data.courses.find(x=>x.id===id);return !c||((c.enrol_mode||'open')!=='open'&&c.owner_id!==uid())}))return fail('Solo podés usar cursos con inscripción abierta o que dictes vos');
   data.org_plans??=[];data.org_plan_courses??=[];
   const row={org_id:oid,name:plan_name.trim(),description:plan_description||'',due_on:plan_due||null,all_members:!!plan_all,areas:plan_areas||[],roles:plan_roles||[],emails:(plan_emails||[]).map(e=>e.toLowerCase()),updated_at:now()};
   let id=pid;
   if(pid){const p=data.org_plans.find(x=>x.id===pid&&x.org_id===oid);if(!p)return fail('No existe ese plan');Object.assign(p,row)}
   else{id='pl-'+Math.random().toString(36).slice(2,10);data.org_plans.push({id,...row,created_at:now()})}
   data.org_plan_courses=data.org_plan_courses.filter(x=>x.plan_id!==id).concat(course_ids.map((course_id,i)=>({plan_id:id,course_id,position:i+1})));
   save();rpc.org_plan_enrol({pid:id});return ok(id);
 },
 org_delete_plan({pid}){
   const p=(data.org_plans||[]).find(x=>x.id===pid);if(!p||!manages(p.org_id))return fail('No administrás este plan');
   data.org_plans=data.org_plans.filter(x=>x.id!==pid);data.org_plan_courses=data.org_plan_courses.filter(x=>x.plan_id!==pid);save();return ok(null);
 },
 claim_org_plans(){return ok(0)},
 // Migración 022: administración completa.
 org_rename({oid,new_name}){
   if(!manages(oid))return fail('No administrás esta empresa');const n=String(new_name||'').trim();
   if(!n||n.length>120)return fail('El nombre debe tener entre 1 y 120 caracteres');
   data.organizations.find(o=>o.id===oid).name=n;save();return ok(null);
 },
 org_delete({oid,confirm_name}){
   if(!manages(oid))return fail('No administrás esta empresa');const o=data.organizations.find(o=>o.id===oid);
   if(String(confirm_name||'').trim()!==o.name)return fail('Escribí el nombre exacto de la empresa para confirmar');
   const plans=(data.org_plans||[]).filter(p=>p.org_id===oid).map(p=>p.id);
   data.organizations=data.organizations.filter(x=>x.id!==oid);data.org_admins=data.org_admins.filter(a=>a.org_id!==oid);
   data.org_members=data.org_members.filter(m=>m.org_id!==oid);data.org_plans=(data.org_plans||[]).filter(p=>p.org_id!==oid);
   data.org_plan_courses=(data.org_plan_courses||[]).filter(x=>!plans.includes(x.plan_id));save();return ok(null);
 },
 org_admin_list({oid}){
   if(!manages(oid))return fail('No administrás esta empresa');
   const mail=id=>Object.values(USERS).find(u=>u.id===id)?.email||data.extraUsers?.[id]||'(cuenta sin correo)';
   return ok(data.org_admins.filter(a=>a.org_id===oid).map(a=>({user_id:a.user_id,email:mail(a.user_id),is_me:a.user_id===uid()})));
 },
 org_add_admin({oid,admin_email}){
   if(!manages(oid))return fail('No administrás esta empresa');const e=String(admin_email||'').trim().toLowerCase();
   const id=Object.values(USERS).find(u=>u.email===e)?.id||Object.entries(data.extraUsers||{}).find(([,m])=>m===e)?.[0];
   if(!id)return fail('No hay ninguna cuenta del campus con ese correo: pedile que se registre primero');
   if(!data.org_admins.some(a=>a.org_id===oid&&a.user_id===id))data.org_admins.push({org_id:oid,user_id:id});save();return ok(null);
 },
 org_remove_admin({oid,admin_id}){
   if(!manages(oid))return fail('No administrás esta empresa');
   if(data.org_admins.filter(a=>a.org_id===oid).length<=1)return fail('La empresa tiene que tener al menos un responsable');
   data.org_admins=data.org_admins.filter(a=>!(a.org_id===oid&&a.user_id===admin_id));save();return ok(null);
 },
 org_update_member({oid,old_email,new_email,member_name,member_area,member_role}){
   if(!manages(oid))return fail('No administrás esta empresa');
   const a=String(old_email).trim().toLowerCase(),b=String(new_email).trim().toLowerCase();
   if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b))return fail('Correo inválido: '+b);
   if(a!==b&&data.org_members.some(m=>m.org_id===oid&&m.email===b))return fail('Ya hay otra persona con el correo '+b);
   const m=data.org_members.find(m=>m.org_id===oid&&m.email===a);if(!m)return fail('Esa persona ya no está en la nómina');
   Object.assign(m,{email:b,full_name:String(member_name||'').trim(),area:String(member_area||'').trim(),role_title:String(member_role||'').trim()});
   if(a!==b)for(const p of (data.org_plans||[]).filter(p=>p.org_id===oid))p.emails=p.emails.map(e=>e===a?b:e);
   save();return ok(null);
 },
 org_remove_members({oid,member_emails}){
   if(!manages(oid))return fail('No administrás esta empresa');const mails=(member_emails||[]).map(e=>String(e).trim().toLowerCase());
   const before=data.org_members.length;data.org_members=data.org_members.filter(m=>!(m.org_id===oid&&mails.includes(m.email)));
   for(const p of (data.org_plans||[]).filter(p=>p.org_id===oid))p.emails=p.emails.filter(e=>!mails.includes(e));
   save();return ok(before-data.org_members.length);
 },
 org_set_members_field({oid,member_emails,field,new_value}){
   if(!manages(oid))return fail('No administrás esta empresa');if(!['area','role'].includes(field))return fail('Campo inválido');
   const k=field==='area'?'area':'role_title',v=String(new_value||'').trim().slice(0,80);let n=0;
   for(const m of data.org_members)if(m.org_id===oid&&member_emails.includes(m.email)){m[k]=v;n++}
   save();return ok(n);
 },
 org_rename_label({oid,kind,old_value,new_value}){
   if(!manages(oid))return fail('No administrás esta empresa');if(!['area','role'].includes(kind))return fail('Tipo inválido');
   const o=String(old_value||'').trim(),v=String(new_value||'').trim().slice(0,80),k=kind==='area'?'area':'role_title',pk=kind==='area'?'areas':'roles';let n=0;
   for(const m of data.org_members)if(m.org_id===oid&&m[k]===o){m[k]=v;n++}
   for(const p of (data.org_plans||[]).filter(p=>p.org_id===oid&&p[pk].includes(o)))p[pk]=[...new Set(p[pk].map(x=>x===o?v:x).filter(Boolean))];
   save();return ok(n);
 },
 org_remove_member({oid,member_email}){const r=rpc.org_remove_members({oid,member_emails:[member_email]});return r.error?r:ok(null)},
 evaluate_answers({aid,answers,display_name}){return rpc.evaluate_test({aid,responses:answers,display_name})},
 publish_test({cid,unit_name,heading,instructions,mode,items}){
   if(!teaches(cid))return fail('Permiso inválido');
   const id=crypto.randomUUID();
   const prompts=items.map(mockPrompt);
   const position=Math.max(-1,...data.activities.filter(a=>a.course_id===cid&&a.module===unit_name).map(a=>a.position??0))+1;
   data.activities.push({...defaults.activities(),id,course_id:cid,module:unit_name,title:heading,body:instructions,kind:mode,questions:mode==='exam'?null:prompts,question_count:prompts.length,position});
   if(mode==='exam')data.exam_items[id]=prompts;
   data.answer_keys[id]=items.map(mockKey);
   return ok(id);
 },
 publish_drill(args){const r=rpc.publish_test({...args,mode:'exercise'});data.activities.find(a=>a.id===r.data).exercise_mode=args.style;return r},
 check_drill({aid,step_no,choice}){return ok(data.answer_keys[aid]?.[step_no]?.correct===choice)},
 evaluate_test({aid,responses,display_name}){
   const a=data.activities.find(x=>x.id===aid);
   let prompts=a.kind==='exam'?data.exam_items[aid]:a.questions,keys=data.answer_keys[aid];
   let att=null;
   if(a.kind==='exam'&&!teaches(a.course_id)){
     att=data.exam_attempts.filter(x=>x.activity_id===aid&&x.student_id===uid()&&!x.submitted_at).sort((x,y)=>y.attempt_no-x.attempt_no)[0];
     if(!att)return fail('Este examen ya fue entregado o no comenzó');
     if(att.deadline&&Date.now()>Date.parse(att.deadline)+90000)return fail('El tiempo del examen terminó');
     if(att.picks){prompts=att.picks.map(i=>prompts[i]);keys=att.picks.map(i=>keys[i])}
   }
   responses=responses.map(r=>r===-1?null:r);
   if(responses.length!==keys.length||(a.kind!=='exam'&&responses.some(r=>r==null)))return fail('Respondé todas las preguntas');
   const graded=keys.map((k,i)=>mockGrade(prompts[i],k,responses[i]));
   const feedback=keys.map((k,i)=>({ok:graded[i][0],text:k.explanation}));
   const score=Math.round(100*feedback.filter(f=>f.ok).length/keys.length);
   if(!teaches(a.course_id)){
     if(a.kind==='exam'){
       att.submitted_at=now();att.score=score;
       const n=att.attempt_no,hits=feedback.filter(f=>f.ok).length;
       const note=(n>1?'Recuperatorio '+(n-1)+': ':'')+hits+' de '+keys.length+' respuestas correctas.'+(att.incidents?' Incidentes registrados: '+att.incidents+'.':'')+(n>1?' Se conserva la mejor nota.':'');
       const answer=responses.map((r,i)=>(i+1)+'. '+prompts[i].prompt.slice(0,120)+' → '+graded[i][1]).join(String.fromCharCode(10));
       const old=data.submissions.find(s=>s.activity_id===aid&&s.student_id===uid());
       if(old){Object.assign(old,{answer,feedback:note,submitted_at:now(),grade:Math.max(old.grade??0,score)})}
       else{const sub={...defaults.submissions(),activity_id:aid,student_name:display_name,answer,grade:score,feedback:note};data.submissions.push(sub);onSubmission(sub,null)}
       if(n>1){const c=data.courses.find(x=>x.id===a.course_id);notify({user_id:c.owner_id,course_id:c.id,activity_id:aid,student_id:uid(),kind:'exam',title:'Recuperatorio rendido: '+a.title,body:display_name+' · '+c.title+' · '+score+' / 100'})}
     }
     const c=data.completions.find(x=>x.activity_id===aid&&x.student_id===uid());
     if(c)c.score=Math.max(c.score??0,score);else data.completions.push({activity_id:aid,student_id:uid(),score});
     save();
   }
   return ok({score,feedback,attempt_no:att?.attempt_no||1});
 },
 start_exam({aid}){
   const a=data.activities.find(x=>x.id===aid&&x.kind==='exam');
   if(!a||!inCourse(a.course_id))return fail('Examen no disponible');
   const bank=data.exam_items[aid],items=bank,serve=p=>p?p.map(i=>bank[i]):bank;
   const limit=()=>{const l=a.time_limit?Math.min(Date.now()+a.time_limit*60000,a.due_at?Date.parse(a.due_at):Infinity):a.due_at?Date.parse(a.due_at):null;return l?new Date(l).toISOString():null};
   if(teaches(a.course_id))return ok({items,started_at:now(),server_now:now(),incidents:0,preview:true,attempt_no:1,deadline:limit()});
   if(a.available_at&&Date.parse(a.available_at)>Date.now())return fail('El examen todavía no está disponible');
   const mine=data.exam_attempts.filter(x=>x.activity_id===aid&&x.student_id===uid()).sort((x,y)=>(x.attempt_no||1)-(y.attempt_no||1));
   let att=mine[mine.length-1],next=1;
   if(att&&!att.submitted_at)return ok({items:serve(att.picks),started_at:att.started_at,deadline:att.deadline,server_now:now(),incidents:att.incidents,attempt_no:att.attempt_no||1});
   if(att){
     const c=data.courses.find(x=>x.id===a.course_id);
     if((att.attempt_no||1)>=1+(a.retakes||0))return fail('Ya usaste todos los intentos de este examen');
     if(a.retake_only_failed!==false&&(att.score??0)>=(c.passing_score??60))return fail('Ya aprobaste este examen: el recuperatorio es solo para quien no aprobó');
     next=(att.attempt_no||1)+1;
   }
   if(a.due_at&&Date.parse(a.due_at)<=Date.now())return fail('El examen ya cerró');
   const picks=a.draw_count&&a.draw_count<bank.length?[...bank.keys()].sort(()=>Math.random()-.5).slice(0,a.draw_count):null;
   att={activity_id:aid,student_id:uid(),attempt_no:next,started_at:now(),deadline:limit(),submitted_at:null,incidents:0,log:[],score:null,picks};
   data.exam_attempts.push(att);save();
   return ok({items:serve(picks),started_at:att.started_at,deadline:att.deadline,server_now:now(),incidents:0,attempt_no:next});
 },
 log_exam_event({aid,what}){
   const att=data.exam_attempts.find(x=>x.activity_id===aid&&x.student_id===uid()&&!x.submitted_at);
   if(att){if(!String(what).startsWith('fuera:'))att.incidents++;att.log.push({at:now(),kind:what});save()}
   return ok({incidents:att?.incidents||0,limit:data.activities.find(x=>x.id===aid)?.max_incidents});
 },
 test_items({aid}){
   const a=data.activities.find(x=>x.id===aid);if(!teaches(a.course_id))return fail('Permiso inválido');
   const p=a.kind==='exam'?data.exam_items[aid]:a.questions;
   return ok(p.map((q,i)=>({...q,...data.answer_keys[aid][i]})));
 },
 update_test({aid,items,style}){
   const a=data.activities.find(x=>x.id===aid);if(!teaches(a.course_id))return fail('Permiso inválido');
   const prompts=items.map(mockPrompt);
   if(a.kind==='exam')data.exam_items[aid]=prompts;else{a.questions=prompts;if(style)a.exercise_mode=style}
   a.question_count=prompts.length;data.answer_keys[aid]=items.map(mockKey);save();return ok(null);
 },
 reset_exam({aid,sid}){
   const f=r=>!(r.activity_id===aid&&r.student_id===sid);
   data.exam_attempts=data.exam_attempts.filter(f);data.submissions=data.submissions.filter(f);data.completions=data.completions.filter(f);save();return ok(null);
 },
 claim_test_student({cid,sid}){
   if(!teaches(cid))return fail('Solo quien dicta el curso puede crear un alumno de prueba');
   data.test_students=data.test_students||[];
   const t=data.test_students.find(x=>x.student_id===sid);
   if(t&&t.owner_id!==uid())return fail('Esa cuenta de prueba pertenece a otra persona');
   if(!sid.startsWith('anon-'))return fail('El alumno de prueba debe ser una cuenta anónima');
   if(t)t.course_id=cid;else data.test_students.push({student_id:sid,course_id:cid,owner_id:uid()});
   save();return ok(null);
 },
 issue_certificate({cid,display_name}){
   data.certificates??=[];
   if(!data.enrolments.some(e=>e.course_id===cid&&e.student_id===uid()))return fail('No estás inscripto en este curso.');
   const had=data.certificates.find(c=>c.course_id===cid&&c.student_id===uid());if(had)return ok(had);
   const course=data.courses.find(c=>c.id===cid),pass=course.passing_score??60,me=uid();
   const acts=data.activities.filter(a=>a.course_id===cid&&(!a.available_at||Date.parse(a.available_at)<=Date.now()));
   const graded=['exercise','practice','exam','assignment'];const avgs=[];
   for(const m of [...new Set(acts.map(a=>a.module))]){
     const list=acts.filter(a=>a.module===m);let marks=[];
     for(const a of list){
       const sub=data.submissions.find(x=>x.activity_id===a.id&&x.student_id===me),comp=data.completions.find(x=>x.activity_id===a.id&&x.student_id===me);
       if(!sub&&!comp)return fail('Todavía no aprobaste el curso completo.');
       if(graded.includes(a.kind)){if(sub&&sub.grade==null)return fail('Todavía no aprobaste el curso completo.');const v=sub?.grade??comp?.score;if(v!=null)marks.push(v)}
     }
     if(marks.length){const avg=Math.round(marks.reduce((t,x)=>t+x,0)/marks.length);if(avg<pass)return fail('Todavía no aprobaste el curso completo.');avgs.push(avg)}
   }
   if(!acts.length)return fail('Todavía no aprobaste el curso completo.');
   const row={code:crypto.randomUUID().replace(/-/g,'').slice(0,10).toUpperCase(),course_id:cid,student_id:me,student_name:(display_name||'').trim()||'Estudiante',course_title:course.title,grade:avgs.length?Math.round(avgs.reduce((t,x)=>t+x,0)/avgs.length):100,issued_at:now()};
   data.certificates.push(row);save();return ok(row);
 },
 touch_course({cid}){data.course_visits??=[];if(!data.enrolments.some(e=>e.course_id===cid&&e.student_id===uid()))return ok(null);const v=data.course_visits.find(x=>x.course_id===cid&&x.student_id===uid());if(v)v.last_seen=now();else data.course_visits.push({course_id:cid,student_id:uid(),last_seen:now()});save();return ok(null)},
 verify_certificate({cert}){return ok((data.certificates||[]).filter(c=>c.code===String(cert).trim().toUpperCase()).map(({code,student_name,course_title,grade,issued_at})=>({code,student_name,course_title,grade,issued_at})))},
 reset_test_student({cid}){
   if(!teaches(cid))return fail('Permiso inválido');
   const gone=new Set((data.test_students||[]).filter(t=>t.owner_id===uid()).map(t=>t.student_id));
   for(const k of ['enrolments','submissions','completions','exam_attempts','messages'])data[k]=data[k].filter(r=>!gone.has(r.student_id));
   data.posts=data.posts.filter(p=>!gone.has(p.author_id));
   data.test_students=data.test_students.filter(t=>!gone.has(t.student_id));
   save();return ok(gone.size);
 },
 course_roster({cid}){
   if(!teaches(cid))return ok([]);
   const test=new Set((data.test_students||[]).map(t=>t.student_id));
   return ok(data.enrolments.filter(e=>e.course_id===cid).map(e=>({student_id:e.student_id,is_test:test.has(e.student_id),email:test.has(e.student_id)?'🧪 Alumno de prueba':Object.values(USERS).find(u=>u.id===e.student_id)?.email||data.extraUsers?.[e.student_id]||'estudiante',enrolled_at:e.enrolled_at})).sort((a,b)=>a.is_test-b.is_test||a.email.localeCompare(b.email)));
 }
};

const blobs=new Map();
function storage(bucket){
 return {
   async upload(path,file){await wait(200);blobs.set(bucket+'/'+path,URL.createObjectURL(file));return ok({path})},
   async createSignedUrl(path){return ok({signedUrl:blobs.get(bucket+'/'+path)||data.files?.[path]||'#'})},
   getPublicUrl(path){return {data:{publicUrl:blobs.get(bucket+'/'+path)||data.files?.[path]||'#'}}},
   async createSignedUrls(paths){return ok(paths.map(p=>({path:p,signedUrl:blobs.get(bucket+'/'+p)||data.files?.[p]||null})))}
 };
}

export function createClient(_url,_key,opts){
 // Un segundo cliente con storageKey propio simula la sesión anónima del alumno de prueba.
 const store=opts?.auth?.storageKey;
 let who=me;
 if(store){try{who=JSON.parse(localStorage.getItem('mock-'+store))||null}catch{who=null}}
 const session=()=>who?{user:{id:who.id,email:who.email||null,is_anonymous:!!who.anon}}:null;
 return {
   from:t=>{actor=who;return new Query(t)},
   rpc:async(name,args)=>{await wait(150);actor=who;return rpc[name]?rpc[name](args):fail('RPC desconocida: '+name)},
   storage:{from:storage},
   functions:{invoke:async(name,{body})=>{await wait(1100);return name==='ai-assist'?ok({blocks:mockAI(body)}):{data:null,error:{name:'FunctionsHttpError',message:'Función desconocida'}}}},
   auth:{
     onAuthStateChange(cb){setTimeout(()=>cb('INITIAL_SESSION',{user:{id:me.id,email:me.email}}),0);return {data:{subscription:{unsubscribe(){}}}}},
     async signOut(o){if(store){who=null;localStorage.removeItem('mock-'+store);return ok(null)}if(location.pathname.startsWith('/demo'))location.href='/';else location.search='';return ok(null)},
     async getSession(){return ok({session:session()})},
     async signInAnonymously(){if(localStorage.getItem('mock-anon-off'))return {data:{session:null,user:null},error:{message:'Anonymous sign-ins are disabled'}};who={id:'anon-'+crypto.randomUUID().slice(0,8),anon:true};if(store)localStorage.setItem('mock-'+store,JSON.stringify(who));return ok({session:session(),user:session().user})},
     async signInWithPassword(){return ok(null)},async signUp(){return ok({session:null})}
   },
   channel(){const ch={on(_e,f,cb){ch.cb=p=>{if(p.table===f.table&&(f.table!=='notifications'||p.new.user_id===who?.id))cb(p)};listeners.push(ch.cb);return ch},subscribe(){return ch}};return ch},
   removeChannel(ch){const i=listeners.indexOf(ch.cb);if(i>=0)listeners.splice(i,1)}
 };
}

// Simula la tarea programada (pg_cron) de la migración 013: recordatorios 24 h antes del cierre.
function dueReminders(){
 data.reminders_sent??=[];const now=Date.now(),test=new Set((data.test_students||[]).map(t=>t.student_id));let n=0;
 for(const a of data.activities){
   if(!a.due_at)continue;const due=Date.parse(a.due_at);
   if(due<=now||due>now+86400000||(a.available_at&&Date.parse(a.available_at)>now))continue;
   const c=data.courses.find(x=>x.id===a.course_id);
   for(const e of data.enrolments.filter(x=>x.course_id===a.course_id)){
     const sid=e.student_id;
     if(test.has(sid)||data.submissions.some(x=>x.activity_id===a.id&&x.student_id===sid)||data.completions.some(x=>x.activity_id===a.id&&x.student_id===sid)||data.reminders_sent.some(r=>r.activity_id===a.id&&r.student_id===sid))continue;
     data.reminders_sent.push({activity_id:a.id,student_id:sid});
     const when=new Date(a.due_at).toLocaleString('es-AR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).replace(',',' a las');
     notify({user_id:sid,course_id:c.id,activity_id:a.id,student_id:sid,kind:'reminder',title:'Cierra pronto: '+a.title,body:(a.kind==='exam'?'El examen':'La entrega')+' cierra el '+when+' · '+c.title});n++;
   }
 }
 if(n)save();
}
setTimeout(dueReminders,0);

// Asistente de IA simulado: en la vista previa no se llama a Claude, se devuelven textos de ejemplo.
function mockAI({action,instruction='',context:c={}}){
 const tema=(c.lesson||'el tema').replace(/[¿?]/g,'').toLowerCase();
 const t=String(c.text||'');
 const P=text=>({type:'p',text,items:[],ordered:false,tone:'info'});
 const L=(items,ordered=false)=>({type:'list',text:'',items,ordered,tone:'info'});
 const N=(text,tone='tip')=>({type:'note',text,items:[],ordered:false,tone});
 const H=text=>({type:'h',text,items:[],ordered:false,tone:'info'});
 const sec=(c.section||'').toLowerCase();
 if(action==='improve')return [P(t.length?`${t.replace(/\s+/g,' ').trim().replace(/^./,m=>m.toUpperCase()).replace(/[.]?$/,'.')} En otras palabras: entender esto te va a permitir tomar mejores decisiones en tu trabajo diario.`:'')];
 if(action==='simplify')return [P(`Dicho simple: ${t.split(/[.!?]/)[0].trim().toLowerCase()}. Es una idea corta y fácil de aplicar.`)];
 if(action==='expand')return [P(`${t} Por ejemplo, pensá en una situación de todos los días: antes de empezar una tarea grande, conviene dividirla en pasos chicos y fijarte cuál va primero. Así ves el avance y evitás olvidarte de algo importante.`)];
 if(action==='shorten')return [P(t.split(/(?<=[.!?])\s/)[0]||t)];
 if(action==='fix')return [P(t.replace(/\s+/g,' ').replace(/ ,/g,',').trim())];
 if(action==='continue')return [P(`Ahora que tenés clara esta idea, el siguiente paso es llevarla a la práctica. Elegí una situación concreta de tu semana y aplicá lo que viste en ${tema}.`)];
 if(/vocab|glosario|término/i.test(sec+instruction))return [L([`**Objetivo**: lo que querés lograr al terminar ${tema}.`,'**Plan**: la lista ordenada de pasos para llegar al objetivo.','**Prioridad**: qué tarea va primero porque es más importante o urgente.','**Plazo**: la fecha límite para terminar una tarea.','**Recurso**: lo que necesitás (tiempo, personas, materiales).','**Seguimiento**: revisar cada tanto si vas según lo planeado.'])];
 if(/ejemplo/i.test(sec+instruction))return [H('Ejemplos para pensar'),L([`**En casa**: organizar una mudanza aplicando ${tema}.`,'**En el trabajo**: preparar una entrega con fecha fija y varias personas.','**En el estudio**: repartir los temas de un examen en las semanas que quedan.']),N('Elegí el ejemplo que más se parezca a tu situación y probalo esta semana.')];
 if(/resumen/i.test(sec+instruction))return [L([`${tema} sirve para ordenar lo que hay que hacer y anticipar problemas.`,'Dividir en pasos chicos hace que todo sea más manejable.','Revisar el avance permite corregir a tiempo.']),N('Si tenés que quedarte con una sola idea: primero pensá, después hacé.','info')];
 if(/reflex|pregunta/i.test(sec+instruction))return [L([`¿En qué situación reciente te hubiera servido ${tema}?`,'¿Qué paso te cuesta más y por qué?','¿Qué vas a hacer distinto a partir de esta lección?'],true)];
 if(/error/i.test(sec+instruction))return [L(['**Querer hacer todo a la vez**: elegí una prioridad y avanzá de a un paso.','**No dejar margen**: sumá tiempo extra para imprevistos.','**No revisar**: agendá un momento fijo para ver cómo vas.']),N('Equivocarse es parte del proceso: lo importante es detectarlo a tiempo.','warn')];
 return [H(`¿Para qué sirve ${tema}?`),P(`En esta lección vas a ver **${tema}** y por qué te puede ahorrar tiempo y dolores de cabeza. La idea es simple: pensar antes de actuar para que cada paso tenga sentido.`),P('Imaginá que tenés que organizar un cumpleaños para el sábado. Si anotás qué hace falta, quién se encarga de cada cosa y para cuándo, todo sale mejor que si improvisás a último momento.'),N('Al terminar vas a poder aplicar estas ideas a un caso propio. [completar con el objetivo de la unidad]','info')];
}
