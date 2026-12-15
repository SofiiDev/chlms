// Rúbricas para tareas (migración 020): criterios con niveles y puntos. La nota es el porcentaje de puntos obtenidos.
import {el} from './ui.js';

const TEMPLATE=[
 {criterion:'Contenido',levels:[{label:'Insuficiente',points:0},{label:'Suficiente',points:5},{label:'Muy bueno',points:8},{label:'Excelente',points:10}]},
 {criterion:'Claridad y organización',levels:[{label:'Insuficiente',points:0},{label:'Suficiente',points:5},{label:'Muy bueno',points:8},{label:'Excelente',points:10}]}
];
const maxOf=c=>Math.max(0,...c.levels.map(l=>l.points));

/** Valida una rúbrica (de un formulario o de la base). Devuelve null si no hay criterios. */
export function parseRubric(raw){
 let list=raw;
 if(typeof raw==='string'){if(!raw.trim())return null;try{list=JSON.parse(raw)}catch{throw Error('La rúbrica no es válida.')}}
 if(!Array.isArray(list))return null;
 const out=[];
 for(const [i,c] of list.entries()){
   const criterion=String(c?.criterion||'').trim().slice(0,120);
   const levels=(Array.isArray(c?.levels)?c.levels:[]).map(l=>({label:String(l?.label||'').trim().slice(0,80),points:Number(l?.points)})).filter(l=>l.label);
   if(!criterion&&!levels.length)continue;
   if(!criterion)throw Error('El criterio '+(i+1)+' de la rúbrica no tiene nombre.');
   if(levels.length<2)throw Error('El criterio «'+criterion+'» necesita al menos dos niveles.');
   if(levels.length>6)throw Error('El criterio «'+criterion+'» admite hasta seis niveles.');
   if(levels.some(l=>!Number.isFinite(l.points)||l.points<0||l.points>100))throw Error('Los puntos de «'+criterion+'» tienen que ser números entre 0 y 100.');
   if(maxOf({levels})===0)throw Error('El criterio «'+criterion+'» necesita algún nivel con puntos.');
   out.push({criterion,levels});
 }
 if(out.length>12)throw Error('La rúbrica admite hasta 12 criterios.');
 return out.length?out:null;
}

/** Nota sobre 100 según los niveles elegidos (null si falta elegir alguno). */
export function rubricGrade(rubric,scores){
 if(!rubric?.length||!Array.isArray(scores)||rubric.some((_,i)=>scores[i]==null))return null;
 const total=rubric.reduce((t,c)=>t+maxOf(c),0);
 const got=rubric.reduce((t,c,i)=>t+(c.levels[scores[i]]?.points??0),0);
 return total?Math.round(got*100/total):0;
}

