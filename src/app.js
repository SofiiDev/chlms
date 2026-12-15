import {teacherUnits,unitEditor} from './units.js';
import {studentPanel} from './student.js';
import {createClient} from '@supabase/supabase-js';
import {el,box,card,fold,message,read,action,btn,field,form,dateTime,relative,upload,signed,fileName,label as setLabel} from './ui.js';
import {resourceLinks,parseResource} from './resources.js';
import {practiceBoard,guidedQuiz,cardDeck,reviewLink} from './drills.js';
import {gradable,readable,standing,statusText,reviewFor} from './progress.js';
import {labels,symbols,creator,editor} from './builders.js';
import {calendarView} from './calendar.js';
import {gradesView,certificatesView} from './grades.js';
import {forumView} from './forum.js';
import {youtubePlayer,filePlayer,watched} from './player.js';
import {examRunner} from './exam.js';
import {startNotifications,stopNotifications} from './notifications.js';
import {icon} from './icons.js';
import {answerField,questionPaths,evaluate} from './questions.js';
import {companyAccess,companyPanel,claimPlans} from './company.js';
import {participantsPanel} from './participants.js';
import {rubricTable} from './rubric.js';
import {startTour} from './tour.js';
import {renderBlocks,blockPaths,driveViewer,readInline} from './blocks.js';
import {certificateCard,existingCertificate,showCertificate,verifyView} from './certificate.js';
const certCode=new URLSearchParams(location.search).get('cert');

const mainDb=createClient(CAMPUS_URL,CAMPUS_KEY);
// db y user cambian mientras el docente usa el "alumno de prueba" (una cuenta anónima real).
let db=mainDb,testDb=null,teacherUser=null,testCourse=null,teacherName=null,skipLocks=false,testError=null;
const app=document.querySelector('#app');
const logout=document.querySelector('#logout');
let user,courseId,tab='Contenido',version=0;
let previewSession=null,activeActivity=null,lastResult=null,reviewing=null,examScreen=null;
// Edición docente en el panel principal: 'edit' (la actividad abierta) o {unit} (nueva actividad en esa unidad).
let editing=null;
let fitOutline=null;addEventListener('resize',()=>fitOutline?.());

let showStudentHome=null,studentTab='Mis cursos';
// Recorrido interactivo «Cómo se crea un curso»: pasos en la pantalla de cursos y dentro del aula.
let pendingTour=null;
const openFold=sel=>{const d=document.querySelector(sel);if(d)d.open=true};
const findButton=(sel,text)=>()=>[...document.querySelectorAll(sel)].find(b=>b.textContent.includes(text));
function homeTour(){
 const tile=[...document.querySelectorAll('.course-tile')].find(t=>t.querySelector('small')?.textContent==='Docente');
 const id=tile?.dataset.course;
 return [
   {title:'Cómo se crea un curso',text:'Te muestro dónde se crea un curso, qué conviene completar y cómo se carga su contenido. Avanzá con «Siguiente» o con las flechas del teclado; Esc cierra la guía.'},
   {target:'.create-course',before:()=>openFold('.create-course'),title:'1. Creá el curso',text:'Abrí «Crear un curso». Solo es obligatorio el nombre; la descripción breve es lo que se lee en el catálogo.'},
   {target:'.create-course .intro-editor',title:'2. Portada y presentación',text:'Opcional, pero recomendable: una imagen de portada, un video de YouTube y un texto con objetivos, destinatarios y duración. Es lo que ve quien todavía no se inscribió.'},
   {target:'.create-course form > button[type=submit]',title:'3. Guardalo',text:'Con «Crear curso» queda creado y vacío, listo para cargar unidades y actividades. Todo se puede editar después.'},
   id?{target:tile.querySelector('.course-actions')||tile,title:'4. Entrá al aula',text:'«Abrir aula» te lleva a cargar el contenido y «Probar como alumno» te deja recorrerlo como un estudiante. Seguimos adentro.',action:['Seguir la guía dentro del aula',()=>{pendingTour=roomTour;return changeCourse(id)}]}
     :{title:'4. Después, el aula',text:'Cuando crees el curso se abre su aula. Ahí tocá «Guía: cómo armar el curso» para seguir con unidades, actividades y fechas.'}
 ];
}
function roomTour(){
 const openOutline=()=>{document.querySelector('.mobile-outline')?.setAttribute('open','')};
 return [
   {target:'.course-hero',title:'Tu aula docente',text:'Desde acá armás el contenido. «Presentación del curso» muestra lo que ve un alumno antes de inscribirse.'},
   {target:'.add-unit',before:openOutline,title:'1. Organizalo en unidades',text:'Un curso se divide en unidades. «Nueva unidad» crea una; «Editar unidad» la renombra, la reordena o le pone fecha de apertura.'},
   {target:'.add-step',before:openOutline,title:'2. Cargá actividades',text:'En cada unidad, «Agregar actividad» crea lecciones por bloques, videos, tareas con entrega y rúbrica, autoevaluaciones, ejercicios o exámenes con tiempo.'},
   {target:'.view-switch',title:'3. Probalo como alumno',text:'«Alumno de prueba» recorre el curso con una cuenta de prueba real: podés entregar y rendir sin tocar las notas de nadie. «Vista rápida» solo muestra cómo se ve.'},
   {target:findButton('.tabs button','Calendario'),title:'4. Poné las fechas',text:'En Calendario programás publicaciones, entregas y la apertura de cada unidad. Cada alumno puede pasar esas fechas a Google Calendar o al calendario del iPhone.'},
   {target:findButton('.tabs button','Calificaciones'),title:'5. Corregí y seguí el avance',text:'La libreta muestra notas por unidad, alertas de alumnos atrasados y la cola de entregas para corregir, con rúbrica si la tarea la tiene.'},
   {target:findButton('summary.fold-with-icon','Participantes'),title:'6. Decidí quién se inscribe',text:'El curso puede ser abierto, con clave o cerrado. También inscribís por correo y armás grupos o comisiones.'},
   {target:findButton('summary.fold-with-icon','Reglas'),title:'7. Reglas de avance',text:'Nota mínima para aprobar, unidades que se desbloquean al aprobar la anterior y avance paso a paso.'},
   {title:'¡Listo para publicar!',text:'Con unidades, actividades y fechas cargadas, compartí el curso (o su clave) con tus alumnos. Podés volver a ver esta guía cuando quieras desde la portada del aula.'}
 ];
}
// Plataforma empresa: empresas que administra el usuario y si se muestra su panel en lugar del aprendizaje.
let companyOrgs=null,companyOrg=null,showCompany=true;
function companyButton(){return companyOrgs?.length&&!testCourse?btn('🏢 Panel de la empresa',()=>{showCompany=true;return render()},'co-back'):null}
async function companyHome(){
 const org=companyOrgs.find(o=>o.id===companyOrg)||companyOrgs[0];
 return companyPanel({db:mainDb,orgs:companyOrgs,org,onOrg:id=>{companyOrg=id;return render()},goLearning:()=>{showCompany=false;showStudentHome=null;return render()},refreshOrgs:()=>{companyOrgs=null;return render()}});
}
function changeCourse(id,asStudent=false,activity=null){
 if(id!==testCourse)skipLocks=false;
 previewSession=asStudent?{completed:new Set(),scores:new Map(),answers:new Map(),posts:[],events:[]}:null;
 activeActivity=activity;lastResult=null;reviewing=null;examScreen=null;editing=null;courseId=id;tab='Contenido';
 window.scrollTo(0,0);
 return render();
}
/* ---------- Presentación del curso (portada, video y archivo, visibles en el catálogo) ---------- */
const showcase=path=>path?db.storage.from('course-showcase').getPublicUrl(path).data.publicUrl:null;
const hasIntro=c=>!!(c.intro_video||c.intro_file||c.intro_body);
const canEditIntro=c=>c.owner_id===(teacherUser||user)?.id;
function presentation(c,action){
 const wrap=el('article',null,'course-intro');
 // Encabezado con la portada de fondo.
 const head=el('div',null,'intro-head'+(c.cover_path?' with-cover':''));
 if(c.cover_path)head.style.setProperty('--cover','url("'+showcase(c.cover_path)+'")');
 head.append(el('small','Presentación del curso','intro-eyebrow'),el('h2',c.title));
 if(c.summary)head.append(el('p',c.summary,'intro-summary'));
 // Medios: video y archivo, uno por vez en un escenario que ocupa todo el alto.
 const media=[];
 if(c.intro_video)media.push({label:'▶ Video',make:()=>{
   const f=el('iframe',null,'intro-frame video');f.src='https://www.youtube-nocookie.com/embed/'+c.intro_video+'?rel=0';
   f.title='Video de presentación de '+c.title;f.allow='encrypted-media; picture-in-picture; fullscreen';f.allowFullscreen=true;return f}});
 let fileUrl=null;
 if(c.intro_file){
   fileUrl=showcase(c.intro_file);
   const name=c.intro_file_name||'Presentación',ext=(name.split('.').pop()||'').toLowerCase();
   const src=ext==='pdf'?fileUrl+'#view=FitH&toolbar=1':['ppt','pptx'].includes(ext)?'https://view.officeapps.live.com/op/embed.aspx?src='+encodeURIComponent(fileUrl):null;
   if(src)media.push({label:ext==='pdf'?'📄 Presentación (PDF)':'📊 Diapositivas',make:()=>{const f=el('iframe',null,'intro-frame doc');f.src=src;f.title=name;return f}});
 }
 const info=el('div',null,'intro-info');
 if(c.intro_body)info.append(el('h3','Sobre el curso'),el('p',c.intro_body,'intro-body'));
 if(!hasIntro(c))info.append(el('p',canEditIntro(c)?'Todavía no agregaste video, texto ni archivo de presentación. Hacelo en el aula → «Título y descripción del curso» → «Portada y presentación».':'Este curso todavía no tiene una presentación más detallada.','muted intro-empty'));
 if(fileUrl){
   const name=c.intro_file_name||'Presentación';
   const dl=el('a',null,'intro-file');dl.href=fileUrl;dl.target='_blank';dl.rel='noopener';
   dl.append(el('span','📎'),el('span',name),el('small','Abrir en otra pestaña ↗'));
   info.append(dl);
 }
 if(action){const cta=el('div',null,'intro-cta');cta.append(action);info.append(cta)}
 const body=el('div',null,'intro-grid'+(media.length?'':' no-media'));
 if(media.length){
   const stage=el('section',null,'intro-stage'),screen=el('div',null,'intro-screen');
   const show=k=>{screen.replaceChildren(media[k].make());tabs?.querySelectorAll('button').forEach((b,n)=>b.setAttribute('aria-selected',String(n===k)))};
   let tabs=null;
   if(media.length>1){
     tabs=el('div',null,'intro-tabs');tabs.setAttribute('role','tablist');
     media.forEach((m,n)=>{const b=el('button',m.label);b.type='button';b.setAttribute('role','tab');b.onclick=()=>show(n);tabs.append(b)});
     stage.append(tabs);
   }
   stage.append(screen);body.append(stage);show(0);
 }
 body.append(info);
 wrap.append(head,body);
 return wrap;
}
function showPresentation(c,action){
 const d=el('dialog',null,'intro-dialog');
 const close=el('button','✕','intro-close');close.type='button';close.setAttribute('aria-label','Cerrar');close.onclick=()=>d.close();
 d.append(close,presentation(c,action));
 d.addEventListener('close',()=>d.remove());
 d.addEventListener('click',e=>{if(e.target===d)d.close()});
 document.body.append(d);d.showModal();
}

