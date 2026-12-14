import {parseResource,resourceLinks} from './resources.js';
import {createClient} from '@supabase/supabase-js';
const db=createClient(CAMPUS_URL,CAMPUS_KEY);
const app=document.querySelector('#app');
const status=document.querySelector('#status');
const logout=document.querySelector('#logout');
let user,courseId,tab='Contenido',version=0;
function el(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n}
function box(...nodes){const n=el('section');n.append(...nodes);return n}
function message(text){status.textContent=text;status.className=text?'notice':''}
async function read(query){const {data,error}=await query;if(error)throw error;return data}
async function action(work,button){
 message('');button.disabled=true;
 try{await work()}catch(e){message(e.message || 'No se pudo completar la operación.')}finally{button.disabled=false}
}
function btn(text,work){const b=el('button',text);b.type='button';b.onclick=()=>action(work,b);return b}
function field(name,title,type='text',value='',options={}){
 const l=el('label',title),i=el(type==='textarea'?'textarea':type==='select'?'select':'input');
 if(i.tagName==='INPUT')i.type=type;
 if(options.choices)for(const [v,t] of options.choices){const o=el('option',t);o.value=v;i.append(o)}
 i.name=name;i.required=options.required!==false;i.value=value??'';
 for(const k of ['maxLength','min','max','autocomplete'])if(options[k]!==undefined)i[k]=options[k];
 l.append(i);return l;
}
function form(title,fields,label,save){
 const f=el('form'),b=el('button',label);b.type='submit';if(title)f.append(el('h3',title));f.append(...fields,b);
 f.onsubmit=e=>{e.preventDefault();const values=Object.fromEntries(new FormData(f));action(()=>save(values,e.submitter),b)};return f
}
function fold(label,child){const d=el('details');d.append(el('summary',label),child);return d}
function card(...nodes){const c=box(...nodes);c.className='card';return c}
let previewSession = null;
function changeCourse(id, asStudent=false){
 previewSession=asStudent?{completed:new Set(),answers:new Map(),posts:[]}:null;
 activeActivity=null;lastResult=null;courseId=id;tab='Contenido';
 window.scrollTo(0,0);
 return render();
}
function cover(c) {
 const art=el('div',null,'course-cover');
 const known={'Primeros pasos en el campus':'portal','Planificación de un proyecto':'tiles','Introducción al análisis de datos':'bars'};
 art.dataset.pattern=known[c.title]||['portal','tiles','bars'][c.id.charCodeAt(0)%3];
 art.setAttribute('aria-hidden','true');
 for(let i=0;i<4;i++)art.append(el('i'));
 return art;
}
document.querySelector('#brand').onclick=e=>{e.preventDefault();changeCourse(null)};
logout.onclick=()=>action(async()=>{await read(db.auth.signOut());courseId=null},logout);
function login(register = false, email = '') {
 const heading = register ? 'Creá tu cuenta' : 'Ingresá al campus';
 const password = field('password', register ? 'Elegí una contraseña' : 'Contraseña', 'password', '', {
   autocomplete: register ? 'new-password' : 'current-password'
 });
 const feedback = el('p');
 feedback.setAttribute('role', 'status');
 const emailInput = field('email', 'Correo electrónico', 'email', email, {autocomplete:'email'});
 const f = form('', [emailInput, password], register ? 'Registrarme' : 'Ingresar', async values => {
   feedback.textContent = '';
   if (!register) {
     await read(db.auth.signInWithPassword(values));
     return;
   }
   const data = await read(db.auth.signUp(values));
   if (!data.session) {
     password.querySelector('input').value = '';
     feedback.textContent = 'Revisá tu correo para confirmar el registro. Si ya tenés una cuenta, podés iniciar sesión.';
   }
 });
 const switchMode = btn(register ? 'Volver al ingreso' : 'Crear cuenta', () => {
   const next = login(!register, emailInput.querySelector('input').value);
   app.replaceChildren(next);
   next.querySelector('input').focus();
 });
 f.append(' ', switchMode, feedback);
 const s = box(el('h1', heading), f);
 s.className = 'login';
 return s;
}
function courseForm(course){
 return form('',[field('title','Nombre del curso','text',course?.title,{maxLength:160}),field('summary','Descripción','textarea',course?.summary,{required:false})],course?'Guardar cambios':'Crear curso',async v=>{
 await read(course?db.from('courses').update(v).eq('id',course.id):db.from('courses').insert(v));await render()
 });
}
async function catalog(){
 const [courses,enrolled,teachers]=await Promise.all([read(db.from('courses').select('*').order('created_at',{ascending:false})),read(db.from('enrolments').select('course_id').eq('student_id',user.id)),read(db.from('teachers').select('user_id'))]);
 const mine=new Set(enrolled.map(e=>e.course_id)),s=box(el('h1','Mis cursos'));
 if(teachers.length)s.append(fold('Crear un curso',courseForm()));
 for(const own of [true,false]){
 const items=courses.filter(c=>(c.owner_id===user.id||mine.has(c.id))===own);
 if(!own)s.append(el('h2','Catálogo del campus'));
 if(!items.length){s.append(el('p',own?'Todavía no tenés cursos en tu aula.':'No hay cursos disponibles para inscribirse.','muted'));continue}
 const grid=el('div',null,'grid');
 for(const c of items){
   const info=box(el('small',c.owner_id===user.id?'Docente':mine.has(c.id)?'Estudiante':'Inscripción abierta'),el('h3',c.title),el('p',c.summary));
   const links=el('div',null,'course-actions');
   links.append(btn(own?'Abrir aula':'Inscribirme',async()=>{if(!own)await read(db.from('enrolments').insert({course_id:c.id}));await changeCourse(c.id)}));
   if(c.owner_id===user.id)links.append(btn('Vista de alumno',()=>changeCourse(c.id,true)));
   const tile=card(cover(c),info,links);tile.classList.add('course-tile');grid.append(tile);
 }
 s.append(grid)
 }return s
}
function localDate(date){if(!date)return '';const d=new Date(date);return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
function activityForm(course,a){
 const fields=[field('module','Unidad','text',a?.module||'Unidad 1'),field('title','Título','text',a?.title,{maxLength:160}),field('body','Contenido o consigna','textarea',a?.body)];
 if(!a)fields.unshift(field('kind','Tipo','select','lesson',{choices:[['lesson','Lección'],['assignment','Tarea']]}));
 fields.push(field('due_at','Cierre de la tarea (opcional)','datetime-local',localDate(a?.due_at),{required:false}));
 return form('',fields,'Guardar actividad',async v=>{
 v.due_at=(a?.kind||v.kind)==='assignment'&&v.due_at?new Date(v.due_at).toISOString():null;
 await read(a?db.from('activities').update(v).eq('id',a.id):db.from('activities').insert({...v,course_id:course.id}));await render()
 })
}
const nameField=()=>field('student_name','Tu nombre','text','',{maxLength:100});
function submission(a,existing,course,preview){
 if(existing)return box(el('small','Entrega registrada'),el('p',existing.answer),el('strong',existing.grade==null?'Pendiente de corrección':existing.grade+' / 100'),el('p',existing.feedback));
 if(a.due_at&&Date.parse(a.due_at)<Date.now())return el('p','Entrega cerrada.');
 return fold('Responder tarea',form('',[nameField(),field('answer','Tu respuesta','textarea','',{maxLength:20000})],'Enviar entrega',async v=>{if(preview)preview.answers.set(a.id,{...v,activity_id:a.id,title:a.title});else await read(db.from('submissions').insert({...v,activity_id:a.id}));await render()}))
}
const labels = {lesson:'Lección', assignment:'Tarea', video:'Video', resource:'Material de Drive', exam:'Examen', practice:'Autoevaluación', exercise:'Ejercicio'};
const symbols = {lesson:'▤', assignment:'✎', video:'▷', resource:'▧', exam:'▦', practice:'◉', exercise:'◇'};
const videoStore = db.storage.from('course-videos');
let activeActivity = null;
let lastResult = null;

function testBuilder(c, mode, unit) {
 const group = box();
 let count = 0;
 function addQuestion() {
   if (count >= 30) return;
   const i = count++;
   group.append(card(el('h3','Pregunta '+count),
     field('prompt'+i,'Enunciado'),field('options'+i,'Opciones (una por línea)','textarea'),
     field('correct'+i,'Número de la opción correcta','number','1',{min:1,max:8}),
     field('explanation'+i,'Explicación para la devolución','textarea')));
 }
 addQuestion();
 return form('',[field('unit','Unidad','text',unit),field('title','Título','text','',{maxLength:160}),
   field('body','Instrucciones','textarea'),group,btn('Agregar pregunta',addQuestion)],'Publicar '+labels[mode].toLowerCase(),async v=>{
   const items=Array.from({length:count},(_,i)=>{
     const options=v['options'+i].split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
     const correct=Number(v['correct'+i])-1;
     if(options.length<2 || options.length>8 || correct>=options.length) throw Error('Revisá las opciones de la pregunta '+(i+1)+'. Se admiten entre 2 y 8.');
     return {prompt:v['prompt'+i],options,correct,explanation:v['explanation'+i]};
   });
   activeActivity=await read(db.rpc('publish_test',{cid:c.id,unit_name:v.unit,heading:v.title,instructions:v.body,mode,items}));
   await render();
 });
}

function linkBuilder(c,unit,a) {
 const current=a?resourceLinks(a).open:'';
 const fields=[field('unit','Unidad','text',unit),field('heading','Título','text',a?.title,{maxLength:160}),
   field('body','Descripción','textarea',a?.body,{required:false}),
   field('url','Enlace de YouTube o Google Drive','url',current)];
 return form('',[...fields,el('small','En Drive, compartí el archivo o la carpeta con las personas que cursan. El campus respeta esos permisos.')],a?'Guardar material':'Agregar al curso',async v=>{
   const ref=parseResource(v.url);
   const values={module:v.unit,title:v.heading,body:v.body,...ref};
   if(a){
     if((a.kind==='video')!==(ref.resource_provider==='youtube'))throw Error('Para cambiar entre YouTube y Drive, agregá una actividad nueva.');
     await read(db.from('activities').update(values).eq('id',a.id));activeActivity=a.id;
   }else{
     const row=await read(db.from('activities').insert({...values,course_id:c.id,kind:ref.resource_provider==='youtube'?'video':'resource'}).select('id').single());activeActivity=row.id;
   }
   await render();
 });
}

function externalMaterial(a){
 const {embed,open,label}=resourceLinks(a);
 const section=box();
 if(embed){
   const frame=el('iframe');frame.title=a.title;frame.allowFullscreen=true;frame.referrerPolicy='strict-origin-when-cross-origin';
   frame.allow='encrypted-media; picture-in-picture; fullscreen';frame.className='material-preview';frame.src=embed;section.append(frame);
 }
 const link=el('a',label+' ↗','material-link');link.href=open;link.target='_blank';link.rel='noopener noreferrer';
 section.append(link);return section;
}

function creator(c,unit) {
 const choice=field('type','Formato','select','lesson',{choices:Object.entries(labels).filter(([key])=>key!=='assignment' && key!=='resource').map(([key,name])=>[key,key==='lesson'?'Lección o tarea':key==='video'?'YouTube o Google Drive':name])});
 const panel=box();
 const select=choice.querySelector('select');
 function paint(){const kind=select.value;panel.replaceChildren(kind==='lesson'?activityForm(c):kind==='video'?linkBuilder(c,unit):kind==='exercise'?drillBuilder(c,unit):testBuilder(c,kind,unit))}
 select.onchange=paint;paint();
 return fold('Agregar actividad',box(choice,panel));
}

const drillNames={pairs:'Emparejar conceptos',order:'Ordenar pasos',blanks:'Completar frases'};

function shuffle(values){
 const result=Array.from(values);
 for(let i=result.length-1;i>0;i--){
   const j=Math.floor(Math.random()*(i+1));
   [result[i],result[j]]=[result[j],result[i]];
 }
 return result;
}

function drillBuilder(c,unit){
 const style=field('style','Dinámica','select','pairs',{choices:[...Object.entries(drillNames),['quiz','Preguntas de opción múltiple']]});
 const panel=box(),select=style.querySelector('select');
 function paint(){
   const mode=select.value;
   if(mode==='quiz'){panel.replaceChildren(testBuilder(c,'exercise',unit));return}
   const rows=box();let count=0;
   function add(){
     if(count===8)return;
     const i=count++;
     const fields=mode==='pairs'?[field('p'+i,'Concepto'),field('a'+i,'Significado')]:
       mode==='order'?[field('a'+i,'Paso '+count)]:
       [field('p'+i,'Frase con ___ en el espacio a completar'),field('a'+i,'Respuesta correcta'),field('other'+i,'Otras opciones (una por línea)','textarea')];
     rows.append(box(...fields));rows.lastChild.className='drill-author-row';
   }
   add();add();
   panel.replaceChildren(form('',[field('module','Unidad','text',unit),field('title','Título','text','',{maxLength:160}),
     field('body','Consigna','textarea',mode==='pairs'?'Uní cada concepto con su significado.':mode==='order'?'Armá la secuencia en el orden correcto.':'Elegí la ficha que completa cada frase.'),
     rows,btn(mode==='order'?'Agregar paso':mode==='pairs'?'Agregar par':'Agregar frase',add)],'Publicar ejercicio',async v=>{
       const values=Array.from({length:count},(_,i)=>v['a'+i].trim());
       if(mode!=='blanks'&&new Set(values).size!==count)throw Error('Cada ficha debe ser diferente.');
       const choices=shuffle(values);
       const items=values.map((answer,i)=>{
         const prompt=mode==='order'?'Paso '+(i+1):v['p'+i].trim();
         if(mode==='blanks'&&!prompt.includes('___'))throw Error('Marcá el espacio con tres guiones bajos en cada frase.');
         const options=mode==='blanks'?shuffle([...new Set([answer,...v['other'+i].split(/\r?\n/).map(x=>x.trim()).filter(Boolean)])]):choices;
         if(options.length<2||options.length>8)throw Error('Usá entre dos y ocho opciones distintas.');
         return {prompt,options,correct:options.indexOf(answer),explanation:mode==='blanks'?prompt.replace('___',answer):answer};
       });
       activeActivity=await read(db.rpc('publish_drill',{cid:c.id,unit_name:v.module,heading:v.title,instructions:v.body,style:mode,items}));
       await render();
     }));
 }
 select.onchange=paint;paint();return box(style,panel);
}

function practiceBoard(a,teacher,preview){
 const qs=a.questions, mode=a.exercise_mode;
 const area=el('section',null,'practice-board'),bar=el('progress'),panel=box(),notice=el('p',null,'drill-feedback');
 const head=el('div',null,'drill-head'),count=el('strong');
 head.append(el('span',drillNames[mode]),count);
 notice.setAttribute('role','status');bar.max=qs.length;bar.setAttribute('aria-label','Avance del ejercicio');
 area.append(head,bar,panel,notice);
 let picked=null, sequence=[], responses=Array(qs.length).fill(null);
 let leftOrder=shuffle(qs.keys()), bank=shuffle(qs[0].options.keys()), phraseBank=[],busy=false;
 function tile(parent,label,work,opts={}){
   const b=btn(label,async()=>{
     if(busy)return;
     busy=true;
     try{await work()}finally{busy=false}
   });
   b.className='drill-tile';b.disabled=!!opts.disabled;
   if(opts.selected!==undefined)b.setAttribute('aria-pressed',String(opts.selected));
   if(opts.label)b.setAttribute('aria-label',opts.label);
   parent.append(b);
 }
 function note(text,ok){notice.textContent=text;notice.dataset.tone=ok?'good':'retry'}
 function check(i,choice){return read(db.rpc('check_drill',{aid:a.id,step_no:i,choice}))}
 function draw(){
   const done=responses.filter(x=>x!==null).length;
   bar.value=done;count.textContent=done+' / '+qs.length;panel.replaceChildren();
   if(done===qs.length){
     panel.append(el('h3','¡Ejercicio resuelto!'),btn('Finalizar práctica',async()=>{
       const r=await read(db.rpc('evaluate_test',{aid:a.id,responses,display_name:'Práctica'}));
       if(preview)preview.completed.add(a.id);
       lastResult={id:a.id,result:r};
       if(teacher)finish();else await render();
     }));return
   }
   if(mode==='pairs'){
     const cols=el('div',null,'pair-grid'),left=box(el('h4','Conceptos')),right=box(el('h4','Significados'));
     for(const i of leftOrder){
       const solved=responses[i]!==null;
       tile(left,(solved?'✓ ':'')+qs[i].prompt,()=>{picked=i;note('Ahora elegí su significado.',true);draw()},{disabled:solved,selected:picked===i});
     }
     for(const j of bank){
       const word=qs[0].options[j];
       const used=responses.some((x,i)=>x!==null&&qs[i].options[x]===word);
       tile(right,(used?'✓ ':'')+word,async()=>{
         const i=picked,choice=qs[i].options.indexOf(word);
         if(await check(i,choice)){responses[i]=choice;picked=null;note('¡Par correcto!',true)}
         else note('Ese significado corresponde a otro concepto. Probá de nuevo.',false);
         draw();
       },{disabled:used||picked===null});
     }
     cols.append(left,right);panel.append(cols);
   }else if(mode==='order'){
     panel.append(el('h4','Tu secuencia'));
     const slots=el('div',null,'sequence-slots');
     for(let i=0;i<qs.length;i++){
       if(i>=sequence.length){slots.append(el('span',(i+1)+' ·','empty-slot'));continue}
       const word=qs[0].options[sequence[i]];
       tile(slots,(i+1)+' · '+word,()=>{sequence.splice(i,1);note('Elegí otra ficha para continuar.',true);draw()},{label:'Quitar '+word});
     }
     const choices=el('div',null,'word-bank');
     for(const j of bank)tile(choices,qs[0].options[j],()=>{sequence.push(j);notice.textContent='';draw()},{disabled:sequence.includes(j)});
     panel.append(slots,el('h4','Fichas disponibles'),choices);
     const verify=btn('Comprobar orden',async()=>{
       if(busy)return;
       busy=true;
       try {
       const submission=sequence.map((v,i)=>qs[i].options.indexOf(qs[0].options[v]));
       const checks=await Promise.all(submission.map((v,i)=>check(i,v)));
       if(checks.every(Boolean)){responses=submission;note('¡Secuencia correcta!',true)}
       else{const first=checks.indexOf(false);sequence=sequence.slice(0,first);note('Revisá el paso '+(first+1)+'. Elegí las fichas que faltan.',false)}
       draw();
       }finally{busy=false}
     });
     verify.disabled=sequence.length!==qs.length;panel.append(verify);
   }else{
     const i=done,q=qs[i];if(!phraseBank[i])phraseBank[i]=shuffle(q.options.keys());
     panel.append(el('h3',q.prompt.replace('___','______'),'blank-prompt'));
     const choices=el('div',null,'word-bank');
     for(const j of phraseBank[i])tile(choices,q.options[j],async()=>{
       if(await check(i,j)){responses[i]=j;note('✓ '+q.prompt.replace('___',q.options[j]),true);draw()}
       else note('Esa ficha no completa la frase. Probá otra.',false);
     });
     panel.append(choices);
   }
 }
 function finish(){
   notice.textContent='';bar.value=qs.length;count.textContent=qs.length+' / '+qs.length;
   panel.replaceChildren(el('h3','Práctica completada'),btn('Volver a practicar',()=>{
     lastResult=null;responses.fill(null);sequence=[];picked=null;phraseBank=[];bank=shuffle(qs[0].options.keys());leftOrder=shuffle(qs.keys());draw();
   }));
 }
 if(lastResult?.id===a.id)finish();else draw();return area;
}

function guidedExercise(a,teacher,preview) {
 const area=card(), questions=a.questions;
 let position=0, responses=[];
 function draw(){
   const question=questions[position];
   area.replaceChildren(el('small','Paso '+(position+1)+' de '+questions.length),el('h3',question.prompt));
   for(const [index,option] of question.options.entries()){
     const choice=btn(option,async()=>{
       responses[position]=index;
       if(position+1<questions.length){position++;draw();return}
       const r=await read(db.rpc('evaluate_test',{aid:a.id,responses,display_name:'Práctica'}));
       lastResult={id:a.id,result:r};
       if(preview)preview.completed.add(a.id);
       if(teacher)result(r);else await render();
     });
     choice.className='exercise-choice';area.append(choice);
   }
 }
 function result(r){
   area.replaceChildren(el('h3','Resultado · '+r.score+' / 100'));
   r.feedback.forEach((item,i)=>area.append(el('p',questions[i].prompt),el('strong',item.ok?'Correcto':'Para revisar'),el('p',item.text)));
   area.append(btn('Volver a practicar',()=>{lastResult=null;position=0;responses=[];draw()}));
 }
 area.setAttribute('aria-live','polite');
 if(lastResult?.id===a.id)result(lastResult.result);else draw();
 return area;
}

function attempt(a,teacher,saved,preview) {
 const exam=a.kind==='exam';
 if(exam && saved && !teacher) return card(el('h3','Examen entregado'),el('strong',saved.grade+' / 100'),el('p',saved.feedback));
 const questions=a.questions || [];
 const fields=exam&&!teacher?[nameField()]:[];
 for(const [i,q] of questions.entries()) {
   const group=el('fieldset');group.append(el('legend',(i+1)+'. '+q.prompt));
   q.options.forEach((option,index)=>{
     const label=el('label',null,'option'),input=el('input');
     input.type='radio';input.name='q'+i;input.value=index;input.required=true;
     label.append(input,document.createTextNode(option));group.append(label);
   });
   fields.push(group);
 }
 const result=box();result.setAttribute('aria-live','polite');
 const show=(r)=>{
   result.replaceChildren(el('h3',r.score+' / 100'));
   r.feedback.forEach((item,i)=>result.append(el('p',(i+1)+'. '+(item.ok?'Correcta. ':'Para revisar. ')+(item.text||''))));
 };
 if(lastResult?.id===a.id)show(lastResult.result);
 const f=form('',fields,exam?'Entregar examen':'Comprobar respuestas',async v=>{
   const r=await read(db.rpc('evaluate_test',{aid:a.id,responses:questions.map((_,i)=>Number(v['q'+i])),display_name:v.student_name||'Práctica'}));
   lastResult={id:a.id,result:r};
   if(preview){
     preview.completed.add(a.id);
     if(exam)preview.answers.set(a.id,{activity_id:a.id,title:a.title,grade:r.score,feedback:r.feedback.map(x=>x.text).join('\n')});
   }
   if(teacher)show(r);else await render();
 });
 return box(teacher?el('small','Vista docente · La práctica no registra una nota personal.'):el('small',exam?'Un intento · Calificación automática':'Práctica repetible · Conservás tu mejor puntaje'),f,result);
}

async function content(c,teacher,preview) {
 const [items,answers,records]=await Promise.all([
   read(db.from('activities').select('*').eq('course_id',c.id).order('created_at').order('id')),
   preview?[...preview.answers.values()]:teacher?[]:read(db.from('submissions').select('*,activities!inner(course_id)').eq('student_id',user.id).eq('activities.course_id',c.id)),
   preview?[...preview.completed].map(activity_id=>({activity_id})):teacher?[]:read(db.from('completions').select('activity_id,score,activities!inner(course_id)').eq('student_id',user.id).eq('activities.course_id',c.id))
 ]);
 const completed=new Set([...answers,...records].map(x=>x.activity_id));
 const units=[...new Set(items.map(a=>a.module))];
 const a=items.find(row=>row.id===activeActivity)||items.find(row=>!completed.has(row.id))||items[0];
 const wrap=box(), layout=el('div',null,'room'),index=el('aside',null,'outline'),viewer=el('article',null,'reader');
 if(!a){if(teacher)wrap.append(creator(c,'Unidad 1'));wrap.append(el('p','Esta aula todavía no tiene actividades.'));return wrap}
 activeActivity=a.id;
 const ordered=units.flatMap(unit=>items.filter(row=>row.module===unit)),pos=ordered.indexOf(a);
 async function open(id){activeActivity=id;lastResult=null;await render();document.querySelector('.reader h2')?.focus()}
 index.append(el('h3','Recorrido del curso'));
 if(!teacher){const pct=Math.round(100*completed.size/items.length);const p=el('progress');p.max=items.length;p.value=completed.size;p.setAttribute('aria-label','Progreso del curso');
 index.append(el('strong',pct+' % completado'),p,el('small',completed.size+' de '+items.length+' actividades'))}
 else index.append(el('small',units.length+' unidades · '+items.length+' actividades'));
 for(const unit of units){
   const group=el('details');group.open=unit===a.module;
   group.append(el('summary',unit));
   for(const row of items.filter(x=>x.module===unit)){
     const b=btn('',()=>open(row.id));b.className='step';b.append(el('span',completed.has(row.id)?'✓':symbols[row.kind]),el('span',row.title));
     b.setAttribute('aria-label',row.title+(completed.has(row.id)?', completada':''));
     if(row.id===a.id)b.setAttribute('aria-current','step');group.append(b);
   }index.append(group)
 }
 viewer.append(el('small',a.module+'  /  '+labels[a.kind],'eyebrow'));
 const heading=el('h2',a.title);heading.tabIndex=-1;viewer.append(heading,el('p',a.body,'activity-body'));
 if(a.due_at)viewer.append(el('small','Cierre · '+new Date(a.due_at).toLocaleString('es-AR')));
 if(a.resource_provider)viewer.append(externalMaterial(a));
 else if(a.kind==='video'){
   const player=el('video');player.controls=true;player.preload='metadata';player.setAttribute('aria-label',a.title);
   const {signedUrl}=await read(videoStore.createSignedUrl(a.video_path,14400));player.src=signedUrl;viewer.append(player)
 }
 const saved=answers.find(x=>x.activity_id===a.id);
 if(a.kind==='exercise')viewer.append(a.exercise_mode?practiceBoard(a,teacher,preview):guidedExercise(a,teacher,preview));
 if(['exam','practice'].includes(a.kind))viewer.append(attempt(a,teacher,saved,preview));
 if(a.kind==='assignment'&&!teacher)viewer.append(submission(a,saved,c,preview));
 if(!teacher && ['lesson','video','resource'].includes(a.kind)){
   if(completed.has(a.id))viewer.append(el('strong','✓ Completada'));
   else viewer.append(btn('Marcar como completada',async()=>{if(preview)preview.completed.add(a.id);else await read(db.from('completions').insert({activity_id:a.id}));activeActivity=a.id;await render()}))
 }
 if(teacher)viewer.append(fold('Editar contenido',a.resource_provider?linkBuilder(c,a.module,a):activityForm(c,a)));
 const nav=el('nav',null,'lesson-nav');nav.setAttribute('aria-label','Navegación de actividades');
 if(pos>0)nav.append(btn('← Anterior',()=>open(ordered[pos-1].id)));
 if(pos<ordered.length-1)nav.append(btn('Siguiente →',()=>open(ordered[pos+1].id)));
 viewer.append(nav);
 if(window.matchMedia('(max-width:760px)').matches){
   const drawer=el('details',null,'mobile-outline'), summary=el('summary','Recorrido del curso · '+(pos+1)+' / '+ordered.length);
   drawer.append(summary,...Array.from(index.children).slice(1));index.replaceChildren(drawer);
 }
 layout.append(index,viewer);if(teacher)wrap.append(creator(c,a.module));wrap.append(layout);return wrap;
}

async function grades(c,teacher,preview){
 if(preview){
   const rows=[...preview.answers.values()];
   return rows.length?box(...rows.map(r=>card(el('h3',r.title),el('strong',r.grade==null?'Pendiente de corrección':r.grade+' / 100'),el('p',r.feedback||r.answer)))):el('p','No hay entregas para mostrar.');
 }
 let q=db.from('submissions').select('*,activities!inner(title,course_id)').eq('activities.course_id',c.id).order('activity_id').order('student_id');
 if(!teacher)q=q.eq('student_id',user.id);
 const s=box(),size=100;
 async function page(offset){const rows=await read(q.range(offset,offset+size-1));s.replaceChildren();
 for(const r of rows){const n=card(el('small',r.activities.title),el('h3',r.student_name),el('p',r.answer),el('strong',r.grade==null?'Pendiente de corrección':r.grade+' / 100'),el('p',r.feedback));
 if(teacher)n.append(fold('Calificar',form('',[field('grade','Puntaje sobre 100','number',r.grade,{min:0,max:100}),field('feedback','Devolución','textarea',r.feedback,{required:false})],'Guardar nota',async v=>{await read(db.from('submissions').update({grade:Number(v.grade),feedback:v.feedback}).eq('activity_id',r.activity_id).eq('student_id',r.student_id));await page(offset)})));s.append(n)}
 if(!rows.length)s.append(el('p','No hay entregas para mostrar.'));
 if(offset)s.append(btn('Anterior',()=>page(offset-size)));if(rows.length===size)s.append(btn('Siguiente',()=>page(offset+size)))}
 await page(0);return s
}
async function discussion(c,preview){
 const s=box(form('Nueva intervención',[field('author_name','Tu nombre','text','',{maxLength:100}),field('body','Mensaje','textarea','',{maxLength:3000})],'Publicar',async v=>{if(preview)preview.posts.unshift({...v,created_at:new Date().toISOString()});else await read(db.from('posts').insert({...v,course_id:c.id}));await render()}));
 const list=box();s.append(list);
 async function page(offset){const rows=await read(db.from('posts').select('*').eq('course_id',c.id).order('created_at',{ascending:false}).order('id').range(offset,offset+29));
 list.replaceChildren();const visible=preview&&!offset?[...preview.posts,...rows]:rows;for(const r of visible)list.append(card(el('h3',r.author_name),el('small',new Date(r.created_at).toLocaleString('es-AR')),el('p',r.body)));
 if(!visible.length)list.append(el('p','No hay mensajes para mostrar.'));
 if(offset)list.append(btn('Más recientes',()=>page(offset-30)));if(rows.length===30)list.append(btn('Anteriores',()=>page(offset+30)))}
 await page(0);return s
}
async function classroom(id){
 const c=await read(db.from('courses').select('*').eq('id',id).single()),owner=c.owner_id===user.id,preview=owner?previewSession:null,teacher=owner&&!preview;
 const hero=box(el('small',teacher?'Aula docente':preview?'Vista de alumno':'Mi aula'),el('h1',c.title),el('p',c.summary));hero.className='course-hero';const tools=el('nav',null,'room-tools');
 tools.append(btn('← Mis cursos',()=>changeCourse(null)));
 if(owner)tools.append(btn(preview?'Volver a vista docente':'Vista de alumno',()=>changeCourse(id,!preview)));
 const s=box(tools,hero);
 if(preview)s.append(el('p','Vista de prueba. El avance y las entregas duran hasta que salgas de esta vista.','preview-note'));
 if(teacher)s.append(fold('Editar curso',courseForm(c)));
 const tabs=el('nav',null,'tabs');for(const label of ['Contenido','Foro','Calificaciones']){const b=btn(label,()=>{tab=label;return render()});b.setAttribute('aria-pressed',String(tab===label));tabs.append(b)}
 s.append(tabs,await (tab==='Contenido'?content(c,teacher,preview):tab==='Foro'?discussion(c,preview):grades(c,teacher,preview)));return s
}
async function render(){const n=++version;logout.hidden=!user;try{const screen=!user?login():courseId?await classroom(courseId):await catalog();if(n===version)app.replaceChildren(screen)}catch(e){if(n===version){app.replaceChildren(btn('Volver al campus',()=>changeCourse(null)));message(e.message)}}}
db.auth.onAuthStateChange((event,session)=>{const next=session?.user;if(event==='INITIAL_SESSION'||next?.id!==user?.id){user=next;courseId=null;previewSession=null;setTimeout(render,0)}});
