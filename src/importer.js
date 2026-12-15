// Importar un curso armado en el «Diseñador de cursos» (archivo .json con formato cheap-lms-course).
// El archivo viene de afuera: se valida todo y solo se aceptan los campos conocidos.
import {el,box,card,read,btn,message} from './ui.js';
import {sanitizeBlocks} from './blocks.js';
import {QUIZ,toItem} from './questions.js';
import {parseResource} from './resources.js';

const KINDS={lesson:'Lección',assignment:'Tarea',video:'Video',practice:'Autoevaluación',exam:'Examen'};
const PLURAL={lesson:'lecciones',assignment:'tareas',video:'videos',practice:'autoevaluaciones',exam:'exámenes'};
const str=(v,max,label)=>{const s=typeof v==='string'?v.trim():'';if(s.length>max)throw Error(label+': es demasiado largo (máximo '+max+' caracteres).');return s};
const int=(v,min,max,def)=>{const n=Number(v);return Number.isInteger(n)&&n>=min&&n<=max?n:def};

/** Lee y valida el archivo. Devuelve el plan de lo que se va a crear (sin tocar la base). */
export function parseCourse(text){
 let raw;try{raw=JSON.parse(text)}catch{throw Error('El archivo no es un JSON válido. Exportalo de nuevo desde el Diseñador de cursos.')}
 if(raw?.format!=='cheap-lms-course')throw Error('Este archivo no es un curso del Diseñador de cursos.');
 if(raw.version!==1)throw Error('Versión de archivo no compatible ('+raw.version+').');
 const c=raw.course||{};
 const course={
   title:str(c.title,160,'Nombre del curso'),summary:str(c.summary,1000,'Descripción'),
   intro_body:str(c.intro_body,8000,'Presentación')||null,intro_video:null,
   passing_score:int(c.passing_score,0,100,60),sequential:c.sequential!==false
 };
 if(!course.title)throw Error('Falta el nombre del curso.');
 if(str(c.intro_video,500,'Video de presentación')){const r=parseResource(c.intro_video);if(r.resource_provider!=='youtube')throw Error('El video de presentación tiene que ser de YouTube.');course.intro_video=r.resource_id}
 if(!Array.isArray(raw.units)||!raw.units.length)throw Error('El curso no tiene unidades.');
 if(raw.units.length>40)throw Error('Se admiten hasta 40 unidades.');
 const names=new Set(),units=[];let total=0;
 raw.units.forEach((u,ui)=>{
   const name=str(u?.name,120,'Unidad '+(ui+1));
   if(!name)throw Error('La unidad '+(ui+1)+' no tiene nombre.');
   if(names.has(name.toLowerCase()))throw Error('Hay dos unidades llamadas «'+name+'».');names.add(name.toLowerCase());
   const acts=[];
   for(const [ai,a] of (Array.isArray(u.activities)?u.activities:[]).entries()){
     const where='«'+name+'», actividad '+(ai+1);
     if(!KINDS[a?.kind])throw Error(where+': tipo de actividad desconocido.');
     const title=str(a.title,160,where);if(!title)throw Error(where+': falta el título.');
     const act={kind:a.kind,title,body:str(a.body,4000,where+' (consigna)')};
     if(a.kind==='lesson'||a.kind==='assignment'){
       act.blocks=sanitizeBlocks(a.blocks,where);
       if(!act.blocks.length&&!act.body)throw Error(where+': «'+title+'» no tiene contenido.');
     }else if(a.kind==='video'){
       try{act.resource=parseResource(String(a.url||''))}catch(e){throw Error(where+' («'+title+'»): '+e.message)}
     }else{
       const qs=sanitizeBlocks(a.questions,where).filter(b=>QUIZ.has(b.t));
       if(!qs.length)throw Error(where+': «'+title+'» no tiene preguntas.');
       if(qs.length>30)throw Error(where+': se admiten hasta 30 preguntas.');
       act.items=qs.map((b,i)=>toItem(b,i+1));
       if(!act.body)act.body='Respondé todas las preguntas.';
       const s=a.settings||{};
       if(a.kind==='exam')act.settings={time_limit:s.time_limit==null||s.time_limit===''?null:int(s.time_limit,1,600,60),retakes:int(s.retakes,0,5,0),shuffle_items:s.shuffle_items!==false,max_incidents:int(s.max_incidents,0,50,3)};
     }
     acts.push(act);total++;
   }
   units.push({name,activities:acts});
 });
 if(total>300)throw Error('Se admiten hasta 300 actividades.');
 return {course,units,total};
}

