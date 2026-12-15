// Participantes del curso (migración 020): método de inscripción, inscripción por correo, bajas y grupos.
import {el,box,btn,read,message,dateOnly} from './ui.js';

export const ENROL_MODES={open:'Abierta: cualquier cuenta del campus se inscribe desde el catálogo',key:'Con clave: se inscribe quien conoce la clave',closed:'Cerrada: solo inscribe el docente'};
const MAIL=/^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const missing=e=>/enrol_mode|course_groups|group_members|teacher_enrol|set_enrol_key|schema cache|does not exist|desconocida/i.test(e?.message||'');
const NEEDS='Para usar inscripción con clave, grupos y bajas, corré la migración 020_enrolment_groups_rubrics.sql en Supabase.';

/** Grupos del curso y a qué grupo pertenece cada estudiante (vacío si la migración no está aplicada). */
export async function courseGroups(db,cid){
 const [g,m]=await Promise.all([db.from('course_groups').select('id,name').eq('course_id',cid).order('name'),db.from('group_members').select('student_id,group_id').eq('course_id',cid)]);
 if(g.error||m.error)return {groups:[],member:new Map(),ok:false};
 return {groups:g.data,member:new Map(m.data.map(x=>[x.student_id,x.group_id])),ok:true};
}

function enrolMethod(db,course,refresh){
 const s=el('div',null,'pt-block');s.append(el('h3','Método de inscripción'));
 const mode=course.enrol_mode||'open';
 const group=el('div',null,'pt-modes');group.setAttribute('role','radiogroup');group.setAttribute('aria-label','Método de inscripción');
 for(const [k,t] of Object.entries(ENROL_MODES)){
   const l=el('label',null,'option'),r=el('input');r.type='radio';r.name='enrol_mode';r.value=k;r.checked=k===mode;
   const [title,rest]=t.split(': ');const txt=el('span');txt.append(el('strong',title),el('small',rest));l.append(r,txt);group.append(l);
 }
 const key=el('input');key.type='text';key.autocomplete='off';key.maxLength=64;key.placeholder=mode==='key'?'Escribí una clave nueva para reemplazar la actual':'Clave de inscripción (mínimo 4 caracteres)';
 const keyLabel=el('label','Clave de inscripción');keyLabel.append(key,el('small','Por seguridad la clave no se puede volver a ver: si la olvidás, poné una nueva. Diez intentos fallidos bloquean a esa persona por una hora.','hint'));
 const sync=()=>{keyLabel.hidden=group.querySelector(':checked').value!=='key'};
 group.onchange=sync;sync();
 const save=btn('Guardar método',async()=>{
   const next=group.querySelector(':checked').value;
   if(next==='key'&&mode!=='key'&&key.value.trim().length<4)throw Error('Escribí una clave de al menos 4 caracteres.');
   if(next==='key'&&key.value.trim())await read(db.rpc('set_enrol_key',{cid:course.id,new_key:key.value.trim()}));
   await read(db.from('courses').update({enrol_mode:next}).eq('id',course.id));
   key.value='';message(next==='key'?'Listo: el curso pide clave para inscribirse. Compartila con tus estudiantes.':next==='closed'?'Listo: la inscripción quedó cerrada. Inscribí a tus estudiantes por correo.':'Listo: la inscripción está abierta.');
   await refresh();
 },'primary');
 s.append(group,keyLabel,save);return s;
}

function enrolByMail(db,course,refresh,note){
 const s=el('div',null,'pt-block');
 s.append(el('h3','Inscribir por correo'),el('p','Pegá los correos separados por coma, espacio o renglón. Las personas tienen que tener cuenta en el campus con ese correo.','muted'));
 const ta=el('textarea');ta.rows=3;ta.placeholder='ana@empresa.com, bruno@empresa.com';ta.setAttribute('aria-label','Correos a inscribir');
 const result=el('div',null,'pt-result');result.setAttribute('aria-live','polite');
 const go=btn('➕ Inscribir',async()=>{
   const list=[...new Set(ta.value.split(/[\s,;]+/).map(x=>x.trim().toLowerCase()).filter(Boolean))];
   if(!list.length)throw Error('Escribí al menos un correo.');
   const bad=list.filter(x=>!MAIL.test(x));if(bad.length)throw Error('Estos correos no son válidos: '+bad.slice(0,4).join(', '));
   const res=await read(db.rpc('teacher_enrol',{cid:course.id,emails:list}));
   const by=k=>res.filter(r=>r.status===k).map(r=>r.email);
   const out=el('div');
   if(by('added').length)out.append(el('p','✓ Inscriptos: '+by('added').join(', '),'pt-ok'));
   if(by('already').length)out.append(el('p','Ya estaban inscriptos: '+by('already').join(', '),'muted'));
   if(by('teacher').length)out.append(el('p','Son docentes del curso: '+by('teacher').join(', '),'muted'));
   if(by('missing').length)out.append(el('p','⚠ Sin cuenta en el campus (pediles que se registren con ese correo y volvé a inscribirlos): '+by('missing').join(', '),'pt-warn'));
   ta.value='';if(by('added').length)return refresh(out);
   result.replaceChildren(...out.childNodes);
 },'primary');
 if(note)result.append(...note.childNodes);
 s.append(ta,go,result);return s;
}