function cover(c){
 if(c.cover_path){const art=el('div',null,'course-cover photo');const img=el('img');img.src=showcase(c.cover_path);img.alt='';img.loading='lazy';art.append(img);return art}
 const art=el('div',null,'course-cover');
 const known={'Primeros pasos en el campus':'portal','Planificación de un proyecto':'tiles','Introducción al análisis de datos':'bars'};
 art.dataset.pattern=known[c.title]||['portal','tiles','bars'][c.id.charCodeAt(0)%3];
 art.setAttribute('aria-hidden','true');
 for(let i=0;i<4;i++)art.append(el('i'));
 return art;
}
document.querySelector('#brand').onclick=e=>{e.preventDefault();changeCourse(null)};
logout.onclick=()=>action(async()=>{leaveTest();await read(mainDb.auth.signOut());courseId=null},logout);

function login(register=false,email=''){
 const heading=register?'Creá tu cuenta':'Ingresá al campus';
 const password=field('password',register?'Elegí una contraseña':'Contraseña','password','',{autocomplete:register?'new-password':'current-password'});
 const feedback=el('p');feedback.setAttribute('role','status');
 const emailInput=field('email','Correo electrónico','email',email,{autocomplete:'email'});
 const f=form('',[emailInput,password],register?'Registrarme':'Ingresar',async values=>{
   feedback.textContent='';
   if(!register){await read(db.auth.signInWithPassword(values));return}
   const data=await read(db.auth.signUp(values));
   if(!data.session){password.querySelector('input').value='';feedback.textContent='Revisá tu correo para confirmar el registro. Si ya tenés una cuenta, podés iniciar sesión.'}
 });
 const switchMode=btn(register?'Volver al ingreso':'Crear cuenta',()=>{const next=login(!register,emailInput.querySelector('input').value);app.replaceChildren(next);next.querySelector('input').focus()});
 f.append(' ',switchMode,feedback);
 const s=box(el('h1',heading),f);s.className='login';return s;
}

function courseForm(course){
 const imageTypes='image/png,image/jpeg,image/webp,image/gif';
 const fields=[field('title','Nombre del curso','text',course?.title,{maxLength:160}),field('summary','Descripción breve (se ve en el catálogo)','textarea',course?.summary,{required:false})];
 const withList=(f,id,opts)=>{const i=f.querySelector('input'),dl=el('datalist');dl.id=id;for(const o of opts){const x=el('option');x.value=o;dl.append(x)}i.setAttribute('list',id);f.append(dl);return f};
 const catalog=card(el('h4','Catálogo'),el('p','Ayudan a las empresas a encontrar el curso y a armar sus planes de capacitación.','muted'));
 const row=el('div',null,'course-meta-row');
 row.append(withList(field('category','Categoría','text',course?.category||'',{required:false,maxLength:60,placeholder:'Por ejemplo: Idiomas'}),'dl-category',['Idiomas','Habilidades blandas','Seguridad e higiene','Tecnología','Gestión','Atención al cliente']),
   withList(field('level','Nivel','text',course?.level||'',{required:false,maxLength:40,placeholder:'Inicial, Intermedio…'}),'dl-level',['Inicial','Intermedio','Avanzado','Todos los niveles']),
   field('hours','Duración estimada (horas)','number',course?.hours??'',{required:false,min:0.5,max:999,step:0.5}));
 catalog.append(row);fields.push(catalog);
 const intro=card(el('h4','Portada y presentación'),el('p','Se ven en el catálogo antes de inscribirse: contá de qué se trata el curso.','muted'));intro.classList.add('intro-editor');
 if(course?.cover_path){const t=el('img',null,'thumb');t.src=showcase(course.cover_path);t.alt='';intro.append(t,field('drop_cover','Quitar la portada','checkbox',false))}
 intro.append(field('cover','Imagen de portada (hasta 5 MB)','file','',{accept:imageTypes,required:false}),
   field('intro_video','Video de presentación (enlace de YouTube, opcional)','url',course?.intro_video?'https://youtu.be/'+course.intro_video:'',{required:false,placeholder:'https://www.youtube.com/watch?v=…'}),
   field('intro_body','Texto de presentación: objetivos, a quién está dirigido, duración…','textarea',course?.intro_body||'',{required:false,maxLength:8000}));
 if(course?.intro_file)intro.append(field('drop_file','Quitar «'+(course.intro_file_name||'presentación')+'»','checkbox',false));
 intro.append(field('intro_file',course?.intro_file?'Reemplazar presentación (PDF o PowerPoint, hasta 30 MB)':'Presentación en PDF o PowerPoint (opcional, hasta 30 MB)','file','',{accept:'.pdf,.ppt,.pptx',required:false}));
 if(course)intro.append(btn('👁 Ver cómo queda la presentación',()=>showPresentation(course),'link-button'));
 return form('',[...fields,intro],course?'Guardar cambios':'Crear curso',async v=>{
   let video=null;
   if(v.intro_video?.trim()){const ref=parseResource(v.intro_video.trim());if(ref.resource_provider!=='youtube')throw Error('El video de presentación tiene que ser un enlace de YouTube.');video=ref.resource_id}
   const base={title:v.title,summary:v.summary};
   const id=course?course.id:(await read(db.from('courses').insert(base).select('id').single())).id;
   const row={...(course?base:{}),intro_video:video,intro_body:v.intro_body?.trim()||null};
   const cover=await upload(db,'course-showcase',id,v.cover,5);
   if(cover)row.cover_path=cover;else if(v.drop_cover)row.cover_path=null;
   const file=await upload(db,'course-showcase',id,v.intro_file,30);
   if(file){row.intro_file=file;row.intro_file_name=v.intro_file.name}else if(v.drop_file){row.intro_file=null;row.intro_file_name=null}
   const meta={category:v.category?.trim()||'',level:v.level?.trim()||'',hours:v.hours?Number(v.hours):null};
   try{await read(db.from('courses').update({...row,...meta}).eq('id',id))}
   catch(e){if(!/category|level|hours|schema cache/i.test(e.message))throw e;await read(db.from('courses').update(row).eq('id',id));message('Curso guardado. Para guardar la categoría, el nivel y la duración hay que correr la migración 023 en Supabase.');await render();return}
   message(course?'Curso actualizado.':'Curso creado.');await render();
 });
}
/** Configuración docente: datos, reglas de aprobación y orden de unidades. */
function courseSettings(course,items){
 const rules=form('Reglas de avance',[
   field('sequential','Desbloquear las unidades a medida que se aprueban','checkbox',course.sequential),
   field('step_lock','Exigir completar cada actividad (entregas, ejercicios, lecciones) para pasar a la siguiente','checkbox',course.step_lock!==false),
   field('passing_score','Nota mínima para aprobar una unidad (promedio de ejercicios, evaluaciones y tareas)','number',course.passing_score??60,{min:0,max:100}),
   el('small','Para aprobar una unidad hay que completar todas sus actividades y alcanzar el promedio. Las tareas cuentan cuando están corregidas.','hint')
 ],'Guardar reglas',async v=>{
   const rules={sequential:!!v.sequential,passing_score:Number(v.passing_score)};if('step_lock' in course)rules.step_lock=!!v.step_lock;
   else if(!v.step_lock)throw Error('Para desactivar el avance paso a paso, primero corré la migración 010_step_lock.sql en Supabase.');
   await read(db.from('courses').update(rules).eq('id',course.id));await render();
 });
 // El orden y los nombres de las unidades se editan desde el recorrido del curso.
 const danger=card(el('h3','Eliminar curso'),el('p','Borra el curso con todas sus actividades, inscripciones, entregas, notas, foro y mensajes. No se puede deshacer.','muted'),
   btn('Eliminar este curso',async()=>{
     if(prompt('Para confirmar, escribí el nombre exacto del curso:')!==course.title)return message('El nombre no coincide: no se eliminó nada.');
     await read(db.from('courses').delete().eq('id',course.id));await changeCourse(null);
   },'danger-button'));
 danger.classList.add('danger-zone');
 const section=(key,label,child)=>{const f=fold(label,child);const s=f.querySelector('summary');s.classList.add('fold-with-icon');const i=el('span',null,'fold-icon');i.append(icon(key,{size:20}));s.prepend(i);return f};
 return box(section('course','Título y descripción del curso',courseForm(course)),section('users','Participantes, inscripción y grupos',participantsPanel(db,course,render)),section('rules','Reglas de avance',box(rules,danger)));
}

