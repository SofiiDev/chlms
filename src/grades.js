// Panel de calificaciones: libreta del docente, cola de corrección y boletín del estudiante.
// ctx = {db, user, course, teacher, preview, items, open(id), record, answers}
import {el,box,card,fold,btn,field,form,read,dateTime,signed,fileName,message} from './ui.js';
import {gradable,standing,statusText,unitOrder} from './progress.js';
import {labels} from './builders.js';
import {showCertificate,verifyLink} from './certificate.js';
import {courseGroups} from './participants.js';
import {rubricPicker,rubricTable} from './rubric.js';

async function all(make){
 const out=[];
 for(let from=0;;from+=1000){const rows=await read(make().range(from,from+999));out.push(...rows);if(rows.length<1000)return out}
}
const tone=(score,pass)=>score==null?'pending':score>=pass?'pass':'fail';
function scoreCell(score,pass,text){return el('span',text??(score==null?'—':String(score)),'score '+(score==null&&text==null?'none':tone(score,pass)))}
function ring(value,label){
 const r=el('div',null,'score-ring');r.style.setProperty('--p',value??0);
 r.append(el('strong',value==null?'—':String(value),'score-value'),el('small',label));return r;
}
function chip(status){return el('span',statusText[status],'status-chip '+status)}

/** Certificados del curso (docente): emitidos, quiénes aprobaron sin pedirlo y vista previa. */
export async function certificatesView(ctx){
 const {db,course}=ctx,pass=course.passing_score??60;
 const [certs,book]=await Promise.all([
   read(db.from('certificates').select('*').eq('course_id',course.id).order('issued_at',{ascending:false})).catch(()=>null),
   loadBook(ctx).catch(()=>null)
 ]);
 const wrap=box();
 const head=card(el('span','🎓','cert-card-icon'),el('h3','Certificados del curso'),
   el('p','Se emiten solos: cuando un estudiante aprueba todas las unidades (cada una con promedio de '+pass+' o más y nada pendiente de corrección), le aparece «Obtener certificado» arriba del aula. Escribe su nombre y descarga el certificado con un código que cualquiera puede verificar.','muted'));
 head.classList.add('certs-head');
 const sample={student_name:'Nombre y apellido del estudiante',course_title:course.title,grade:pass+25>100?100:pass+25,issued_at:new Date().toISOString(),code:'EJEMPLO000'};
 const tools=el('div',null,'certs-tools');
 tools.append(btn('👁 Ver cómo queda el certificado',()=>showCertificate(sample,{sample:true}),'primary'));
 head.append(tools);wrap.append(head);
 if(certs==null){wrap.append(card(el('p','No se pudieron leer los certificados. Revisá que esté corrida la migración 011_certificates.sql.','muted')));return wrap}
 const kpis=el('div',null,'kpis');
 const issuedIds=new Set(certs.map(c=>c.student_id));
 const waiting=(book?.rows||[]).filter(r=>r.st.units.length&&r.st.units.every(u=>u.status==='approved')&&!issuedIds.has(r.id));
 for(const [label,value,hint] of [['Emitidos',certs.length,'certificados'],['Aprobaron sin pedirlo',waiting.length,'todavía no lo descargaron'],['Estudiantes',book?.students.length??'—','inscriptos']]){
   const k=el('div',null,'kpi');k.append(el('small',label),el('strong',String(value)),el('span',hint));kpis.append(k);
 }
 wrap.append(kpis);
 const list=card(el('h3','Emitidos'));
 if(!certs.length)list.append(el('p','Todavía nadie obtuvo el certificado de este curso.','muted'));
 else{
   const table=el('table',null,'certs-table');const thead=el('thead'),tr=el('tr');
   for(const h of ['Estudiante','Nota','Fecha','Código',''])tr.append(el('th',h));thead.append(tr);
   const tbody=el('tbody');
   for(const c of certs){
     const row=el('tr');
     const acts=el('td',null,'certs-actions');
     acts.append(btn('Ver',()=>showCertificate(c)),btn('🔗 Copiar verificación',async()=>{await navigator.clipboard.writeText(verifyLink(c.code));message('Enlace de verificación copiado.')}));
     row.append(el('td',c.student_name),el('td',c.grade!=null?c.grade+' / 100':'—'),el('td',new Date(c.issued_at).toLocaleDateString('es-AR')),el('td',c.code,'certs-code'),acts);
     for(const [i,td] of [...row.children].entries())td.dataset.label=['Estudiante','Nota','Fecha','Código',''][i];
     tbody.append(row);
   }
   table.append(thead,tbody);const sc=el('div',null,'certs-scroll');sc.append(table);list.append(sc);
 }
 wrap.append(list);
 if(waiting.length){
   const w=card(el('h3','Aprobaron y todavía no lo pidieron'),el('p','Ya pueden descargarlo desde el aula. Podés avisarles por el foro o por mensaje.','muted'));
   const ul=el('ul',null,'certs-waiting');for(const r of waiting)ul.append(el('li',r.name+(r.st.overall!=null?' · promedio '+r.st.overall:'')));
   w.append(ul);wrap.append(w);
 }
 return wrap;
}
export async function gradesView(ctx){
 return ctx.teacher?teacherBook(ctx):studentReport(ctx);
}

