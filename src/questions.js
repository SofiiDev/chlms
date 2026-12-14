// Preguntas: un solo modelo para lecciones (repaso), autoevaluaciones y exámenes.
// Bloque del editor ⇄ ítem del servidor ⇄ campo para responder.
import {el,read} from './ui.js';

/** Tipos de bloque que son preguntas. */
export const QUIZ=new Set(['q1','qm','qtf','qimg','qfill']);
export const QUIZ_TYPES={
 q1:{icon:'◉',label:'Opción única',make:()=>({prompt:'',image:null,options:[opt(),opt(),opt()],correct:[0],explanation:''})},
 qm:{icon:'☑',label:'Opción múltiple',make:()=>({prompt:'',image:null,options:[opt(),opt(),opt(),opt()],correct:[],explanation:''})},
 qtf:{icon:'✓✗',label:'Verdadero o falso',make:()=>({prompt:'',image:null,answer:true,explanation:''})},
 qimg:{icon:'🖼',label:'Elegir la imagen',make:()=>({prompt:'',image:null,options:[opt(),opt(),opt()],correct:[0],multi:false,explanation:''})},
 qfill:{icon:'▁',label:'Completar la frase',make:()=>({prompt:'Completá la frase.',text:'',image:null,explanation:''})}
};
function opt(){return {text:'',image:null}}

/** «La capital es [París / Paris].» → partes del texto y respuestas aceptadas por hueco. */
export function parseFill(text){
 const segments=[],answers=[];let rest=String(text||'');
 for(;;){
   const m=rest.match(/\[([^\]]*)\]/);
   if(!m){segments.push(rest);break}
   segments.push(rest.slice(0,m.index));
   answers.push(m[1].split('/').map(s=>s.trim()).filter(Boolean));
   rest=rest.slice(m.index+m[0].length);
 }
 return {segments,answers};
}
// Sin distinguir mayúsculas, espacios de más ni tildes (la ñ sí cuenta).
export const norm=s=>String(s??'').trim().replace(/\s+/g,' ').toLowerCase().replace(/[áéíóúüàèìòùâêîôûäëïö]/g,c=>'aeiouuaeiouaeiouaeio'['áéíóúüàèìòùâêîôûäëïö'.indexOf(c)]);

const TF=['Verdadero','Falso'];
/** Bloque → ítem completo (con la respuesta correcta) para guardar. Valida y explica qué falta. */
export function toItem(b,n=1){
 const fail=t=>{throw Error('Pregunta '+n+': '+t)};
 const prompt=(b.prompt||'').trim();
 if(!prompt)fail('escribí el enunciado.');
 const base={prompt,...(b.image?{image:b.image}:{}),explanation:(b.explanation||'').trim()};
 if(b.t==='qtf')return {...base,type:'single',options:TF,correct:b.answer?0:1};
 if(b.t==='qfill'){
   const {segments,answers}=parseFill(b.text);
   if(!answers.length)fail('marcá al menos un hueco poniendo la respuesta entre corchetes, por ejemplo [París].');
   if(answers.length>10)fail('se admiten hasta 10 huecos por frase.');
   if(answers.some(a=>!a.length))fail('hay un hueco vacío: escribí la respuesta dentro de los corchetes.');
   return {...base,type:'fill',segments,answers};
 }
 const options=b.options.filter(o=>o.text.trim()||o.image);
 if(options.length<2)fail('agregá al menos 2 opciones.');
 if(options.length>8)fail('se admiten hasta 8 opciones.');
 if(b.t==='qimg'&&options.some(o=>!o.image))fail('cada opción necesita su imagen.');
 const correct=b.correct.map(i=>options.indexOf(b.options[i])).filter(i=>i>=0).sort((x,y)=>x-y);
 const multi=b.t==='qm'||(b.t==='qimg'&&b.multi);
 if(!correct.length)fail(multi?'marcá cuáles son las opciones correctas.':'marcá cuál es la opción correcta.');
 const item={...base,type:multi?'multi':'single',options:options.map(o=>o.text.trim()),correct:multi?correct:correct[0]};
 if(options.some(o=>o.image))item.option_images=options.map(o=>o.image||null);
 return item;
}
/** Ítem guardado (con su respuesta) → bloque para editarlo. */
export function fromItem(q,id){
 const base={id,prompt:q.prompt||'',image:q.image||null,explanation:q.explanation||''};
 if(q.type==='fill'){
   let text='';q.segments.forEach((s,i)=>{text+=s;if(i<q.answers.length)text+='['+q.answers[i].join(' / ')+']'});
   return {...base,t:'qfill',text};
 }
 if(q.type!=='multi'&&q.options.length===2&&q.options[0]===TF[0]&&q.options[1]===TF[1]&&!q.option_images)return {...base,t:'qtf',answer:q.correct===0};
 const options=q.options.map((text,i)=>({text,image:q.option_images?.[i]||null}));
 const correct=q.type==='multi'?[...q.correct]:[q.correct];
 if(q.option_images?.some(Boolean))return {...base,t:'qimg',options,correct,multi:q.type==='multi'};
 return {...base,t:q.type==='multi'?'qm':'q1',options,correct};
}
/** Lo que ve quien responde (sin la respuesta). */
export function served(item){const {correct,answers,explanation,...q}=item;return q}
/** Corrección local (solo para preguntas de repaso dentro de una lección). */
export function isRight(item,r){
 if(r==null)return false;
 if(item.type==='fill')return item.answers.every((ok,i)=>ok.map(norm).includes(norm(r[i])));
 if(item.type==='multi')return JSON.stringify([...r].sort((x,y)=>x-y))===JSON.stringify(item.correct);
 return r===item.correct;
}
/** Texto de la respuesta correcta, para mostrar en el repaso. */
export function rightText(item){
 if(item.type==='fill')return item.answers.map(a=>a[0]).join(' · ');
 const name=i=>item.options[i]||('Imagen '+(i+1));
 return item.type==='multi'?item.correct.map(name).join(' · '):name(item.correct);
}
/** Rutas de imágenes de una lista de preguntas. */
export function questionPaths(list){
 const out=[];for(const q of list||[]){if(q.image)out.push(q.image);for(const p of q.option_images||[])if(p)out.push(p)}return out;
}