/* ---------- Alumno de prueba ---------- */
let previousHome=null;
const testName='Alumno de prueba';
const testClient=()=>testDb||=createClient(CAMPUS_URL,CAMPUS_KEY,{auth:{storageKey:'chlms-alumno-prueba',persistSession:true,autoRefreshToken:true}});
async function startTestStudent(c){
 const t=testClient(),owner=user;
 let {data:{session}}=await t.auth.getSession();
 if(session){const {error}=await mainDb.rpc('claim_test_student',{cid:c.id,sid:session.user.id});if(error){await t.auth.signOut({scope:'local'});session=null}}
 if(!session){
   const {data,error}=await t.auth.signInAnonymously({options:{data:{name:testName}}});
   if(error){
     testError=/anonymous|disabled|not enabled/i.test(error.message)?'disabled':error.message;
     return changeCourse(c.id,true);
   }
   testError=null;
   session=data.session;
   await read(mainDb.rpc('claim_test_student',{cid:c.id,sid:session.user.id}));
 }
 const sid=session.user.id;
 const mine=await read(t.from('enrolments').select('course_id').eq('course_id',c.id).eq('student_id',sid));
 if(!mine.length)await read(t.from('enrolments').insert({course_id:c.id}));
 previousHome={showStudentHome,studentTab,courseId};
 studentTab='Mis cursos';showStudentHome=true;skipLocks=false;
 document.querySelector('#bell').hidden=true;
 teacherUser=owner;db=t;user={...session.user,email:testName};testCourse=c.id;
 teacherName=localStorage.getItem('campus-name');localStorage.setItem('campus-name',testName);
 return changeCourse(null);
}
function leaveTest(){
 if(!testCourse)return null;
 const id=testCourse;
 db=mainDb;user=teacherUser;teacherUser=null;testCourse=null;skipLocks=false;
 document.querySelector('#bell').hidden=false;
 showStudentHome=previousHome.showStudentHome;studentTab=previousHome.studentTab;
 previousHome=null;
 if(teacherName==null)localStorage.removeItem('campus-name');else localStorage.setItem('campus-name',teacherName);
 return id;
}
function exitTestStudent(){
 const destination=courseId===testCourse?courseId:previousHome.courseId;
 leaveTest();
 return changeCourse(destination);
}
async function resetTestStudent(){
 if(!confirm('Se borra el alumno de prueba con todas sus entregas, notas, intentos de examen, mensajes y publicaciones del foro, en todos tus cursos. ¿Empezar de cero?'))return;
 const id=testCourse;
 await read(mainDb.rpc('reset_test_student',{cid:id}));
 leaveTest();
 await testClient().auth.signOut({scope:'local'}).catch(()=>{});
 message('Listo: el alumno de prueba empieza de cero.');
 return startTestStudent({id});
}
function modeRibbon(){
 const r=el('div',null,'mode-ribbon');r.setAttribute('role','status');
 const text=el('div',null,'mode-ribbon-text');
 text.append(el('strong',courseId?'🧪 Aula del alumno de prueba':'🧪 Panel del alumno de prueba'),el('span','Las inscripciones, entregas y exámenes se registran con tu alumno de prueba.'));
 const skip=btn(skipLocks?'🔓 Bloqueos desactivados':'🔒 Saltar bloqueos',()=>{skipLocks=!skipLocks;return render()},'ribbon-ghost');
 skip.setAttribute('aria-pressed',String(skipLocks));skip.title='Solo para probar: abre las unidades bloqueadas sin aprobar las anteriores (las fechas del servidor siguen valiendo).';
 r.append(text,btn('👩‍🏫 Volver a vista docente',exitTestStudent,'ribbon-main'));
 if(courseId===testCourse)r.append(skip,btn('↺ Empezar de cero',resetTestStudent,'ribbon-ghost'));
 return r;
}
function viewSwitch(id,current){
 const s=el('div',null,'view-switch');s.setAttribute('role','group');s.setAttribute('aria-label','Ver el curso como');
 s.append(el('span','Ver como:','view-switch-label'));
 const opts=[['teacher','👩‍🏫 Docente',()=>testCourse?exitTestStudent():changeCourse(id)],['test','🧪 Alumno de prueba',()=>startTestStudent({id})],['preview','👁 Vista rápida',()=>changeCourse(leaveTest()??id,true)]];
 for(const [k,label,go] of opts){const b=btn(label,current===k?()=>{}:go,'view-option '+k);b.setAttribute('aria-pressed',String(current===k));s.append(b)}
 return s;
}
function setMode(mode){
 document.body.dataset.mode=mode||'';
 const pill=document.querySelector('#mode-pill');
 if(pill){pill.hidden=!mode||mode==='student';setLabel(pill,mode==='teacher'?'👩‍🏫 Modo docente':mode==='test'?'🧪 Alumno de prueba':mode==='preview'?'👁 Vista rápida de alumno':'');pill.className='mode-pill '+(mode||'')}
}

async function catalog(){
 const [courses,enrolled,teachers]=await Promise.all([read(db.from('courses').select('*').order('created_at',{ascending:false})),read(db.from('enrolments').select('course_id').eq('student_id',user.id)),read(db.from('teachers').select('user_id'))]);
 const mine=new Set(enrolled.map(e=>e.course_id)),s=box(el('h1',testCourse?'Catálogo del campus':'Mis cursos'));
 const registered=courses.filter(c=>mine.has(c.id)&&c.owner_id!==user.id);
 if(showStudentHome ?? (registered.length>0 || !teachers.length)){
   if(!testCourse)setMode('student');
   const panel=await studentPanel({db,user,enrolled:registered,studentRecord,cover,
     initial:studentTab,onTab:name=>{studentTab=name},
     open:(id,activity)=>changeCourse(id,false,activity),
     showCatalog:()=>{showStudentHome=false;return changeCourse(null)}});
   const toCompany=companyButton();if(toCompany)panel.prepend(toCompany);
   return testCourse?box(modeRibbon(),panel):panel;
 }
 const toCompany=companyButton();if(toCompany)s.prepend(toCompany);
 s.prepend(btn('← Mi aprendizaje',()=>{showStudentHome=true;studentTab='Mis cursos';return changeCourse(null)}));
 if(!testCourse&&!teachers.length)setMode('student');
 if(!testCourse&&teachers.length){
   const create=fold('Crear un curso',courseForm());create.classList.add('create-course');
   s.append(btn('🧭 Cómo se crea un curso',()=>startTour(homeTour()),'tour-button'),create);
   if(!courses.some(c=>c.owner_id===user.id)&&!localStorage.getItem('chlms-tour-seen')){localStorage.setItem('chlms-tour-seen','1');pendingTour=homeTour}
 }
 for(const own of (testCourse?[false]:[true,false])){
   const items=courses.filter(c=>(c.owner_id===user.id||mine.has(c.id))===own);
   if(!own&&!testCourse)s.append(el('h2','Catálogo del campus'));
   if(!items.length){s.append(el('p',own?'Todavía no tenés cursos en tu aula.':'No hay cursos disponibles para inscribirse.','muted'));continue}
   const grid=el('div',null,'grid');
   for(const c of items){
     const tile=card();tile.classList.add('course-tile');grid.append(tile);
     const gate=own||c.id===testCourse?'open':c.enrol_mode||'open';
     const info=box(el('small',c.owner_id===user.id?'Docente':mine.has(c.id)?'Estudiante':gate==='key'?'Inscripción con clave':gate==='closed'?'Inscripción cerrada':'Inscripción abierta'),el('h3',c.title),el('p',c.summary));
     const links=el('div',null,'course-actions');
     const label=own?'Abrir aula':gate==='key'?'🔒 Inscribirme con clave':gate==='closed'?'🔒 Inscripción cerrada':'Inscribirme';
     const client=db;
     // Curso con clave: se pide en la misma tarjeta y la valida el servidor.
     function askKey(){
       if(tile.querySelector('.key-form'))return tile.querySelector('.key-form input').focus();
       const f=el('form',null,'key-form'),k=el('input'),go=el('button','Inscribirme');
       k.type='password';k.autocomplete='off';k.maxLength=64;k.required=true;k.placeholder='Clave de inscripción';k.setAttribute('aria-label','Clave de inscripción de '+c.title);go.type='submit';
       f.append(k,go);
       f.onsubmit=e=>{e.preventDefault();action(async()=>{
         const okKey=await read(client.rpc('enrol_with_key',{cid:c.id,k:k.value}));
         if(!okKey){k.select();throw Error('La clave no es correcta. Pedísela a tu docente.')}
         if(client!==db)return;
         showStudentHome=true;studentTab='Mis cursos';message('Te inscribiste en «'+c.title+'».');await changeCourse(c.id);
       },go)};
       links.after(f);k.focus();
     }
     async function enterCourse(){
       document.querySelector('.intro-dialog')?.close();
       if(gate==='closed')throw Error('La inscripción a «'+c.title+'» está cerrada: pedile a tu docente que te inscriba con tu correo.');
       if(gate==='key')return askKey();
       if(!own){
         const {error}=await client.from('enrolments').insert({course_id:c.id});
         if(error && error.code!=='23505')throw error;
         if(client!==db)return;
         showStudentHome=true;
         studentTab='Mis cursos';
       }
       await changeCourse(c.id);
     }
     links.append(btn(label,enterCourse));
     links.append(btn('▶ Ver presentación',()=>showPresentation(c,btn(label,enterCourse,'primary'))));
     if(c.owner_id===user.id)links.append(btn('🧪 Probar como alumno',()=>startTestStudent(c),'test-button'));
     tile.dataset.course=c.id;tile.append(cover(c),info,links);
   }
   s.append(grid);
 }
 return testCourse?box(modeRibbon(),s):s;
}