// ---------- Estudiante ----------
function studentReport(ctx){
 const {course,items,record,answers}=ctx,st=standing(course,items,record,{pendingPasses:!!ctx.preview});
 const wrap=box();
 const head=card();head.classList.add('report-head');
 const approved=st.units.filter(u=>u.status==='approved').length;
 head.append(ring(st.overall,'promedio'),box(el('h3','Tu avance en el curso'),
   el('p',approved+' de '+st.units.length+' unidades aprobadas · Nota mínima para aprobar: '+st.pass),
   el('p',course.sequential?'Las unidades se habilitan al aprobar la anterior.':'Podés recorrer las unidades en cualquier orden.','muted')));
 wrap.append(head);
 for(const u of st.units){
   const c=card();c.classList.add('unit-report',u.status);
   const top=el('div',null,'unit-top');top.append(el('h3',u.name),chip(u.status));
   const bar=el('div',null,'drill-meter');const fill=el('span');fill.style.width=(u.total?100*u.done/u.total:0)+'%';bar.append(fill);
   c.append(top,bar,el('small',u.done+' de '+u.total+' actividades'+(u.average!=null?' · Promedio '+u.average:'')+(u.waiting?' · Se habilita el '+dateTime(u.opensAt):'')));
   const list=el('ul',null,'grade-list');
   for(const a of u.items.filter(x=>gradable(x.kind))){
     const li=el('li'),score=record.scores.get(a.id),done=record.done.has(a.id);
     const name=el('button',a.title,'link-button');name.type='button';name.onclick=()=>ctx.open(a.id);name.disabled=st.locked.has(a.id);
     li.append(el('span',labels[a.kind],'kind'),name,done?scoreCell(score,st.pass,score==null?'Por corregir':score+' / 100'):el('span','Sin hacer','score none'));
     const sub=answers.find(s=>s.activity_id===a.id);
     if(sub?.feedback){const fb=el('blockquote',sub.feedback,'feedback');li.append(fb)}
     list.append(li);
   }
   if(list.children.length)c.append(list);
   wrap.append(c);
 }
 return wrap;
}

