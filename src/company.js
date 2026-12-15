// Plataforma empresa: el responsable de una empresa ve el avance de su nómina en los cursos del campus
// (migración 019). Solo muestra avance, promedio, aprobación y último ingreso: nunca respuestas ni entregas.
import {el,box,btn,read,message,relative,dateOnly} from './ui.js';

const DAY=86400000,INACTIVE_DAYS=10;
const STATUS={
 none:['Sin cuenta','neutral','Todavía no se registró en el campus con ese correo.'],
 idle:['Sin cursos','neutral','Tiene cuenta pero no está inscripto en ningún curso.'],
 late:['Inactivo','warn','No entra a sus cursos hace más de '+INACTIVE_DAYS+' días.'],
 progress:['En curso','progress','Avanza en sus cursos.'],
 done:['Completó','approved','Aprobó todos sus cursos.']
};
let state={tab:'Empleados',q:'',area:'',status:''};

/** Empresas que administra el usuario (vacío si no administra ninguna o la migración 019 no está aplicada). */
export async function companyAccess(db,user){
 const {data:admin,error}=await db.from('org_admins').select('org_id').eq('user_id',user.id);
 if(error||!admin?.length)return [];
 const {data:orgs}=await db.from('organizations').select('id,name').in('id',admin.map(a=>a.org_id)).order('name');
 return orgs||[];
}

const pct=(done,total)=>total?Math.round(done*100/total):0;
function summarize(rows){
 const people=new Map();
 for(const r of rows){
   const p=people.get(r.email)||{email:r.email,name:r.full_name||r.email.split('@')[0],area:r.area||'',account:r.has_account,courses:[]};
   if(r.course_id)p.courses.push({id:r.course_id,title:r.course_title,enrolled:r.enrolled_at,total:r.total||0,done:Math.min(r.done||0,r.total||0),average:r.average,approved:!!r.approved,last:r.last_seen});
   people.set(r.email,p);
 }
 const now=Date.now();
 for(const p of people.values()){
   p.percent=p.courses.length?Math.round(p.courses.reduce((s,c)=>s+pct(c.done,c.total),0)/p.courses.length):0;
   p.approved=p.courses.filter(c=>c.approved).length;
   const seen=p.courses.map(c=>c.last&&Date.parse(c.last)).filter(Boolean);
   p.last=seen.length?Math.max(...seen):null;
   const firstEnrol=Math.min(...p.courses.map(c=>Date.parse(c.enrolled)||now));
   const stale=p.last?now-p.last>INACTIVE_DAYS*DAY:now-firstEnrol>7*DAY;
   p.status=!p.account?'none':!p.courses.length?'idle':p.approved===p.courses.length?'done':stale?'late':'progress';
 }
 return [...people.values()];
}

function chip(status){const [text,cls,hint]=STATUS[status];const c=el('span',text,'status-chip '+cls);c.title=hint;return c}
function meter(value,label){
 const m=el('div',null,'co-meter');m.setAttribute('role','meter');m.setAttribute('aria-valuemin','0');m.setAttribute('aria-valuemax','100');
 m.setAttribute('aria-valuenow',String(value));m.setAttribute('aria-label',label);
 const fill=el('i');fill.style.width=value+'%';m.append(fill);return m;
}
function stat(value,title,note,warn){
 const s=el('div',null,'co-stat'+(warn?' warn':''));s.append(el('strong',String(value)),el('span',title));if(note)s.append(el('small',note));return s;
}
const lastSeen=t=>t?'Último ingreso '+relative(new Date(t).toISOString()):'Nunca entró';

function filtered(people){
 const q=state.q.trim().toLowerCase();
 return people.filter(p=>(!q||p.name.toLowerCase().includes(q)||p.email.includes(q))&&(!state.area||p.area===state.area)&&(!state.status||p.status===state.status));
}

function employeeList(people){
 const list=el('div',null,'co-list');
 if(!people.length){list.append(el('p','No hay empleados que coincidan con el filtro.','muted'));return list}
 for(const p of people){
   const row=el('details',null,'co-row'),sum=el('summary');
   const who=el('div',null,'co-who');who.append(el('strong',p.name),el('small',p.email));
   const prog=el('div',null,'co-prog');
   if(p.courses.length)prog.append(meter(p.percent,'Avance de '+p.name),el('small',p.percent+'% · '+p.approved+' de '+p.courses.length+' aprobados'));
   else prog.append(el('small',p.account?'Sin cursos':'Sin cuenta en el campus','muted'));
   const tags=el('div',null,'co-tags');if(p.area)tags.append(el('span',p.area,'co-area'));tags.append(chip(p.status));
   sum.append(who,prog,tags);row.append(sum);
   const body=el('div',null,'co-detail');
   if(!p.account)body.append(el('p','Invitá a '+p.email+' a registrarse en el campus con ese mismo correo para empezar a ver su avance.','muted'));
   else if(!p.courses.length)body.append(el('p','Todavía no se inscribió en ningún curso.','muted'));
   for(const c of p.courses){
     const line=el('div',null,'co-course');
     const t=el('div');t.append(el('strong',c.title),el('small','Inscripto el '+dateOnly(c.enrolled)+' · '+lastSeen(c.last)));
     const m=el('div',null,'co-prog');m.append(meter(pct(c.done,c.total),'Avance en '+c.title),el('small',c.done+' de '+c.total+' actividades'+(c.average!=null?' · promedio '+c.average:'')));
     line.append(t,m,c.approved?el('span','✓ Aprobado','status-chip approved'):el('span','En curso','status-chip progress'));
     body.append(line);
   }
   row.append(body);list.append(row);
 }
 return list;
}

