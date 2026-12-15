// Plataforma empresa (migraciones 019 y 021): avance de la nómina, planes de capacitación por empresa,
// sector, puesto o persona, y carga masiva de empleados. Solo muestra avance, promedio, aprobación e
// ingresos: nunca respuestas, entregas ni mensajes.
import {el,box,btn,read,message,relative} from './ui.js';

const DAY=86400000,INACTIVE_DAYS=10,PAGE=50;
const STATUS={
 none:['Sin cuenta','neutral','Todavía no se registró en el campus con ese correo.'],
 idle:['Sin cursos','neutral','Tiene cuenta pero no está inscripto en ningún curso.'],
 late:['Inactivo','warn','No entra a sus cursos hace más de '+INACTIVE_DAYS+' días.'],
 progress:['En curso','progress','Avanza en sus cursos.'],
 done:['Completó','approved','Aprobó todos sus cursos.']
};
// Estado de una persona en un curso de un plan.
const CELL={
 done:['Aprobado','approved'],progress:['En curso','progress'],start:['Sin empezar','neutral'],
 pending:['No inscripto','warn'],noaccount:['Sin cuenta','neutral']
};
let state={cart:[],course:null,cat:'',catQ:'',planDraft:null,tab:'Avance',q:'',area:'',role:'',status:'',limit:PAGE,plan:null,rosterQ:'',rosterLimit:PAGE,sel:new Set(),editing:null};
let lastOrg=null;

/** Empresas que administra el usuario (vacío si no administra ninguna o la migración 019 no está aplicada). */
export async function companyAccess(db,user){
 const {data:admin,error}=await db.from('org_admins').select('org_id').eq('user_id',user.id);
 if(error||!admin?.length)return [];
 const {data:orgs}=await db.from('organizations').select('id,name').in('id',admin.map(a=>a.org_id)).order('name');
 return orgs||[];
}

/** El empleado que entra queda inscripto en los cursos de sus planes (migración 021; si no está, no hace nada). */
export async function claimPlans(db){
 try{const {data}=await db.rpc('claim_org_plans');return data||0}catch{return 0}
}

const pct=(done,total)=>total?Math.round(done*100/total):0;
const plural=(n,one,many)=>n+' '+(n===1?one:many);
const today=()=>new Date().toISOString().slice(0,10);
const fmtDate=d=>d?new Date(d+'T12:00:00').toLocaleDateString('es-AR',{day:'numeric',month:'short',year:'numeric'}):'';
const missing021=e=>/org_plans|org_add_members|role_title|org_plan|schema cache|does not exist/i.test(e?.message||'');