/** Avance del estudiante: actividades hechas, notas y entregas. */
async function studentRecord(c,teacher,preview){
 if(preview)return {record:{done:new Set([...preview.completed,...preview.answers.keys()]),scores:new Map([...preview.scores,...[...preview.answers.values()].map(s=>[s.activity_id,s.grade])])},answers:[...preview.answers.values()]};
 if(teacher)return {record:{done:new Set(),scores:new Map()},answers:[]};
 const [answers,records]=await Promise.all([
   read(db.from('submissions').select('*,activities!inner(course_id)').eq('student_id',user.id).eq('activities.course_id',c.id)),
   read(db.from('completions').select('activity_id,score,activities!inner(course_id)').eq('student_id',user.id).eq('activities.course_id',c.id))
 ]);
 const done=new Set([...answers,...records].map(x=>x.activity_id)),scores=new Map();
 for(const r of records)if(r.score!=null)scores.set(r.activity_id,r.score);
 for(const s of answers)scores.set(s.activity_id,s.grade);
 return {record:{done,scores},answers};
}

// ---------- Actividades ----------
function submission(ctx,a,existing,files){
 const {course,preview}=ctx;
 if(existing){
   const c=card(el('small','Entrega registrada · '+dateTime(existing.submitted_at)),el('p',existing.answer));c.classList.add('submitted');
   if(existing.file_path){const link=el('a','📎 '+fileName(existing.file_path),'file-link');link.href=files.get(existing.file_path)||'#';link.target='_blank';link.rel='noopener';c.append(link)}
   const pass=course.passing_score??60;
   c.append(el('strong',existing.grade==null?'⏳ Pendiente de corrección':existing.grade+' / 100',existing.grade==null?'grade-badge pending':existing.grade>=pass?'grade-badge pass':'grade-badge fail'));
   if(existing.feedback)c.append(el('h4','Devolución del docente'),el('blockquote',existing.feedback,'feedback'));
   if(a.rubric?.length&&existing.grade!=null&&Array.isArray(existing.rubric_scores))c.append(el('h4','Corrección con rúbrica'),rubricTable(a.rubric,existing.rubric_scores));
   return c;
 }
 if(a.due_at&&Date.parse(a.due_at)<Date.now())return card(el('strong','Entrega cerrada'),el('p','La fecha límite fue el '+dateTime(a.due_at)+'. Escribile a tu docente si necesitás una prórroga.','muted'));
 const fields=[field('student_name','Tu nombre','text',localStorage.getItem('campus-name')||'',{maxLength:100}),
   field('file','Archivo (PDF o Word · también Excel, PowerPoint, imagen o ZIP · hasta 20 MB)','file','',{accept:'.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.zip,.txt'}),
   field('answer','Comentario o respuesta (opcional si adjuntás un archivo)','textarea','',{maxLength:20000,required:false})];
 const picked=el('p',null,'file-picked');
 fields[1].querySelector('input').onchange=e=>{const file=e.target.files[0];setLabel(picked,file?'📎 '+file.name+' · '+(file.size/1048576).toFixed(1)+' MB':'')};
 fields[1].append(picked);
 const f=form('Entregar tarea',fields,'Enviar entrega',async v=>{
   localStorage.setItem('campus-name',v.student_name);
   const hasFile=v.file?.size>0;
   if(!hasFile&&!v.answer.trim())throw Error('Adjuntá un archivo o escribí tu respuesta.');
   if(!v.answer.trim())v.answer='Entrega con archivo adjunto: '+v.file.name;
   if(preview){preview.answers.set(a.id,{activity_id:a.id,title:a.title,student_name:v.student_name,answer:v.answer,grade:null,submitted_at:new Date().toISOString(),file_path:hasFile?'vista/'+v.file.name:null});return render()}
   const file_path=hasFile?await upload(db,'submissions',course.id+'/'+a.id+'/'+user.id,v.file,20):null;
   await read(db.from('submissions').insert({activity_id:a.id,student_name:v.student_name,answer:v.answer,file_path}));
   await render();
 });
 const due=a.due_at?el('p','Fecha de entrega: '+dateTime(a.due_at)+' ('+relative(a.due_at)+')','due-note'):null;
 const rubric=a.rubric?.length?fold('Cómo se va a evaluar (rúbrica)',rubricTable(a.rubric)):null;
 return box(...(due?[due]:[]),...(rubric?[rubric]:[]),f);
}

function attempt(ctx,a,saved,images,review){
 const {teacher,preview,course}=ctx,exam=a.kind==='exam';
 if(exam&&saved&&!teacher){
   const c=card(el('h3','Examen entregado'),el('strong',saved.grade+' / 100'),el('p',saved.feedback));
   if(saved.grade<(course.passing_score??60)&&review){const r=reviewLink(review);r.hidden=false;c.append(r)}
   return c;
 }
 const questions=a.questions||[];
 const fields=exam&&!teacher?[field('student_name','Tu nombre','text',localStorage.getItem('campus-name')||'',{maxLength:100})]:[];
 const answerers=questions.map((q,i)=>answerField(q,{images,legend:(i+1)+'. '+q.prompt}));
 fields.push(...answerers.map(x=>x.node));
 const result=box();result.setAttribute('aria-live','polite');
 const show=r=>{
   const pass=course.passing_score??60;
   result.replaceChildren(el('h3',r.score+' / 100',r.score>=pass?'result-score pass':'result-score fail'));
   const list=el('ol',null,'feedback-list');
   r.feedback.forEach((item,i)=>{const li=el('li',null,item.ok?'ok':'review');li.style.setProperty('--i',i);li.append(el('span',item.ok?'✓':'✗','mark'),box(el('strong',questions[i].prompt),el('p',(item.ok?'Correcta. ':'Para revisar. ')+(item.text||''))));list.append(li)});
   result.append(list);
   if(r.feedback.some(x=>!x.ok)&&review){
     result.append(el('p',r.score<pass?'Necesitás '+pass+' para aprobar. Repasá la lección y volvé a intentarlo.':'Repasá los puntos marcados.','review-hint'));
     const link=reviewLink(review);link.hidden=false;result.append(link);
   }
 };
 if(lastResult?.id===a.id)show(lastResult.result);
 const f=form('',fields,exam?'Entregar examen':'Comprobar respuestas',async v=>{
   if(v.student_name)localStorage.setItem('campus-name',v.student_name);
   const responses=answerers.map(x=>x.get());
   const missing=responses.findIndex(x=>x==null);
   if(missing>=0){answerers[missing].node.scrollIntoView({block:'center',behavior:'smooth'});throw Error('Falta responder la pregunta '+(missing+1)+'.')}
   const r=await evaluate(db,a.id,responses,v.student_name||'Práctica');
   lastResult={id:a.id,result:r};
   if(preview){
     preview.completed.add(a.id);preview.scores.set(a.id,Math.max(r.score,preview.scores.get(a.id)??0));
     if(exam)preview.answers.set(a.id,{activity_id:a.id,title:a.title,grade:r.score,feedback:r.feedback.map(x=>x.text).join('\n'),submitted_at:new Date().toISOString(),answer:'Examen'});
   }
   if(teacher)show(r);else await render();
 });
 return box(el('small',teacher?'Vista docente · La práctica no registra una nota personal.':exam?'Un intento · Calificación automática':'Práctica repetible · Conservás tu mejor puntaje'),f,result);
}

