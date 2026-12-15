// Herramientas del docente para crear, editar y eliminar actividades.
// ctx = {db, course, items, unit, done(id)}  — done abre la actividad guardada (o ninguna) y vuelve a dibujar el aula.
import {el,box,card,fold,btn,field,form,read,localInput,toIso,upload,signed,fileName,message} from './ui.js';
import {parseResource,resourceLinks,clipMeta,formatTime} from './resources.js';
import {drillNames} from './drills.js';
import {drillEditor,exerciseMode} from './drill-editor.js';
import {readable,unitOrder} from './progress.js';
import {blockEditor,legacyBlocks,blocksText,newQuiz} from './blocks.js';
import {QUIZ,toItem,fromItem} from './questions.js';
import {rubricEditor,parseRubric} from './rubric.js';

export const labels={lesson:'Lección',assignment:'Tarea',video:'Video',resource:'Material de Drive',exam:'Examen',practice:'Autoevaluación',exercise:'Ejercicio',cards:'Tarjetas'};
export const symbols={lesson:'▤',assignment:'✎',video:'▷',resource:'▧',exam:'▦',practice:'◉',exercise:'◇',cards:'❏'};
const tests=['exam','practice','exercise'];
const imageTypes='image/png,image/jpeg,image/webp,image/gif';
const fileTypes='.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.png,.jpg,.jpeg,.webp,.gif,.mp3';
const many=v=>(Array.isArray(v)?v:[v]).filter(f=>f&&f.size);

function unitField(ctx,value){
 const f=field('module','Unidad','text',value||'Unidad 1',{maxLength:120});
 const list=el('datalist');list.id='units-'+Math.random().toString(36).slice(2);
 for(const u of unitOrder(ctx.course,ctx.items)){const o=el('option');o.value=u;list.append(o)}
 f.querySelector('input').setAttribute('list',list.id);f.append(list);return f;
}
function reviewField(ctx,a){
 const choices=[['','Automático: el material anterior de la unidad'],...ctx.items.filter(x=>readable(x.kind)&&x.id!==a?.id).map(x=>[x.id,x.module+' · '+x.title])];
 return field('review_id','Si responde mal, mandarlo a repasar','select',a?.review_id||'',{choices,required:false});
}
function scheduleField(a){
 return field('available_at','Publicar a partir de (opcional)','datetime-local',localInput(a?.available_at),{required:false,hint:'Hasta esa fecha queda oculta para el alumnado y aparece en el calendario.'});
}