// ---------- Docente ----------
/** Datos del curso para el docente: inscriptos, entregas y estado de cada estudiante. */
async function loadBook(ctx){
 const {db,course,items}=ctx;
 const [roster,completions,submissions,attempts]=await Promise.all([
   read(db.rpc('course_roster',{cid:course.id})),
   all(()=>db.from('completions').select('activity_id,student_id,score,activities!inner(course_id)').eq('activities.course_id',course.id)),
   all(()=>db.from('submissions').select('*,activities!inner(title,course_id,due_at)').eq('activities.course_id',course.id).order('submitted_at',{ascending:false})),
   all(()=>db.from('exam_attempts').select('*,activities!inner(title,course_id,max_incidents)').eq('activities.course_id',course.id).order('started_at',{ascending:false}))
 ]);
 // Último ingreso (migración 012). Sin la tabla, las alertas se arman igual sin la inactividad.
 const visits=await read(db.from('course_visits').select('student_id,last_seen').eq('course_id',course.id)).catch(()=>null);
 const names=new Map(roster.map(r=>[r.student_id,r.email]));
 for(const s of submissions)if(!names.has(s.student_id))names.set(s.student_id,s.student_name);
 const students=[...names.keys()];
 const rec=new Map(students.map(id=>[id,{done:new Set(),scores:new Map()}]));
 for(const c of completions){const r=rec.get(c.student_id);if(!r)continue;r.done.add(c.activity_id);if(c.score!=null)r.scores.set(c.activity_id,c.score)}
 for(const s of submissions){const r=rec.get(s.student_id);if(!r)continue;r.done.add(s.activity_id);r.scores.set(s.activity_id,s.grade)}
 const rows=students.map(id=>({id,name:names.get(id)||'Estudiante',st:standing(course,items,rec.get(id),{}),rec:rec.get(id)}));
 return {roster,completions,submissions,attempts,visits,names,students,rec,rows};
}
async function teacherBook(ctx){
 const {db,course,items}=ctx,pass=course.passing_score??60;
 const {roster,completions,submissions,attempts,visits,names,students,rec,rows}=await loadBook(ctx);
 const {groups,member}=await courseGroups(db,course.id);
 let groupId='';
 const inGroup=id=>!groupId||(groupId==='none'?!member.has(id):member.get(id)===groupId);
 const pending=submissions.filter(s=>s.grade==null);
 const finished=rows.filter(r=>r.st.units.length&&r.st.units.every(u=>u.status==='approved')).length;
 const avgs=rows.map(r=>r.st.overall).filter(x=>x!=null);

 const wrap=box();
 const kpis=el('div',null,'kpis');
 for(const [label,value,hint] of [['Estudiantes',students.length,'inscriptos'],['Promedio del curso',avgs.length?Math.round(avgs.reduce((a,b)=>a+b,0)/avgs.length):'—','sobre 100'],['Por corregir',pending.length,'entregas'],['Curso aprobado',students.length?Math.round(100*finished/students.length)+' %':'—',finished+' estudiantes']]){
   const k=el('div',null,'kpi');k.append(el('small',label),el('strong',String(value)),el('span',hint));kpis.append(k);
 }
 wrap.append(kpis);
 const alerts=attention(ctx,rows,roster,visits);if(alerts)wrap.append(alerts);

 // Libreta
 const units=unitOrder(course,items),graded=items.filter(a=>gradable(a.kind));
 let detail=false,query='';
 const tools=el('div',null,'book-tools');
 const search=el('input');search.type='search';search.placeholder='Buscar estudiante…';search.setAttribute('aria-label','Buscar estudiante');
 search.oninput=()=>{query=search.value.toLowerCase();drawTable()};
 const toggle=btn('Ver detalle por actividad',()=>{detail=!detail;toggle.textContent=detail?'Ver resumen por unidad':'Ver detalle por actividad';drawTable()});
 if(groups.length){
   const sel=el('select');sel.setAttribute('aria-label','Filtrar por grupo');
   for(const [v,t] of [['','Todos los grupos'],...groups.map(g=>[g.id,g.name]),['none','Sin grupo']]){const o=el('option',t);o.value=v;sel.append(o)}
   sel.onchange=()=>{groupId=sel.value;drawTable();drawQueue()};tools.append(sel);
 }
 tools.append(search,toggle,btn('Descargar CSV',()=>csv(course,units,graded,rows.filter(r=>inGroup(r.id)))));
 const scroller=el('div',null,'book-scroll');
 function drawTable(){
   const t=el('table',null,'gradebook'),thead=el('thead'),tbody=el('tbody'),h1=el('tr'),h2=el('tr');
   h1.append(el('th','Estudiante'));h2.append(el('th',''));
   for(const u of units){
     const cols=detail?graded.filter(a=>a.module===u):[];
     const th=el('th',u);th.colSpan=cols.length+1;h1.append(th);
     for(const a of cols){const c=el('th',a.title);c.title=labels[a.kind]+': '+a.title;h2.append(c)}
     h2.append(el('th','Prom.'));
   }
   h1.append(el('th','Final'),el('th','Estado'));h2.append(el('th',''),el('th',''));
   thead.append(h1,h2);
   for(const r of rows.filter(r=>r.name.toLowerCase().includes(query)&&inGroup(r.id))){
     const tr=el('tr'),who=el('th');
     const name=el('span',r.name,'student-name');
     who.append(name);
     const g=groups.find(x=>x.id===member.get(r.id));if(g)who.append(el('small',g.name,'group-tag'));
     tr.append(who);
     for(const u of r.st.units){
       if(detail)for(const a of graded.filter(x=>x.module===u.name)){
         const td=el('td');td.dataset.label=a.title;
         td.append(r.rec.done.has(a.id)?scoreCell(r.rec.scores.get(a.id),pass,r.rec.scores.get(a.id)==null?'✎':null):el('span','·','score none'));
         tr.append(td);
       }
       const td=el('td',null,'unit-cell');td.dataset.label=u.name+(detail?' · promedio':'');td.append(scoreCell(u.average,pass));td.title=statusText[u.status];tr.append(td);
     }
     const fin=el('td');fin.dataset.label='Nota final';fin.append(scoreCell(r.st.overall,pass));
     const state=el('td');state.dataset.label='Estado';const done=r.st.units.every(u=>u.status==='approved');
     state.append(el('span',done?'Aprobado':r.st.units.some(u=>u.status==='failed')?'A recuperar':'En curso','status-chip '+(done?'approved':r.st.units.some(u=>u.status==='failed')?'failed':'progress')));
     tr.append(fin,state);tbody.append(tr);
   }
   if(!rows.length){const tr=el('tr'),td=el('td','Todavía no hay estudiantes inscriptos.');td.colSpan=99;tr.append(td);tbody.append(tr)}
   t.append(thead,tbody);scroller.replaceChildren(t);
 }
 drawTable();
 wrap.append(el('h2','Libreta de calificaciones'),tools,scroller,
   el('p','Verde: aprobado (≥ '+pass+') · Rojo: por debajo del mínimo · Lápiz: entregado, falta corregir.','muted legend-note'));

 // Integridad de exámenes
 if(attempts.length)wrap.append(el('h2','Integridad de exámenes'),integrity(ctx,attempts,names));

 // Corrección
 wrap.append(el('h2','Corrección y devoluciones'));
 const filter=el('nav',null,'tabs small-tabs'),queue=box();
 let mode=pending.length?'pending':'all';
 const files=await signed(db,'submissions',submissions.map(s=>s.file_path));
 function drawQueue(){
   filter.replaceChildren();
   for(const [k,t] of [['pending','Por corregir ('+pending.length+')'],['done','Corregidas'],['all','Todas']]){
     const b=el('button',t);b.type='button';b.setAttribute('aria-pressed',String(mode===k));b.onclick=()=>{mode=k;drawQueue()};filter.append(b);
   }
   const list=submissions.filter(s=>(mode==='all'||(mode==='pending')===(s.grade==null))&&inGroup(s.student_id));
   queue.replaceChildren();
   if(!list.length)queue.append(el('p',mode==='pending'?'¡Nada pendiente! Todas las entregas están corregidas.':'No hay entregas.','muted'));
   for(const s of list)queue.append(gradeCard(ctx,s,names.get(s.student_id)||s.student_name,files.get(s.file_path),pass));
 }
 drawQueue();
 wrap.append(filter,queue);
 return wrap;
}