function courseList(people){
 const map=new Map();
 for(const p of people)for(const c of p.courses){
   const x=map.get(c.id)||{title:c.title,n:0,percent:0,approved:0,late:0};
   x.n++;x.percent+=pct(c.done,c.total);if(c.approved)x.approved++;
   if(!c.approved&&(!c.last||Date.now()-Date.parse(c.last)>INACTIVE_DAYS*DAY))x.late++;
   map.set(c.id,x);
 }
 const list=el('div',null,'co-list');
 if(!map.size){list.append(el('p','Ningún empleado del filtro está inscripto en cursos.','muted'));return list}
 for(const x of [...map.values()].sort((a,b)=>b.n-a.n)){
   const avg=Math.round(x.percent/x.n),row=el('div',null,'co-row co-course-row');
   const who=el('div',null,'co-who');who.append(el('strong',x.title),el('small',x.n+(x.n===1?' empleado inscripto':' empleados inscriptos')));
   const prog=el('div',null,'co-prog');prog.append(meter(avg,'Avance medio en '+x.title),el('small','Avance medio '+avg+'% · '+x.approved+(x.approved===1?' aprobado':' aprobados')));
   const tags=el('div',null,'co-tags');if(x.late)tags.append(el('span',x.late+' sin ingresar hace '+INACTIVE_DAYS+'+ días','status-chip warn'));
   row.append(who,prog,tags);list.append(row);
 }
 return list;
}