/** Archivos descargables y videos de YouTube que acompañan a cualquier actividad. */
function attachmentsField(ctx,a){
 const wrap=card(el('h4','Archivos y videos adjuntos'));wrap.classList.add('attach-editor');
 const current=a?.attachments||[];
 const files=current.map((x,i)=>[x,i]).filter(([x])=>x.type==='file');
 if(files.length){
   const list=el('div',null,'attach-keep');
   for(const [x,i] of files)list.append(field('keepatt'+i,'📎 '+x.name+' (desmarcá para quitarlo)','checkbox',true));
   wrap.append(list);
 }
 wrap.append(field('att_files','Agregar archivos (PDF, Word, Excel, PowerPoint, imágenes… hasta 50 MB cada uno)','file','',{accept:fileTypes,multiple:true}),
   field('yt_links','Videos de YouTube (un enlace por línea)','textarea',current.filter(x=>x.type==='youtube').map(x=>'https://youtu.be/'+x.id).join('\n'),{required:false,placeholder:'https://www.youtube.com/watch?v=…'}));
 return wrap;
}
async function attachmentsFrom(ctx,v,a){
 const out=(a?.attachments||[]).filter((x,i)=>x.type==='file'&&v['keepatt'+i]);
 for(const f of many(v.att_files)){
   const path=await upload(ctx.db,'course-files',ctx.course.id,f,50);
   out.push({type:'file',path,name:f.name,size:f.size});
 }
 for(const line of (v.yt_links||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean)){
   const ref=parseResource(line);
   if(ref.resource_provider!=='youtube')throw Error('En «Videos de YouTube» solo van enlaces de YouTube: '+line);
   out.push({type:'youtube',id:ref.resource_id});
 }
 if(out.length>20)throw Error('Se admiten hasta 20 adjuntos por actividad.');
 return out;
}
function examFields(a){
 const box=card(el('h4','Condiciones del examen'));box.classList.add('exam-settings');
 box.append(
   field('time_limit','⏱ Tiempo para resolverlo (minutos, vacío = sin límite)','number',a?(a.time_limit??''):60,{required:false,min:1,max:600,hint:a&&!a.time_limit?'Este examen no tiene timer. Escribí los minutos para activarlo.':'El timer arranca cuando el estudiante comienza y sigue corriendo aunque cierre la página.'}),
   field('due_at','Cierre: no se puede comenzar después de esta fecha','datetime-local',localInput(a?.due_at),{required:false}),
   field('draw_count','🎲 Banco de preguntas: cuántas preguntas al azar recibe cada estudiante (vacío = todas)','number',a?.draw_count??'',{required:false,min:1,max:500,hint:'Cargá más preguntas de las que se toman: cada estudiante (y cada recuperatorio) recibe otra selección. Todas valen lo mismo.'}),
   field('retakes','Recuperatorios permitidos (0 a 5)','number',a?.retakes??0,{min:0,max:5,hint:'Cada recuperatorio muestra las preguntas y las opciones en otro orden. Se conserva la mejor nota.'}),
   field('retake_only_failed','Solo pueden recuperar quienes no aprobaron','checkbox',a?a.retake_only_failed!==false:true),
   field('max_incidents','Incidentes antes de entregar automáticamente (0 = solo registrar)','number',a?.max_incidents??3,{min:0,max:50}),
   field('shuffle_items','Mezclar preguntas y opciones para cada estudiante','checkbox',a?a.shuffle_items:true),
   field('require_fullscreen','Exigir pantalla completa','checkbox',a?a.require_fullscreen:false),
   field('lockdown','Ocultar las preguntas si sale del examen (otra pestaña, app o ventana) hasta que vuelva','checkbox',a?a.lockdown!==false:true),
   field('block_split','Exigir ventana maximizada (impide pantalla dividida o tener una IA al lado)','checkbox',a?a.block_split!==false:true),
   field('max_away_seconds','Segundos máximos fuera del examen antes de entregarlo solo (vacío = sin límite, 0 = tolerancia cero)','number',a?.max_away_seconds??'',{required:false,min:0,max:3600}),
   el('p','Ningún navegador puede impedir que alguien consulte un celular u otra computadora. Estas medidas dificultan usar otra app o una IA en el mismo equipo y dejan registro de cada salida.','muted'));
 return box;
}
/** Campos comunes a todas las actividades. */
// Instrucciones de evaluaciones: texto libre + indicaciones listas para sumar con un desplegable.
const HINTS=[
 ['Según el tipo de pregunta',[
   'Seleccione la respuesta correcta.',
   'Seleccione la o las respuestas correctas.',
   'Indique si cada afirmación es verdadera o falsa.',
   'Elija la imagen correcta.',
   'Complete la frase correctamente.'
 ]],
 ['Al responder',[
   'Lea atentamente cada pregunta antes de responder.',
   'Responda todas las preguntas.',
   'Las preguntas sin responder cuentan como incorrectas.',
   'Todas las preguntas valen lo mismo.',
   'En las preguntas para completar no importan mayúsculas ni tildes.',
   'Puede revisar y cambiar sus respuestas antes de entregar.',
   'Al terminar, presione «Entregar».'
 ]],
 ['Condiciones',[
   'Trabaje de forma individual.',
   'Puede usar material de consulta.',
   'No puede usar material de consulta.',
   'No salga de la pantalla del examen: las salidas quedan registradas.',
   'Si se le corta la conexión, vuelva a entrar: sus respuestas se guardan.'
 ]]
];
const TYPE_HINT={q1:0,qm:1,qtf:2,qimg:3,qfill:4};
/** Arma un texto de instrucciones según las preguntas cargadas y la configuración del examen. */
function suggestInstructions(types,f,kind){
 const lines=[],t=new Set(types||[]);
 for(const [k,i] of Object.entries(TYPE_HINT))if(t.has(k))lines.push(HINTS[0][1][i]);
 if(!lines.length)lines.push(HINTS[0][1][0]);
 lines.push('Lea atentamente cada pregunta antes de responder.');
 const e=f?.elements||{};
 if(kind==='exam'){
   const n=Number(e.time_limit?.value);if(n)lines.push('Tiene '+n+' minutos para resolverlo. El tiempo corre desde que comienza, aunque cierre la página.');
   const draw=Number(e.draw_count?.value);if(draw)lines.push('Cada estudiante recibe '+draw+' preguntas elegidas al azar.');
   lines.push('Las preguntas sin responder cuentan como incorrectas.');
   if(e.lockdown?.checked||e.require_fullscreen?.checked||Number(e.max_incidents?.value))lines.push('No salga de la pantalla del examen: las salidas quedan registradas.');
   const inc=Number(e.max_incidents?.value);if(inc)lines.push('Si sale '+inc+(inc===1?' vez':' veces')+', el examen se entrega automáticamente.');
   const r=Number(e.retakes?.value);if(r)lines.push('Si no aprueba, tiene '+r+(r===1?' recuperatorio':' recuperatorios')+'. Se conserva la mejor nota.');
 }else lines.push('Puede intentarlo las veces que quiera: se conserva la mejor nota.');
 if(t.has('qfill'))lines.push('En las preguntas para completar no importan mayúsculas ni tildes.');
 lines.push('Al terminar, presione «Entregar».');
 return lines.join('\n');
}
function instructionsField(ctx,a,kind,label){
 const wrap=el('div',null,'instr-field');
 const area=field('body',label,'textarea',a?.body,{required:true,maxLength:4000});
 const ta=area.querySelector('textarea');ta.rows=4;ta.placeholder='Escribí lo que quieras, o sumá indicaciones con el desplegable.';
 const tools=el('div',null,'instr-tools');
 const pick=el('select',null,'instr-pick');pick.setAttribute('aria-label','Agregar una indicación lista');
 const first=el('option','＋ Agregar una indicación…');first.value='';pick.append(first);
 for(const [g,list] of HINTS){const og=el('optgroup');og.label=g;for(const t of list){const o=el('option',t);o.value=t;og.append(o)}pick.append(og)}
 const add=text=>{const cur=ta.value.replace(/\s+$/,'');if(cur.split('\n').includes(text))return message('Esa indicación ya está.');ta.value=(cur?cur+'\n':'')+text;ta.dispatchEvent(new Event('input',{bubbles:true}));ta.focus()};
 pick.onchange=()=>{if(pick.value)add(pick.value);pick.value=''};
 const auto=el('button','✨ Armar según las preguntas y la configuración','instr-auto');auto.type='button';
 auto.onclick=()=>{
   const text=suggestInstructions(ctx.quizTypes?.(),wrap.closest('form'),kind);
   if(ta.value.trim()&&!confirm('¿Reemplazar las instrucciones actuales por las sugeridas?'))return;
   ta.value=text;ta.dispatchEvent(new Event('input',{bubbles:true}));
 };
 const clear=el('button','Borrar','link-button');clear.type='button';clear.onclick=()=>{ta.value='';ta.focus()};
 tools.append(pick,auto,clear);
 wrap.append(area,tools,el('small','Las indicaciones se pueden editar después de agregarlas.','hint'));
 return wrap;
}

