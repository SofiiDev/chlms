// Herramientas del docente para crear y editar actividades.
// ctx = {db, course, items, done(id)}  — done abre la actividad guardada y vuelve a dibujar el aula.
import {el,box,card,fold,btn,field,form,read,localInput,toIso,upload,signed,fileName} from './ui.js';
import {parseResource,resourceLinks} from './resources.js';
import {drillNames,shuffle} from './drills.js';
import {readable,unitOrder} from './progress.js';

export const labels={lesson:'Lección',assignment:'Tarea',video:'Video',resource:'Material de Drive',exam:'Examen',practice:'Autoevaluación',exercise:'Ejercicio',cards:'Tarjetas'};
export const symbols={lesson:'▤',assignment:'✎',video:'▷',resource:'▧',exam:'▦',practice:'◉',exercise:'◇',cards:'❏'};
const tests=['exam','practice','exercise'];
const imageTypes='image/png,image/jpeg,image/webp,image/gif';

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
/** Campos comunes a todas las actividades. */
function common(ctx,a,kind,{body='Contenido o consigna',bodyRequired=true}={}){
 const fields=[unitField(ctx,a?.module||ctx.unit),field('title','Título','text',a?.title,{maxLength:160}),field('body',body,'textarea',a?.body,{required:bodyRequired})];
 if(kind==='assignment'||kind==='any'){
   const due=field('due_at','Fecha de entrega','datetime-local',localInput(a?.due_at),{required:false});
   const files=field('accepts_files','Permitir adjuntar un archivo (PDF, Word, imagen, ZIP… hasta 20 MB)','checkbox',a?a.accepts_files:true);
   if(kind==='any'){due.dataset.only='assignment';files.dataset.only='assignment'}
   fields.push(due,files);
 }
 fields.push(scheduleField(a));
 if(tests.includes(kind))fields.push(reviewField(ctx,a));
 return fields;
}
function values(v,kind){
 const out={module:v.module.trim(),title:v.title.trim(),body:v.body??'',available_at:toIso(v.available_at)};
 if(kind==='assignment'){out.due_at=toIso(v.due_at);out.accepts_files=!!v.accepts_files}
 if(tests.includes(kind))out.review_id=v.review_id||null;
 return out;
}

/** Lección o tarea nueva, o edición de cualquier actividad sin contenido especial. */
export function activityForm(ctx,a){
 const kind=a?.kind||'any';
 const fields=common(ctx,a,kind);
 if(!a){
   const type=field('kind','Tipo','select','lesson',{choices:[['lesson','Lección'],['assignment','Tarea con entrega']]});
   fields.unshift(type);
   const sync=()=>{for(const f of fields)if(f.dataset?.only)f.hidden=type.querySelector('select').value!==f.dataset.only};
   type.querySelector('select').addEventListener('change',sync);queueMicrotask(sync);
 }
 return form('',fields,a?'Guardar cambios':'Crear actividad',async v=>{
   const k=a?.kind||v.kind,row=values(v,k);
   if(a){await read(ctx.db.from('activities').update(row).eq('id',a.id));return ctx.done(a.id)}
   const created=await read(ctx.db.from('activities').insert({...row,kind:k,course_id:ctx.course.id}).select('id').single());
   return ctx.done(created.id);
 });
}

async function after(ctx,id,v,kind){
 const extra=values(v,kind);delete extra.module;delete extra.title;delete extra.body;
 if(extra.available_at||extra.review_id)await read(ctx.db.from('activities').update(extra).eq('id',id));
 return ctx.done(id);
}
const imageOf=(ctx,file)=>upload(ctx.db,'course-images',ctx.course.id,file,5);

export function testBuilder(ctx,mode){
 const group=box();let count=0;
 function addQuestion(){
   if(count>=30)return;
   const i=count++;
   group.append(card(el('h3','Pregunta '+count),
     field('prompt'+i,'Enunciado'),field('image'+i,'Imagen (opcional)','file','',{accept:imageTypes}),
     field('options'+i,'Opciones (una por línea)','textarea'),
     field('correct'+i,'Número de la opción correcta','number','1',{min:1,max:8}),
     field('explanation'+i,'Explicación para la devolución','textarea')));
 }
 addQuestion();
 return form('',[...common(ctx,null,mode,{body:'Instrucciones'}),group,btn('Agregar pregunta',addQuestion)],'Publicar '+labels[mode].toLowerCase(),async v=>{
   const items=[];
   for(let i=0;i<count;i++){
     const options=v['options'+i].split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
     const correct=Number(v['correct'+i])-1;
     if(options.length<2||options.length>8||correct<0||correct>=options.length)throw Error('Revisá las opciones de la pregunta '+(i+1)+'. Se admiten entre 2 y 8.');
     const image=await imageOf(ctx,v['image'+i]);
     items.push({prompt:v['prompt'+i],options,correct,explanation:v['explanation'+i],...(image?{image}:{})});
   }
   const id=await read(ctx.db.rpc('publish_test',{cid:ctx.course.id,unit_name:v.module,heading:v.title,instructions:v.body,mode,items}));
   return after(ctx,id,v,mode);
 });
}