function summarize(rows){
 const people=new Map();
 for(const r of rows){
   const p=people.get(r.email)||{email:r.email,name:r.full_name||r.email.split('@')[0],area:r.area||'',role:r.role_title||'',account:r.has_account,courses:[]};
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
 return [...people.values()].sort((a,b)=>a.name.localeCompare(b.name));
}

// ---------- Piezas visuales ----------
function chip(text,cls,hint){const c=el('span',text,'status-chip '+cls);if(hint)c.title=hint;return c}
const statusChip=s=>chip(STATUS[s][0],STATUS[s][1],STATUS[s][2]);
function meter(value,label){
 const m=el('div',null,'co-meter');m.setAttribute('role','meter');m.setAttribute('aria-valuemin','0');m.setAttribute('aria-valuemax','100');
 m.setAttribute('aria-valuenow',String(value));m.setAttribute('aria-label',label);
 const fill=el('i');fill.style.width=value+'%';m.append(fill);return m;
}
function progress(value,label,note){const d=el('div',null,'co-prog');d.append(meter(value,label),el('small',note));return d}
function stat(value,title,note,warn){
 const s=el('div',null,'co-stat'+(warn?' warn':''));s.append(el('strong',String(value)),el('span',title));if(note)s.append(el('small',note));return s;
}
const lastSeen=t=>t?relative(new Date(t).toISOString()):'Nunca';
function select(label,options,value,onChange){
 const s=el('select');s.setAttribute('aria-label',label);
 for(const [v,t] of options){const o=el('option',t);o.value=v;o.selected=v===value;s.append(o)}
 s.onchange=()=>onChange(s.value);return s;
}
function search(label,value,onInput){
 const i=el('input');i.type='search';i.placeholder=label;i.value=value;i.setAttribute('aria-label',label);
 i.oninput=()=>onInput(i.value);return i;
}
function more(shown,total,onMore){
 if(shown>=total)return null;
 const b=btn('Mostrar '+Math.min(PAGE,total-shown)+' más ('+shown+' de '+total+')',onMore,'co-more');return b;
}
const distinct=(people,key)=>[...new Set(people.map(p=>p[key]).filter(Boolean))].sort((a,b)=>a.localeCompare(b));

// Excel en español separa con punto y coma; las celdas que empiezan con = + - @ se neutralizan.
function csvText(lines){
 const cell=v=>{let s=String(v??'');if(/^[=+\-@]/.test(s))s="'"+s;return /[";\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
 return '﻿'+lines.map(l=>l.map(cell).join(';')).join('\r\n');
}
function download(name,text){
 const a=el('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));a.download=name;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
const slug=s=>s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');

// ---------- Avance ----------
function filtered(people){
 const q=state.q.trim().toLowerCase();
 return people.filter(p=>(!q||p.name.toLowerCase().includes(q)||p.email.includes(q))&&(!state.area||p.area===state.area)
   &&(!state.role||p.role===state.role)&&(!state.status||p.status===state.status));
}
function personRow(p){
 const row=el('details',null,'co-row'),sum=el('summary');
 const who=el('div',null,'co-who');who.append(el('strong',p.name),el('small',p.email));
 const where=el('div',null,'co-where');where.append(el('span',p.area||'—'),el('small',p.role||''));
 const prog=p.courses.length?progress(p.percent,'Avance de '+p.name,p.percent+'% · '+p.approved+'/'+p.courses.length+' aprobados'):el('small',p.account?'Sin cursos':'Sin cuenta','muted co-prog');
 sum.append(who,where,prog,el('small',lastSeen(p.last),'co-last'),statusChip(p.status));row.append(sum);
 const body=el('div',null,'co-detail');
 if(!p.account)body.append(el('p','Pedile a '+p.email+' que se registre en el campus con ese mismo correo: sus planes se inscriben solos.','muted'));
 else if(!p.courses.length)body.append(el('p','Todavía no está inscripto en ningún curso.','muted'));
 for(const c of p.courses){
   const line=el('div',null,'co-course');
   const t=el('div');t.append(el('strong',c.title),el('small','Último ingreso: '+lastSeen(c.last)));
   line.append(t,progress(pct(c.done,c.total),'Avance en '+c.title,c.done+'/'+c.total+' actividades'+(c.average!=null?' · promedio '+c.average:'')),
     c.approved?chip('✓ Aprobado','approved'):chip('En curso','progress'));
   body.append(line);
 }
 row.append(body);return row;
}
function progressTab(people,org,redraw){
 const wrap=el('div',null,'co-pane');
 const bar=el('div',null,'co-filters');
 const list=filtered(people);
 bar.append(search('Buscar nombre o correo',state.q,v=>{state.q=v;state.limit=PAGE;redraw(true)}),
   select('Sector',[['','Todos los sectores'],...distinct(people,'area').map(a=>[a,a])],state.area,v=>{state.area=v;state.limit=PAGE;redraw()}),
   select('Puesto',[['','Todos los puestos'],...distinct(people,'role').map(a=>[a,a])],state.role,v=>{state.role=v;state.limit=PAGE;redraw()}),
   select('Estado',[['','Todos los estados'],...Object.entries(STATUS).map(([k,[t]])=>[k,t])],state.status,v=>{state.status=v;state.limit=PAGE;redraw()}),
   btn('⬇ CSV',()=>{
     const lines=[['Nombre','Correo','Sector','Puesto','Estado','Curso','Actividades hechas','Actividades totales','Avance %','Promedio','Aprobado','Último ingreso']];
     for(const p of list){
       if(!p.courses.length)lines.push([p.name,p.email,p.area,p.role,STATUS[p.status][0],'','','','','','','']);
       for(const c of p.courses)lines.push([p.name,p.email,p.area,p.role,STATUS[p.status][0],c.title,c.done,c.total,pct(c.done,c.total),c.average??'',c.approved?'Sí':'No',c.last?new Date(c.last).toLocaleDateString('es-AR'):'']);
     }
     download('avance-'+slug(org.name)+'.csv',csvText(lines));
   },'co-csv'));
 const head=el('div',null,'co-thead');for(const t of ['Persona','Sector y puesto','Avance','Último ingreso','Estado'])head.append(el('span',t));
 const rows=el('div',null,'co-list');
 if(!list.length)rows.append(el('p','No hay empleados que coincidan con el filtro.','muted co-empty'));
 for(const p of list.slice(0,state.limit))rows.append(personRow(p));
 const m=more(Math.min(state.limit,list.length),list.length,()=>{state.limit+=PAGE;redraw()});
 wrap.append(bar,el('p',plural(list.length,'persona','personas')+(list.length!==people.length?' de '+people.length:''),'co-count'),head,rows);if(m)wrap.append(m);
 return wrap;
}

// ---------- Cursos ----------
// ---------- Catálogo de cursos ----------
const KIND={lesson:'Lección',video:'Video',resource:'Material',cards:'Tarjetas',exercise:'Ejercicio',practice:'Autoevaluación',assignment:'Tarea',exam:'Examen'};
const hoursText=h=>h?(Number(h)%1?String(Number(h)).replace('.',','):Number(h))+' h':'';
const courseMeta=c=>[c.units?.length?plural(c.units.length,'unidad','unidades'):null,plural(c.activities,'actividad','actividades'),c.assessments?plural(c.assessments,'evaluación','evaluaciones'):null].filter(Boolean).join(' · ');
/** Cursos que la empresa puede usar en sus planes, con temario (migración 023) o sin él (021). */
async function loadCatalog(ctx){
 if(ctx.catalog)return ctx.catalog;
 const {data,error}=await ctx.db.rpc('org_course_catalog',{oid:ctx.org.id});
 if(!error)ctx.catalog={legacy:false,courses:(data||[]).map(c=>({...c,hours:c.hours==null?null:Number(c.hours),units:c.units||[]}))};
 else{
   const old=await read(ctx.db.rpc('org_plan_courses_available',{oid:ctx.org.id}));
   ctx.catalog={legacy:true,courses:(old||[]).map(c=>({...c,intro:'',category:'',level:'',hours:null,assessments:0,units:[]}))};
 }
 return ctx.catalog;
}
function courseStatsMap(people){
 const map=new Map();
 for(const p of people)for(const c of p.courses){
   const x=map.get(c.id)||{title:c.title,n:0,percent:0,approved:0,late:0};
   x.n++;x.percent+=pct(c.done,c.total);if(c.approved)x.approved++;
   if(!c.approved&&(!c.last||Date.now()-Date.parse(c.last)>INACTIVE_DAYS*DAY))x.late++;
   map.set(c.id,x);
 }
 return map;
}
const statsLine=x=>x?plural(x.n,'inscripto','inscriptos')+' de la empresa · avance '+Math.round(x.percent/x.n)+'% · '+x.approved+' aprobados':null;
function metaRow(c){
 const m=el('div',null,'co-cat-meta');
 if(c.category)m.append(el('span',c.category,'co-cat-tag'));
 for(const t of [c.level,hoursText(c.hours)])if(t)m.append(el('span',t,'co-cat-info'));
 return m;
}
function cartToggle(c,redraw){
 const l=el('label',null,'co-cart-pick'),i=el('input');i.type='checkbox';i.checked=state.cart.includes(c.id);
 i.setAttribute('aria-label','Sumar «'+c.title+'» al plan');
 i.onchange=()=>{state.cart=i.checked?[...state.cart,c.id]:state.cart.filter(x=>x!==c.id);redraw()};
 l.append(i,el('span','Sumar al plan'));return l;
}
function startPlan(ids,redraw){state.planDraft=[...ids];state.cart=[];state.tab='Planes';state.plan='new';redraw()}
function cartBar(ctx,courses){
 if(!state.cart.length)return null;
 const bar=el('div',null,'co-cartbar');bar.setAttribute('role','region');bar.setAttribute('aria-label','Cursos elegidos para un plan');
 const names=state.cart.map(id=>courses.find(c=>c.id===id)?.title).filter(Boolean);
 const hours=state.cart.reduce((t,id)=>t+(courses.find(c=>c.id===id)?.hours||0),0);
 const txt=el('div',null,'co-cartbar-txt');
 txt.append(el('strong',plural(names.length,'curso elegido','cursos elegidos')+(hours?' · '+hoursText(hours):'')),el('small',names.join(' → ')));
 bar.append(txt,btn('Vaciar',()=>{state.cart=[];ctx.redraw()},'co-link'),btn('➕ Crear plan',()=>startPlan(state.cart,ctx.redraw),'primary'));
 return bar;
}

async function catalogTab(ctx){
 const {people,redraw}=ctx,{legacy,courses}=await loadCatalog(ctx),stats=courseStatsMap(people);
 const open=state.course&&courses.find(c=>c.id===state.course);
 if(open)return courseDetail(ctx,open,stats.get(open.id),courses);
 const wrap=el('div',null,'co-pane');
 wrap.append(el('p','Los cursos que podés usar en los planes de capacitación: los de inscripción abierta y los que dictás vos. Abrí uno para ver de qué trata y su temario, o tildá varios y armá un plan con ellos.','muted'));
 if(legacy)wrap.append(el('p','⚠ Para ver la presentación, el temario, la categoría y la duración de cada curso hay que correr la migración 023_course_catalog.sql en Supabase.','pt-warn'));
 const cats=[...new Set(courses.map(c=>c.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
 if(state.cat&&!cats.includes(state.cat))state.cat='';
 const bar=el('div',null,'co-filters');
 bar.append(search('Buscar curso',state.catQ,v=>{state.catQ=v;redraw(true)}));
 if(cats.length){
   const chips=el('div',null,'co-cat-chips');chips.setAttribute('role','group');chips.setAttribute('aria-label','Categorías');
   for(const [v,t] of [['','Todas'],...cats.map(c=>[c,c])]){
     const n=v?courses.filter(c=>c.category===v).length:courses.length;
     const b=btn(t+' · '+n,()=>{state.cat=v;redraw()},'co-cat-chip');b.setAttribute('aria-pressed',String(state.cat===v));chips.append(b);
   }
   bar.append(chips);
 }
 wrap.append(bar);
 const q=state.catQ.trim().toLowerCase();
 const list=courses.filter(c=>(!state.cat||c.category===state.cat)&&(!q||[c.title,c.summary,c.category,c.level].join(' ').toLowerCase().includes(q)));
 const grid=el('div',null,'co-cat-grid');
 for(const c of list){
   const card=el('article',null,'co-cat-card'+(state.cart.includes(c.id)?' picked':''));
   const title=el('button',c.title,'co-cat-title');title.type='button';title.onclick=()=>{state.course=c.id;redraw()};
   card.append(metaRow(c),title);
   if(c.summary)card.append(el('p',c.summary,'co-cat-sum'));
   card.append(el('small',courseMeta(c),'muted'));
   const st=statsLine(stats.get(c.id));if(st)card.append(el('small',st,'co-cat-stats'));
   const foot=el('div',null,'co-cat-foot');foot.append(cartToggle(c,redraw),btn('Ver temario',()=>{state.course=c.id;redraw()}));
   card.append(foot);grid.append(card);
 }
 if(!courses.length)wrap.append(el('p','No hay cursos disponibles: los planes usan cursos con inscripción abierta o que dictes vos.','muted co-empty'));
 else if(!list.length)wrap.append(el('p','Ningún curso coincide con la búsqueda.','muted co-empty'));
 wrap.append(grid);
 const cb=cartBar(ctx,courses);if(cb)wrap.append(cb);
 // Avance de la empresa en todos los cursos donde hay empleados (también los que no están en el catálogo).
 if(stats.size){wrap.append(el('h3','Avance de la empresa por curso','co-subhead'),courseProgress(stats))}
 return wrap;
}

function courseDetail(ctx,c,stats,courses){
 const {redraw}=ctx,wrap=el('div',null,'co-pane co-coursedetail');
 const top=el('div',null,'co-pane-head');
 const picked=state.cart.includes(c.id);
 const acts=el('div',null,'co-actions');
 acts.append(btn(picked?'✓ En el plan':'➕ Sumar al plan',()=>{state.cart=picked?state.cart.filter(x=>x!==c.id):[...state.cart,c.id];redraw()},picked?'':'primary'),
   btn('Crear plan con este curso',()=>startPlan(state.cart.includes(c.id)?state.cart:[...state.cart,c.id],redraw)));
 top.append(btn('← Catálogo',()=>{state.course=null;redraw()},'co-link'),acts);
 wrap.append(top,metaRow(c),el('h2',c.title));
 if(c.summary)wrap.append(el('p',c.summary,'co-course-sum'));
 wrap.append(el('small',courseMeta(c),'muted'));
 const st=statsLine(stats);if(st)wrap.append(el('p',st,'co-cat-stats'));
 if(c.intro){const intro=el('section',null,'co-card co-intro');intro.append(el('h3','Presentación'));for(const par of c.intro.split(/\n{2,}/))intro.append(el('p',par));wrap.append(intro)}
 const syl=el('section',null,'co-card');syl.append(el('h3','Temario'));
 if(!c.units.length)syl.append(el('p','El temario se ve después de correr la migración 023.','muted'));
 c.units.forEach((u,i)=>{
   const unit=el('div',null,'co-unit');
   unit.append(el('h4',(i+1)+'. '+u.name),el('small',plural(u.items.length,'actividad','actividades'),'muted'));
   const ol=el('ol',null,'co-unit-items');
   for(const it of u.items){const li=el('li');li.append(el('span',it.title),el('span',KIND[it.kind]||it.kind,'co-kind'));ol.append(li)}
   unit.append(ol);syl.append(unit);
 });
 wrap.append(syl);
 const cb=cartBar(ctx,courses);if(cb)wrap.append(cb);
 return wrap;
}

function courseProgress(map){
 const wrap=el('div');
 const head=el('div',null,'co-thead co-thead-courses');for(const t of ['Curso','Avance medio','Aprobados','Alertas'])head.append(el('span',t));
 const rows=el('div',null,'co-list');
 for(const x of [...map.values()].sort((a,b)=>b.n-a.n)){
   const avg=Math.round(x.percent/x.n),row=el('div',null,'co-row co-course-row');
   const who=el('div',null,'co-who');who.append(el('strong',x.title),el('small',plural(x.n,'inscripto','inscriptos')));
   const tags=el('div',null,'co-tags');if(x.late)tags.append(chip(x.late+' sin ingresar','warn','Sin ingresar hace más de '+INACTIVE_DAYS+' días'));
   row.append(who,progress(avg,'Avance medio en '+x.title,avg+'%'),el('span',x.approved+' / '+x.n,'co-num'),tags);rows.append(row);
 }
 wrap.append(head,rows);return wrap;
}

// ---------- Planes ----------
const targets=(plan,people)=>people.filter(p=>plan.all_members||plan.areas.includes(p.area)||plan.roles.includes(p.role)||plan.emails.includes(p.email));
function cellOf(p,courseId){
 const c=p.courses.find(x=>x.id===courseId);
 if(c)return c.approved?'done':c.done>0?'progress':'start';
 return p.account?'pending':'noaccount';
}
function planStats(plan,people){
 const who=targets(plan,people),n=plan.courses.length;
 let cells=0,done=0;const counts={done:0,progress:0,start:0,pending:0,noaccount:0};
 const finished=who.filter(p=>{const cs=plan.courses.map(c=>cellOf(p,c));
   for(const id of plan.courses){const c=p.courses.find(x=>x.id===id);cells+=100;done+=c?(c.approved?100:pct(c.done,c.total)):0}
   const all=cs.every(s=>s==='done');counts[all?'done':cs.includes('noaccount')?'noaccount':cs.includes('pending')?'pending':cs.some(s=>s==='progress'||s==='done')?'progress':'start']++;return all});
 const overdue=plan.due_on&&plan.due_on<today()?who.length-finished.length:0;
 return {who,n,percent:pct(done,cells),finished:finished.length,counts,overdue};
}
function targetText(plan){
 if(plan.all_members)return 'Toda la empresa';
 const parts=[];
 if(plan.areas.length)parts.push((plan.areas.length===1?'Sector ':'Sectores ')+plan.areas.join(', '));
 if(plan.roles.length)parts.push((plan.roles.length===1?'Puesto ':'Puestos ')+plan.roles.join(', '));
 if(plan.emails.length)parts.push(plural(plan.emails.length,'persona elegida','personas elegidas'));
 return parts.join(' · ');
}
function dueChip(plan,overdue){
 if(!plan.due_on)return chip('Sin fecha límite','neutral');
 const late=plan.due_on<today();
 return chip((late?'⚠ Venció el ':'📅 Hasta el ')+fmtDate(plan.due_on),late&&overdue?'warn':'neutral',late&&overdue?plural(overdue,'persona no lo completó','personas no lo completaron'):'');
}

function plansTab(ctx){
 const {plans,people,redraw}=ctx,wrap=el('div',null,'co-pane');
 if(ctx.plansError){wrap.append(el('p','⚠ Para usar los planes de capacitación hay que correr la migración 021_company_plans.sql en Supabase.','pt-warn'));return wrap}
 if(state.plan==='new'||state.plan?.startsWith?.('edit:'))return planForm(ctx,plans.find(p=>'edit:'+p.id===state.plan));
 const open=plans.find(p=>p.id===state.plan);if(open)return planDetail(ctx,open);
 const top=el('div',null,'co-pane-head');
 top.append(el('p','Un plan reúne cursos con una fecha límite y se asigna a toda la empresa, a sectores, a puestos o a personas. Quien ya tiene cuenta queda inscripto al guardarlo; el resto, cuando entra al campus por primera vez.','muted'),
   (()=>{const g=el('div',null,'co-actions');g.append(btn('🎓 Elegir del catálogo',()=>{state.tab='Catálogo';state.plan=null;redraw()}),btn('➕ Nuevo plan',()=>{state.plan='new';redraw()},'primary'));return g})());
 wrap.append(top);
 if(!plans.length){wrap.append(el('p','Todavía no hay planes. Creá el primero, por ejemplo «Inducción» para toda la empresa o «Seguridad e higiene» para Operaciones.','muted co-empty'));return wrap}
 const list=el('div',null,'co-plans');
 for(const plan of plans){
   const st=planStats(plan,people),card=el('button',null,'co-plan');card.type='button';
   card.onclick=()=>{state.plan=plan.id;redraw()};
   const t=el('div',null,'co-plan-top');t.append(el('strong',plan.name),dueChip(plan,st.overdue));
   card.append(t,el('small',targetText(plan)+' · '+plural(st.who.length,'persona','personas')+' · '+plural(st.n,'curso','cursos'),'co-plan-meta'),
     progress(st.percent,'Avance del plan '+plan.name,'Avance '+st.percent+'% · '+st.finished+' de '+st.who.length+' lo completaron'));
   list.append(card);
 }
 wrap.append(list);return wrap;
}

function planDetail(ctx,plan){
 const {db,org,people,courseTitle,reload,redraw}=ctx,st=planStats(plan,people),wrap=el('div',null,'co-pane');
 const nav=el('div',null,'co-pane-head');
 nav.append(btn('← Todos los planes',()=>{state.plan=null;redraw()},'co-link'));
 const actions=el('div',null,'co-actions');
 actions.append(btn('✎ Editar',()=>{state.plan='edit:'+plan.id;redraw()}),
   btn('❏ Duplicar',async()=>{
     const id=await read(db.rpc('org_save_plan',{oid:org.id,pid:null,plan_name:('Copia de '+plan.name).slice(0,120),plan_description:plan.description,plan_due:plan.due_on,
       plan_all:plan.all_members,plan_areas:plan.areas,plan_roles:plan.roles,plan_emails:plan.emails,course_ids:plan.courses}));
     state.plan='edit:'+id;await reload();message('Plan duplicado: cambiale el nombre, la fecha o a quién se asigna.');
   }),
   btn('🎓 Inscribir pendientes',async()=>{const n=await read(db.rpc('org_plan_enrol',{pid:plan.id}));await reload();message(n?plural(n,'inscripción nueva','inscripciones nuevas')+'.':'No había nadie con cuenta pendiente de inscribir.')}),
   btn('⬇ CSV',()=>{
     const lines=[['Nombre','Correo','Sector','Puesto',...plan.courses.map(courseTitle),'Completó el plan']];
     for(const p of st.who){const cs=plan.courses.map(c=>cellOf(p,c));lines.push([p.name,p.email,p.area,p.role,...cs.map(s=>CELL[s][0]),cs.every(s=>s==='done')?'Sí':'No'])}
     download('plan-'+slug(plan.name)+'.csv',csvText(lines));
   }),
   btn('🗑 Eliminar',async()=>{
     if(!confirm('¿Eliminar el plan «'+plan.name+'»? Las inscripciones y el avance de cada persona se conservan.'))return;
     await read(db.rpc('org_delete_plan',{pid:plan.id}));state.plan=null;await reload();message('Plan eliminado.');
   },'co-danger'));
 nav.append(actions);
 const head=el('div',null,'co-plan-head');
 const h=el('div');h.append(el('h2',plan.name),el('small',targetText(plan)+' · '+plural(st.n,'curso','cursos'),'muted'));
 head.append(h,dueChip(plan,st.overdue));
 wrap.append(nav,head);
 if(plan.description)wrap.append(el('p',plan.description,'co-desc'));
 const stats=el('div',null,'co-stats co-stats-sm');
 stats.append(stat(st.who.length,'Asignados'),stat(st.finished,'Completaron',st.who.length?pct(st.finished,st.who.length)+'%':null),
   stat(st.counts.progress,'En curso'),stat(st.counts.start,'Sin empezar'),
   stat(st.counts.pending+st.counts.noaccount,'Sin inscribir',st.counts.noaccount?plural(st.counts.noaccount,'sin cuenta','sin cuenta'):null,st.counts.pending>0),
   stat(st.overdue,'Vencidos',plan.due_on?'después del '+fmtDate(plan.due_on):'sin fecha límite',st.overdue>0));
 wrap.append(stats);
 if(!st.who.length){wrap.append(el('p','Nadie de la nómina coincide con este plan. Editalo o cargá empleados con ese sector o puesto.','muted co-empty'));return wrap}
 // Matriz persona × curso
 const q=el('div',null,'co-filters');let term='',limit=PAGE;
 const table=el('div',null,'co-matrix-wrap');
 const draw=()=>{
   const rows=st.who.filter(p=>!term||p.name.toLowerCase().includes(term)||p.email.includes(term));
   const t=el('table',null,'co-matrix'),thead=el('thead'),hr=el('tr');
   hr.append(el('th','Persona'));for(const c of plan.courses)hr.append(el('th',courseTitle(c)));hr.append(el('th','Plan'));thead.append(hr);
   const tb=el('tbody');
   for(const p of rows.slice(0,limit)){
     const tr=el('tr'),who=el('th');who.scope='row';who.append(el('strong',p.name),el('small',[p.area,p.role].filter(Boolean).join(' · ')||p.email));tr.append(who);
     const cs=plan.courses.map(c=>cellOf(p,c));
     const prog=plan.courses.map(id=>{const c=p.courses.find(x=>x.id===id);return c?(c.approved?100:pct(c.done,c.total)):0});
     cs.forEach((s,i)=>{const td=el('td');td.append(chip(CELL[s][0]+(s==='progress'?' · '+prog[i]+'%':''),CELL[s][1]));tr.append(td)});
     const all=cs.every(s=>s==='done'),avg=Math.round(prog.reduce((x,y)=>x+y,0)/prog.length),td=el('td');
     td.append(all?chip('✓ Completo','approved'):plan.due_on&&plan.due_on<today()?chip('⚠ Vencido · '+avg+'%','warn'):chip(avg+'%','neutral'));tr.append(td);
     tb.append(tr);
   }
   t.append(thead,tb);table.replaceChildren(t);
   const m=more(Math.min(limit,rows.length),rows.length,()=>{limit+=PAGE;draw()});if(m)table.append(m);
 };
 q.append(search('Buscar persona en el plan','',v=>{term=v.trim().toLowerCase();limit=PAGE;draw()}));
 wrap.append(q,table);draw();
 return wrap;
}

function checklist(name,items,selected,{counts,searchable}={}){
 const box_=el('div',null,'co-check');const list=el('div',null,'co-check-list');
 const paint=term=>{list.replaceChildren();
   const shown=items.filter(([v,t])=>!term||t.toLowerCase().includes(term)||v.includes(term));
   for(const [v,t,extra] of shown.slice(0,200)){
     const l=el('label',null,'co-opt'),i=el('input');i.type='checkbox';i.name=name;i.value=v;i.checked=selected.has(v);
     i.onchange=()=>{i.checked?selected.add(v):selected.delete(v);box_.dispatchEvent(new Event('pick',{bubbles:true}))};
     const txt=el('span');txt.append(el('span',t));if(extra)txt.append(el('small',extra));l.append(i,txt);list.append(l);
   }
   if(!shown.length)list.append(el('small','Nada coincide.','muted'));
   if(shown.length>200)list.append(el('small','Mostrando 200 de '+shown.length+': buscá para encontrar el resto.','muted'));
 };
 if(searchable)box_.append(search('Buscar',"",v=>paint(v.trim().toLowerCase())));
 box_.append(list);paint('');return box_;
}

async function planForm(ctx,plan){
 const {db,org,people,reload,redraw}=ctx,wrap=el('div',null,'co-pane');
 const {courses:available,legacy}=await loadCatalog(ctx);
 const f=el('form',null,'co-form');
 const name=el('input');name.required=true;name.maxLength=120;name.value=plan?.name||'';name.placeholder='Por ejemplo: Inducción 2027';
 const desc=el('textarea');desc.rows=2;desc.maxLength=1000;desc.value=plan?.description||'';desc.placeholder='Para qué es el plan (opcional)';
 const due=el('input');due.type='date';due.value=plan?.due_on||'';
 const lab=(t,input,hint)=>{const l=el('label',null,'co-field');l.append(el('span',t),input);if(hint)l.append(el('small',hint,'muted'));return l};
 const row=el('div',null,'co-form-row');row.append(lab('Nombre del plan',name),lab('Fecha límite (opcional)',due));
 f.append(el('h2',plan?'Editar plan':'Nuevo plan de capacitación'),row,lab('Descripción',desc));

 // A quién
 const areas=new Set(plan?.areas||[]),roles=new Set(plan?.roles||[]),emails=new Set(plan?.emails||[]);
 let all=plan?plan.all_members:true;
 const who=el('fieldset',null,'co-block');who.append(el('legend','¿A quién se asigna?'));
 const modes=el('div',null,'co-modes');
 const mode=(v,t)=>{const l=el('label',null,'co-mode'),i=el('input');i.type='radio';i.name='scope';i.value=v;i.checked=(v==='all')===all;i.onchange=()=>{all=v==='all';pick.hidden=all;update()};l.append(i,el('span',t));return l};
 modes.append(mode('all','Toda la empresa'),mode('some','Elegir sectores, puestos o personas'));
 const pick=el('div',null,'co-pick');pick.hidden=all;
 const count=(key,v)=>people.filter(p=>p[key]===v).length;
 const col=(t,node)=>{const d=el('div',null,'co-pick-col');d.append(el('h4',t),node);return d};
 const areaList=distinct(people,'area'),roleList=distinct(people,'role');
 pick.append(col('Sectores',areaList.length?checklist('area',areaList.map(a=>[a,a,plural(count('area',a),'persona','personas')]),areas):el('small','Cargá el sector en la nómina para usarlo.','muted')),
   col('Puestos',roleList.length?checklist('role',roleList.map(a=>[a,a,plural(count('role',a),'persona','personas')]),roles):el('small','Cargá el puesto en la nómina para usarlo.','muted')),
   col('Personas',checklist('email',people.map(p=>[p.email,p.name,[p.area,p.role].filter(Boolean).join(' · ')||p.email]),emails,{searchable:true})));
 const reach=el('p',null,'co-reach');reach.setAttribute('role','status');
 who.append(modes,pick,reach);f.append(who);

 // Cursos, en el orden sugerido para cursarlos
 const draft=plan?plan.courses:(state.planDraft||[]);state.planDraft=null;
 const order=draft.filter(id=>available.some(c=>c.id===id));
 const byId=id=>available.find(c=>c.id===id);
 const cs=el('fieldset',null,'co-block');cs.append(el('legend','Cursos del plan, en orden'));
 if(draft.length>order.length)cs.append(el('p','⚠ '+plural(draft.length-order.length,'curso ya no está disponible y se quita','cursos ya no están disponibles y se quitan')+' del plan al guardar (les cerraron la inscripción).','pt-warn'));
 if(legacy)cs.append(el('p','⚠ Para ver la duración y el temario de cada curso hay que correr la migración 023_course_catalog.sql.','pt-warn'));
 const chosenList=el('ol',null,'co-chosen'),total=el('p',null,'co-total muted');
 const pool=el('div',null,'co-pool');
 let lastQ='';
 function paintChosen(){
   chosenList.replaceChildren();
   if(!order.length)chosenList.append(el('li','Todavía no elegiste cursos: agregalos desde la lista de abajo.','muted co-chosen-empty'));
   order.forEach((id,i)=>{
     const c=byId(id),li=el('li'),txt=el('div',null,'co-who');
     txt.append(el('strong',c.title),el('small',[c.category,hoursText(c.hours),courseMeta(c)].filter(Boolean).join(' · ')));
     const t=el('div',null,'co-row-tools');
     const mv=(d,label,g)=>{const b=btn(g,()=>{const j=i+d;[order[i],order[j]]=[order[j],order[i]];paintChosen();update()},'co-remove ico-only');
       b.disabled=i+d<0||i+d>=order.length;b.setAttribute('aria-label',label+' «'+c.title+'»');b.title=label;return b};
     const rm=btn('✕',()=>{order.splice(i,1);paintChosen();paintPool(lastQ);update()},'co-remove ico-only');rm.setAttribute('aria-label','Quitar «'+c.title+'» del plan');rm.title='Quitar';
     t.append(mv(-1,'Subir','↑'),mv(1,'Bajar','↓'),rm);
     li.append(el('span',String(i+1),'co-step'),txt,t);chosenList.append(li);
   });
   const h=order.reduce((s,id)=>s+(byId(id)?.hours||0),0);
   total.textContent=order.length?plural(order.length,'curso','cursos')+(h?' · duración estimada '+hoursText(h):''):'';
 }
 function paintPool(term){
   lastQ=term;pool.replaceChildren();
   const rest=available.filter(c=>!order.includes(c.id)&&(!term||[c.title,c.summary,c.category,c.level].join(' ').toLowerCase().includes(term)));
   for(const c of rest.slice(0,40)){
     const row=el('div',null,'co-pool-row'),txt=el('div',null,'co-who');
     txt.append(el('strong',c.title),el('small',[c.category,c.level,hoursText(c.hours),courseMeta(c)].filter(Boolean).join(' · ')));
     if(c.summary)txt.append(el('small',c.summary,'co-pool-sum'));
     row.append(txt,btn('➕ Agregar',()=>{order.push(c.id);paintChosen();paintPool(lastQ);update()}));pool.append(row);
   }
   if(!rest.length)pool.append(el('small',available.length?'No quedan cursos para agregar con esa búsqueda.':'No hay cursos disponibles: los planes usan cursos con inscripción abierta o que dictes vos.','muted'));
 }
 cs.append(chosenList,total,el('h4','Agregar cursos','co-pool-head'),search('Buscar curso para agregar','',v=>paintPool(v.trim().toLowerCase())),pool,
   el('small','Solo aparecen los cursos con inscripción abierta o que dictás vos. En la pestaña Catálogo podés ver el temario de cada uno.','muted'));
 f.append(cs);
 const update=()=>{
   const draft={all_members:all,areas:[...areas],roles:[...roles],emails:[...emails]};
   const t=all||areas.size||roles.size||emails.size?targets(draft,people):[];
   const noAcc=t.filter(p=>!p.account).length;
   reach.textContent=t.length?'Se asigna a '+plural(t.length,'persona','personas')+(noAcc?' ('+noAcc+' todavía sin cuenta: se inscriben al entrar)':'')+' · '+plural(order.length,'curso','cursos'):'Elegí a quién se asigna.';
 };
 f.addEventListener('pick',update);paintChosen();paintPool('');update();

 const save=el('button',plan?'Guardar cambios':'Crear plan e inscribir','primary');save.type='submit';
 const actions=el('div',null,'co-actions');actions.append(save,btn('Cancelar',()=>{state.plan=plan?plan.id:null;redraw()}));
 f.append(actions);
 f.onsubmit=async e=>{
   e.preventDefault();save.disabled=true;
   try{
     if(!order.length)throw new Error('Elegí al menos un curso.');
     if(!all&&!areas.size&&!roles.size&&!emails.size)throw new Error('Elegí a quién se asigna el plan.');
     const id=await read(db.rpc('org_save_plan',{oid:org.id,pid:plan?.id||null,plan_name:name.value.trim(),plan_description:desc.value.trim(),plan_due:due.value||null,
       plan_all:all,plan_areas:all?[]:[...areas],plan_roles:all?[]:[...roles],plan_emails:all?[]:[...emails],course_ids:[...order]}));
     state.plan=id;await reload();message(plan?'Plan guardado.':'Plan creado: ya están inscriptas las personas que tienen cuenta.');
   }catch(err){message(err.message)}finally{save.disabled=false}
 };
 wrap.append(f);return wrap;
}

// ---------- Nómina y carga masiva ----------
const HEADERS={email:['correo','email','e-mail','mail','correo electronico'],name:['nombre','nombre y apellido','apellido y nombre','empleado','name'],
 area:['sector','area','departamento','gerencia'],role:['puesto','cargo','rol','posicion','role']};
const norm=s=>String(s||'').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
const isMail=s=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)&&s.length<=200;
/** CSV con ; , o tabulación (con comillas), con o sin encabezados. */
export function parseRoster(text){
 const first=text.split(/\r?\n/).find(l=>l.trim())||'';
 const sep=[';','\t',','].map(s=>[s,first.split(s).length]).sort((a,b)=>b[1]-a[1])[0][0];
 const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){
   const ch=text[i];
   if(quoted){if(ch==='"'){if(text[i+1]==='"'){cell+='"';i++}else quoted=false}else cell+=ch;continue}
   if(ch==='"'&&!cell)quoted=true;else if(ch===sep){row.push(cell);cell=''}
   else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell=''}
   else cell+=ch;
 }
 row.push(cell);rows.push(row);
 const clean=rows.map(r=>r.map(c=>c.replace(/^﻿/,'').trim())).filter(r=>r.some(Boolean));
 let cols={email:0,name:1,area:2,role:3},start=0;
 if(clean.length&&!clean[0].some(isMail)){
   const h=clean[0].map(norm),found={};
   for(const [k,names] of Object.entries(HEADERS)){const i=h.findIndex(x=>names.includes(x));if(i>=0)found[k]=i}
   if(found.email!==undefined){cols={email:found.email,name:found.name??-1,area:found.area??-1,role:found.role??-1};start=1}
 }
 const seen=new Set(),out=[];
 for(const [n,r] of clean.slice(start).entries()){
   const get=i=>i>=0?(r[i]||'').trim():'';
   const email=get(cols.email).toLowerCase(),item={line:n+start+1,email,name:get(cols.name).slice(0,100),area:get(cols.area).slice(0,80),role:get(cols.role).slice(0,80)};
   item.problem=!email?'Falta el correo':!isMail(email)?'Correo inválido':seen.has(email)?'Repetido en el archivo':'';
   seen.add(email);out.push(item);
 }
 return out;
}

function bulkImport(ctx){
 const {db,org,people,reload}=ctx;
 const known=new Set(people.map(p=>p.email));
 const card=el('div',null,'co-card');
 card.append(el('h3','📥 Carga masiva de empleados'),
   el('p','Subí un CSV (desde Excel: Archivo › Guardar como › CSV) o pegá las filas. Columnas: correo, nombre, sector y puesto. Si el correo ya está, se actualizan sus datos.','muted'));
 const tools=el('div',null,'co-actions');
 const file=el('input');file.type='file';file.accept='.csv,.txt,text/csv,text/plain';file.className='co-file';file.setAttribute('aria-label','Archivo CSV de empleados');
 tools.append(file,btn('⬇ Plantilla',()=>download('plantilla-empleados.csv',csvText([['correo','nombre','sector','puesto'],['ana.gomez@empresa.com','Ana Gómez','Ventas','Vendedora'],['bruno.diaz@empresa.com','Bruno Díaz','Operaciones','Supervisor']]))));
 const ta=el('textarea');ta.rows=4;ta.placeholder='correo;nombre;sector;puesto\nana.gomez@empresa.com;Ana Gómez;Ventas;Vendedora';ta.setAttribute('aria-label','Filas a importar');
 const preview=el('div',null,'co-preview');preview.setAttribute('aria-live','polite');
 let items=[];
 const show=()=>{
   items=parseRoster(ta.value);preview.replaceChildren();
   if(!items.length)return;
   const ok=items.filter(i=>!i.problem),bad=items.filter(i=>i.problem),upd=ok.filter(i=>known.has(i.email));
   const sum=el('div',null,'co-preview-sum');
   sum.append(chip(plural(ok.length-upd.length,'nueva','nuevas'),'approved'),chip(plural(upd.length,'se actualiza','se actualizan'),'progress'));
   if(bad.length)sum.append(chip(plural(bad.length,'fila con error','filas con error'),'warn'));
   const t=el('table',null,'co-mini'),h=el('tr');for(const x of ['Fila','Correo','Nombre','Sector','Puesto',''])h.append(el('th',x));
   const head=el('thead');head.append(h);const body=el('tbody');
   for(const i of [...bad,...ok].slice(0,30)){
     const tr=el('tr');if(i.problem)tr.className='bad';
     for(const v of [i.line,i.email,i.name,i.area,i.role])tr.append(el('td',String(v||'—')));
     tr.append(el('td',i.problem||(known.has(i.email)?'Actualiza':'Nueva')));body.append(tr);
   }
   t.append(head,body);
   const go=btn('Importar '+plural(ok.length,'persona','personas'),async()=>{
     if(!ok.length)throw new Error('No hay filas válidas para importar.');
     let added=0,updated=0,failed=0;
     for(let i=0;i<ok.length;i+=1000){
       const res=await read(db.rpc('org_add_members',{oid:org.id,rows:ok.slice(i,i+1000).map(({email,name,area,role})=>({email,name,area,role}))}));
       for(const r of res||[])r.status==='added'?added++:r.status==='updated'?updated++:failed++;
     }
     ta.value='';file.value='';items=[];
     await reload();message('Importación lista: '+plural(added,'nueva','nuevas')+', '+plural(updated,'actualizada','actualizadas')+(failed?', '+failed+' no se pudieron cargar (límite de 5000 o correo inválido)':'')+'.');
   },'primary');
   go.disabled=!ok.length;
   preview.append(sum,t);if(items.length>30)preview.append(el('small','Se muestran 30 de '+items.length+' filas.','muted'));
   if(bad.length)preview.append(el('small','Las filas con error no se importan: corregilas en el archivo y volvé a subirlo.','muted'));
   preview.append(go);
 };
 ta.oninput=show;
 file.onchange=async()=>{const f=file.files[0];if(!f)return;if(f.size>2e6){message('El archivo pesa más de 2 MB: dividilo en partes.');return}
   let text=await f.text();if(/�/.test(text)){const buf=await f.arrayBuffer();text=new TextDecoder('windows-1252').decode(buf)}ta.value=text;show()};
 card.append(tools,ta,preview);return card;
}

// Campo de texto con sugerencias (sectores o puestos existentes).
function suggestInput(label,value,options,{type='text',required=false,max=80}={}){
 const i=el('input');i.type=type;i.value=value||'';i.maxLength=max;i.required=required;i.setAttribute('aria-label',label);i.placeholder=label;
 if(options?.length){const id='dl-'+Math.random().toString(36).slice(2,8),dl=el('datalist');dl.id=id;for(const o of options){const op=el('option');op.value=o;dl.append(op)}i.setAttribute('list',id);i._list=dl}
 return i;
}
const withList=i=>i._list?[i,i._list]:[i];

function memberForm(ctx,p,onDone){
 const {db,org,people}=ctx,areas=distinct(people,'area'),roles=distinct(people,'role');
 const f=el('form',null,'co-member-form');
 const mail=suggestInput('Correo',p?.email,null,{type:'email',required:true,max:200});
 const name=suggestInput('Nombre y apellido',p&&p.name!==p.email.split('@')[0]?p.name:'',null,{max:100});
 const area=suggestInput('Sector',p?.area,areas),role=suggestInput('Puesto',p?.role,roles);
 const save=el('button',p?'Guardar':'➕ Agregar','primary');save.type='submit';
 const actions=el('div',null,'co-actions');actions.append(save);
 if(p)actions.append(btn('Cancelar',()=>onDone(false)));
 f.append(...withList(mail),...withList(name),...withList(area),...withList(role),actions);
 f.onsubmit=async e=>{
   e.preventDefault();save.disabled=true;
   try{
     const v={email:mail.value.trim().toLowerCase(),name:name.value.trim(),area:area.value.trim(),role:role.value.trim()};
     if(!isMail(v.email))throw new Error('Escribí un correo válido.');
     if(p)await read(db.rpc('org_update_member',{oid:org.id,old_email:p.email,new_email:v.email,member_name:v.name,member_area:v.area,member_role:v.role}));
     else{
       if(people.some(x=>x.email===v.email))throw new Error('Esa persona ya está en la nómina: editala desde la lista.');
       const res=await read(db.rpc('org_add_members',{oid:org.id,rows:[v]}));
       if(res?.[0]?.status==='full')throw new Error('La empresa ya tiene 5000 empleados cargados.');
     }
     await onDone(true,v);
   }catch(err){message(err.message)}finally{save.disabled=false}
 };
 return f;
}

function rosterTab(ctx){
 const {db,org,people,reload,redraw}=ctx,wrap=el('div',null,'co-pane');
 state.sel=new Set([...(state.sel||[])].filter(e=>people.some(p=>p.email===e)));
 // Alta individual
 const add=el('div',null,'co-card');
 add.append(el('h3','➕ Agregar una persona'),memberForm(ctx,null,async(ok,v)=>{if(ok){await reload();message((v.name||v.email)+' se agregó a la nómina.')}}));
 // Carga masiva (plegable)
 const bulk=el('details',null,'co-fold');bulk.open=!people.length;
 bulk.append(el('summary','📥 Carga masiva desde CSV o Excel'),bulkImport(ctx));
 wrap.append(add,bulk);

 const q=state.rosterQ.trim().toLowerCase();
 const list=people.filter(p=>!q||p.name.toLowerCase().includes(q)||p.email.includes(q)||p.area.toLowerCase().includes(q)||p.role.toLowerCase().includes(q));
 const shown=list.slice(0,state.rosterLimit);
 const head=el('div',null,'co-pane-head');
 head.append(el('h3',plural(people.length,'persona en la nómina','personas en la nómina')),
   btn('⬇ Exportar nómina',()=>download('nomina-'+slug(org.name)+'.csv',csvText([['correo','nombre','sector','puesto','tiene cuenta'],...people.map(p=>[p.email,p.name,p.area,p.role,p.account?'Sí':'No'])]))));
 const bar=el('div',null,'co-filters');bar.append(search('Buscar en la nómina',state.rosterQ,v=>{state.rosterQ=v;state.rosterLimit=PAGE;redraw(true)}));

 // Acciones en lote
 const sel=state.sel,bulkBar=el('div',null,'co-bulk');bulkBar.setAttribute('role','region');bulkBar.setAttribute('aria-label','Acciones con las personas seleccionadas');
 const paintBulk=()=>{
   bulkBar.replaceChildren();bulkBar.hidden=!sel.size;if(!sel.size)return;
   const emails=[...sel];
   bulkBar.append(el('strong',plural(sel.size,'seleccionada','seleccionadas')));
   for(const [field,label,opts] of [['area','Sector',distinct(people,'area')],['role','Puesto',distinct(people,'role')]]){
     const g=el('div',null,'co-bulk-group'),inp=suggestInput('Nuevo '+label.toLowerCase(),'',opts);
     g.append(...withList(inp),btn('Cambiar '+label.toLowerCase(),async()=>{
       const n=await read(db.rpc('org_set_members_field',{oid:org.id,member_emails:emails,field,new_value:inp.value}));
       sel.clear();await reload();message(label+(inp.value.trim()?' «'+inp.value.trim()+'»':' vacío')+' para '+plural(n,'persona','personas')+'.');
     }));
     bulkBar.append(g);
   }
   bulkBar.append(btn('🗑 Quitar de la nómina',async()=>{
     if(!confirm('¿Quitar '+plural(sel.size,'persona','personas')+' de la nómina? Dejan de aparecer en este panel y en los planes; sus cuentas y cursos no cambian.'))return;
     const n=await read(db.rpc('org_remove_members',{oid:org.id,member_emails:emails}));sel.clear();await reload();message(plural(n,'persona quitada','personas quitadas')+' de la nómina.');
   },'co-danger'),btn('Deseleccionar',()=>{sel.clear();redraw()},'co-link'));
 };

 const ul=el('ul',null,'co-roster co-roster-edit');
 const top=el('li',null,'co-roster-head'),all=el('input');all.type='checkbox';all.setAttribute('aria-label','Seleccionar todas las personas mostradas');
 all.checked=shown.length>0&&shown.every(p=>sel.has(p.email));
 all.onchange=()=>{for(const p of shown)all.checked?sel.add(p.email):sel.delete(p.email);redraw()};
 top.append(all,el('span','Persona'),el('span','Sector y puesto'),el('span','Cuenta'),el('span',''));ul.append(top);
 for(const p of shown){
   const li=el('li');
   if(state.editing===p.email){
     li.className='co-editing';
     li.append(memberForm(ctx,p,async(ok)=>{state.editing=null;if(ok){await reload();message('Datos guardados.')}else redraw()}));
     ul.append(li);continue;
   }
   const ck=el('input');ck.type='checkbox';ck.checked=sel.has(p.email);ck.setAttribute('aria-label','Seleccionar a '+p.name);
   ck.onchange=()=>{ck.checked?sel.add(p.email):sel.delete(p.email);all.checked=shown.every(x=>sel.has(x.email));paintBulk()};
   const who=el('div',null,'co-who');who.append(el('strong',p.name),el('small',p.email));
   const where=el('div',null,'co-where');where.append(el('span',p.area||'—'),el('small',p.role||''));
   const tools=el('div',null,'co-row-tools');
   const ed=btn('✎',()=>{state.editing=p.email;redraw()},'co-remove ico-only');ed.setAttribute('aria-label','Editar a '+p.name);ed.title='Editar';
   const rm=btn('🗑',async()=>{
     if(!confirm('¿Quitar a '+p.name+' de la nómina? Deja de aparecer en este panel y en sus planes; su cuenta y sus cursos no cambian.'))return;
     await read(db.rpc('org_remove_member',{oid:org.id,member_email:p.email}));sel.delete(p.email);await reload();message(p.name+' ya no está en la nómina.');
   },'co-remove ico-only');
   rm.setAttribute('aria-label','Quitar a '+p.name);rm.title='Quitar de la nómina';
   tools.append(ed,rm);
   li.append(ck,who,where,p.account?chip('Con cuenta','approved'):chip('Sin cuenta','neutral'),tools);ul.append(li);
 }
 if(!list.length)ul.append(el('li','Nadie coincide con la búsqueda.','muted'));
 paintBulk();
 wrap.append(head,bar,bulkBar,ul);
 const m=more(shown.length,list.length,()=>{state.rosterLimit+=PAGE;redraw()});if(m)wrap.append(m);
 return wrap;
}

// ---------- Empresa: datos, responsables, sectores y puestos ----------
async function companyTab(ctx){
 const {db,org,people,reload,refreshOrgs}=ctx,wrap=el('div',null,'co-pane co-settings');
 const section=(title,hint,...nodes)=>{const c=el('section',null,'co-card');c.append(el('h3',title));if(hint)c.append(el('p',hint,'muted'));c.append(...nodes);return c};
 // Datos
 const name=el('input');name.value=org.name;name.maxLength=120;name.setAttribute('aria-label','Nombre de la empresa');
 const nameRow=el('div',null,'co-inline');
 nameRow.append(name,btn('Guardar nombre',async()=>{await read(db.rpc('org_rename',{oid:org.id,new_name:name.value}));message('Nombre actualizado.');await refreshOrgs()},'primary'));
 wrap.append(section('🏢 Datos de la empresa',null,nameRow));

 // Responsables
 const admins=await read(db.rpc('org_admin_list',{oid:org.id}));
 const ul=el('ul',null,'co-roster');
 for(const a of admins){
   const li=el('li',null,'co-simple'),who=el('div',null,'co-who');who.append(el('strong',a.email),el('small',a.is_me?'Vos':'Responsable'));
   const rm=btn('🗑',async()=>{
     if(!confirm(a.is_me?'¿Dejar de ser responsable de '+org.name+'? Vas a perder el acceso a este panel.':'¿Quitar a '+a.email+' como responsable?'))return;
     await read(db.rpc('org_remove_admin',{oid:org.id,admin_id:a.user_id}));message('Responsable quitado.');
     if(a.is_me)await refreshOrgs();else await reload();
   },'co-remove ico-only');
   rm.setAttribute('aria-label','Quitar a '+a.email+' como responsable');rm.disabled=admins.length<=1;rm.title=admins.length<=1?'La empresa necesita al menos un responsable':'Quitar responsable';
   li.append(who,rm);ul.append(li);
 }
 const newAdmin=el('input');newAdmin.type='email';newAdmin.placeholder='correo@empresa.com';newAdmin.setAttribute('aria-label','Correo del nuevo responsable');
 const addRow=el('div',null,'co-inline');
 addRow.append(newAdmin,btn('➕ Sumar responsable',async()=>{
   if(!isMail(newAdmin.value.trim()))throw new Error('Escribí un correo válido.');
   await read(db.rpc('org_add_admin',{oid:org.id,admin_email:newAdmin.value.trim()}));await reload();message(newAdmin.value.trim()+' ahora es responsable.');
 }));
 wrap.append(section('👥 Responsables','Ven este panel y pueden editar todo. Tienen que tener cuenta en el campus.',ul,addRow));

 // Sectores y puestos
 const labels=(key,kind,title)=>{
   const values=distinct(people,key),list=el('ul',null,'co-roster');
   if(!values.length)list.append(el('li','Todavía no hay '+title.toLowerCase()+' cargados.','muted co-simple'));
   for(const v of values){
     const li=el('li',null,'co-simple co-label'),n=people.filter(p=>p[key]===v).length;
     const inp=el('input');inp.value=v;inp.maxLength=80;inp.setAttribute('aria-label','Nombre de '+v);
     const t=el('div',null,'co-row-tools');
     const del=btn('🗑',async()=>{
       if(!confirm('¿Borrar «'+v+'»? '+plural(n,'persona queda','personas quedan')+' sin '+(kind==='area'?'sector':'puesto')+' y se quita de los planes que lo usan.'))return;
       await read(db.rpc('org_rename_label',{oid:org.id,kind,old_value:v,new_value:''}));await reload();message('«'+v+'» borrado.');
     },'co-remove ico-only');
     del.setAttribute('aria-label','Borrar '+v);
     t.append(btn('Renombrar',async()=>{
       const nv=inp.value.trim();if(!nv||nv===v)throw new Error('Escribí el nuevo nombre.');
       await read(db.rpc('org_rename_label',{oid:org.id,kind,old_value:v,new_value:nv}));await reload();message('«'+v+'» ahora es «'+nv+'» en la nómina y los planes.');
     }),del);
     li.append(inp,el('small',plural(n,'persona','personas'),'muted'),t);list.append(li);
   }
   return section(title,'Renombrar o borrar cambia a todas las personas y los planes a la vez.',list);
 };
 const grid=el('div',null,'co-two');grid.append(labels('area','area','Sectores'),labels('role','role','Puestos'));wrap.append(grid);

 // Eliminar
 const confirmName=el('input');confirmName.placeholder=org.name;confirmName.setAttribute('aria-label','Escribí el nombre de la empresa para confirmar');
 const delRow=el('div',null,'co-inline');
 delRow.append(confirmName,btn('🗑 Eliminar empresa',async()=>{
   if(confirmName.value.trim()!==org.name)throw new Error('Escribí el nombre exacto de la empresa para confirmar.');
   if(!confirm('Esto borra la empresa, su nómina, responsables y planes. No se puede deshacer. ¿Seguir?'))return;
   await read(db.rpc('org_delete',{oid:org.id,confirm_name:confirmName.value.trim()}));message('Empresa eliminada.');await refreshOrgs();
 },'co-danger'));
 const danger=section('⚠ Eliminar la empresa','Borra la nómina, los responsables y los planes. Las cuentas, inscripciones y el avance de cada persona en sus cursos se conservan.',delRow);
 danger.classList.add('co-danger-zone');wrap.append(danger);
 return wrap;
}

// ---------- Panel ----------
export async function companyPanel({db,orgs,org,onOrg,goLearning,refreshOrgs=async()=>{}}){
 if(lastOrg!==org.id){state={...state,cart:[],course:null,cat:'',catQ:'',planDraft:null,q:'',area:'',role:'',status:'',plan:null,limit:PAGE,rosterQ:'',rosterLimit:PAGE,sel:new Set(),editing:null};lastOrg=org.id}
 const people=summarize(await read(db.rpc('org_report',{oid:org.id})));
 let plans=[],plansError=null,courseNames=new Map();
 for(const p of people)for(const c of p.courses)courseNames.set(c.id,c.title);
 const {data:planRows,error}=await db.from('org_plans').select('id,name,description,due_on,all_members,areas,roles,emails,created_at').eq('org_id',org.id).order('created_at');
 if(error)plansError=error;
 else if(planRows.length){
   const {data:pc}=await db.from('org_plan_courses').select('plan_id,course_id,position').in('plan_id',planRows.map(p=>p.id)).order('position');
   const ids=[...new Set((pc||[]).map(x=>x.course_id))].filter(id=>!courseNames.has(id));
   if(ids.length){const {data:cs}=await db.from('courses').select('id,title').in('id',ids);for(const c of cs||[])courseNames.set(c.id,c.title)}
   plans=planRows.map(p=>({...p,areas:p.areas||[],roles:p.roles||[],emails:p.emails||[],courses:(pc||[]).filter(x=>x.plan_id===p.id).map(x=>x.course_id)}));
 }
 const courseTitle=id=>courseNames.get(id)||'Curso eliminado';

 const s=box();s.className='company';
 const head=el('div',null,'co-head'),title=el('div');
 title.append(el('small','🏢 Panel de la empresa','co-eyebrow'),el('h1',org.name));
 const tools=el('div',null,'co-tools');
 if(orgs.length>1)tools.append(select('Empresa',orgs.map(o=>[o.id,o.name]),org.id,onOrg));
 tools.append(btn('🎓 Mi aprendizaje',goLearning));
 head.append(title,tools);s.append(head);

 const enrol=people.flatMap(p=>p.courses),withAccount=people.filter(p=>p.account).length;
 const avg=enrol.length?Math.round(enrol.reduce((t,c)=>t+pct(c.done,c.total),0)/enrol.length):0;
 const late=people.filter(p=>p.status==='late').length;
 const overduePlans=plans.reduce((n,pl)=>n+planStats(pl,people).overdue,0);
 const stats=el('div',null,'co-stats');
 stats.append(stat(people.length,'Empleados',withAccount+' con cuenta'),
   stat(plans.length,'Planes',plural(new Set(enrol.map(c=>c.id)).size,'curso en uso','cursos en uso')),
   stat(avg+'%','Avance medio',plural(enrol.length,'inscripción','inscripciones')),
   stat(enrol.filter(c=>c.approved).length,'Aprobados',enrol.length?pct(enrol.filter(c=>c.approved).length,enrol.length)+'% de las inscripciones':null),
   stat(late,'Inactivos','+'+INACTIVE_DAYS+' días sin entrar',late>0),
   stat(overduePlans,'Vencidos','planes sin completar a tiempo',overduePlans>0));
 s.append(stats);

 const tabs=el('div',null,'co-tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Secciones del panel');
 const panel=el('div',null,'co-panel');panel.setAttribute('role','tabpanel');
 const reload=async()=>{const fresh=await companyPanel({db,orgs,org,onOrg,goLearning,refreshOrgs});s.replaceWith(fresh)};
 const ctx={db,org,people,plans,plansError,courseTitle,reload,refreshOrgs,redraw:null};
 async function draw(keepFocus){
   const focused=keepFocus&&document.activeElement?.type==='search'?document.activeElement.getAttribute('aria-label'):null;
   const pos=focused?document.activeElement.selectionStart:0;
   for(const b of tabs.children){const on=b.dataset.tab===state.tab;b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1}
   const view=state.tab==='Avance'?progressTab(people,org,draw):state.tab==='Planes'?await plansTab(ctx):state.tab==='Catálogo'?await catalogTab(ctx):state.tab==='Nómina'?rosterTab(ctx):await companyTab(ctx);
   panel.replaceChildren(await view);
   if(focused){const i=panel.querySelector('input[aria-label="'+focused+'"]');if(i){i.focus();i.setSelectionRange(pos,pos)}}
 }
 ctx.redraw=k=>draw(k).catch(e=>message(e.message));
 for(const [t,icon,n] of [['Avance','👥',people.length],['Planes','☰',plans.length],['Catálogo','🎓',null],['Nómina','✎',null],['Empresa','🏢',null]]){
   const b=el('button',icon+' '+t,'co-tab');b.type='button';b.setAttribute('role','tab');b.dataset.tab=t;
   if(n)b.append(el('span',String(n),'co-tab-n'));
   b.onclick=()=>{state.tab=t;if(t!=='Planes')state.plan=null;state.course=null;state.editing=null;ctx.redraw()};tabs.append(b);
 }
 tabs.onkeydown=e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;const bs=[...tabs.children],i=bs.findIndex(b=>b.dataset.tab===state.tab);
   const n=bs[(i+(e.key==='ArrowRight'?1:bs.length-1))%bs.length];state.tab=n.dataset.tab;ctx.redraw();setTimeout(()=>tabs.querySelector('[aria-selected=true]')?.focus(),50)};
 if(!people.length&&state.tab==='Avance')state.tab='Nómina';
 s.append(tabs,panel);await draw();
 s.append(el('p','Este panel muestra solo avance, promedios, aprobaciones e ingresos. Las respuestas, entregas y mensajes de cada persona quedan entre ella y sus docentes.','co-privacy muted'));
 return s;
}