function common(ctx,a,kind,{body='Contenido o consigna',bodyRequired=true,blocks=null}={}){
 const fields=[unitField(ctx,a?.module||ctx.unit),field('title','Título','text',a?.title,{maxLength:160})];
 if(blocks){const w=el('div',null,'bx-field');w.append(el('span','Contenido','bx-field-label'),blocks.node);fields.push(w)}
 else if(kind==='exam'||kind==='practice'||body==='Instrucciones')fields.push(instructionsField(ctx,a,kind,'Instrucciones'));
 else fields.push(field('body',body,'textarea',a?.body,{required:bodyRequired}));
 if(kind==='assignment'||kind==='any'){
   const due=field('due_at','Fecha límite de entrega','datetime-local',localInput(a?.due_at),{required:false,hint:'Después de esta fecha no se aceptan entregas.'});
   if(kind==='any')due.dataset.only='assignment';
   fields.push(due);
   const rubric=rubricEditor(a?.rubric);if(kind==='any')rubric.dataset.only='assignment';
   fields.push(rubric);
 }
 if(kind==='exam')fields.push(examFields(a));
 fields.push(scheduleField(a));
 if(tests.includes(kind))fields.push(reviewField(ctx,a));
 if(!tests.includes(kind))fields.push(field('video_gate','Exigir ver los videos completos (sin adelantar) para marcarla como completada','checkbox',a?a.video_gate:true));
 if(!blocks)fields.push(attachmentsField(ctx,a));
 return fields;
}
async function rowFrom(ctx,v,kind,a,blocks){
 const out={module:v.module.trim(),title:v.title.trim(),body:v.body??'',available_at:toIso(v.available_at),attachments:blocks?[]:await attachmentsFrom(ctx,v,a)};
 if(blocks){out.blocks=await blocks.value();out.body=blocksText(out.blocks)||out.title}
 if(kind==='assignment'||kind==='exam')out.due_at=toIso(v.due_at);
 // La rúbrica (migración 020) solo se envía si hay una o si la tarea ya tenía la columna.
 if(kind==='assignment'&&'rubric' in v){const r=parseRubric(v.rubric);if(r||(a&&'rubric' in a))out.rubric=r}
 if(kind==='exam'){
   out.time_limit=v.time_limit?Number(v.time_limit):null;out.max_incidents=Number(v.max_incidents||0);
   out.shuffle_items=!!v.shuffle_items;out.require_fullscreen=!!v.require_fullscreen;
   out.retakes=Number(v.retakes||0);out.draw_count=v.draw_count?Number(v.draw_count):null;out.retake_only_failed=!!v.retake_only_failed;
   out.lockdown=!!v.lockdown;out.block_split=!!v.block_split;out.max_away_seconds=v.max_away_seconds===''||v.max_away_seconds==null?null:Number(v.max_away_seconds);
 }
 if(tests.includes(kind))out.review_id=v.review_id||null;
 else out.video_gate=!!v.video_gate;
 return out;
}
const nextPosition=(ctx,module)=>Math.max(-1,...ctx.items.filter(x=>x.module===module).map(x=>x.position??0))+1;
async function insert(ctx,row){
 const created=await read(ctx.db.from('activities').insert({...row,course_id:ctx.course.id,position:nextPosition(ctx,row.module)}).select('id').single());
 return ctx.done(created.id);
}