function drillBoard(ctx,a,images,review){
 const {teacher,preview}=ctx,saved=lastResult?.id===a.id&&lastResult.stats?lastResult:null;
 return practiceBoard(a,{saved,images,review,
   check:(i,choice)=>read(db.rpc('check_drill',{aid:a.id,step_no:i,choice})),
   onReset:()=>{lastResult=null},
   complete:async(responses,stats)=>{
     const r=await read(db.rpc('evaluate_test',{aid:a.id,responses,display_name:'Práctica'}));
     if(preview){preview.completed.add(a.id);preview.scores.set(a.id,Math.max(r.score,preview.scores.get(a.id)??0))}
     lastResult={id:a.id,result:r,stats,celebrate:!teacher};
     if(!teacher)await render();
   }
 });
}
function quiz(ctx,a,images,review){
 const {teacher,preview,course}=ctx;
 return guidedQuiz(a,{images,review,pass:course.passing_score??60,
   saved:lastResult?.id===a.id?lastResult.result:null,
   onReset:()=>{lastResult=null},
   evaluate:async responses=>{
     const r=await evaluate(db,a.id,responses,'Práctica');
     lastResult={id:a.id,result:r};
     if(preview){preview.completed.add(a.id);preview.scores.set(a.id,Math.max(r.score,preview.scores.get(a.id)??0))}
     if(teacher)return r;
     await render();return null;
   }
 });
}
function externalMaterial(a){
 const {embed,open,label}=resourceLinks(a),section=box();
 if(embed){
   const frame=el('iframe');frame.title=a.title;frame.allowFullscreen=true;frame.referrerPolicy='strict-origin-when-cross-origin';
   frame.allow='encrypted-media; picture-in-picture; fullscreen';frame.className='material-preview';frame.src=embed;section.append(frame);
 }
 const link=el('a',label+' ↗','material-link');link.href=open;link.target='_blank';link.rel='noopener noreferrer';
 section.append(link);return section;
}
/** Fecha límite con cuenta regresiva que se actualiza sola. */
function countdown(due,label){
 const chip=el('span',null,'countdown');
 const tick=()=>{
   const left=Date.parse(due)-Date.now();
   if(left<=0){chip.textContent=label+' cerrada · '+dateTime(due);chip.className='countdown closed';return}
   const d=Math.floor(left/86400000),h=Math.floor(left%86400000/3600000),m=Math.floor(left%3600000/60000),sec=Math.floor(left%60000/1000);
   setLabel(chip,'⏳ '+label+' · '+dateTime(due)+' · quedan '+(d?d+' d '+h+' h':h?h+' h '+m+' min':m+' min '+sec+' s'));
   chip.className='countdown'+(left<86400000?' soon':'');
   if(chip.isConnected||!chip.dataset.started){chip.dataset.started='1';setTimeout(tick,left<3600000?1000:30000)}
 };
 tick();return chip;
}
async function examView(ctx,a,saved,review){
 const {teacher,preview,course}=ctx,pass=course.passing_score??60;
 const own=teacher||preview?[]:await read(db.from('exam_attempts').select('*').eq('activity_id',a.id).eq('student_id',user.id).order('attempt_no'));
 const last=own[own.length-1]||null,inProgress=last&&!last.submitted_at?last:null;
 const tries=preview?(preview.tries?.[a.id]||[]):own.filter(x=>x.submitted_at).map(x=>x.score);
 const allowed=1+(a.retakes||0),closed=a.due_at&&Date.parse(a.due_at)<=Date.now();
 const lastScore=tries.length?tries[tries.length-1]:saved?.grade;
 const failed=(lastScore??0)<pass;
 const canRetake=!teacher&&saved&&!inProgress&&tries.length<allowed&&!closed&&(a.retake_only_failed===false||failed);
 const holder=box();
 const runner=(attempt,attemptNo)=>examRunner(ctx,a,{attempt,attemptNo,finish:async r=>{
   lastResult={id:a.id,result:r};
   if(preview){
     preview.tries=preview.tries||{};const list=preview.tries[a.id]=[...(preview.tries[a.id]||[]),r.score];
     const best=Math.max(...list);
     preview.completed.add(a.id);preview.scores.set(a.id,best);
     preview.answers.set(a.id,{activity_id:a.id,title:a.title,grade:best,feedback:(list.length>1?'Recuperatorio '+(list.length-1)+': ':'')+r.feedback.filter(f=>f.ok).length+' de '+r.feedback.length+' correctas.',submitted_at:new Date().toISOString(),answer:'Examen'});
   }
   if(!teacher)return render();
   const res=card(el('h3','Resultado de prueba'+(attemptNo>1?' · recuperatorio '+(attemptNo-1):'')+' · '+r.score+' / 100'),el('p','⚠ Esto fue una prueba: no se envió al docente ni quedó registrado.','muted'));
   const list=el('ol',null,'feedback-list');
   r.feedback.forEach((f,i)=>{const li=el('li',null,f.ok?'ok':'review');li.style.setProperty('--i',i);li.append(el('span',f.ok?'✓':'✗','mark'),el('p',f.text||''));list.append(li)});
   res.append(list,btn('Probar de nuevo',()=>render()));holder.replaceChildren(res);
 }});
 if(saved&&!teacher&&!inProgress){
   const c=card(el('h3',preview?'Examen de prueba (no enviado)':'Examen entregado'),el('strong',saved.grade+' / 100',saved.grade>=pass?'grade-badge pass':'grade-badge fail'),el('p',saved.feedback));
   if(tries.length>1||a.retakes){
     const hist=el('ul',null,'attempt-history');
     tries.forEach((t,i)=>hist.append(el('li',(i?'Recuperatorio '+i:'Examen')+': '+(t??'—')+' / 100',t!=null&&t>=pass?'pass':'fail')));
     if(tries.length)c.append(el('h4','Intentos'),hist);
     if(tries.length>1)c.append(el('small','Se conserva la mejor nota.','muted'));
   }
   if(preview)c.append(el('p','⚠ Vista rápida: este resultado no se guardó ni le llegó al docente.','muted'));
   if(canRetake){
     const left=allowed-tries.length;
     const go=btn('↻ Rendir recuperatorio '+tries.length+' de '+(allowed-1),()=>{holder.replaceChildren(runner(null,tries.length+1))},'primary');
     c.append(el('p','Podés rendir un recuperatorio: las preguntas y las respuestas aparecen en otro orden.'+(left>1?' Te quedan '+left+' intentos.':' Es tu último intento.'),'retake-note'),go);
   }else if(a.retakes&&tries.length<allowed&&!failed&&a.retake_only_failed!==false)c.append(el('small','Aprobaste: el recuperatorio es solo para quien no aprobó.','muted'));
   else if(a.retakes&&tries.length>=allowed)c.append(el('small','Usaste todos los intentos.','muted'));
   if(failed&&review){const r=reviewLink(review);r.hidden=false;c.append(r)}
   holder.append(c);return holder;
 }
 if(!teacher&&!inProgress&&closed)return card(el('h3','Examen cerrado'),el('p','Cerró el '+dateTime(a.due_at)+'. Si no llegaste a rendirlo, escribile a tu docente.','muted'));
 holder.append(runner(inProgress,inProgress?.attempt_no||1));
 if(teacher&&a.retakes){
   const alt=btn('Probar como recuperatorio (otro orden)',()=>holder.replaceChildren(runner(null,2)),'link-button');
   holder.append(alt);
 }
 return holder;
}
async function markDone(ctx,a){
 if(ctx.preview)ctx.preview.completed.add(a.id);else await read(db.from('completions').insert({activity_id:a.id}));
}

// ---------- Aula ----------
/** Tablero con el estado de cada unidad: avance propio (alumno) o de la clase (docente). */
async function unitOverview(ctx,st,open,units,editButton){
 const {course:c,teacher,items}=ctx;
 if(!units.length)return null;
 const wrap=el('section',null,'unit-overview');wrap.setAttribute('aria-label','Estado de las unidades');
 const grid=el('div',null,'unit-cards');
 const bar=(pct,cls='')=>{const m=el('div',null,'unit-bar '+cls);const f=el('span');f.style.width=Math.max(0,Math.min(100,pct))+'%';m.append(f);return m};
 if(!teacher){
   wrap.append(el('h3','Estado de tus unidades'));
   for(const u of st.units){
     const pct=u.total?Math.round(100*u.done/u.total):0;
     const b=el('button',null,'unit-card '+u.status);b.type='button';
     b.append(el('span',u.name,'unit-card-name'),el('span',(u.locked?'🔒 ':u.status==='approved'?'✓ ':'')+statusText[u.status],'status-chip '+u.status),
       el('strong',pct+' %','unit-pct'),bar(pct,u.status),
       el('small',u.done+' de '+u.total+' actividades'+(u.average!=null?' · promedio '+u.average:'')));
     if(u.locked&&u.opensAt&&u.waiting)b.append(el('small','📅 Abre el '+new Date(u.opensAt).toLocaleDateString('es-AR',{day:'numeric',month:'short'}),'unit-date'));
     const first=u.items[0];b.disabled=!first;b.onclick=()=>first&&open(first.id);
     grid.append(b);
   }
   wrap.append(grid);return wrap;
 }
 // Docente: avance de toda la clase en cada unidad.
 const [roster,completions,submissions]=await Promise.all([
   read(db.rpc('course_roster',{cid:c.id})),
   read(db.from('completions').select('activity_id,student_id,score,activities!inner(course_id)').eq('activities.course_id',c.id)),
   read(db.from('submissions').select('activity_id,student_id,grade,activities!inner(course_id)').eq('activities.course_id',c.id))
 ]);
 const recs=new Map(roster.map(r=>[r.student_id,{done:new Set(),scores:new Map()}]));
 for(const x of completions){const r=recs.get(x.student_id);if(!r)continue;r.done.add(x.activity_id);if(x.score!=null)r.scores.set(x.activity_id,x.score)}
 for(const x of submissions){const r=recs.get(x.student_id);if(!r)continue;r.done.add(x.activity_id);r.scores.set(x.activity_id,x.grade)}
 const per=[...recs.values()].map(r=>standing(c,items,r,{}));
 const n=per.length;
 wrap.append(el('h3','Estado de las unidades'),el('small',n?'Avance promedio de '+n+(n===1?' estudiante':' estudiantes')+'.':'Todavía no hay estudiantes inscriptos.','muted'));
 units.forEach(u=>{
   const mine=per.map(p=>p.units.find(x=>x.name===u.name)).filter(Boolean);
   const pct=mine.length?Math.round(mine.reduce((t,x)=>t+(x.total?x.done/x.total:0),0)/mine.length*100):0;
   const approved=mine.filter(x=>x.status==='approved').length;
   const ids=new Set(u.items.map(x=>x.id));
   const pending=submissions.filter(x=>ids.has(x.activity_id)&&x.grade==null).length;
   const avg=mine.map(x=>x.average).filter(x=>x!=null);
   const b=el('button',null,'unit-card teacher');b.type='button';
   b.append(el('span',u.name,'unit-card-name'),el('strong',pct+' %','unit-pct'),bar(pct),
     el('small','Completado promedio · '+u.total+' actividades'),
     el('small','✓ '+approved+' de '+n+' aprobaron'+(avg.length?' · promedio '+Math.round(avg.reduce((a,b)=>a+b,0)/avg.length):'')));
   if(pending)b.append(el('small','✎ '+pending+(pending===1?' entrega por corregir':' entregas por corregir'),'unit-pending'));
   if(u.opensAt&&u.opensAt>Date.now())b.append(el('small','📅 Abre el '+new Date(u.opensAt).toLocaleDateString('es-AR',{day:'numeric',month:'short'}),'unit-date'));
   const first=u.items[0];b.disabled=!first;b.onclick=()=>first&&open(first.id);
   const tile=box(b,editButton(u));tile.className='unit-management';grid.append(tile);
 });
 wrap.append(grid);return wrap;
}

