import {el,box,btn,read} from './ui.js';
import {standing,gradable} from './progress.js';
import {certificateCard,existingCertificate,showCertificate} from './certificate.js';

import {badge} from './icons.js';
import {levels,learningProgress} from './levels.js';

async function courseStats(db,user,course,studentRecord) {
 const [activities,{record,answers},certificate]=await Promise.all([
   read(db.from('activities').select('id,title,module,kind,available_at,position,created_at').eq('course_id',course.id).order('position').order('created_at').order('id')),
   studentRecord(course,false,null),
   existingCertificate(db,course.id,user.id)
 ]);
 const status=standing(course,activities,record);
 const submissions=new Map(answers.map(row=>[row.activity_id,row]));
 const items=status.units.flatMap(unit=>unit.items).map(item=>({
   ...item,done:record.done.has(item.id),grade:record.scores.get(item.id)??null,
   feedback:submissions.get(item.id)?.feedback
 }));
 const done=items.filter(item=>item.done);
 const assessments=items.filter(item=>gradable(item.kind)&&(!status.locked.has(item.id)||item.done));
 const eligible=status.units.length>0 && status.units.every(unit=>unit.status==='approved') && done.length===items.length;
 return {...course,items,done,assessments,eligible,certificate,status,
   next:items.find(item=>!item.done&&!status.locked.has(item.id)),
   percent:items.length?Math.floor(done.length*100/items.length):0};
}

