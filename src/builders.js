// Herramientas del docente para crear, editar y eliminar actividades.
// ctx = {db, course, items, unit, done(id)}  — done abre la actividad guardada (o ninguna) y vuelve a dibujar el aula.
import {el,box,card,fold,btn,field,form,read,localInput,toIso,upload,signed,fileName,message} from './ui.js';
import {parseResource,resourceLinks} from './resources.js';
import {drillNames,shuffle} from './drills.js';
import {readable,unitOrder} from './progress.js';
import {blockEditor,legacyBlocks,blocksText} from './blocks.js';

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
function common(ctx,a,kind,{body='Contenido o consigna',bodyRequired=true,blocks=null}={}){
 const fields=[unitField(ctx,a?.module||ctx.unit),field('title','Título','text',a?.title,{maxLength:160})];
 if(blocks){const w=el('div',null,'bx-field');w.append(el('span','Contenido','bx-field-label'),blocks.node);fields.push(w)}
 else fields.push(field('body',body,'textarea',a?.body,{required:bodyRequired}));
 if(kind==='assignment'||kind==='any'){
   const due=field('due_at','Fecha límite de entrega','datetime-local',localInput(a?.due_at),{required:false,hint:'Después de esta fecha no se aceptan entregas.'});
   if(kind==='any')due.dataset.only='assignment';
   fields.push(due);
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
   }catch(e){if(/blocks/.test(e.message||''))throw Error('Para guardar lecciones por bloques, corré la migración 016_lesson_blocks.sql en Supabase.');throw e}
 });
}

const imageOf=(ctx,file)=>file?.size?upload(ctx.db,'course-images',ctx.course.id,file,5):Promise.resolve(null);
/** Preguntas con respuesta correcta, solo docente. */
const loadItems=(ctx,a)=>read(ctx.db.rpc('test_items',{aid:a.id})).then(x=>x||[]);

function questionCard(i,q={}){
 const c=card(el('h3','Pregunta '+(i+1)),field('prompt'+i,'Enunciado','text',q.prompt||''),
   field('image'+i,q.image?'Reemplazar imagen':'Imagen (opcional)','file','',{accept:imageTypes}),
   field('options'+i,'Opciones (una por línea)','textarea',(q.options||[]).join('\n')),
   field('correct'+i,'Número de la opción correcta','number',q.correct!=null?q.correct+1:1,{min:1,max:8}),
   field('explanation'+i,'Explicación para la devolución','textarea',q.explanation||'',{required:false}));
 if(q.image){const keep=el('input');keep.type='hidden';keep.name='keepimg'+i;keep.value=q.image;c.append(keep,field('dropimg'+i,'Quitar imagen','checkbox',false))}
 const remove=el('button','Quitar pregunta','link-button danger');remove.type='button';
 remove.onclick=()=>{c.hidden=true;c.querySelectorAll('input,textarea').forEach(x=>{x.required=false;x.disabled=true})};
 c.append(remove);
 return c;
}
async function questionsFrom(ctx,v,count){
 const items=[];
 for(let i=0;i<count;i++){
   if(v['prompt'+i]==null)continue; // pregunta quitada
   const options=(v['options'+i]||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean),correct=Number(v['correct'+i])-1;
   if(options.length<2||options.length>8||correct<0||correct>=options.length)throw Error('Revisá las opciones de la pregunta '+(items.length+1)+'. Se admiten entre 2 y 8.');
   const image=(await imageOf(ctx,v['image'+i]))||(v['dropimg'+i]?null:v['keepimg'+i]||null);
   items.push({prompt:v['prompt'+i],options,correct,explanation:v['explanation'+i]||'',...(image?{image}:{})});
 }
 if(!items.length)throw Error('Dejá al menos una pregunta.');
 return items;
}

/** Nueva evaluación (con datos) o edición de sus preguntas (a). */
export function testBuilder(ctx,mode,a){
 const group=box();let count=0;
 const add=q=>{if(count>=30)return;group.append(questionCard(count++,q))};
 const more=btn('Agregar pregunta',()=>add());
 if(a){
   const f=form('',[el('p','Los cambios se aplican a quienes rindan desde ahora. Las notas ya registradas no se recalculan.','muted'),group,more],'Guardar preguntas',async v=>{
     await read(ctx.db.rpc('update_test',{aid:a.id,items:await questionsFrom(ctx,v,count)}));message('Preguntas actualizadas.');return ctx.done(a.id);
   });
   group.append(el('p','Cargando preguntas…','muted'));
   loadItems(ctx,a).then(list=>{group.replaceChildren();list.forEach(q=>add(q))}).catch(e=>group.replaceChildren(el('p',e.message,'muted')));
   return f;
 }
 add();
 return form('',[...common(ctx,null,mode,{body:'Instrucciones'}),group,more],'Publicar '+labels[mode].toLowerCase(),async v=>{
   const items=await questionsFrom(ctx,v,count);
   const id=await read(ctx.db.rpc('publish_test',{cid:ctx.course.id,unit_name:v.module,heading:v.title,instructions:v.body,mode,items}));
   const row=await rowFrom(ctx,v,mode,null);delete row.module;delete row.title;delete row.body;
   await read(ctx.db.from('activities').update(row).eq('id',id));
   return ctx.done(id);
 });
}