function gradeCard(ctx,s,name,fileUrl,pass){
 const c=card();c.classList.add('grade-card');if(s.grade==null)c.classList.add('pending');
 const late=s.activities.due_at&&Date.parse(s.submitted_at)>Date.parse(s.activities.due_at);
 const top=el('div',null,'grade-top');
 top.append(box(el('small',s.activities.title),el('h3',name)),box(el('small','Entregado '+dateTime(s.submitted_at)),late?el('span','Fuera de término','status-chip failed'):el('span')));
 c.append(top,el('p',s.answer,'answer'));
 if(s.file_path){const a=el('a','📎 '+fileName(s.file_path),'file-link');a.href=fileUrl||'#';a.target='_blank';a.rel='noopener';c.append(a)}
 const quick=el('div',null,'quick-grades');
 const grade=field('grade','Puntaje sobre 100','number',s.grade,{min:0,max:100});
 for(const n of [100,pass,40]){const b=el('button',String(n),'chip-button');b.type='button';b.onclick=()=>{grade.querySelector('input').value=n};quick.append(b)}
 grade.append(quick);
 const rubric=ctx.items.find(x=>x.id===s.activity_id)?.rubric;
 const picker=rubric?.length?rubricPicker(rubric,s.rubric_scores,n=>{grade.querySelector('input').value=n}):null;
 const parts=picker?[el('span','Rúbrica','bx-field-label'),picker.node,grade]:[grade];
 const f=form('',[...parts,field('feedback','Devolución para el estudiante','textarea',s.feedback,{required:false,placeholder:'Qué estuvo bien, qué mejorar y cómo seguir…'})],s.grade==null?'Guardar corrección':'Actualizar corrección',async v=>{
   const row={grade:Number(v.grade),feedback:v.feedback};
   if(picker&&picker.scores.some(x=>x!=null))row.rubric_scores=picker.scores;
   await read(ctx.db.from('submissions').update(row).eq('activity_id',s.activity_id).eq('student_id',s.student_id));
   message('Corrección guardada para '+name+'.');await ctx.refresh();
 });
 c.append(fold(s.grade==null?'Corregir':'Nota: '+s.grade+' / 100 · '+(s.feedback?'con devolución':'sin devolución'),f,s.grade==null));
 return c;
}