/** Lección o tarea nueva, o edición de los datos de cualquier actividad. */
export function activityForm(ctx,a){
 const kind=a?.kind||'any';
 const blocks=!a||['lesson','assignment'].includes(a.kind)?blockEditor(ctx,a?(a.blocks||legacyBlocks(a)):[]):null;
 const fields=common(ctx,a,kind,{blocks});
 if(!a){
   const type=field('kind','Tipo','select','lesson',{choices:[['lesson','Lección'],['assignment','Tarea con entrega']]});
   fields.unshift(type);
   const sync=()=>{for(const f of fields)if(f.dataset?.only)f.hidden=type.querySelector('select').value!==f.dataset.only};
   type.querySelector('select').addEventListener('change',sync);queueMicrotask(sync);
 }
 return form('',fields,a?'Guardar cambios':'Crear actividad',async v=>{
   const k=a?.kind||v.kind,row=await rowFrom(ctx,v,k,a,blocks);
   try{
     if(a){await read(ctx.db.from('activities').update(row).eq('id',a.id));message('Cambios guardados.');return ctx.done(a.id)}
     return await insert(ctx,{...row,kind:k});
   }catch(e){if(/rubric/.test(e.message||''))throw Error('Para guardar rúbricas, corré la migración 020_enrolment_groups_rubrics.sql en Supabase.');if(/blocks/.test(e.message||''))throw Error('Para guardar lecciones por bloques, corré la migración 016_lesson_blocks.sql en Supabase.');throw e}
 });
}