// Excel en español separa con punto y coma; las celdas que empiezan con = + - @ se neutralizan.
function csv(people){
 const cell=v=>{let s=String(v??'');if(/^[=+\-@]/.test(s))s="'"+s;return /[";\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
 const lines=[['Nombre','Correo','Área','Estado','Curso','Actividades hechas','Actividades totales','Avance %','Promedio','Aprobado','Último ingreso']];
 for(const p of people){
   if(!p.courses.length)lines.push([p.name,p.email,p.area,STATUS[p.status][0],'','','','','','','']);
   for(const c of p.courses)lines.push([p.name,p.email,p.area,STATUS[p.status][0],c.title,c.done,c.total,pct(c.done,c.total),c.average??'',c.approved?'Sí':'No',c.last?new Date(c.last).toLocaleDateString('es-AR'):'']);
 }
 return '﻿'+lines.map(l=>l.map(cell).join(';')).join('\r\n');
}
function download(name,text){
 const a=el('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));a.download=name;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

function roster(db,org,people,reload){
 const s=box();
 const intro=el('p','Cargá una persona por línea: correo, nombre y área separados por coma. Si el correo ya está, se actualizan el nombre y el área. El avance aparece cuando la persona se registra en el campus con ese correo.','muted');
 const ta=el('textarea');ta.rows=5;ta.placeholder='ana.gomez@empresa.com, Ana Gómez, Ventas\nbruno.diaz@empresa.com, Bruno Díaz, Operaciones';
 ta.setAttribute('aria-label','Empleados a agregar');
 const add=btn('➕ Agregar a la nómina',async()=>{
   const lines=ta.value.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
   if(!lines.length)throw new Error('Escribí al menos un correo.');
   const bad=[],items=[];
   for(const l of lines){
     const [mail='',name='',area='']=l.split(/[;,\t]/).map(x=>x.trim());
     if(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail))items.push({mail:mail.toLowerCase(),name:name.slice(0,100),area:area.slice(0,80)});else bad.push(l);
   }
   if(bad.length)throw new Error('Revisá estas líneas, el correo no es válido: '+bad.slice(0,3).join(' | ')+(bad.length>3?' …':''));
   for(let i=0;i<items.length;i+=10)await Promise.all(items.slice(i,i+10).map(x=>read(db.rpc('org_add_member',{oid:org.id,member_email:x.mail,member_name:x.name,member_area:x.area}))));
   ta.value='';await reload();message(items.length===1?'Se agregó 1 persona a la nómina.':'Se agregaron '+items.length+' personas a la nómina.');
 },'primary');
 const formBox=el('div',null,'co-add');formBox.append(el('h3','Agregar empleados'),intro,ta,add);
 s.append(formBox,el('h3',people.length+(people.length===1?' persona en la nómina':' personas en la nómina')));
 const list=el('ul',null,'co-roster');
 for(const p of [...people].sort((a,b)=>a.name.localeCompare(b.name))){
   const li=el('li'),who=el('div',null,'co-who');who.append(el('strong',p.name),el('small',p.email+(p.area?' · '+p.area:'')));
   const rm=btn('🗑 Quitar',async()=>{
     if(!confirm('¿Quitar a '+p.name+' de la nómina? Deja de aparecer en este panel; su cuenta y sus cursos no cambian.'))return;
     await read(db.rpc('org_remove_member',{oid:org.id,member_email:p.email}));await reload();message(p.name+' ya no está en la nómina.');
   },'co-remove');
   rm.setAttribute('aria-label','Quitar a '+p.name);li.append(who,rm);list.append(li);
 }
 s.append(list);return s;
}

/** Panel principal de la empresa. */
export async function companyPanel({db,orgs,org,onOrg,goLearning}){
 const people=summarize(await read(db.rpc('org_report',{oid:org.id})));
 const s=box();s.className='company';
 const head=el('div',null,'co-head'),title=box(el('small','🏢 Panel de la empresa','eyebrow'),el('h1',org.name));
 const tools=el('div',null,'co-tools');
 if(orgs.length>1){
   const pick=el('select');pick.setAttribute('aria-label','Empresa');
   for(const o of orgs){const op=el('option',o.name);op.value=o.id;op.selected=o.id===org.id;pick.append(op)}
   pick.onchange=()=>onOrg(pick.value);tools.append(pick);
 }
 tools.append(btn('🎓 Mi aprendizaje',goLearning));
 head.append(title,tools);s.append(head);

 const enrol=people.flatMap(p=>p.courses),withAccount=people.filter(p=>p.account).length;
 const avg=enrol.length?Math.round(enrol.reduce((t,c)=>t+pct(c.done,c.total),0)/enrol.length):0;
 const late=people.filter(p=>p.status==='late').length;
 const stats=el('div',null,'co-stats');
 stats.append(stat(people.length,'Empleados en la nómina',withAccount+' con cuenta en el campus'),
   stat(enrol.length,'Inscripciones',new Set(enrol.map(c=>c.id)).size+' cursos distintos'),
   stat(avg+'%','Avance medio','de los cursos en los que están inscriptos'),
   stat(enrol.filter(c=>c.approved).length,'Cursos aprobados',enrol.length?pct(enrol.filter(c=>c.approved).length,enrol.length)+'% de las inscripciones':null),
   stat(late,'Inactivos','sin ingresar hace más de '+INACTIVE_DAYS+' días',late>0));
 s.append(stats);

 const tabs=el('div',null,'tabs co-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Secciones del panel');
 const panel=el('div',null,'co-panel');
 const reload=async()=>{const fresh=await companyPanel({db,orgs,org,onOrg,goLearning});s.replaceWith(fresh)};
 const filters=el('div',null,'co-filters');
 const search=el('input');search.type='search';search.placeholder='Buscar por nombre o correo';search.value=state.q;search.setAttribute('aria-label','Buscar empleado');
 const areaSel=el('select');areaSel.setAttribute('aria-label','Área');
 for(const a of ['',...new Set(people.map(p=>p.area).filter(Boolean))].sort()){const o=el('option',a||'Todas las áreas');o.value=a;o.selected=a===state.area;areaSel.append(o)}
 const statusSel=el('select');statusSel.setAttribute('aria-label','Estado');
 for(const [k,[t]] of [['',['Todos los estados']],...Object.entries(STATUS)]){const o=el('option',t);o.value=k;o.selected=k===state.status;statusSel.append(o)}
 const exportBtn=btn('⬇ Descargar CSV',()=>download('avance-'+org.name.toLowerCase().replace(/[^a-z0-9]+/gi,'-')+'.csv',csv(filtered(people))));
 exportBtn.title='Descarga el avance de los empleados filtrados (se abre con Excel o Google Sheets).';
 filters.append(search,areaSel,statusSel,exportBtn);
 function draw(){
   for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.tab===state.tab));
   filters.hidden=state.tab==='Nómina';
   const list=filtered(people);
   panel.replaceChildren(state.tab==='Empleados'?employeeList(list):state.tab==='Cursos'?courseList(list):roster(db,org,people,reload));
 }
 for(const [t,icon] of [['Empleados','👥'],['Cursos','🎓'],['Nómina','✎']]){
   const b=el('button',icon+' '+t);b.type='button';b.dataset.tab=t;b.onclick=()=>{state.tab=t;draw()};tabs.append(b);
 }
 search.oninput=()=>{state.q=search.value;draw()};
 areaSel.onchange=()=>{state.area=areaSel.value;draw()};
 statusSel.onchange=()=>{state.status=statusSel.value;draw()};
 if(!people.length&&state.tab!=='Nómina')state.tab='Nómina';
 s.append(tabs,filters,panel);draw();
 s.append(el('p','Este panel muestra solo avance, promedios, aprobaciones e ingresos. Las respuestas, entregas y mensajes de cada persona quedan entre ella y sus docentes.','co-privacy muted'));
 return s;
}