function csv(course,units,graded,rows){
 graded=[...units.flatMap(u=>graded.filter(a=>a.module===u)),...graded.filter(a=>!units.includes(a.module))];
 const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
 const head=['Estudiante',...graded.map(a=>a.module+' · '+a.title),...units.map(u=>'Promedio '+u),'Final'];
 const lines=[head.map(q).join(',')];
 for(const r of rows)lines.push([r.name,...graded.map(a=>r.rec.done.has(a.id)?(r.rec.scores.get(a.id)??'pendiente'):''),...r.st.units.map(u=>u.average??''),r.st.overall??''].map(q).join(','));
 const blob=new Blob(['﻿'+lines.join('\n')],{type:'text/csv;charset=utf-8'});
 const a=el('a');a.href=URL.createObjectURL(blob);a.download='calificaciones-'+course.title.normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'').toLowerCase()+'.csv';a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

const kinds={pestaña:'Salió de la pestaña',foco:'Salió a otra ventana o aplicación',pantalla:'Salió de pantalla completa',copiar:'Intentó copiar o pegar',atajo:'Usó un atajo bloqueado',captura:'Captura de pantalla',imprimir:'Intentó imprimir',ventana:'Achicó la ventana o dividió la pantalla',monitores:'Tiene varias pantallas conectadas'};
function integrity(ctx,attempts,names){
 const t=el('table',null,'gradebook integrity'),head=el('tr');
 for(const h of ['Estudiante','Examen','Intento','Comenzó','Duración','Estado','Incidentes',''])head.append(el('th',h));
 const thead=el('thead');thead.append(head);const body=el('tbody');
 for(const x of attempts){
   const tr=el('tr'),who=el('th',names.get(x.student_id)||'Estudiante');
   const end=x.submitted_at?Date.parse(x.submitted_at):null,mins=end?Math.max(1,Math.round((end-Date.parse(x.started_at))/60000))+' min':'—';
   const expired=!x.submitted_at&&x.deadline&&Date.parse(x.deadline)<Date.now();
   const state=el('span',x.submitted_at?'Entregado':expired?'Venció sin entregar':'En curso','status-chip '+(x.submitted_at?'approved':expired?'failed':'progress'));
   const inc=el('td');
   const chip=el('span',String(x.incidents),'score '+(x.incidents===0?'pass':x.activities.max_incidents&&x.incidents>=x.activities.max_incidents?'fail':'pending'));
   inc.append(chip);
   if(x.log?.length){
     const counts={};for(const e of x.log)counts[e.kind]=(counts[e.kind]||0)+1;
     const d=el('details',null,'incident-log');d.append(el('summary','ver detalle'));
     const away=x.log.filter(e=>e.kind.startsWith('fuera:')).reduce((t,e)=>t+parseInt(e.kind.slice(6)),0);
     const ul=el('ul');for(const [k,n] of Object.entries(counts))if(!k.startsWith('fuera:'))ul.append(el('li',(kinds[k]||k)+' × '+n));
     if(away)ul.prepend(el('li','⏱ Tiempo total fuera del examen: '+(away>=60?Math.floor(away/60)+' min '+away%60+' s':away+' s')));
     for(const e of x.log.slice(-8))ul.append(el('li',new Date(e.at).toLocaleTimeString('es-AR')+' · '+(e.kind.startsWith('fuera:')?'Volvió después de '+e.kind.slice(6):kinds[e.kind]||e.kind),'muted'));
     d.append(ul);inc.append(d);
   }
   const reset=btn('Permitir rendir de nuevo',async()=>{
     if(!confirm('Se borran todos los intentos, la entrega y la nota de este examen para '+(names.get(x.student_id)||'el estudiante')+'. ¿Continuar?'))return;
     await read(ctx.db.rpc('reset_exam',{aid:x.activity_id,sid:x.student_id}));message('Listo: puede volver a rendir.');await ctx.refresh();
   },'link-button');
   const tdReset=el('td');tdReset.append(reset);
   const nth=x.attempt_no>1?'Recuperatorio '+(x.attempt_no-1):'Examen';
   tr.append(who,el('td',x.activities.title),el('td',nth+(x.score!=null?' · '+x.score+'/100':'')),el('td',dateTime(x.started_at)),el('td',mins),Object.assign(el('td'),{}),inc,tdReset);
   tr.children[5].append(state);
   ['Examen','Intento','Comenzó','Duración','Estado','Incidentes',''].forEach((l,i)=>{if(l)tr.children[i+1].dataset.label=l});
   body.append(tr);
 }
 t.append(thead,body);
 const wrap=el('div',null,'book-scroll');wrap.append(t);
 const note=el('p','Los incidentes se registran cuando el estudiante cambia de pestaña, de ventana o de aplicación (con el tiempo que estuvo afuera), achica o divide la ventana, sale de pantalla completa o intenta copiar, imprimir o usar atajos. Sirven como indicio, no como prueba: revisalos junto con el resto de su desempeño.','muted legend-note');
 const box2=el('div');box2.append(wrap,note);return box2;
}