/** Editor de rúbrica para el formulario de la tarea: guarda el JSON en un campo oculto «rubric». */
export function rubricEditor(initial){
 let data=structuredClone(initial||[]);
 const wrap=el('div',null,'rb-editor'),hidden=el('input');hidden.type='hidden';hidden.name='rubric';
 const head=el('div',null,'rb-head');head.append(el('span','Rúbrica de corrección (opcional)','bx-field-label'));
 const hint=el('small','Si la tarea tiene rúbrica, el estudiante la ve antes de entregar y la nota se calcula con los niveles que elegís al corregir.','hint');
 const list=el('div',null,'rb-list');
 const sync=()=>{hidden.value=data.length?JSON.stringify(data):''};
 function draw(){
   list.replaceChildren();
   data.forEach((c,ci)=>{
     const box=el('fieldset',null,'rb-criterion');
     const name=el('input');name.value=c.criterion;name.maxLength=120;name.placeholder='Criterio (por ejemplo: Contenido)';name.setAttribute('aria-label','Nombre del criterio '+(ci+1));
     name.oninput=()=>{c.criterion=name.value;sync()};
     const top=el('div',null,'rb-top');
     const del=el('button','🗑 Quitar criterio','link-button');del.type='button';del.onclick=()=>{data.splice(ci,1);sync();draw()};
     top.append(name,del);box.append(top);
     c.levels.forEach((l,li)=>{
       const r=el('div',null,'rb-level'),lab=el('input'),pts=el('input');
       lab.value=l.label;lab.maxLength=80;lab.placeholder='Nivel';lab.setAttribute('aria-label','Nivel '+(li+1)+' de '+(c.criterion||'criterio '+(ci+1)));
       pts.type='number';pts.min='0';pts.max='100';pts.value=l.points;pts.setAttribute('aria-label','Puntos del nivel '+(li+1));
       lab.oninput=()=>{l.label=lab.value;sync()};pts.oninput=()=>{l.points=pts.value===''?NaN:Number(pts.value);sync()};
       const x=el('button','✕','link-button');x.type='button';x.setAttribute('aria-label','Quitar el nivel '+(li+1));x.onclick=()=>{c.levels.splice(li,1);sync();draw()};
       r.append(lab,pts,el('span','pts','muted'),x);box.append(r);
     });
     if(c.levels.length<6){const add=el('button','➕ Nivel','link-button');add.type='button';add.onclick=()=>{c.levels.push({label:'',points:0});sync();draw()};box.append(add)}
     list.append(box);
   });
 }
 const tools=el('div',null,'rb-tools');
 const addC=el('button','➕ Agregar criterio');addC.type='button';addC.onclick=()=>{if(data.length>=12)return;data.push({criterion:'',levels:[{label:'Insuficiente',points:0},{label:'Suficiente',points:5},{label:'Excelente',points:10}]});sync();draw();list.lastChild?.querySelector('input')?.focus()};
 const tpl=el('button','Usar plantilla');tpl.type='button';tpl.title='Dos criterios con cuatro niveles, para empezar';tpl.onclick=()=>{if(data.length&&!confirm('¿Reemplazar la rúbrica actual por la plantilla?'))return;data=structuredClone(TEMPLATE);sync();draw()};
 tools.append(addC,tpl);
 sync();draw();
 wrap.append(head,hint,list,tools,hidden);
 return wrap;
}

/** Tabla de la rúbrica. Con scores marca los niveles obtenidos; con onPick permite elegirlos (docente). */
export function rubricTable(rubric,scores=[],onPick=null){
 const wrap=el('div',null,'rb-table');
 rubric.forEach((c,ci)=>{
   const row=el('div',null,'rb-row');
   row.append(el('strong',c.criterion+' · hasta '+maxOf(c)+' pts','rb-name'));
   const opts=el('div',null,'rb-opts');
   if(onPick){opts.setAttribute('role','radiogroup');opts.setAttribute('aria-label',c.criterion)}
   c.levels.forEach((l,li)=>{
     const chosen=scores?.[ci]===li;
     const o=onPick?el('button',null,'rb-opt'):el('span',null,'rb-opt');
     o.append(el('span',l.label),el('small',l.points+' pts'));
     if(chosen)o.classList.add('on');
     if(onPick){o.type='button';o.setAttribute('role','radio');o.setAttribute('aria-checked',String(chosen));o.onclick=()=>onPick(ci,li)}
     opts.append(o);
   });
   row.append(opts);wrap.append(row);
 });
 return wrap;
}

/** Selector de niveles para corregir: devuelve el nodo y el estado de los niveles elegidos. */
export function rubricPicker(rubric,initial,onGrade){
 const scores=rubric.map((_,i)=>Number.isInteger(initial?.[i])?initial[i]:null);
 const slot=el('div',null,'rb-picker');
 const total=el('p',null,'rb-total');
 const draw=()=>{
   const g=rubricGrade(rubric,scores);
   slot.replaceChildren(rubricTable(rubric,scores,(ci,li)=>{scores[ci]=li;draw();const n=rubricGrade(rubric,scores);if(n!=null)onGrade(n)}),total);
   total.textContent=g==null?'Elegí un nivel en cada criterio para calcular la nota.':'Nota según la rúbrica: '+g+' / 100';
 };
 draw();
 return {node:slot,scores};
}