/** Ejercicio interactivo nuevo o edición de sus fichas (a). */
export function drillBuilder(ctx,a){
 const style=field('style','Dinámica','select',a?.exercise_mode||'pairs',{choices:[...Object.entries(drillNames),...(a?[]:[['quiz','Preguntas de opción múltiple']])]});
 if(a)style.querySelector('select').disabled=true;
 const panel=box(),select=style.querySelector('select');
 function paint(prefill=[]){
   const mode=select.value;
   if(mode==='quiz'){panel.replaceChildren(testBuilder(ctx,'exercise'));return}
   const rows=box();let count=0;
   function add(q={}){
     if(count===8)return;
     const i=count++,answer=q.options?.[q.correct]??'';
     const fields=mode==='pairs'?[field('p'+i,'Concepto','text',q.prompt||''),field('img'+i,q.image?'Reemplazar imagen':'Imagen del concepto (opcional)','file','',{accept:imageTypes}),field('a'+i,'Significado','text',answer)]:
       mode==='order'?[field('a'+i,'Paso '+count,'text',answer)]:
       [field('p'+i,'Frase con ___ en el espacio a completar','text',q.prompt||''),field('a'+i,'Respuesta correcta','text',answer),field('other'+i,'Otras opciones (una por línea)','textarea',(q.options||[]).filter(o=>o!==answer).join('\n'))];
     const row=box(...fields);row.className='drill-author-row';
     if(q.image){const keep=el('input');keep.type='hidden';keep.name='keepimg'+i;keep.value=q.image;row.append(keep)}
     rows.append(row);
   }
   if(prefill.length)prefill.forEach(q=>add(q));else{add();add()}
   const label=mode==='order'?'Agregar paso':mode==='pairs'?'Agregar par':'Agregar frase';
   const head=a?[el('p','Editá las fichas. Los cambios se aplican desde el próximo intento.','muted')]:(()=>{
     const f=common(ctx,null,'exercise',{body:'Consigna'});
     f[2].querySelector('textarea').value=mode==='pairs'?'Uní cada concepto con su significado.':mode==='order'?'Armá la secuencia en el orden correcto.':'Elegí la ficha que completa cada frase.';
     return f;
   })();
   panel.replaceChildren(form('',[...head,rows,btn(label,()=>add())],a?'Guardar fichas':'Publicar ejercicio',async v=>{
     const answers=Array.from({length:count},(_,i)=>(v['a'+i]||'').trim());
     if(answers.some(x=>!x))throw Error('Completá todas las fichas.');
     if(mode!=='blanks'&&new Set(answers).size!==count)throw Error('Cada ficha debe ser diferente.');
     const choices=shuffle(answers),items=[];
     for(const [i,answer] of answers.entries()){
       const prompt=mode==='order'?'Paso '+(i+1):(v['p'+i]||'').trim();
       if(mode==='blanks'&&!prompt.includes('___'))throw Error('Marcá el espacio con tres guiones bajos en cada frase.');
       const options=mode==='blanks'?shuffle([...new Set([answer,...(v['other'+i]||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean)])]):choices;
       if(options.length<2||options.length>8)throw Error('Usá entre dos y ocho opciones distintas.');
       const image=mode==='pairs'?(await imageOf(ctx,v['img'+i]))||v['keepimg'+i]||null:null;
       items.push({prompt,options,correct:options.indexOf(answer),explanation:mode==='blanks'?prompt.replace('___',answer):answer,...(image?{image}:{})});
     }
     if(a){await read(ctx.db.rpc('update_test',{aid:a.id,items,style:mode}));message('Ejercicio actualizado.');return ctx.done(a.id)}
     const id=await read(ctx.db.rpc('publish_drill',{cid:ctx.course.id,unit_name:v.module,heading:v.title,instructions:v.body,style:mode,items}));
     const row=await rowFrom(ctx,v,'exercise',null);delete row.module;delete row.title;delete row.body;
     await read(ctx.db.from('activities').update(row).eq('id',id));
     return ctx.done(id);
   }));
 }
 select.onchange=()=>paint();
 if(a){panel.append(el('p','Cargando fichas…','muted'));loadItems(ctx,a).then(list=>paint(list))}else paint();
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
 const current=a?resourceLinks(a).open:'';
 const fields=[...common(ctx,a,'video',{body:'Descripción',bodyRequired:false}),field('url','Enlace de YouTube o Google Drive','url',current)];
 return form('',[...fields,el('small','Los videos de YouTube se reproducen con controles del campus: no se pueden adelantar ni abrir en YouTube. En Drive, compartí el archivo con las personas que cursan.')],a?'Guardar material':'Agregar al curso',async v=>{
   const ref=parseResource(v.url),row={...await rowFrom(ctx,v,'video',a),...ref};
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
 const parts=[fold('Datos, fechas y adjuntos',base,true)];
 if(tests.includes(a.kind))parts.push(fold(a.exercise_mode?'Fichas del ejercicio':'Preguntas',a.exercise_mode?drillBuilder(ctx,a):testBuilder(ctx,a.kind,a)));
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
 const choice=field('type','Formato','select','lesson',{choices:kinds});
 const panel=box(),select=choice.querySelector('select');
 function paint(){
   const k=select.value;
   panel.replaceChildren(k==='lesson'?activityForm(ctx):k==='video'?linkBuilder(ctx):k==='cards'?cardsBuilder(ctx):k==='exercise'?drillBuilder(ctx):testBuilder(ctx,k));
 }
 select.onchange=paint;paint();
 return open?box(choice,panel):fold('＋ Agregar actividad',box(choice,panel));
}

export {fileName};