async function content(ctx){
 const {course:c,teacher,preview,items,record,answers}=ctx;
 const st=standing(c,items,record,{pendingPasses:!!preview});
 const ordered=st.units.flatMap(u=>u.items);
 const isLocked=id=>!teacher&&!(testCourse&&skipLocks)&&st.locked.has(id);
 // Explica por qué está bloqueada una actividad o unidad y cuándo/cómo se libera.
 const when=d=>dateTime(d).replace(/\.$/,'');
 const quote=list=>list.map(x=>'«'+x.title+'»').join(', ');
 const lockReasons=(u,row)=>{
   const out=[];
   const prev=row&&st.stepBlock.get(row.id);
   if(prev)out.push('☐ Primero completá «'+prev.title+'»'+(prev.kind==='assignment'?' (enviá la entrega)':prev.kind==='exam'?' (rendí el examen)':['exercise','practice','cards'].includes(prev.kind)?' (terminá el ejercicio)':' (marcala como completada)')+'.');
   if(row?.available_at&&Date.parse(row.available_at)>Date.now())out.push('📅 Se desbloquea el '+when(row.available_at)+'.');
   if(u?.waiting)out.push('📅 La unidad se desbloquea el '+when(u.opensAt)+'.');
   const b=u?.blockedBy;
   if(b){
     const extra=out.length?'Además, ':'';
     if(b.state==='grading'){
       const pending=b.items.filter(x=>gradable(x.kind)&&record.done.has(x.id)&&record.scores.get(x.id)==null);
       out.push('✎ '+extra+(extra?'d':'D')+'epende de la corrección del docente: '+quote(pending)+' ('+b.name+'). Se desbloquea cuando esté corregida y el promedio llegue a '+st.pass+'.');
     }else if(b.state==='failed'){
       const low=b.items.filter(x=>gradable(x.kind)&&(record.scores.get(x.id)??100)<st.pass);
       out.push('▦ '+extra+(extra?'n':'N')+'ecesitás un promedio de '+st.pass+' en '+b.name+' (tenés '+b.average+').'+(low.length?' Mejorá: '+quote(low)+'.':''));
     }else{
       const missing=b.items.filter(x=>!record.done.has(x.id)&&!(x.available_at&&Date.parse(x.available_at)>Date.now()));
       const evals=missing.filter(x=>gradable(x.kind));
       out.push('☐ '+extra+(extra?'t':'T')+'e falta completar '+missing.length+(missing.length===1?' actividad':' actividades')+' de '+b.name+(evals.length?(evals.length===1?', incluida la evaluación ':', incluidas las evaluaciones ')+quote(evals)+' (aprobá con '+st.pass+' o más)':'')+'.');
     }
   }
   return out;
 };
 const wrap=box();
 const builderCtx={db,course:c,items,unit:'Unidad 1',done:(id,edit=false)=>open(id,edit)};
 if(teacher)wrap.append(courseSettings(c,items));
 const a=ordered.find(r=>r.id===activeActivity)||ordered.find(r=>!record.done.has(r.id)&&!isLocked(r.id))||ordered[0];
 if(!a&&!teacher){wrap.append(card(el('h3','Esta aula todavía no tiene actividades.'),el('p','Tu docente todavía no publicó contenido.','muted')));return wrap}
 activeActivity=a?.id??null;
 if(a)builderCtx.unit=a.module;
 const pos=ordered.indexOf(a);
 async function open(id,edit=false){activeActivity=id;editing=edit?'edit':null;lastResult=null;examScreen=null;await render();document.querySelector('.reader h2')?.focus()}
 const focus=!!a&&examScreen===a.id&&a.kind==='exam'&&!isLocked(a.id);ctx.focus=focus;

 // Índice
 const index=el('aside',null,'outline');index.id='course-outline';
 const outlineHead=el('div',null,'outline-head');
 const collapse=el('button','«','outline-toggle');collapse.type='button';collapse.title='Contraer el recorrido para tener más espacio';
 collapse.setAttribute('aria-label','Contraer el recorrido del curso');collapse.setAttribute('aria-expanded','true');
 outlineHead.append(el('h3','Recorrido del curso'),collapse);index.append(outlineHead);
 const unitList=teacher?teacherUnits(c,items,st):st.units;
 const teacherOrder=unitList.map(u=>u.name);
 const selected=unitList.find(u=>u.name===editing?.manage);
 const showEditor=async state=>{
   editing=state;await render();document.querySelector('.reader h2')?.focus();
 };
 function editButton(u){
   const b=btn('✎ Editar unidad',()=>showEditor({manage:u.name}),'unit-manage');
   b.setAttribute('aria-label','Editar unidad '+u.name);
   return b;
 }
 if(!teacher){
   const visible=ordered.length,done=ordered.filter(x=>record.done.has(x.id)).length,pct=visible?Math.round(100*done/visible):0;
   const meter=el('div',null,'drill-meter');const fill=el('span');fill.style.width=pct+'%';meter.append(fill);
   index.append(el('strong',pct+' % completado'),meter,el('small',done+' de '+visible+' actividades'+(st.overall!=null?' · Promedio '+st.overall:'')));
  }else index.append(el('small',unitList.length+' unidades · '+items.length+' actividades · '+(c.sequential?'Desbloqueo secuencial':'Recorrido libre')));
 for(const u of unitList){
   const group=el('details',null,'unit '+(teacher?'':u.status));
   group.open=u.name===(editing?.unit??a?.module)||selected===u||!!u.empty;
   const sum=el('summary');sum.append(el('span',u.name,'unit-name'));
   if(teacher)sum.append(editButton(u));
   if(!teacher)sum.append(el('span',(u.locked?'🔒 ':u.status==='approved'?'✓ ':'')+statusText[u.status],'status-chip '+u.status));
   else if(u.opensAt)sum.append(el('span','🕒 '+dateTime(u.opensAt),'status-chip scheduled'));
   group.append(sum);
   if(!teacher&&u.locked)for(const r of lockReasons(u))group.append(el('small',r,'lock-note'));
   for(const row of u.items){
     const locked=isLocked(row.id),scheduled=row.available_at&&Date.parse(row.available_at)>Date.now();
     const b=btn('',()=>open(row.id));b.className='step';
     b.append(el('span',locked?'🔒':record.done.has(row.id)?'✓':symbols[row.kind],'step-icon'),el('span',row.title));
     if(teacher&&scheduled)b.append(el('span','🕒','step-flag'));
     if(!teacher&&scheduled)b.append(el('span','📅 '+new Date(row.available_at).toLocaleDateString('es-AR',{day:'numeric',month:'short'}),'step-flag date'));
     const score=record.scores.get(row.id);
     if(!teacher&&gradable(row.kind)&&record.done.has(row.id))b.append(el('span',score==null?'✎':String(score),'step-score '+(score==null?'pending':score>=st.pass?'pass':'fail')));
     b.disabled=locked;
     b.setAttribute('aria-label',row.title+(locked?', bloqueada':record.done.has(row.id)?', completada':''));
     if(!editing?.unit&&row.id===a.id)b.setAttribute('aria-current','step');
     if(!teacher){group.append(b);continue}
     const line=el('div',null,'step-row'),k=u.items.indexOf(row);
     const move=d=>{const m=el('button',d<0?'↑':'↓','step-move');m.type='button';m.setAttribute('aria-label',(d<0?'Subir ':'Bajar ')+row.title);
       m.onclick=()=>action(async()=>{
         const list=[...u.items];[list[k],list[k+d]]=[list[k+d],list[k]];
         await Promise.all(list.map((x,pos)=>(x.position??0)===pos?null:read(db.from('activities').update({position:pos}).eq('id',x.id))));
         await render();
       },m);return m};
     const pen=el('button','✎','step-move step-edit');pen.type='button';pen.title='Editar «'+row.title+'»';pen.setAttribute('aria-label','Editar '+row.title);pen.onclick=()=>open(row.id,true);
     line.append(b,pen);if(k>0)line.append(move(-1));if(k<u.items.length-1)line.append(move(1));
     group.append(line);
   }
   if(teacher){
     if(u.empty)group.append(el('small','Unidad vacía: agregale su primera actividad.','lock-note'));
     const add=btn('＋ Agregar actividad',()=>showEditor({unit:u.name}));add.className='step add-step';
     if(editing?.unit===u.name)add.setAttribute('aria-current','step');
     group.append(add);
   }
   index.append(group);
 }
 if(teacher)index.append(newUnit());

 function newUnit(){
   const wrapNew=el('div',null,'new-unit');
   const start=btn('＋ Nueva unidad',()=>{
     const f=el('form',null,'unit-edit');const input=el('input');input.maxLength=120;input.placeholder='Unidad '+(teacherOrder.length+1)+' · Nombre';input.setAttribute('aria-label','Nombre de la nueva unidad');
     const ok=el('button','✓ Crear','primary');ok.type='submit';const no=el('button','✕');no.type='button';no.setAttribute('aria-label','Cancelar');
     no.onclick=()=>{f.replaceWith(start);start.focus()};input.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();no.click()}};
     f.onsubmit=e=>{e.preventDefault();action(async()=>{
       const name=input.value.trim()||input.placeholder;
       if(teacherOrder.includes(name))throw Error('Ya existe una unidad con ese nombre.');
       await read(db.from('courses').update({module_order:[...teacherOrder,name]}).eq('id',c.id));
       editing={unit:name};message('Unidad creada. Agregale su primera actividad.');await render();
     },ok)};
     f.append(input,ok,no);start.replaceWith(f);input.focus();
   });
   start.className='step add-unit';wrapNew.append(start);return wrapNew;
 }

 // Lector
 const viewer=el('article',null,'reader');
 if(teacher&&selected){
   viewer.append(unitEditor(ctx,selected,teacherOrder,{
     add:()=>showEditor({unit:selected.name}),edit:id=>open(id,true),
     finish:async id=>{editing=null;if(id)activeActivity=id;await render()}
   }));
 }else if(teacher&&!a&&!editing?.unit){
   builderCtx.unit=teacherOrder[0]||'Unidad 1';
   viewer.append(el('h2','＋ Primera actividad'),creator(builderCtx,{open:true}));
 }else if(teacher&&editing==='edit'&&!examScreen){
   const top=el('div',null,'edit-top');top.append(el('small',a.module+'  /  '+labels[a.kind]+'  /  editando','eyebrow'),btn('👁 Ver cómo queda',()=>{editing=null;return render()}));
   const heading=el('h2','✎ '+a.title);heading.tabIndex=-1;
   viewer.append(top,heading,editor(builderCtx,a));
 }else if(teacher&&editing?.unit){
   builderCtx.unit=editing.unit;
   const top=el('div',null,'edit-top');top.append(el('small',editing.unit+'  /  nueva actividad','eyebrow'),btn('Cancelar',()=>{editing=null;return render()}));
   const heading=el('h2','＋ Nueva actividad en «'+editing.unit+'»');heading.tabIndex=-1;
   viewer.append(top,heading,creator(builderCtx,{open:true}));
 }else{
 const top=el('div',null,'edit-top');top.append(el('small',a.module+'  /  '+labels[a.kind],'eyebrow'));
 if(teacher&&!focus)top.append(btn('✎ Editar',()=>open(a.id,true),'primary'));
 viewer.append(top);
 const heading=el('h2',a.title);heading.tabIndex=-1;viewer.append(heading);
 if(isLocked(a.id)){
   const unit=st.units.find(u=>u.name===a?.module);
   const reasons=lockReasons(unit,a);
   const lock=card(el('span','🔒','lock-icon'),el('h3','Contenido bloqueado'));
   const ul=el('ul',null,'lock-reasons');for(const r of reasons)ul.append(el('li',r));
   lock.append(reasons.length?ul:el('p','Se desbloquea al aprobar la unidad anterior con '+st.pass+' puntos o más.'));
   lock.classList.add('lock-panel');
   const target=ordered.find(r=>!isLocked(r.id)&&!record.done.has(r.id));
   if(target)lock.append(btn('Ir a «'+target.title+'»',()=>open(target.id),'primary'));
   viewer.append(lock);
 }else{
   if(reviewing&&reviewing.lesson===a.id){
     const banner=el('div',null,'review-banner');
     banner.append(el('span','↺ Estás repasando para «'+reviewing.title+'».'),btn('Volver al ejercicio',()=>{const back=reviewing.from;reviewing=null;open(back)},'primary'));
     viewer.append(banner);
   }
   const lessonSlot=el('div');
   if(a.blocks?.length)viewer.append(lessonSlot);else if(a.body)viewer.append(el('p',a.body,'activity-body'));
   if(a.due_at&&a.kind!=='exam')viewer.append(countdown(a.due_at,a.kind==='assignment'?'Entrega':'Cierre'));
   if(teacher&&a.available_at)viewer.append(el('small','🕒 Se publica para el alumnado el '+dateTime(a.available_at),'due-chip'));
   const imagePaths=[...questionPaths(a.questions),...(a.cards||[]).map(x=>x.image)];
   const [images,files,material]=await Promise.all([signed(db,'course-images',imagePaths),signed(db,'submissions',answers.filter(s=>s.activity_id===a.id).map(s=>s.file_path)),
     signed(db,'course-files',[...(a.attachments||[]).filter(x=>x.type==='file').map(x=>x.path),...blockPaths(a.blocks).files])]);
   const blockImages=a.blocks?.length?await signed(db,'course-images',blockPaths(a.blocks).images):new Map();
   // Videos que hay que ver completos antes de marcar la actividad.
   const watchKey=v=>user.id+':'+a.id+':'+v;
   const gated=[];
   const gate={button:null,refresh(){if(!this.button)return;const left=gated.filter(k=>!watched(k)).length;this.button.disabled=left>0;this.button.title=left?'Mirá los videos completos para habilitarlo':'';gateNote.textContent=left?'Mirá '+(left===1?'el video completo':'los '+left+' videos completos')+' para poder marcarla como completada.':''}};
   const gateNote=el('p',null,'gate-note');
   const onWatched=()=>{gate.refresh();if(gated.length&&gated.every(watched))message('¡Video completo! Ya podés marcar la actividad como completada.')};
   const protect=!teacher&&a.video_gate!==false;
   const target=gradable(a.kind)?reviewFor(a,ordered):null;
   const review=target&&!isLocked(target.id)?{title:target.title,open:()=>{reviewing={lesson:target.id,from:a.id,title:a.title};open(target.id)}}:null;
   if(a.blocks?.length)lessonSlot.replaceWith(renderBlocks(a.blocks,{images:blockImages,files:material,video:id=>{const k=watchKey(id);if(protect)gated.push(k);return youtubePlayer(id,{key:k,title:a.title,locked:!teacher,onDone:onWatched})}}));
   if(a.resource_provider==='youtube'){
     const k=watchKey(a.resource_id);if(protect)gated.push(k);
     viewer.append(youtubePlayer(a.resource_id,{key:k,title:a.title,locked:!teacher,onDone:onWatched,start:a.resource_meta?.start,end:a.resource_meta?.end}));
   }else if(a.resource_provider==='drive')viewer.append(driveViewer({ref:a,title:''}));
   else if(a.resource_provider)viewer.append(externalMaterial(a));
   else if(a.kind==='video'&&a.video_path){
     const {signedUrl}=await read(db.storage.from('course-videos').createSignedUrl(a.video_path,14400));
     const k=watchKey(a.video_path);if(protect)gated.push(k);
     viewer.append(filePlayer(signedUrl,{key:k,title:a.title,locked:!teacher,onDone:onWatched}));
   }
   const att=a.attachments||[];
   for(const x of att.filter(x=>x.type==='youtube')){
     const k=watchKey(x.id);if(protect)gated.push(k);
     viewer.append(youtubePlayer(x.id,{key:k,title:a.title,locked:!teacher,onDone:onWatched}));
   }
   const docs=att.filter(x=>x.type==='file');
   if(docs.length){
     const list=el('ul',null,'attachments');
     for(const x of docs){
       const li=el('li'),link=el('a',null,'attachment');link.href=material.get(x.path)||'#';link.target='_blank';link.rel='noopener';
       const ext=(x.name.split('.').pop()||'').toLowerCase();
       link.append(el('span',ext==='pdf'?'📕':['doc','docx'].includes(ext)?'📘':['xls','xlsx','csv'].includes(ext)?'📗':['ppt','pptx'].includes(ext)?'📙':'📎','attachment-icon'),
         el('span',x.name,'attachment-name'),el('small',!x.size?'':x.size<1048576?Math.max(1,Math.round(x.size/1024))+' KB':(x.size/1048576).toFixed(1)+' MB'));
       readInline(link,x.name);li.append(link);list.append(li);
     }
     viewer.append(el('h4','Material para descargar'),list);
   }
   const saved=answers.find(x=>x.activity_id===a.id);
   if(a.kind==='cards')viewer.append(cardDeck(a,{images,done:record.done.has(a.id),complete:teacher?null:async()=>{await markDone(ctx,a);record.done.add(a.id);const id=a.id;setTimeout(()=>{if(activeActivity===id)render()},1400)}}));
   if(a.kind==='exercise')viewer.append(a.exercise_mode?drillBoard(ctx,a,images,review):quiz(ctx,a,images,review));
   if(a.kind==='practice')viewer.append(attempt(ctx,a,saved,images,review));
   if(a.kind==='exam'&&focus)viewer.append(await examView(ctx,a,saved,review));
   else if(a.kind==='exam'){
     // En el aula solo se muestra el acceso: el examen se rinde en su propia pantalla.
     const info=card(el('span','▦','exam-entry-icon'),el('h3',teacher?'El examen se abre en su propia pantalla':'Este examen se rinde en una pantalla aparte'));
     const facts=[];
     if(a.time_limit)facts.push('⏱ '+a.time_limit+' min');
     if(a.retakes)facts.push('↻ '+a.retakes+(a.retakes===1?' recuperatorio':' recuperatorios'));
     if(a.draw_count)facts.push('🎲 '+a.draw_count+' preguntas al azar');
     if(a.due_at)facts.push('Cierra el '+dateTime(a.due_at));
     info.append(el('p',facts.join(' · '),'muted'));
     if(saved?.grade!=null)info.append(el('p','Tu nota: '+saved.grade+' / 100',saved.grade>=(c.passing_score??60)?'exam-entry-grade pass':'exam-entry-grade'));
     info.append(btn(teacher?'Abrir examen (vista docente) →':saved?'Ver examen y resultados →':'Abrir examen →',()=>{examScreen=a.id;lastResult=null;window.scrollTo(0,0);return render()},'primary'));
     info.classList.add('exam-entry');viewer.append(info);
   }
   if(a.kind==='assignment'&&!teacher)viewer.append(submission(ctx,a,saved,files));
   if(a.kind==='assignment'&&teacher)viewer.append(el('p','El alumnado puede adjuntar un archivo (PDF, Word…) y escribir un comentario. Corregí desde Calificaciones.','muted'));
   if(!teacher&&['lesson','video','resource'].includes(a.kind)){
     if(record.done.has(a.id))viewer.append(el('strong','✓ Completada','done-chip'));
     else{
       const done=btn('Marcar como completada',async()=>{
         if(gated.some(k=>!watched(k)))throw Error('Primero mirá los videos completos.');
         await markDone(ctx,a);activeActivity=a.id;await render();
       },'primary');
       viewer.append(gateNote,done);gate.button=done;gate.refresh();
     }
   }
   if(teacher&&!focus)viewer.append(btn('✎ Editar esta actividad',()=>open(a.id,true),'edit-bottom'));
 }
 }
 if(focus){viewer.classList.add('exam-screen');return viewer}
 const nav=el('nav',null,'lesson-nav');nav.setAttribute('aria-label','Navegación de actividades');
 if(!selected&&pos>0)nav.append(btn('← Anterior',()=>open(ordered[pos-1].id)));
 if(!selected&&pos<ordered.length-1){
   const next=ordered[pos+1],locked=isLocked(next.id);
   const b=btn(locked?'🔒 Siguiente':'Siguiente →',()=>open(next.id));
   if(locked){b.disabled=true;b.title=st.stepBlock.has(next.id)?'Completá esta actividad para seguir':'Se desbloquea al aprobar la unidad o en la fecha programada'}
   if(locked&&st.stepBlock.get(next.id)?.id===a.id)nav.append(el('small','Completá esta actividad para pasar a la siguiente.','next-hint'));
   nav.append(b);
 }
 viewer.append(nav);
 if(window.matchMedia('(max-width:760px)').matches){
   const drawer=el('details',null,'mobile-outline'),summary=el('summary','Recorrido del curso · '+(pos+1)+' / '+ordered.length);
   drawer.open=teacher&&!a;drawer.append(summary,...Array.from(index.children).slice(1));index.replaceChildren(drawer);
 }
 const layout=el('div',null,'room');layout.append(index,viewer);
 // Un solo scroll: el recorrido acompaña la página solo si entra entero en la pantalla; si no, se desplaza con ella.
 fitOutline=()=>index.classList.toggle('tall',index.offsetHeight>innerHeight-28);
 new ResizeObserver(()=>fitOutline?.()).observe(index);
 if(!window.matchMedia('(max-width:760px)').matches){
   // Riel mínimo cuando el recorrido está contraído: dónde estoy, cómo sigo y los pasos de la unidad actual.
   const rail=el('nav',null,'outline-rail');rail.setAttribute('aria-label','Recorrido del curso (contraído)');
   const expand=el('button','»','outline-toggle');expand.type='button';expand.title='Mostrar el recorrido del curso';
   expand.setAttribute('aria-label','Mostrar el recorrido del curso');expand.setAttribute('aria-expanded','false');expand.setAttribute('aria-controls','course-outline');
   rail.append(expand,el('strong',(pos+1)+'/'+ordered.length,'rail-pos'));
   if(!teacher){const done=ordered.filter(x=>record.done.has(x.id)).length;const pct=ordered.length?Math.round(100*done/ordered.length):0;
     const m=el('div',null,'rail-meter');m.setAttribute('role','img');m.setAttribute('aria-label',pct+' % completado');const f=el('span');f.style.height=pct+'%';m.append(f);rail.append(m)}
   const unit=st.units.find(u=>u.name===a?.module);
   if(unit){
     rail.append(el('small','U'+((unit.name.match(/\d+/)||[st.units.indexOf(unit)+1])[0]),'rail-unit'));
     const steps=el('div',null,'rail-steps');
     for(const row of unit.items){
       const locked=isLocked(row.id),b=btn(locked?'🔒':record.done.has(row.id)?'✓':symbols[row.kind],()=>open(row.id));b.className='rail-step'+(record.done.has(row.id)?' done':'');
       b.title=row.title;b.setAttribute('aria-label',row.title+(locked?', bloqueada':record.done.has(row.id)?', completada':''));b.disabled=locked;
       if(!editing?.unit&&row.id===a.id)b.setAttribute('aria-current','step');
       steps.append(b);
     }
     rail.append(steps);
   }
   const jump=(d,txt,label)=>{const t=ordered[pos+d];const b=btn(txt,()=>open(t.id));b.className='rail-jump';b.title=label+': '+t.title;b.setAttribute('aria-label',label+': '+t.title);b.disabled=isLocked(t.id);return b};
   const moves=el('div',null,'rail-moves');
   if(pos>0)moves.append(jump(-1,'↑','Anterior'));
   if(pos<ordered.length-1)moves.append(jump(1,'↓','Siguiente'));
   rail.append(moves);
   index.append(rail);
   const setCollapsed=on=>{layout.classList.toggle('collapsed',on);localStorage.setItem('outline-collapsed',on?'1':'');index.setAttribute('aria-label',on?'Recorrido del curso (contraído)':'Recorrido del curso')};
   setCollapsed(localStorage.getItem('outline-collapsed')==='1');
   collapse.onclick=()=>{setCollapsed(true);expand.focus()};
   expand.onclick=()=>{setCollapsed(false);collapse.focus()};
 }else collapse.remove();
 // Certificado: cuando todas las unidades están aprobadas.
 if(!teacher&&st.units.length&&st.units.every(u=>u.status==='approved')){
   const cert=preview?null:await existingCertificate(db,c.id,user.id);
   if(cert){const got=card(el('span','🎓','cert-card-icon'),el('h3','Tu certificado'),el('p','Aprobaste «'+c.title+'» con '+cert.grade+' / 100. Código '+cert.code+'.'),btn('Ver y descargar certificado',()=>showCertificate(cert),'primary'));got.classList.add('cert-card');wrap.append(got)}
   else wrap.append(certificateCard(ctx,st,answers.find(x=>x.student_name)?.student_name||user.user_metadata?.full_name||''));
 }
 const overview=await unitOverview(ctx,st,id=>open(id),unitList,editButton).catch(()=>null);
 if(overview)wrap.append(overview);
 wrap.append(layout);return wrap;
}

