// Datos de ejemplo para la vista previa.
export const USERS={
 docente:{id:'u-docente',email:'docente@campus.test'},
 alumno:{id:'u-alumno',email:'alumno@campus.test'},
 empresa:{id:'u-empresa',email:'rrhh@campus.test'}
};
import {LANGUAGE_COURSES} from '../content/idiomas.js';
export const SEED_VERSION=5;
const others=[['u-ana','ana.gomez@campus.test'],['u-bruno','bruno.diaz@campus.test'],['u-carla','carla.rios@campus.test'],['u-dario','dario.paz@campus.test'],['u-elena','elena.sosa@campus.test'],['u-fede','federico.luna@campus.test'],['u-helena','helena.mir@campus.test']];

const day=86400000;
const at=(days,hour=18)=>{const d=new Date(Date.now()+days*day);d.setHours(hour,0,0,0);return d.toISOString()};
const ago=n=>new Date(Date.now()-n*day).toISOString();

function svg(emoji,label,bg){
 const s=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><rect width="320" height="200" rx="18" fill="${bg}"/><circle cx="260" cy="40" r="60" fill="#ffffff33"/><circle cx="40" cy="190" r="70" fill="#00000010"/><text x="160" y="105" font-size="78" text-anchor="middle">${emoji}</text><text x="160" y="170" font-family="Segoe UI,Arial" font-size="22" font-weight="700" fill="#173f32" text-anchor="middle">${label}</text></svg>`;
 return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s);
}

export function seed(){
 const C='c-proyecto',T=USERS.docente.id,S=USERS.alumno.id;
 const files={};
 const img=(name,emoji,label,bg)=>{const p=C+'/'+name+'.svg';files[p]=svg(emoji,label,bg);return p};
 let t=Date.now()-40*day;
 const A=(o)=>({id:o.id,course_id:C,created_at:new Date(t+=3600000).toISOString(),body:'',accepts_files:true,due_at:null,available_at:null,review_id:null,position:0,attachments:[],video_gate:true,time_limit:null,max_incidents:3,require_fullscreen:false,shuffle_items:true,...o});
 const pairsChoices=['Lo que incluye y excluye el proyecto','Punto de control con fecha','Evento incierto que afecta objetivos','Resultado verificable'];
 const orderChoices=['Planificar tareas','Cerrar y evaluar','Definir objetivos','Controlar avances','Ejecutar'];
 const activities=[
   A({id:'a-intro',module:'Unidad 1 · Fundamentos',kind:'lesson',title:'¿Qué es un proyecto?',body:'Un proyecto es un esfuerzo temporal para crear un resultado único.\n\nTiene un inicio y un final, un alcance definido (qué incluye y qué no), hitos que marcan el avance, entregables verificables y riesgos que hay que anticipar.\n\nEn esta unidad vas a aprender el vocabulario básico para planificar cualquier proyecto.\n\nMirá el video corto (no se puede adelantar) y descargá la guía en PDF.',attachments:[{type:'youtube',id:'jNQXAC9IVRw'},{type:'file',path:C+'/guia-proyectos.pdf',name:'Guía de proyectos.pdf',size:182000},{type:'file',path:C+'/plantilla-plan.docx',name:'Plantilla de plan.docx',size:48000}]}),
   A({id:'a-cards',module:'Unidad 1 · Fundamentos',kind:'cards',title:'Vocabulario clave',body:'Girá cada tarjeta para ver la definición.',cards:[
     {front:'Alcance',back:'Lo que el proyecto incluye y lo que deja afuera.',image:img('alcance','🎯','Alcance','#d8f0c4')},
     {front:'Hito',back:'Un punto de control con fecha que marca un avance importante.',image:img('hito','🚩','Hito','#dbe8fb')},
     {front:'Riesgo',back:'Un evento incierto que, si ocurre, afecta los objetivos.',image:img('riesgo','⚠️','Riesgo','#e0f0ea')},
     {front:'Entregable',back:'Un resultado concreto que se puede revisar y aprobar.',image:img('entregable','📦','Entregable','#e6e0fb')}]}),
   A({id:'a-pairs',module:'Unidad 1 · Fundamentos',kind:'exercise',exercise_mode:'pairs',title:'Conceptos básicos',body:'Uní cada concepto con su significado.',questions:[
     {prompt:'Alcance',options:pairsChoices,image:C+'/alcance.svg'},{prompt:'Hito',options:pairsChoices,image:C+'/hito.svg'},{prompt:'Riesgo',options:pairsChoices,image:C+'/riesgo.svg'},{prompt:'Entregable',options:pairsChoices,image:C+'/entregable.svg'}]}),
   A({id:'a-self',module:'Unidad 1 · Fundamentos',kind:'practice',title:'Autoevaluación de la unidad 1',body:'Respondé y comprobá. Podés repetirla: se guarda tu mejor puntaje.',questions:[
     {prompt:'¿Qué describe mejor un entregable?',options:['Una reunión de equipo','Un resultado verificable','Una idea general']},
     {prompt:'¿Cuándo conviene identificar los riesgos?',options:['Solo al final','Durante todo el proyecto','Nunca']},
     {prompt:'¿Qué es un hito?',options:['Un punto de control con fecha','Un gasto','Un proveedor']}]}),
   A({id:'a-plan',module:'Unidad 2 · Planificación',kind:'lesson',title:'Planificar tareas',body:'Para planificar, dividí el trabajo en tareas pequeñas, estimá su duración y ordenalas según sus dependencias.\n\nEl ciclo de un proyecto es: definir objetivos → planificar → ejecutar → controlar → cerrar y evaluar.'}),
   A({id:'a-order',module:'Unidad 2 · Planificación',kind:'exercise',exercise_mode:'order',title:'Ciclo de un proyecto',body:'Armá la secuencia en el orden correcto.',questions:[0,1,2,3,4].map(i=>({prompt:'Paso '+(i+1),options:orderChoices}))}),
   A({id:'a-blanks',module:'Unidad 2 · Planificación',kind:'exercise',exercise_mode:'blanks',title:'Frases clave',body:'Elegí la ficha que completa cada frase.',review_id:'a-plan',questions:[
     {prompt:'Un buen ___ define qué entra y qué queda afuera.',options:['riesgo','alcance','hito']},
     {prompt:'El ___ es una fecha clave para revisar el avance.',options:['hito','presupuesto','equipo']},
     {prompt:'Todo proyecto termina con una etapa de ___.',options:['inicio','compra','cierre']}]}),
   A({id:'a-task',module:'Unidad 2 · Planificación',kind:'assignment',title:'Tu primer plan',rubric:[{criterion:'Objetivo y alcance',levels:[{label:'Falta o es confuso',points:0},{label:'Está, pero incompleto',points:5},{label:'Claro y acotado',points:10}]},{criterion:'Hitos con fecha',levels:[{label:'Sin hitos',points:0},{label:'Uno o dos',points:5},{label:'Tres hitos con fecha',points:10}]},{criterion:'Riesgos',levels:[{label:'No identifica',points:0},{label:'Identifica uno',points:5},{label:'Dos riesgos con respuesta',points:10}]}],body:'Elegí un proyecto personal o laboral y armá un plan con: objetivo, alcance, tres hitos con fecha y dos riesgos.\n\nPodés escribirlo acá o adjuntar un documento.',accepts_files:true,due_at:at(5,23)}),
   A({id:'a-midterm',module:'Unidad 2 · Planificación',kind:'exam',title:'Parcial de la unidad 2',body:'Examen con tiempo. Leé las condiciones antes de comenzar.',time_limit:5,max_incidents:5,max_away_seconds:30,retakes:1,due_at:at(7,23),question_count:3}),
   A({id:'a-u3',module:'Unidad 3 · Cierre',kind:'lesson',title:'Cerrar y aprender',body:'El cierre incluye entregar, evaluar resultados y registrar aprendizajes para el próximo proyecto.'}),
   A({id:'a-exam',module:'Unidad 3 · Cierre',kind:'exam',title:'Examen final',body:'Un solo intento. Leé con atención.',available_at:at(12,9),questions:[
     {prompt:'¿Qué etapa sigue a la ejecución?',options:['Cierre','Control','Definición']},
     {prompt:'Un riesgo es…',options:['un evento incierto','un entregable','un hito']}]})
 ];
 // Las preguntas de los exámenes no viajan con la actividad: se entregan al comenzar.
 const exam_items={};
 for(const a of activities)if(a.kind==='exam'){if(a.questions){exam_items[a.id]=a.questions;a.question_count=a.questions.length}a.questions=null}
 exam_items['a-midterm']=[{prompt:'¿Qué conviene hacer primero al planificar?',options:['Ejecutar','Definir objetivos','Cerrar']},
   {prompt:'Una tarea depende de otra cuando…',options:['no puede empezar hasta que la otra termine','cuesta más','la hace otra persona']},
   {prompt:'El plan se revisa…',options:['nunca','solo al final','durante todo el proyecto']}];
 const counters={};for(const a of activities){a.position=counters[a.module]=(counters[a.module]??-1)+1}
 const answer_keys={
   'a-pairs':[0,1,2,3].map(i=>({correct:i,explanation:pairsChoices[i]})),
   'a-self':[{correct:1,explanation:'Un entregable se puede revisar y aprobar.'},{correct:1,explanation:'Los riesgos se revisan de forma continua.'},{correct:0,explanation:'Marca un avance importante con fecha.'}],
   'a-order':['Definir objetivos','Planificar tareas','Ejecutar','Controlar avances','Cerrar y evaluar'].map(w=>({correct:orderChoices.indexOf(w),explanation:w})),
   'a-blanks':[{correct:1,explanation:'Un buen alcance define qué entra y qué queda afuera.'},{correct:0,explanation:'El hito es una fecha clave.'},{correct:2,explanation:'Todo proyecto termina con el cierre.'}],
   'a-midterm':[{correct:1,explanation:'Primero se definen los objetivos.'},{correct:0,explanation:'Una dependencia impide empezar antes.'},{correct:2,explanation:'El plan se revisa de forma continua.'}],
   'a-exam':[{correct:1,explanation:'Después de ejecutar se controla el avance.'},{correct:0,explanation:'Un riesgo es un evento incierto.'}]
 };
 const students=[[S,USERS.alumno.email],...others.slice(0,4)];
 const enrolments=students.map(([id],i)=>({course_id:C,student_id:id,enrolled_at:ago(30-i)}));
 const completions=[],submissions=[];
 const done=(sid,aid,score=null)=>completions.push({activity_id:aid,student_id:sid,score});
 // Ana: va al día. Bruno: le fue mal en la autoevaluación. Carla: entregó la tarea. Darío: recién empieza.
 for(const [sid,self,pairs] of [['u-ana',100,100],['u-bruno',33,75],['u-carla',67,100]]){done(sid,'a-intro');done(sid,'a-cards');done(sid,'a-pairs',pairs);done(sid,'a-self',self)}
 for(const sid of ['u-ana','u-carla']){done(sid,'a-plan');done(sid,'a-order',100);done(sid,'a-blanks',sid==='u-ana'?100:67)}
 done('u-dario','a-intro');
 submissions.push({activity_id:'a-task',student_id:'u-ana',student_name:'Ana Gómez',answer:'Proyecto: organizar la feria del barrio.\nAlcance: puestos, música y difusión (no incluye catering).\nHitos: permisos (1/3), proveedores (15/3), evento (30/3).\nRiesgos: lluvia, baja convocatoria.',grade:83,rubric_scores:[2,2,1],feedback:'Muy claro el alcance. Para la lluvia sumá un plan B concreto.',submitted_at:ago(2),file_path:null});
 submissions.push({activity_id:'a-task',student_id:'u-carla',student_name:'Carla Ríos',answer:'Adjunto mi plan en PDF.',grade:null,feedback:null,submitted_at:ago(1),file_path:C+'/a-task/u-carla/plan-carla.pdf'});
files[C+'/portada.svg']='data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400"><rect width="800" height="400" fill="#2e6b5c"/><circle cx="640" cy="90" r="150" fill="#c8ef82" opacity=".9"/><rect x="70" y="210" width="300" height="34" rx="17" fill="#f6f6ed"/><rect x="70" y="262" width="210" height="34" rx="17" fill="#f6f6ed" opacity=".7"/><rect x="70" y="314" width="390" height="34" rx="17" fill="#f6f6ed" opacity=".45"/><path d="M520 330l60-90 50 60 40-40 80 70z" fill="#173f3b"/></svg>');
 files[C+'/programa.pdf']='data:text/plain;charset=utf-8,'+encodeURIComponent('Programa del curso (archivo de ejemplo de la vista previa).');
 files[C+'/guia-proyectos.pdf']='data:text/plain;charset=utf-8,'+encodeURIComponent('Guía de ejemplo de la vista previa.');
 files[C+'/plantilla-plan.docx']='data:text/plain;charset=utf-8,'+encodeURIComponent('Plantilla de ejemplo.');
 files[C+'/a-task/u-carla/plan-carla.pdf']='data:text/plain;charset=utf-8,'+encodeURIComponent('Archivo de ejemplo de la vista previa.');
 const posts=[
   {id:'p1',course_id:C,author_id:T,author_name:'Prof. Laura',body:'**Bienvenida al curso 👋**\nPresentate contando qué proyecto te gustaría planificar.',created_at:ago(20),pinned:true,parent_id:null},
   {id:'p1r1',course_id:C,author_id:'u-ana',author_name:'Ana Gómez',body:'¡Hola! Quiero organizar la feria del barrio.',created_at:ago(19),pinned:false,parent_id:'p1'},
   {id:'p1r2',course_id:C,author_id:'u-bruno',author_name:'Bruno Díaz',body:'Yo una mudanza de oficina 😅',created_at:ago(18),pinned:false,parent_id:'p1'},
   {id:'p2',course_id:C,author_id:'u-carla',author_name:'Carla Ríos',body:'**¿Hito y entregable son lo mismo?**\nMe confundo con la diferencia.',created_at:ago(3),pinned:false,parent_id:null},
   {id:'p2r1',course_id:C,author_id:T,author_name:'Prof. Laura',body:'Buena pregunta: el hito es un momento (una fecha), el entregable es un producto que se revisa.',created_at:ago(2),pinned:false,parent_id:'p2'}
 ];
 const messages=[
   {id:'m1',course_id:C,student_id:S,sender_id:T,body:'¡Hola! Cualquier duda con la tarea, escribime por acá.',created_at:ago(4),read_at:ago(4)},
   {id:'m2',course_id:C,student_id:S,sender_id:S,body:'Gracias profe. ¿La tarea se puede entregar en Word?',created_at:ago(1),read_at:null},
   {id:'m3',course_id:C,student_id:'u-bruno',sender_id:'u-bruno',body:'Profe, no entendí la autoevaluación, ¿me explica la pregunta 2?',created_at:ago(.5),read_at:null}
 ];
 const calendar_events=[
   {id:'e1',course_id:C,author_id:T,title:'Clase en vivo: dudas de la unidad 2',notes:'Por videollamada.',starts_at:at(3,19),private:false,created_at:ago(5)},
   {id:'e2',course_id:C,author_id:T,title:'Preparar examen final',notes:'',starts_at:at(9,10),private:true,created_at:ago(5)}
 ];
 // Segundo curso (de otro docente): lo usan los empleados de la empresa de ejemplo.
 const D='c-datos';
 const B=(o,i)=>({...A({...o,id:o.id}),course_id:D,position:i,created_at:ago(50-i)});
 const datos=[
   B({id:'d-intro',module:'Unidad 1 · Datos',kind:'lesson',title:'¿Qué es un dato?',body:'Un dato es un registro de algo que pasó: una venta, una visita, una respuesta.\n\nEn este curso vas a aprender a ordenarlos y leerlos.'},0),
   B({id:'d-tablas',module:'Unidad 1 · Datos',kind:'lesson',title:'Tablas y columnas',body:'Cada fila es un caso y cada columna, una característica de ese caso.'},1),
   B({id:'d-quiz',module:'Unidad 1 · Datos',kind:'practice',title:'Autoevaluación',body:'Comprobá lo que aprendiste.',questions:[{prompt:'En una tabla, cada fila es…',options:['un caso','una columna','un gráfico']},{prompt:'Un promedio sirve para…',options:['resumir valores','ordenar texto','borrar datos']}]},2),
   B({id:'d-graficos',module:'Unidad 2 · Gráficos',kind:'lesson',title:'Elegir un gráfico',body:'Barras para comparar, líneas para ver cambios en el tiempo.'},3),
   B({id:'d-final',module:'Unidad 2 · Gráficos',kind:'practice',title:'Práctica final',body:'Elegí el gráfico adecuado.',questions:[{prompt:'Para ver ventas mes a mes conviene…',options:['un gráfico de líneas','una torta','una tabla vacía']}]},4)
 ];
 activities.push(...datos);
 answer_keys['d-quiz']=[{correct:0,explanation:'Cada fila es un caso.'},{correct:0,explanation:'El promedio resume valores.'}];
 answer_keys['d-final']=[{correct:0,explanation:'Las líneas muestran el cambio en el tiempo.'}];
 const datosIds=datos.map(a=>a.id);
 enrolments.push(...[['u-elena',45],['u-fede',20],['u-ana',15],['u-dario',26]].map(([id,n])=>({course_id:D,student_id:id,enrolled_at:ago(n)})));
 for(const id of datosIds)done('u-elena',id,id==='d-quiz'?100:id==='d-final'?100:null);
 for(const id of datosIds.slice(0,3))done('u-fede',id,id==='d-quiz'?50:null);
 done('u-ana','d-intro');
 // Cursos de idiomas (misma fuente que supabase/seed/cursos_idiomas.sql), de otro docente.
 const langCourses=[];
 for(const lc of LANGUAGE_COURSES){
   const cid='c-'+lc.key;let n=0;
   langCourses.push({id:cid,owner_id:'u-idiomas',title:lc.title,summary:lc.summary,intro_body:lc.intro,category:lc.category,level:lc.level,hours:lc.hours,enrol_mode:'open',created_at:ago(70),sequential:true,step_lock:true,passing_score:60,module_order:lc.units.map(u=>u.name),unit_dates:{}});
   for(const u of lc.units)u.activities.forEach((a,pos)=>{
     const id=cid+'-'+(++n),row={...A({id,module:u.name,kind:a.kind,title:a.title,body:a.body||''}),course_id:cid,position:pos,created_at:ago(70-n/100)};
     if(a.kind==='cards')row.cards=a.cards;
     if(a.items){answer_keys[id]=a.items.map(({correct,explanation})=>({correct,explanation}));const qs=a.items.map(({prompt,options})=>({prompt,options}));
       if(a.kind==='exam'){exam_items[id]=qs;row.questions=null;row.question_count=qs.length}else{row.questions=qs;row.question_count=qs.length;if(a.kind==='exercise')row.exercise_mode='blanks'}}
     activities.push(row);
   });
 }
 // Dos personas de Ventas ya cursan Inglés inicial.
 for(const [sid,k] of [['u-ana',6],['u-carla',3]]){enrolments.push({course_id:'c-en-a2',student_id:sid,enrolled_at:ago(12)});for(let i=1;i<=k;i++)done(sid,'c-en-a2-'+i,[3,4].includes(i)?80:null)}
 // Empresa de ejemplo con su responsable de RR. HH. y la nómina (incluye al alumno de la demo).
 const organizations=[{id:'o-andes',name:'Grupo Andes',created_at:ago(60)}];
 const org_admins=[{org_id:'o-andes',user_id:USERS.empresa.id}];
 const org_members=[['alumno@campus.test','Alumno de la demo','Marketing','Analista'],['ana.gomez@campus.test','Ana Gómez','Ventas','Vendedora'],['bruno.diaz@campus.test','Bruno Díaz','Operaciones','Supervisor'],
   ['carla.rios@campus.test','Carla Ríos','Ventas','Jefa de ventas'],['dario.paz@campus.test','Darío Paz','Operaciones','Operario'],['elena.sosa@campus.test','Elena Sosa','Recursos Humanos','Analista'],
   ['federico.luna@campus.test','Federico Luna','Sistemas','Desarrollador'],['helena.mir@campus.test','Helena Mir','Recursos Humanos','Gerenta'],['gaston.vera@campus.test','Gastón Vera','Logística','Operario']]
   .map(([email,full_name,area,role_title],i)=>({org_id:'o-andes',email,full_name,area,role_title,added_at:ago(40-i)}));
 const dayOn=n=>new Date(Date.now()+n*day).toISOString().slice(0,10);
 const org_plans=[
   {id:'pl-ind',org_id:'o-andes',name:'Inducción 2027',description:'Formación inicial para toda la empresa.',due_on:dayOn(20),all_members:true,areas:[],roles:[],emails:[],created_at:ago(30),updated_at:ago(30)},
   {id:'pl-ven',org_id:'o-andes',name:'Planificación comercial',description:'Para el equipo de Ventas.',due_on:dayOn(-3),all_members:false,areas:['Ventas'],roles:[],emails:[],created_at:ago(25),updated_at:ago(25)},
   {id:'pl-ing',org_id:'o-andes',name:'Inglés para Ventas',description:'Inglés inicial y luego intermedio para quienes atienden clientes del exterior.',due_on:dayOn(60),all_members:false,areas:['Ventas'],roles:[],emails:[],created_at:ago(12),updated_at:ago(12)}];
 const org_plan_courses=[{plan_id:'pl-ind',course_id:C,position:1},{plan_id:'pl-ven',course_id:C,position:1},{plan_id:'pl-ing',course_id:'c-en-a2',position:1},{plan_id:'pl-ing',course_id:'c-en-b1',position:2}];
 // Comisiones del curso de ejemplo.
 const course_groups=[{id:'g-man',course_id:C,name:'Comisión mañana',created_at:ago(30)},{id:'g-noc',course_id:C,name:'Comisión noche',created_at:ago(30)}];
 const group_members=[['u-ana','g-man'],['u-bruno','g-man'],['u-carla','g-noc'],['u-dario','g-noc']].map(([student_id,group_id])=>({course_id:C,student_id,group_id}));
 return {
   seed_version:SEED_VERSION,organizations,org_admins,org_members,org_plans,org_plan_courses,course_groups,group_members,course_keys:{[D]:'DATOS'},
   courses:[
     {id:C,owner_id:T,title:'Planificación de un proyecto',summary:'Aprendé a definir objetivos, armar un plan y cerrar con éxito. Curso de ejemplo de la vista previa.',created_at:ago(40),sequential:true,step_lock:true,passing_score:60,module_order:[],unit_dates:{'Unidad 3 · Cierre':at(10,9)},enrol_mode:'open',cover_path:C+'/portada.svg',intro_video:'jNQXAC9IVRw',intro_body:'En 4 semanas vas a aprender a planificar cualquier proyecto: objetivos, alcance, tareas, hitos y riesgos.\n\nEstá pensado para quienes coordinan equipos o proyectos personales y no tienen formación previa. Incluye ejercicios interactivos, una tarea con devolución y un examen final.',intro_file:C+'/programa.pdf',intro_file_name:'Programa del curso.pdf',category:'Gestión',level:'Inicial',hours:8},
     {id:'c-datos',owner_id:'u-otro',title:'Introducción al análisis de datos',summary:'Un curso del catálogo para probar la inscripción con clave. En la demo, la clave es DATOS.',enrol_mode:'key',created_at:ago(60),sequential:false,step_lock:true,passing_score:60,module_order:[],unit_dates:{},category:'Tecnología',level:'Inicial',hours:6},
     ...langCourses
   ],
   teachers:[{user_id:T}],
   course_visits:[{course_id:D,student_id:'u-elena',last_seen:ago(4)},{course_id:D,student_id:'u-fede',last_seen:ago(3)},{course_id:D,student_id:'u-ana',last_seen:ago(6)},{course_id:C,student_id:S,last_seen:ago(0)},{course_id:C,student_id:'u-ana',last_seen:ago(1)},{course_id:C,student_id:'u-bruno',last_seen:ago(12)},{course_id:C,student_id:'u-carla',last_seen:ago(2)}],
   enrolments,activities,answer_keys,completions,submissions,posts,messages,calendar_events,files,exam_items,
   exam_attempts:[{activity_id:'a-midterm',student_id:'u-bruno',attempt_no:1,score:33,started_at:ago(1),deadline:new Date(Date.now()-day+300000).toISOString(),submitted_at:new Date(Date.now()-day+240000).toISOString(),incidents:4,log:[{at:ago(1),kind:'pestaña'},{at:ago(1),kind:'pestaña'},{at:ago(1),kind:'copiar'},{at:ago(1),kind:'foco'}]}],
   notifications:[
     {id:'n1',user_id:T,course_id:C,activity_id:'a-task',student_id:'u-carla',kind:'submission',title:'Nueva entrega para corregir: Tu primer plan',body:'Carla Ríos · Planificación de un proyecto · con archivo adjunto',created_at:ago(1),read_at:null},
     {id:'n2',user_id:T,course_id:C,activity_id:'a-task',student_id:'u-ana',kind:'submission',title:'Nueva entrega para corregir: Tu primer plan',body:'Ana Gómez · Planificación de un proyecto',created_at:ago(2),read_at:ago(2)}],
   extraUsers:Object.fromEntries([...others,['u-idiomas','idiomas@campus.test']])
 };
}