let uid=0;
/**
 * Campo para responder una pregunta servida.
 * order: orden de las opciones; value: respuesta guardada; onChange(v) con v=null si quedó sin responder.
 * Devuelve {node, get()}.
 */
export function answerField(q,{images=new Map(),order,value=null,onChange,legend}={}){
 const name='qa'+(++uid),set=el('fieldset',null,'q-field');
 const type=q.type||'single';
 if(legend)set.append(el('legend',legend));
 const pic=images.get(q.image);if(pic){const i=el('img',null,'question-image');i.src=pic;i.alt='';set.append(i)}
 let get;
 if(type==='fill'){
   const line=el('p',null,'q-fill'),inputs=[];
   q.segments.forEach((s,i)=>{
     if(s)line.append(document.createTextNode(s));
     if(i<q.segments.length-1){
       const x=el('input',null,'q-blank');x.type='text';x.maxLength=200;x.autocomplete='off';x.spellcheck=false;
       x.setAttribute('aria-label','Hueco '+(i+1));x.value=value?.[i]??'';
       x.oninput=()=>onChange?.(get());inputs.push(x);line.append(x);
     }
   });
   set.append(line);
   get=()=>{const v=inputs.map(x=>x.value.trim());return v.some(Boolean)?v:null};
 }else{
   const multi=type==='multi',tiles=!!q.option_images?.some(Boolean);
   if(multi)set.append(el('small','Puede haber más de una respuesta correcta: marcá todas.','q-hint'));
   const list=el('div',null,tiles?'q-tiles':'q-options'),boxes=[];
   for(const i of order||q.options.map((_,k)=>k)){
     const label=el('label',null,tiles?'q-tile':'option'),x=el('input');
     x.type=multi?'checkbox':'radio';x.name=name;x.value=i;
     x.checked=multi?(value||[]).includes(i):value===i;
     x.onchange=()=>onChange?.(get());boxes.push(x);
     label.append(x);
     const src=images.get(q.option_images?.[i]);
     if(tiles){const im=el('img');im.src=src||'';im.alt=q.options[i]||('Imagen '+(boxes.length));label.append(im)}
     if(q.options[i])label.append(el('span',q.options[i]));
     list.append(label);
   }
   set.append(list);
   get=()=>{const on=boxes.filter(x=>x.checked).map(x=>Number(x.value));return multi?(on.length?on.sort((x,y)=>x-y):null):(on.length?on[0]:null)};
 }
 return {node:set,get};
}

/** Corrige en el servidor (todos los tipos de pregunta). Si falta la migración 018 y son de opción única, usa la versión anterior. */
export async function evaluate(db,aid,responses,name){
 try{return await read(db.rpc('evaluate_answers',{aid,answers:responses,display_name:name}))}
 catch(e){
   if(!/evaluate_answers|function|schema cache/i.test(e.message))throw e;
   if(responses.some(x=>x!=null&&typeof x!=='number'))throw Error('Falta correr la migración 018_question_types.sql en Supabase para corregir este tipo de preguntas.');
   return read(db.rpc('evaluate_test',{aid,responses:responses.map(x=>x??-1),display_name:name}));
 }
}