async function classroom(id){
 const c=await read(db.from('courses').select('*').eq('id',id).single()),owner=c.owner_id===user.id,preview=owner?previewSession:null,teacher=owner&&!preview;
 const mode=testCourse?'test':teacher?'teacher':preview?'preview':'student';setMode(mode);
 const items=await read(db.from('activities').select('*').eq('course_id',c.id).order('position').order('created_at').order('id'));
 const {record,answers}=await studentRecord(c,teacher,preview);
 if(!teacher&&!preview)db.rpc('touch_course',{cid:c.id}).then(()=>{},()=>{});
 const ctx={db,user,course:c,teacher,preview,items,record,answers,
   open:async aid=>{tab='Contenido';activeActivity=aid;lastResult=null;examScreen=null;await render()},
   refresh:()=>render()};
 if(examScreen&&tab==='Contenido'){
   const panel=await content(ctx);
   if(ctx.focus){
     const s=box();if(testCourse)s.append(modeRibbon());
     const bar=el('nav',null,'exam-screen-bar');bar.setAttribute('aria-label','Examen');
     bar.append(btn('← Volver al curso',()=>{examScreen=null;window.scrollTo(0,0);return render()}),el('span',c.title,'exam-screen-course'));
     s.append(bar,panel);return s;
   }
   examScreen=null;
 }
 const eyebrow={teacher:'👩‍🏫 Aula docente · estás editando el curso',test:'🧪 Vista de alumno de prueba',preview:'👁 Vista rápida de alumno · no guarda',student:'Mi aula'}[mode];
 const hero=box(el('small',eyebrow),el('h1',c.title),el('p',c.summary));hero.className='course-hero';
 if(c.cover_path){hero.classList.add('with-cover');hero.style.setProperty('--cover','url("'+showcase(c.cover_path)+'")')}
 hero.append(btn('▶ Presentación del curso',()=>showPresentation(c),'intro-button'));
 if(mode==='teacher')hero.append(btn('🧭 Guía: cómo armar el curso',()=>startTour(roomTour()),'tour-button on-dark'));
 if(teacher&&!hasIntro(c))hero.append(el('small','Tip: agregá portada, video o presentación en «Título y descripción del curso».','hero-tip'));
 const tools=el('nav',null,'room-tools');
 tools.append(btn(testCourse?'← Mi aprendizaje':'← Mis cursos',()=>{studentTab='Mis cursos';if(testCourse)showStudentHome=true;return changeCourse(null)}));
 if(owner||(testCourse&&id===testCourse))tools.append(viewSwitch(id,mode));
 const s=box();
 if(testCourse)s.append(modeRibbon());
 s.append(tools,hero);
 if(preview&&testError){
   const warn=card(el('h3','⚠ El alumno de prueba no se pudo crear'),
     el('p',testError==='disabled'?'Supabase tiene desactivado el inicio de sesión anónimo, que es lo que usa el alumno de prueba. Por eso estás en la Vista rápida: lo que entregues o rindas acá NO se guarda y NO le llega al docente (ni la nota, ni las advertencias, ni las métricas).':'Supabase respondió: '+testError+'. Estás en la Vista rápida: lo que entregues acá NO se guarda ni le llega al docente.'));
   if(testError==='disabled'){
     const steps=el('ol');
     for(const t of ['Abrí el panel de Supabase de tu proyecto.','Andá a Authentication → Sign In / Providers.','Activá «Allow anonymous sign-ins» y tocá Save.','Volvé acá y tocá «Reintentar».'])steps.append(el('li',t));
     warn.append(steps);
   }
   warn.append(btn('↻ Reintentar alumno de prueba',()=>startTestStudent({id}),'primary'),
     el('small','Alternativa: creá otra cuenta con otro correo en una ventana de incógnito, inscribila en el curso y rendí desde ahí.','muted'));
   warn.classList.add('test-unavailable');s.append(warn);
 }else if(preview)s.append(el('p','👁 Vista rápida: podés recorrer el curso como alumno, pero nada se guarda ni llega a tu panel. Para entregar de verdad, usá «Alumno de prueba».','preview-note'));
 const tabs=el('nav',null,'tabs');tabs.setAttribute('aria-label','Secciones del aula');
 for(const label of ['Contenido','Calendario','Calificaciones','Foro',...(teacher?['Certificados']:[])]){
   const b=btn(label,()=>{tab=label;return render()});b.setAttribute('aria-pressed',String(tab===label));
   tabs.append(b);
 }
 if(tab==='Certificados'&&!teacher)tab='Contenido';
 const view=tab==='Contenido'?content(ctx):tab==='Calendario'?calendarView(ctx):tab==='Calificaciones'?gradesView(ctx):tab==='Certificados'?certificatesView(ctx):forumView(ctx);
 const panel=await view;panel.classList?.add('tab-panel');
 s.append(tabs,panel);return s;
}

