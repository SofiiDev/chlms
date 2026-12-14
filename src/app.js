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
function changeCourse(id){courseId=id;tab='Contenido';return render()}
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
 const grid=el('div',null,'grid');for(const c of items)grid.append(card(el('small',c.owner_id===user.id?'Docente':mine.has(c.id)?'Estudiante':'Inscripción abierta'),el('h3',c.title),el('p',c.summary),btn(own?'Abrir aula':'Inscribirme',async()=>{if(!own)await read(db.from('enrolments').insert({course_id:c.id}));await changeCourse(c.id)})));s.append(grid)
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
function submission(a,existing,course){
 if(existing)return box(el('small','Entrega registrada'),el('p',existing.answer),el('strong',existing.grade==null?'Pendiente de corrección':existing.grade+' / 100'),el('p',existing.feedback));
 if(a.due_at&&Date.parse(a.due_at)<Date.now())return el('p','Entrega cerrada.');
 return fold('Responder tarea',form('',[nameField(),field('answer','Tu respuesta','textarea','',{maxLength:20000})],'Enviar entrega',async v=>{await read(db.from('submissions').insert({...v,activity_id:a.id}));await render()}))
}
async function content(c,teacher){
 const args=[read(db.from('activities').select('*').eq('course_id',c.id).order('created_at'))];
 if(!teacher)args.push(read(db.from('submissions').select('*,activities!inner(course_id)').eq('student_id',user.id).eq('activities.course_id',c.id)));
 const [items,answers=[]]=await Promise.all(args),s=box();
 if(teacher)s.append(fold('Agregar actividad',activityForm(c)));
 if(!items.length)s.append(el('p','Esta aula todavía no tiene actividades.'));
 for(const module of new Set(items.map(x=>x.module))){
 s.append(el('h2',module));for(const a of items.filter(x=>x.module===module)){
 const n=card(el('small',a.kind==='lesson'?'Lección':'Tarea'),el('h3',a.title),el('p',a.body));
 if(a.due_at)n.append(el('small','Cierre · '+new Date(a.due_at).toLocaleString('es-AR')));
 if(teacher)n.append(fold('Editar actividad',activityForm(c,a)));
 else if(a.kind==='assignment')n.append(submission(a,answers.find(x=>x.activity_id===a.id),c));s.append(n)
 }}return s
}
async function grades(c,teacher){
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
async function discussion(c){
 const s=box(form('Nueva intervención',[field('author_name','Tu nombre','text','',{maxLength:100}),field('body','Mensaje','textarea','',{maxLength:3000})],'Publicar',async v=>{await read(db.from('posts').insert({...v,course_id:c.id}));await render()}));
 const list=box();s.append(list);
 async function page(offset){const rows=await read(db.from('posts').select('*').eq('course_id',c.id).order('created_at',{ascending:false}).order('id').range(offset,offset+29));
 list.replaceChildren();for(const r of rows)list.append(card(el('h3',r.author_name),el('small',new Date(r.created_at).toLocaleString('es-AR')),el('p',r.body)));
 if(!rows.length)list.append(el('p','No hay mensajes para mostrar.'));
 if(offset)list.append(btn('Más recientes',()=>page(offset-30)));if(rows.length===30)list.append(btn('Anteriores',()=>page(offset+30)))}
 await page(0);return s
}
async function classroom(id){
 const c=await read(db.from('courses').select('*').eq('id',id).single()),teacher=c.owner_id===user.id;
 const s=box(btn('← Mis cursos',()=>changeCourse(null)),el('h1',c.title),el('p',c.summary));
 if(teacher)s.append(fold('Editar curso',courseForm(c)));
 const tabs=el('nav',null,'tabs');for(const label of ['Contenido','Foro','Calificaciones']){const b=btn(label,()=>{tab=label;return render()});b.setAttribute('aria-pressed',String(tab===label));tabs.append(b)}
 s.append(tabs,await (tab==='Contenido'?content(c,teacher):tab==='Foro'?discussion(c):grades(c,teacher)));return s
}
async function render(){const n=++version;logout.hidden=!user;try{const screen=!user?login():courseId?await classroom(courseId):await catalog();if(n===version)app.replaceChildren(screen)}catch(e){if(n===version){app.replaceChildren(btn('Volver al campus',()=>changeCourse(null)));message(e.message)}}}
db.auth.onAuthStateChange((event,session)=>{const next=session?.user;if(event==='INITIAL_SESSION'||next?.id!==user?.id){user=next;courseId=null;setTimeout(render,0)}});