const imageOf=(ctx,file)=>file?.size?upload(ctx.db,'course-images',ctx.course.id,file,5):Promise.resolve(null);
/** Preguntas con respuesta correcta, solo docente. */
const loadItems=(ctx,a)=>read(ctx.db.rpc('test_items',{aid:a.id})).then(x=>x||[]);

/** Nueva evaluación (con datos) o edición de sus preguntas (a): se arman con el editor de bloques, solo preguntas. */
export function testBuilder(ctx,mode,a){
 const slot=box();let editor=null;
 // El ejercicio guiado (una pregunta por paso) solo admite opción única y verdadero o falso.
 const kinds=mode==='exercise'?['q1','qtf']:null;
 const make=initial=>{editor=blockEditor(ctx,initial,{only:'quiz',kinds});slot.replaceChildren(editor.node)};
 ctx.quizTypes=()=>editor?.types()||[];
 const items=async()=>{if(!editor)throw Error('Esperá a que carguen las preguntas.');return (await editor.value()).filter(b=>QUIZ.has(b.t)).map((b,i)=>toItem(b,i+1))};
 const save=(rpc,args)=>read(ctx.db.rpc(rpc,args)).catch(e=>{if(args.items.some(q=>q.type!=='single'||q.option_images))throw Error(e.message+' · Si todavía no corriste la migración 018_question_types.sql en Supabase, corréla primero: sin ella solo se guardan preguntas de opción única.');throw e});
 if(a){
   slot.append(el('p','Cargando preguntas…','muted'));
   loadItems(ctx,a).then(list=>make(list.map((q,i)=>fromItem(q,'q'+i+'-'+Math.random().toString(36).slice(2,7))))).catch(e=>slot.replaceChildren(el('p',e.message,'muted')));
   return form('',[el('p','Los cambios se aplican a quienes rindan desde ahora. Las notas ya registradas no se recalculan.','muted'),slot],'Guardar preguntas',async()=>{
     await save('update_test',{aid:a.id,items:await items()});message('Preguntas actualizadas.');return ctx.done(a.id);
   });
 }
 make([newQuiz('q1')]);
 return form('',[...common(ctx,null,mode,{body:'Instrucciones'}),el('span','Preguntas','bx-field-label'),slot],'Publicar '+labels[mode].toLowerCase(),async v=>{
   const list=await items();
   const id=await save('publish_test',{cid:ctx.course.id,unit_name:v.module,heading:v.title,instructions:v.body,mode,items:list});
   const row=await rowFrom(ctx,v,mode,null);delete row.module;delete row.title;delete row.body;
   await read(ctx.db.from('activities').update(row).eq('id',id));
   return ctx.done(id);
 });
}