export async function studentPanel({db,user,enrolled,studentRecord,cover,open,initial,onTab,showCatalog}) {
 const courses=await Promise.all(enrolled.map(course=>courseStats(db,user,course,studentRecord)));
 courses.sort((a,b)=>Number(!a.next)-Number(!b.next));
 const done=courses.flatMap(c=>c.done);
 const graded=courses.flatMap(c=>c.assessments.filter(i=>i.grade!==null && ['assignment','exam'].includes(i.kind)));
 const perfect=graded.filter(i=>i.grade===100).length;
 const practice=done.filter(i=>['practice','exercise'].includes(i.kind)).length;
 const finished=courses.filter(c=>c.eligible).length;
 const {points,completed,current,next}=learningProgress(courses);
 const badges=[
   ['Primer paso','Completá una actividad',done.length,1,'✦'],
   ['En práctica','Resolvé tres prácticas o ejercicios',practice,3,'◆'],
   ['Puntaje ideal','Obtené 100 en una tarea o examen',perfect,1,'★'],
   ['Meta cumplida','Aprobá un curso',finished,1,'⚑'],
   ['Constancia','Completá diez actividades',done.length,10,'✺']
 ];
 function meter(value,max,label){
   const bar=el('progress');bar.max=max;bar.value=value;bar.setAttribute('aria-label',label);return bar;
 }
 function block(cls,...children){const node=box(...children);node.className=cls;return node}
 const panel=block('student-panel');
 const hero=block('student-hero',
   box(el('small','MI CAMPUS'),el('h1','Mi aprendizaje'),el('p',courses.length+(courses.length===1?' curso · ':' cursos · ')+done.length+(done.length===1?' actividad completada':' actividades completadas'))),
   block('level',
     block('level-title',badge(current.icon,current.color),el('strong',current.name),el('span',points+' XP')),
     meter(next?points-current.min:1,next?next.min-current.min:1,'Avance de nivel'),
     el('small',next?(next.min-points)+' XP para llegar a '+next.name:'¡Llegaste al nivel máximo!')));
 const tabs=el('nav',null,'student-tabs'),body=box();
 tabs.setAttribute('aria-label','Panel del alumno');
 panel.append(hero,tabs,body);
 const empty=text=>body.append(el('p',text,'muted'));
 function courseList(){
   if(!courses.length)empty('Elegí un curso del catálogo para empezar.');
   const grid=el('div',null,'learning-grid');
   for(const c of courses){
     const link=btn(c.next?(c.done.length?'Continuar →':'Empezar →'):c.eligible?'Repasar curso':'Abrir aula',()=>open(c.id,c.next?.id));
     const info=block('learning-info',el('h3',c.title),el('small',c.done.length+' de '+c.items.length+' actividades · '+c.percent+' %'),
       meter(c.percent,100,c.title),el('p',c.next?'Siguiente · '+c.next.title:c.eligible?'Curso aprobado':c.items.length?'Revisá el estado de las unidades':'Sin actividades publicadas'),link);
     grid.append(block('learning-course',cover(c),info));
   }
   body.append(grid);

 }
 function grades(){
   if(!courses.some(c=>c.assessments.length))empty('Tus tareas y exámenes aparecerán acá.');
   for(const c of courses){
     if(!c.assessments.length)continue;
     body.append(el('h3',c.title));
     for(const item of c.assessments){
       const mark=item.grade===null?(item.done?'En corrección':'Sin entregar'):item.grade+' / 100';
       const info=box(el('strong',item.title),el('small',({exam:'Examen',assignment:'Tarea',practice:'Autoevaluación',exercise:'Ejercicio'})[item.kind]));
       if(item.feedback)info.append(el('p',item.feedback));
       body.append(block('grade-row',info,el('strong',mark),btn('Ver actividad',()=>open(c.id,item.id))));
     }
   }
 }
 function diplomas(){
   if(!courses.length)empty('Al inscribirte vas a ver acá los requisitos de cada curso.');
   for(const c of courses){
     if(c.certificate){
       body.append(block('grade-row',el('strong',c.title),el('small','Emitido el '+new Date(c.certificate.issued_at).toLocaleDateString('es-AR')),btn('Ver certificado',()=>showCertificate(c.certificate))));
     }else if(c.eligible){
       body.append(el('h3',c.title),certificateCard({db,course:c,preview:false},c.status,user.user_metadata?.full_name||''));
     }else{
       body.append(block('grade-row',el('strong',c.title),el('small',c.percent+' % completado · Aprobá cada unidad con '+c.status.pass+'/100'),btn('Abrir aula',()=>open(c.id,c.next?.id))));
     }
   }
 }
 function achievements(){
   body.append(el('h2','Niveles de aprendizaje'),
     el('p','Cada unidad completa y aprobada suma 10 XP una sola vez.'),
     el('strong',completed+(completed===1?' unidad aprobada':' unidades aprobadas')+' · '+points+' XP'));
   const ladder=el('ol',null,'level-list');
   for(const level of levels){
     const active=level===current;
     const item=el('li',null,points>=level.min?'reached':'');
     if(active)item.setAttribute('aria-current','step');
     item.append(badge(level.icon,level.color,28),el('strong',level.name),
       el('small',level.min+' XP'),el('small',active?'Nivel actual':points>level.min?'Alcanzado':'Por alcanzar'));
     ladder.append(item);
   }
   body.append(ladder,el('h2','Insignias'));
   const grid=el('div',null,'learning-grid');
   for(const [title,description,value,goal,icon] of badges){
     const unlocked=value>=goal;
     grid.append(block('award'+(unlocked?' earned':''),el('span',icon),el('h3',title),el('p',description),el('strong',unlocked?'Desbloqueado':value+' de '+goal),meter(Math.min(value,goal),goal,title)));
   }
   body.append(grid);
 }
 const views={'Mis cursos':courseList,'Calificaciones':grades,'Certificados':diplomas,'Logros':achievements};
 function draw(name){
   body.replaceChildren();tabs.replaceChildren();onTab(name);
   for(const label of Object.keys(views)){
     const b=btn(label,()=>draw(label));b.setAttribute('aria-pressed',String(label===name));tabs.append(b);
   }
   tabs.append(btn('Explorar catálogo',showCatalog,'primary'));
   views[name]();
 }
 draw(initial||'Mis cursos');return panel;
}