// ---------- Alumnos que necesitan atención ----------
const DAY=86400000;
function attention(ctx,rows,roster,visits){
 const {course,items}=ctx,now=Date.now();
 const test=new Set(roster.filter(r=>r.is_test).map(r=>r.student_id));
 const enrolled=new Map(roster.map(r=>[r.student_id,r.enrolled_at]));
 const seen=visits?new Map(visits.map(v=>[v.student_id,Date.parse(v.last_seen)])):null;
 const overdueItems=items.filter(a=>a.due_at&&Date.parse(a.due_at)<now&&(!a.available_at||Date.parse(a.available_at)<=now));
 const list=[];
 for(const r of rows){
   if(test.has(r.id))continue;
   const reasons=[];
   if(seen){
     const last=seen.get(r.id),since=enrolled.get(r.id)?Date.parse(enrolled.get(r.id)):null;
     if(last==null){if(since==null||now-since>3*DAY)reasons.push({kind:'warn',text:'Nunca entró al curso'})}
     else if(now-last>7*DAY)reasons.push({kind:'warn',text:'No entra hace '+Math.floor((now-last)/DAY)+' días'});
   }
   const late=overdueItems.filter(a=>!r.rec.done.has(a.id));
   if(late.length)reasons.push({kind:'warn',text:late.length===1?'Venció «'+late[0].title+'» sin entregar':late.length+' entregas vencidas sin hacer'});
   const failing=r.st.units.filter(u=>u.state==='failed');
   if(failing.length)reasons.push({kind:'bad',text:'Desaprobando '+failing.map(u=>u.name.split(' · ')[0]).join(', ')});
   else if(r.st.overall!=null&&r.st.overall<r.st.pass)reasons.push({kind:'bad',text:'Promedio '+r.st.overall+' (mínimo '+r.st.pass+')'});
   if(reasons.length)list.push({r,reasons,score:reasons.reduce((t,x)=>t+(x.kind==='bad'?2:1),0)});
 }
 const panel=card();panel.classList.add('attention');
 const head=el('div',null,'attention-head');
 head.append(el('h3',list.length?'⚠ Necesitan atención ('+list.length+')':'✓ Nadie está atrasado'),
   el('small',(seen?'Inactividad: más de 7 días sin entrar. ':'')+'Entregas vencidas y unidades por debajo de '+(course.passing_score??60)+'.','muted'));
 panel.append(head);
 if(!seen)panel.append(el('small','Para ver quién dejó de entrar, corré la migración 012_course_visits.sql en Supabase.','muted'));
 if(!list.length)return panel;
 const ul=el('ul',null,'attention-list');
 for(const {r,reasons} of list.sort((a,b)=>b.score-a.score)){
   const li=el('li');
   const chips=el('div',null,'attention-reasons');for(const x of reasons)chips.append(el('span',x.text,'reason-chip '+x.kind));
   li.append(el('strong',r.name),chips);
   ul.append(li);
 }
 panel.append(ul);
 return panel;
}