/** Ejercicio interactivo nuevo o edición de sus fichas (a). */
export function drillBuilder(ctx,a){
 const style=field('style','Dinámica','select',exerciseMode(a)||'pairs',{choices:Object.entries(drillNames)});
 if(a)style.querySelector('select').disabled=true;
 const panel=box(),select=style.querySelector('select'),drafts=new Map();
 function paint(prefill=[]){
   const mode=select.value;
   if(drafts.has(mode)){panel.replaceChildren(drafts.get(mode));return}
   const guided=['writing','pictures'].includes(mode);
   const editor=drillEditor(ctx,mode,prefill);
   const head=a?[]:common(ctx,null,'exercise',{body:'Consigna'});
   if(!a){
     head[2].querySelector('textarea').value=mode==='writing'?'Escribí las palabras que faltan.':mode==='pictures'?'Elegí la imagen correcta.':mode==='pairs'?'Uní cada concepto con su significado.':mode==='order'?'Armá la secuencia en el orden correcto.':'Elegí la ficha que completa cada frase.';
     const extras=head.splice(3);
     head.unshift(editor.node);
     head.push(fold('Fechas, repaso y adjuntos',box(...extras)));
   }else head.push(editor.node);
   const activity=form('',head,a?'Guardar fichas':'Publicar ejercicio',async v=>{
     const items=await editor.value();
     if(a){await read(ctx.db.rpc('update_test',{aid:a.id,items,style:guided?null:mode}));message('Ejercicio actualizado.');return ctx.done(a.id)}
     const row=await rowFrom(ctx,v,'exercise',null);
     const {module:unit_name,title:heading,body:instructions,...extras}=row;
     const id=await read(ctx.db.rpc(guided?'publish_test':'publish_drill',{cid:ctx.course.id,unit_name,heading,instructions,...(guided?{mode:'exercise'}:{style:mode}),items}));
     await read(ctx.db.from('activities').update(extras).eq('id',id));
     message('Ejercicio publicado en «'+unit_name+'».');
     return ctx.done(id,true);
   });
   activity.classList.add('drill-form');
   drafts.set(mode,activity);panel.replaceChildren(activity);
 }
 select.onchange=()=>{
   const title=panel.querySelector('[name=title]')?.value;
   const unit=panel.querySelector('[name=module]')?.value;
   paint();
   for(const [key,value] of [['title',title],['module',unit]]){
     const input=panel.querySelector('[name='+key+']');
     if(input&&value)input.value=value;
   }
 };
 if(a){
   panel.append(el('p','Cargando fichas…','muted'));
   loadItems(ctx,a).then(list=>paint(list)).catch(e=>panel.replaceChildren(el('p',e.message,'muted')));
 }else paint();
 return box(style,panel);
}

/** Mazo de tarjetas con imagen opcional en el frente. */
export function cardsBuilder(ctx,a){
 const rows=box();let count=0;
 const previews=a?signed(ctx.db,'course-images',a.cards.map(c=>c.image)):Promise.resolve(new Map());
 function add(c={}){
   if(count===60)return;
   const i=count++,row=card(el('h4','Tarjeta '+count),field('front'+i,'Frente (pregunta o concepto)','text',c.front||'',{maxLength:300}),
     field('image'+i,c.image?'Reemplazar imagen del frente':'Imagen del frente (opcional)','file','',{accept:imageTypes}),
     field('back'+i,'Reverso (respuesta)','textarea',c.back||'',{maxLength:1000}));
   row.classList.add('card-author');
   if(c.image){
     const keep=el('input');keep.type='hidden';keep.name='keep'+i;keep.value=c.image;row.append(keep);
     const thumb=el('img',null,'thumb');thumb.alt='';previews.then(m=>{thumb.src=m.get(c.image)||''});
     row.append(thumb,field('drop'+i,'Quitar imagen','checkbox',false));
   }
   const remove=el('button','Quitar tarjeta','link-button danger');remove.type='button';
   remove.onclick=()=>{row.hidden=true;row.querySelectorAll('input,textarea').forEach(x=>{if(x.name.startsWith('front')||x.name.startsWith('back'))x.value=''})};
   row.append(remove);rows.append(row);
 }
 for(const c of a?.cards||[{},{}])add(c);
 return form('',[...common(ctx,a,'cards',{body:'Descripción',bodyRequired:false}),rows,btn('Agregar tarjeta',()=>add())],a?'Guardar tarjetas':'Publicar tarjetas',async v=>{
   const cards=[];
   for(let i=0;i<count;i++){
     const front=(v['front'+i]||'').trim(),back=(v['back'+i]||'').trim();
     if(!front&&!back)continue;
     if(!front||!back)throw Error('Completá el frente y el reverso de la tarjeta '+(i+1)+'.');
     const image=(await imageOf(ctx,v['image'+i]))||(v['drop'+i]?null:v['keep'+i]||null);
     cards.push({front,back,...(image?{image}:{})});
   }
   if(!cards.length)throw Error('Agregá al menos una tarjeta.');
   const row={...await rowFrom(ctx,v,'cards',a),cards};
   if(a){await read(ctx.db.from('activities').update(row).eq('id',a.id));message('Tarjetas guardadas.');return ctx.done(a.id)}
   return insert(ctx,{...row,kind:'cards'});
 });
}