async function render(){
 const n=++version;logout.hidden=!user;
 if(!courseId)setMode(testCourse?'test':'');
 try{
   if(user&&companyOrgs===null){await claimPlans(mainDb);companyOrgs=await companyAccess(mainDb,user)}
   const company=user&&!courseId&&!testCourse&&showCompany&&companyOrgs?.length;
   const screen=certCode?await verifyView(mainDb,certCode):!user?login():courseId?await classroom(courseId):company?await companyHome():await catalog();
   if(n===version){app.replaceChildren(screen);if(pendingTour){const t=pendingTour;pendingTour=null;setTimeout(()=>startTour(t()),400)}}
 }catch(e){
   if(n===version){app.replaceChildren(testCourse?btn('Volver a vista docente',exitTestStudent):btn('Volver al campus',()=>changeCourse(null)));message(e.message)}
 }
}
function openNotice(n){
 leaveTest();previewSession=null;courseId=n.course_id;lastResult=null;
 examScreen=null;if(n.kind==='graded'||n.kind==='reminder'){tab='Contenido';activeActivity=n.activity_id}else tab='Calificaciones';
 window.scrollTo(0,0);return render();
}
mainDb.auth.onAuthStateChange((event,session)=>{
 const next=session?.user,current=teacherUser||user;
 if(event==='INITIAL_SESSION'||next?.id!==current?.id){
   leaveTest();showStudentHome=null;studentTab='Mis cursos';companyOrgs=null;companyOrg=null;showCompany=true;user=next;courseId=null;previewSession=null;setTimeout(render,0);
   if(user)startNotifications(mainDb,user,openNotice);else stopNotifications();
 }
});