function groupsEditor(db,course,groups,member,refresh){
 const s=el('div',null,'pt-block');
 s.append(el('h3','Grupos'),el('p','Armá comisiones o equipos para filtrar la libreta y la corrección por grupo. Cada estudiante puede estar en un grupo.','muted'));
 const row=el('div',null,'pt-inline'),name=el('input');name.maxLength=80;name.placeholder='Nombre del grupo (por ejemplo: Comisión mañana)';name.setAttribute('aria-label','Nombre del grupo nuevo');
 row.append(name,btn('➕ Crear grupo',async()=>{
   const n=name.value.trim();if(!n)throw Error('Escribí el nombre del grupo.');
   if(groups.some(g=>g.name.toLowerCase()===n.toLowerCase()))throw Error('Ya hay un grupo con ese nombre.');
   await read(db.from('course_groups').insert({course_id:course.id,name:n}));message('Grupo «'+n+'» creado.');await refresh();
 }));
 s.append(row);
 if(groups.length){
   const ul=el('ul',null,'pt-groups');
   for(const g of groups){
     const n=[...member.values()].filter(x=>x===g.id).length;
     const li=el('li');li.append(el('span',g.name),el('small',n+(n===1?' estudiante':' estudiantes'),'muted'));
     const rm=btn('🗑 Borrar',async()=>{
       if(!confirm('¿Borrar el grupo «'+g.name+'»? Sus estudiantes quedan sin grupo; no se borra ninguna nota.'))return;
       await read(db.from('course_groups').delete().eq('id',g.id));message('Grupo borrado.');await refresh();
     },'pt-remove');rm.setAttribute('aria-label','Borrar el grupo '+g.name);
     li.append(rm);ul.append(li);
   }
   s.append(ul);
 }
 return s;
}

function roster(db,course,people,groups,member,refresh){
 const s=el('div',null,'pt-block');
 s.append(el('h3',people.length+(people.length===1?' estudiante inscripto':' estudiantes inscriptos')));
 const search=el('input');search.type='search';search.placeholder='Buscar por correo';search.setAttribute('aria-label','Buscar estudiante');
 const ul=el('ul',null,'pt-people');
 const draw=()=>{
   ul.replaceChildren();const q=search.value.trim().toLowerCase();
   for(const p of people.filter(p=>p.email.toLowerCase().includes(q))){
     const li=el('li'),who=el('div',null,'co-who');
     who.append(el('strong',p.is_test?'🧪 Alumno de prueba':p.email),el('small','Inscripto el '+dateOnly(p.enrolled_at)));
     const tools=el('div',null,'pt-tools');
     if(groups.length){
       const sel=el('select');sel.setAttribute('aria-label','Grupo de '+p.email);
       for(const [v,t] of [['','Sin grupo'],...groups.map(g=>[g.id,g.name])]){const o=el('option',t);o.value=v;o.selected=(member.get(p.student_id)||'')===v;sel.append(o)}
       sel.onchange=async()=>{
         sel.disabled=true;
         try{await read(db.rpc('set_student_group',{cid:course.id,sid:p.student_id,gid:sel.value||null}));member.set(p.student_id,sel.value||undefined);if(!sel.value)member.delete(p.student_id);message('Grupo actualizado.')}
         catch(e){message(e.message)}finally{sel.disabled=false}
       };
       tools.append(sel);
     }
     if(!p.is_test){
       const rm=btn('Dar de baja',async()=>{
         if(!confirm('¿Dar de baja a '+p.email+'? Deja de ver el curso. Sus entregas y notas se conservan por si lo volvés a inscribir.'))return;
         await read(db.rpc('teacher_unenrol',{cid:course.id,sid:p.student_id}));message(p.email+' fue dado de baja.');await refresh();
       },'pt-remove');rm.setAttribute('aria-label','Dar de baja a '+p.email);tools.append(rm);
     }
     li.append(who,tools);ul.append(li);
   }
   if(!ul.children.length)ul.append(el('li',people.length?'Nadie coincide con la búsqueda.':'Todavía no hay estudiantes inscriptos.','muted'));
 };
 search.oninput=draw;draw();
 if(people.length>5)s.append(search);
 s.append(ul);return s;
}

/** Panel «Participantes y grupos» de la configuración del curso. */
export function participantsPanel(db,course,refresh,note=null){
 const wrap=box();wrap.className='participants';
 wrap.append(el('p','Cargando participantes…','muted'));
 (async()=>{
   if(!('enrol_mode' in course)){wrap.replaceChildren(el('p',NEEDS,'pt-warn'));return}
   const [people,{groups,member,ok}]=await Promise.all([read(db.rpc('course_roster',{cid:course.id})),courseGroups(db,course.id)]);
   const reload=async n=>{wrap.replaceWith(participantsPanel(db,course,refresh,n instanceof Node?n:null))};
   wrap.replaceChildren(enrolMethod(db,course,refresh),enrolByMail(db,course,reload,note));
   if(ok)wrap.append(groupsEditor(db,course,groups,member,reload));else wrap.append(el('p',NEEDS,'pt-warn'));
   wrap.append(roster(db,course,people,ok?groups:[],member,reload));
 })().catch(e=>wrap.replaceChildren(el('p',missing(e)?NEEDS:e.message,'pt-warn')));
 return wrap;
}