export function linkBuilder(ctx,a){
 const current=a?resourceLinks(a).open:'',clip=a?.resource_provider==='youtube'?a.resource_meta||{}:{};
 const clipBox=el('div',null,'clip-fields');
 clipBox.append(el('span','Tramo del video (opcional, solo YouTube)','bx-field-label'),
   field('clip_start','Desde','text',clip.start?formatTime(clip.start):'',{required:false,placeholder:'44:00'}),
   field('clip_end','Hasta','text',clip.end?formatTime(clip.end):'',{required:false,placeholder:'1:06:00'}),
   el('small','Para usar solo una parte de un video largo. El alumno ve únicamente ese tramo y se completa al llegar al final. Dejalo vacío para usar el video entero.','hint'));
 const fields=[...common(ctx,a,'video',{body:'Descripción',bodyRequired:false}),field('url','Enlace de YouTube o Google Drive','url',current),clipBox];
 return form('',[...fields,el('small','Los videos de YouTube se reproducen con controles del campus: no se pueden adelantar ni abrir en YouTube. En Drive, compartí el archivo con las personas que cursan.')],a?'Guardar material':'Agregar al curso',async v=>{
   const ref=parseResource(v.url);
   if(ref.resource_provider==='youtube'){
     const typed=(v.clip_start||'').trim()||(v.clip_end||'').trim();
     ref.resource_meta=typed?clipMeta(v.clip_start,v.clip_end):a?{}:ref.resource_meta;
   }
   const row={...await rowFrom(ctx,v,'video',a),...ref};
   if(a){
     if((a.kind==='video')!==(ref.resource_provider==='youtube'))throw Error('Para cambiar entre YouTube y Drive, agregá una actividad nueva.');
     await read(ctx.db.from('activities').update(row).eq('id',a.id));message('Material guardado.');return ctx.done(a.id);
   }
   return insert(ctx,{...row,kind:ref.resource_provider==='youtube'?'video':'resource'});
 });
}

/** Panel de edición completo de una actividad: datos, preguntas y eliminación. */
export function editor(ctx,a){
 const base=a.resource_provider?linkBuilder(ctx,a):a.kind==='cards'?cardsBuilder(ctx,a):activityForm(ctx,a);
 const mode=exerciseMode(a);
 const parts=[fold('Datos, fechas y adjuntos',base,!mode)];
 if(tests.includes(a.kind))parts.push(fold(mode?'Fichas del ejercicio':'Preguntas',mode?drillBuilder(ctx,a):testBuilder(ctx,a.kind,a),!!mode));
 const danger=card(el('p','Eliminar borra la actividad con sus entregas, notas e intentos. No se puede deshacer.','muted'),
   btn('Eliminar actividad',async()=>{
     if(prompt('Para confirmar, escribí ELIMINAR')!=='ELIMINAR')return;
     await read(ctx.db.from('activities').delete().eq('id',a.id));message('Actividad eliminada.');return ctx.done(null);
   },'danger-button'));
 danger.classList.add('danger-zone');
 parts.push(fold('Eliminar actividad',danger));
 return box(...parts);
}

export function creator(ctx,{open=false}={}){
 const kinds=[['lesson','Lección o tarea con entrega'],['video','Video de YouTube o material de Drive'],['cards','Tarjetas de estudio con imágenes'],['exercise','Ejercicio interactivo'],['practice','Autoevaluación'],['exam','Examen con tiempo']];
 const choice=field('type','Formato','select','exercise',{choices:kinds});
 const panel=box(),select=choice.querySelector('select');
 // Al alternar formatos en esta unidad se conservan las fichas en edición.
 let exercise;
 function paint(){
   const k=select.value;
   if(k==='exercise'){
     exercise??=drillBuilder(ctx);
     panel.replaceChildren(exercise);
   }else{
     panel.replaceChildren(k==='lesson'?activityForm(ctx):k==='video'?linkBuilder(ctx):k==='cards'?cardsBuilder(ctx):testBuilder(ctx,k));
   }
 }
 select.onchange=paint;paint();
 return open?box(choice,panel):fold('＋ Agregar actividad',box(choice,panel));
}

export {fileName};