/** Crea el curso con sus unidades y actividades. onStep(texto) informa el avance. */
export async function createCourse(db,plan,onStep=()=>{}){
 onStep('Creando el curso…');
 const {id}=await read(db.from('courses').insert({title:plan.course.title,summary:plan.course.summary}).select('id').single());
 const done=[];
 try{
   await read(db.from('courses').update({intro_body:plan.course.intro_body,intro_video:plan.course.intro_video,passing_score:plan.course.passing_score,sequential:plan.course.sequential,module_order:plan.units.map(u=>u.name)}).eq('id',id));
   for(const u of plan.units){
     let position=0;
     for(const a of u.activities){
       onStep('Unidad «'+u.name+'»: '+a.title+' ('+(done.length+1)+' de '+plan.total+')');
       const base={course_id:id,module:u.name,title:a.title,body:a.body,position:position++,attachments:[]};
       if(a.kind==='lesson'||a.kind==='assignment'){
         await read(db.from('activities').insert({...base,kind:a.kind,blocks:a.blocks,body:a.body||blocksPlain(a.blocks)||a.title,video_gate:true}).select('id').single());
       }else if(a.kind==='video'){
         await read(db.from('activities').insert({...base,kind:a.resource.resource_provider==='youtube'?'video':'resource',...a.resource,video_gate:true}).select('id').single());
       }else{
         const aid=await read(db.rpc('publish_test',{cid:id,unit_name:u.name,heading:a.title,instructions:a.body,mode:a.kind,items:a.items}));
         if(a.settings)await read(db.from('activities').update(a.settings).eq('id',aid));
       }
       done.push(a.title);
     }
   }
 }catch(e){
   throw Error('Se creó el curso, pero falló una actividad: '+e.message+' Se cargaron '+done.length+' de '+plan.total+' actividades. Podés completar el resto desde el aula o borrar el curso e importarlo de nuevo.');
 }
 return id;
}
const blocksPlain=list=>{const out=[];const walk=l=>{for(const b of l){if(b.text)out.push(b.text);if(b.items)out.push(...b.items);if(b.prompt)out.push(b.prompt);for(const k of b.kids||[])walk(k)}};walk(list||[]);return out.join('\n').slice(0,4000)};

/** Panel «Importar un curso» para la pantalla de inicio del docente. */
export function importPanel(db,after){
 const wrap=box();wrap.classList.add('import-panel');
 wrap.append(el('p','Armá el curso completo en el «Diseñador de cursos» (unidades, lecciones, videos, tareas, autoevaluaciones y exámenes), exportalo y subí acá el archivo .json. Queda todo editable en el aula.','muted'));
 const file=el('input');file.type='file';file.accept='.json,application/json';file.id='import-file';
 const lab=el('label','Archivo del curso (.json)');lab.append(file);
 const paste=el('textarea');paste.id='import-text';paste.rows=3;paste.placeholder='…o pegá acá el contenido copiado desde el Diseñador de cursos';paste.setAttribute('aria-label','Contenido del curso para importar');
 const out=el('div',null,'import-result');out.setAttribute('aria-live','polite');
 let plan=null;
 const show=text=>{
   out.replaceChildren();plan=null;
   try{plan=parseCourse(text)}catch(e){out.append(el('p','✗ '+e.message,'import-error'));return}
   const counts={};for(const u of plan.units)for(const a of u.activities)counts[a.kind]=(counts[a.kind]||0)+1;
   const sum=card(el('h4','«'+plan.course.title+'»'),
     el('p',plan.units.length+(plan.units.length===1?' unidad':' unidades')+' · '+plan.total+' actividades · nota mínima '+plan.course.passing_score));
   const chips=el('div',null,'import-chips');for(const [k,n] of Object.entries(counts))chips.append(el('span',n+' '+(n>1?PLURAL[k]:KINDS[k].toLowerCase()),'import-chip'));
   const ol=el('ol',null,'import-units');for(const u of plan.units)ol.append(el('li',u.name+' — '+u.activities.length+(u.activities.length===1?' actividad':' actividades')));
   const status=el('p',null,'muted');
   const go=btn('Crear este curso',async()=>{
     go.disabled=true;
     try{const id=await createCourse(db,plan,t=>status.textContent=t);message('Curso «'+plan.course.title+'» importado.');await after(id)}
     catch(e){status.textContent='';out.append(el('p','✗ '+e.message,'import-error'));go.disabled=false}
   },'primary');
   sum.append(chips,ol,go,status);out.append(sum);
 };
 file.onchange=async()=>{const f=file.files[0];if(!f)return;if(f.size>5*1024*1024)return out.replaceChildren(el('p','✗ El archivo supera 5 MB.','import-error'));show(await f.text())};
 let t;paste.oninput=()=>{clearTimeout(t);t=setTimeout(()=>{if(paste.value.trim())show(paste.value)},300)};
 wrap.append(lab,paste,out);
 return wrap;
}
