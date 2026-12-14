// Vista previa local de los ejercicios con datos de ejemplo. Simula las RPC check_drill y evaluate_test.
import {practiceBoard,guidedQuiz,shuffle} from '../src/drills.js';

const latency=()=>new Promise(r=>setTimeout(r,180));
function drill(mode,title,body,pairs){
 const choices=shuffle(pairs.map(p=>p[1]));
 const questions=pairs.map(([prompt,answer,others])=>{
   const options=mode==='blanks'?shuffle([answer,...others]):choices;
   return {prompt,options,correct:options.indexOf(answer),explanation:answer};
 });
 return {id:mode,title,body,kind:'exercise',exercise_mode:mode,module:'Unidad 1',questions};
}
const samples=[
 drill('pairs','Vocabulario del proyecto','Uní cada concepto con su significado.',[
   ['Alcance','Lo que incluye y excluye el proyecto'],['Hito','Punto de control con fecha'],
   ['Riesgo','Evento incierto que afecta objetivos'],['Entregable','Resultado verificable'],['Stakeholder','Persona interesada en el resultado']]),
 drill('order','Ciclo de un proyecto','Armá la secuencia en el orden correcto.',[
   ['Paso 1','Definir objetivos'],['Paso 2','Planificar tareas'],['Paso 3','Ejecutar'],['Paso 4','Controlar avances'],['Paso 5','Cerrar y evaluar']]),
 drill('blanks','Frases clave','Elegí la ficha que completa cada frase.',[
   ['Un buen ___ define qué entra y qué queda afuera.','alcance',['riesgo','hito']],
   ['El ___ es una fecha clave para revisar el avance.','hito',['presupuesto','equipo']],
   ['Todo proyecto termina con una etapa de ___.','cierre',['inicio','compra']]]),
 {id:'quiz',title:'Repaso rápido',body:'Una pregunta por paso.',kind:'exercise',module:'Unidad 1',questions:[
   {prompt:'¿Qué describe mejor un entregable?',options:['Una reunión','Un resultado verificable','Una idea'],correct:1,explanation:'Un entregable se puede revisar y aprobar.'},
   {prompt:'¿Cuándo se identifican los riesgos?',options:['Solo al final','Durante todo el proyecto','Nunca'],correct:1,explanation:'Los riesgos se revisan de forma continua.'},
   {prompt:'¿Qué es un hito?',options:['Un punto de control','Un gasto','Un proveedor'],correct:0,explanation:'Marca un avance importante con fecha.'}]}
];
const labels={pairs:'Emparejar',order:'Ordenar',blanks:'Completar',quiz:'Opción múltiple'};
const saved=new Map();
let current=samples[0].id;
function evaluate(a,responses){
 const feedback=a.questions.map((q,i)=>({ok:responses[i]===q.correct,text:q.explanation}));
 return {score:Math.round(100*feedback.filter(f=>f.ok).length/feedback.length),feedback};
}
function show(){
 const a=samples.find(s=>s.id===current),reader=document.querySelector('#reader');
 const tabs=document.querySelector('#tabs');tabs.replaceChildren();
 for(const s of samples){const b=document.createElement('button');b.type='button';b.textContent=labels[s.id];b.setAttribute('aria-pressed',String(s.id===current));b.onclick=()=>{current=s.id;show()};tabs.append(b)}
 const small=document.createElement('small');small.className='eyebrow';small.textContent=a.module+'  /  Ejercicio';
 const h2=document.createElement('h2');h2.textContent=a.title;
 const p=document.createElement('p');p.className='activity-body';p.textContent=a.body;
 const board=a.exercise_mode?practiceBoard(a,{
   saved:saved.get(a.id),
   check:async(i,choice)=>{await latency();return a.questions[i].correct===choice},
   complete:async(responses,stats)=>{await latency();saved.set(a.id,{stats})},
   onReset:()=>saved.delete(a.id)
 }):guidedQuiz(a,{
   saved:saved.get(a.id),
   evaluate:async responses=>{await latency();const r=evaluate(a,responses);saved.set(a.id,r);return r},
   onReset:()=>saved.delete(a.id)
 });
 reader.replaceChildren(small,h2,p,board);
 reader.style.animation='none';void reader.offsetWidth;reader.style.animation='';
}
show();