export function drillBuilder(ctx){
 const style=field('style','Dinámica','select','pairs',{choices:[...Object.entries(drillNames),['quiz','Preguntas de opción múltiple']]});
 const panel=box(),select=style.querySelector('select');
 function paint(){
   const mode=select.value;
   if(mode==='quiz'){panel.replaceChildren(testBuilder(ctx,'exercise'));return}
   const rows=box();let count=0;
   function add(){
     if(count===8)return;
     const i=count++;
     const fields=mode==='pairs'?[field('p'+i,'Concepto'),field('img'+i,'Imagen del concepto (opcional)','file','',{accept:imageTypes}),field('a'+i,'Significado')]:
       mode==='order'?[field('a'+i,'Paso '+count)]:
       [field('p'+i,'Frase con ___ en el espacio a completar'),field('a'+i,'Respuesta correcta'),field('other'+i,'Otras opciones (una por línea)','textarea')];
     const row=box(...fields);row.className='drill-author-row';rows.append(row);
   }
   add();add();
   const body=mode==='pairs'?'Uní cada concepto con su significado.':mode==='order'?'Armá la secuencia en el orden correcto.':'Elegí la ficha que completa cada frase.';
   const fields=common(ctx,null,'exercise',{body:'Consigna'});fields[2].querySelector('textarea').value=body;
   panel.replaceChildren(form('',[...fields,rows,btn(mode==='order'?'Agregar paso':mode==='pairs'?'Agregar par':'Agregar frase',add)],'Publicar ejercicio',async v=>{
     const answers=Array.from({length:count},(_,i)=>v['a'+i].trim());
     if(mode!=='blanks'&&new Set(answers).size!==count)throw Error('Cada ficha debe ser diferente.');
     const choices=shuffle(answers),items=[];
     for(const [i,answer] of answers.entries()){
       const prompt=mode==='order'?'Paso '+(i+1):v['p'+i].trim();
       if(mode==='blanks'&&!prompt.includes('___'))throw Error('Marcá el espacio con tres guiones bajos en cada frase.');
       const options=mode==='blanks'?shuffle([...new Set([answer,...(v['other'+i]||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean)])]):choices;
       if(options.length<2||options.length>8)throw Error('Usá entre dos y ocho opciones distintas.');
       const image=mode==='pairs'?await imageOf(ctx,v['img'+i]):null;
       items.push({prompt,options,correct:options.indexOf(answer),explanation:mode==='blanks'?prompt.replace('___',answer):answer,...(image?{image}:{})});
     }
     const id=await read(ctx.db.rpc('publish_drill',{cid:ctx.course.id,unit_name:v.module,heading:v.title,instructions:v.body,style:mode,items}));
     return after(ctx,id,v,'exercise');
   }));
 }
 select.onchange=paint;paint();return box(style,panel);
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
     const remove=field('drop'+i,'Quitar imagen','checkbox',false);row.append(thumb,remove);
   }
   rows.append(row);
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
   const row={...values(v,'cards'),cards};
   if(a){await read(ctx.db.from('activities').update(row).eq('id',a.id));return ctx.done(a.id)}
   const created=await read(ctx.db.from('activities').insert({...row,kind:'cards',course_id:ctx.course.id}).select('id').single());
   return ctx.done(created.id);
 });
}

export function linkBuilder(ctx,a){
 const current=a?resourceLinks(a).open:'';
 const fields=[...common(ctx,a,'video',{body:'Descripción',bodyRequired:false}),field('url','Enlace de YouTube o Google Drive','url',current)];
 return form('',[...fields,el('small','En Drive, compartí el archivo o la carpeta con las personas que cursan. El campus respeta esos permisos.')],a?'Guardar material':'Agregar al curso',async v=>{
   const ref=parseResource(v.url),row={...values(v,'video'),...ref};
   if(a){
     if((a.kind==='video')!==(ref.resource_provider==='youtube'))throw Error('Para cambiar entre YouTube y Drive, agregá una actividad nueva.');
     await read(ctx.db.from('activities').update(row).eq('id',a.id));return ctx.done(a.id);
   }
   const created=await read(ctx.db.from('activities').insert({...row,course_id:ctx.course.id,kind:ref.resource_provider==='youtube'?'video':'resource'}).select('id').single());
   return ctx.done(created.id);
 });
}

/** Formulario de edición adecuado para cada tipo de actividad. */
export function editor(ctx,a){
 if(a.resource_provider)return linkBuilder(ctx,a);
 if(a.kind==='cards')return cardsBuilder(ctx,a);
 return activityForm(ctx,a);
}

export function creator(ctx){
 const kinds=[['lesson','Lección o tarea con entrega'],['video','YouTube o Google Drive'],['cards','Tarjetas de estudio con imágenes'],['exercise','Ejercicio interactivo'],['practice','Autoevaluación'],['exam','Examen']];
 const choice=field('type','Formato','select','lesson',{choices:kinds});
 const panel=box(),select=choice.querySelector('select');
 function paint(){
   const k=select.value;
   panel.replaceChildren(k==='lesson'?activityForm(ctx):k==='video'?linkBuilder(ctx):k==='cards'?cardsBuilder(ctx):k==='exercise'?drillBuilder(ctx):testBuilder(ctx,k));
 }
 select.onchange=paint;paint();
 return fold('＋ Agregar actividad',box(choice,panel));
}

export {fileName};
