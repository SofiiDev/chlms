import {answerField} from './questions.js';
import {label as setLabel} from './ui.js';
// Tablero de ejercicios interactivos: pares, secuencias y frases.
// No depende de Supabase: recibe `check` y `complete` desde la app, así se puede probar aislado (ver preview/).

export const drillNames={pairs:'Emparejar conceptos',order:'Ordenar pasos',blanks:'Completar con fichas',writing:'Escribir',pictures:'Elegir imágenes'};

export function shuffle(values){
 const result=Array.from(values);
 for(let i=result.length-1;i>0;i--){
   const j=Math.floor(Math.random()*(i+1));
   [result[i],result[j]]=[result[j],result[i]];
 }
 return result;
}

const calm=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease='cubic-bezier(.2,.8,.2,1)';
const wait=ms=>new Promise(r=>setTimeout(r,calm()?0:ms));

function h(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)setLabel(n,text);return n}

// Reproduce una animación CSS (shake, pop…) aunque ya se haya aplicado antes.
function play(node,cls,ms=600){
 return new Promise(resolve=>{
   if(!node||calm()){resolve();return}
   node.classList.remove(cls);void node.offsetWidth;node.classList.add(cls);
   setTimeout(()=>{node.classList.remove(cls);resolve()},ms);
 });
}

// FLIP: las fichas con el mismo data-key se deslizan desde su posición anterior a la nueva.
function flip(root,update){
 const before=new Map();
 if(!calm())for(const n of root.querySelectorAll('[data-key]'))before.set(n.dataset.key,n.getBoundingClientRect());
 update();
 if(calm())return;
 for(const n of root.querySelectorAll('[data-key]')){
   const old=before.get(n.dataset.key);
   if(!old){n.animate([{opacity:0,transform:'scale(.8) translateY(6px)'},{opacity:1,transform:'none'}],{duration:280,easing:ease});continue}
   const now=n.getBoundingClientRect(),dx=old.left-now.left,dy=old.top-now.top;
   if(Math.abs(dx)>1||Math.abs(dy)>1)n.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],{duration:420,easing:ease});
 }
}

function confetti(host){
 if(calm())return;
 const layer=h('div','confetti');layer.setAttribute('aria-hidden','true');
 const colors=['#c8ef82','#205748','#5c9a5f','#718dce','#3f9d8c','#ffd166'];
 for(let k=0;k<70;k++){
   const p=h('span');
   p.style.setProperty('--x',(Math.random()*100).toFixed(1)+'%');
   p.style.setProperty('--dx',(Math.random()*160-80).toFixed(0)+'px');
   p.style.setProperty('--r',(Math.random()*720-360).toFixed(0)+'deg');
   p.style.setProperty('--d',(1.4+Math.random()*1.2).toFixed(2)+'s');
   p.style.setProperty('--delay',(Math.random()*.35).toFixed(2)+'s');
   p.style.background=colors[k%colors.length];
   if(k%3===0)p.style.borderRadius='50%';
   layer.append(p);
 }
 host.append(layer);setTimeout(()=>layer.remove(),3200);
}

function clock(ms){const s=Math.max(1,Math.round(ms/1000));return s<60?s+' s':Math.floor(s/60)+' min '+String(s%60).padStart(2,'0')+' s'}

/**
 * @param a        actividad con questions y exercise_mode
 * @param check    (paso, opción) => Promise<boolean>
 * @param complete (respuestas, estadísticas) => Promise  — registra el avance
 * @param saved    {stats, celebrate} para mostrar el resumen al volver a renderizar
 * @param onReset  se llama al volver a practicar
 * @param review   {title, open} lección para repasar si hay errores
 * @param images   Map ruta → URL de las imágenes de las preguntas
 */
export function practiceBoard(a,{check,complete,saved,onReset,review,images=new Map()}){
 const qs=a.questions,mode=a.exercise_mode,total=qs.length;
 const area=h('section','practice-board');area.dataset.mode=mode;
 const head=h('div','drill-head'),title=h('span',null,drillNames[mode]),side=h('div','drill-side');
 const streakChip=h('span','streak'),count=h('strong','drill-count');
 side.append(streakChip,count);head.append(title,side);
 const meter=h('div','drill-meter'),fill=h('span');meter.append(fill);
 meter.setAttribute('role','progressbar');meter.setAttribute('aria-label','Avance del ejercicio');meter.setAttribute('aria-valuemin','0');meter.setAttribute('aria-valuemax',String(total));
 const panel=h('div','drill-panel'),notice=h('p','drill-feedback');notice.setAttribute('role','status');
 const reviewButton=reviewLink(review);
 area.append(head,meter,panel,notice,reviewButton);

 let picked,sequence,responses,phraseBank,leftOrder,bank,busy,streak,mistakes,started,pairColor;
 function reset(){
   picked=null;sequence=[];responses=Array(total).fill(null);phraseBank=[];busy=false;
   if(reviewButton)reviewButton.hidden=true;
   leftOrder=shuffle(qs.keys());bank=shuffle(qs[0].options.keys());
   streak=0;mistakes=0;started=Date.now();pairColor=new Map();
 }
 reset();

 const solved=()=>responses.filter(x=>x!==null).length;
 function note(text,tone){notice.textContent=text;notice.dataset.tone=tone||'';if(text)play(notice,'pop-in',300)}
 function meterTo(n){
   fill.style.width=(100*n/total)+'%';meter.setAttribute('aria-valuenow',String(n));count.textContent=n+' / '+total;
 }
 function hit(){
   streak++;
   setLabel(streakChip,streak>1?'⚡ Racha ×'+streak:'');streakChip.hidden=streak<2;
   if(streak>1)play(streakChip,'pop',450);
 }
 function miss(){
   streak=0;mistakes++;streakChip.hidden=true;
   if(reviewButton.hidden&&review){reviewButton.hidden=false;play(reviewButton,'pop-in',300)}
 }

 function tile(label,work,opts={}){
   const b=h('button','drill-tile');b.type='button';
   if(typeof label==='string')b.textContent=label;else b.append(...label);
   if(opts.key)b.dataset.key=opts.key;
   if(opts.selected!==undefined)b.setAttribute('aria-pressed',String(opts.selected));
   if(opts.aria)b.setAttribute('aria-label',opts.aria);
   if(opts.cls)b.classList.add(...opts.cls.split(' '));
   b.disabled=!!opts.disabled;
   b.onclick=async()=>{
     if(busy)return;busy=true;b.classList.add('thinking');
     try{await work(b)}catch(e){note(e.message||'No se pudo comprobar la respuesta.','retry')}
     finally{busy=false;b.classList.remove('thinking')}
   };
   return b;
 }
 const find=key=>panel.querySelector(`[data-key="${key}"]`);

 function draw(){
   meterTo(solved());panel.replaceChildren();
   if(mode==='pairs')drawPairs();else if(mode==='order')drawOrder();else drawBlanks();
 }
 const redraw=()=>flip(panel,draw);

 // ---------- Emparejar ----------
 function drawPairs(){
   const cols=h('div','pair-grid'),left=h('div','pair-col'),right=h('div','pair-col');
   left.append(h('h4',null,'Conceptos'));right.append(h('h4',null,'Significados'));
   for(const i of leftOrder){
     const done=responses[i]!==null;
     left.append(tile(withImage(qs[i],images),()=>choose('c',i),{key:'c'+i,disabled:done,selected:picked?.side==='c'&&picked.idx===i,cls:done?'matched pair-'+pairColor.get(i):''}));
   }
   for(const j of bank){
     const word=qs[0].options[j],owner=responses.findIndex((x,i)=>x!==null&&qs[i].options[x]===word);
     right.append(tile(word,()=>choose('m',j),{key:'m'+j,disabled:owner>=0,selected:picked?.side==='m'&&picked.idx===j,cls:owner>=0?'matched pair-'+pairColor.get(owner):''}));
   }
   cols.append(left,right);panel.append(cols);
 }
 async function choose(side,idx){
   if(!picked||picked.side===side){
     picked=picked?.side===side&&picked.idx===idx?null:{side,idx};
     note(picked?(side==='c'?'Ahora elegí su significado.':'Ahora elegí el concepto.'):'','');
     draw();return;
   }
   const i=side==='c'?idx:picked.idx,j=side==='m'?idx:picked.idx;
   const choice=qs[i].options.indexOf(qs[0].options[j]);
   const a1=find('c'+i),a2=find('m'+j);
   a1.setAttribute('aria-pressed','true');a2.setAttribute('aria-pressed','true');
   if(await check(i,choice)){
     responses[i]=choice;pairColor.set(i,pairColor.size%6);picked=null;hit();
     a1.classList.add('good');a2.classList.add('good');
     await Promise.all([play(a1,'pop',420),play(a2,'pop',420)]);
     note(streak>2?'¡Imparable! Seguí así.':'¡Par correcto!','good');
   }else{
     miss();a1.classList.add('bad');a2.classList.add('bad');
     await Promise.all([play(a1,'shake',480),play(a2,'shake',480)]);
     picked=null;note('Ese significado corresponde a otro concepto. Probá de nuevo.','retry');
   }
   redraw();await finishIfDone();
 }

 // ---------- Ordenar ----------
 let dragging=null;
 function drawOrder(){
   panel.append(h('h4',null,'Tu secuencia'));
   const slots=h('ol','sequence-slots');
   for(let i=0;i<total;i++){
     const li=h('li','slot');li.dataset.index=i;
     li.append(h('span','slot-number',String(i+1)));
     if(i<sequence.length){
       const j=sequence[i],word=qs[0].options[j];
       const t=tile(word,async()=>{sequence.splice(i,1);note('','');redraw()},{key:'t'+j,aria:'Quitar '+word+' del paso '+(i+1),cls:responses[0]!==null?'good':''});
       draggable(t,j);li.append(t);
     }else li.classList.add('empty');
     slots.append(li);
   }
   slots.ondragover=e=>{if(dragging!=null){e.preventDefault();mark(e)}};
   slots.ondragleave=()=>slots.querySelectorAll('.drop-here').forEach(n=>n.classList.remove('drop-here'));
   slots.ondrop=e=>{
     e.preventDefault();if(dragging==null)return;
     const target=e.target.closest('.slot'),at=target?Math.min(Number(target.dataset.index),sequence.length):sequence.length;
     const from=sequence.indexOf(dragging);
     if(from>=0)sequence.splice(from,1);
     sequence.splice(from>=0&&from<at?at-1:at,0,dragging);dragging=null;note('','');redraw();
   };
   const choices=h('div','word-bank');
   for(const j of bank){
     if(sequence.includes(j)){choices.append(h('span','ghost-tile',qs[0].options[j]));continue}
     const t=tile(qs[0].options[j],async()=>{sequence.push(j);note('','');redraw()},{key:'t'+j,aria:'Agregar '+qs[0].options[j]+' a la secuencia'});
     draggable(t,j);choices.append(t);
   }
   const verify=h('button','primary verify','Comprobar orden');verify.type='button';
   verify.disabled=sequence.length!==total;verify.onclick=()=>verifyOrder(verify);
   panel.append(slots,h('h4',null,'Fichas disponibles'),choices,verify);
 }
 function draggable(t,j){
   t.draggable=true;
   t.ondragstart=e=>{dragging=j;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(j));t.classList.add('lifted')};
   t.ondragend=()=>{dragging=null;t.classList.remove('lifted');panel.querySelectorAll('.drop-here').forEach(n=>n.classList.remove('drop-here'))};
 }
 function mark(e){
   const slot=e.target.closest('.slot');
   panel.querySelectorAll('.drop-here').forEach(n=>n!==slot&&n.classList.remove('drop-here'));
   slot?.classList.add('drop-here');
 }
 async function verifyOrder(button){
   if(busy)return;busy=true;button.disabled=true;button.classList.add('thinking');
   try{
     const submission=sequence.map((v,i)=>qs[i].options.indexOf(qs[0].options[v]));
     const checks=await Promise.all(submission.map((v,i)=>check(i,v)));
     const tiles=sequence.map(j=>find('t'+j));
     // Cascada: cada ficha se ilumina en orden hasta el primer error.
     for(const [i,ok] of checks.entries()){
       tiles[i].classList.add(ok?'good':'bad');
       if(!ok){await play(tiles[i],'shake',480);break}
       play(tiles[i],'pop',420);await wait(110);
     }
     if(checks.every(Boolean)){
       responses=submission;for(let k=0;k<total;k++)hit();
       note('¡Secuencia correcta!','good');meterTo(total);await wait(500);
     }else{
       miss();const first=checks.indexOf(false);await wait(250);
       sequence=sequence.slice(0,first);
       note('Los primeros '+first+' pasos están bien. Revisá el paso '+(first+1)+'.','retry');
       redraw();
     }
   }catch(e){note(e.message||'No se pudo comprobar el orden.','retry');button.disabled=false}
   finally{busy=false;button.classList.remove('thinking')}
   await finishIfDone();
 }

 // ---------- Completar frases ----------
 function drawBlanks(){
   const i=solved(),q=qs[i];
   if(!phraseBank[i])phraseBank[i]=shuffle(q.options.keys());
   const card=h('div','phrase-card');card.dataset.step=i;
   const [before,...rest]=q.prompt.split('___');
   const line=h('p','blank-prompt');
   const gap=h('span','blank');gap.dataset.key='gap'+i;gap.setAttribute('aria-label','espacio en blanco');
   line.append(before,gap,rest.join('___'));
   const choices=h('div','word-bank');
   for(const j of phraseBank[i])choices.append(tile(q.options[j],btn=>placeWord(i,j,btn,gap),{key:'w'+i+'-'+j}));
   card.append(h('small','phrase-step','Frase '+(i+1)+' de '+total),line,choices);
   panel.append(card);
 }
 async function placeWord(i,j,button,gap){
   const word=qs[i].options[j];
   if(await check(i,j)){
     hit();
     // La ficha viaja hasta el espacio en blanco.
     flip(panel,()=>{button.classList.add('good','placed');button.disabled=true;gap.replaceChildren(button);gap.classList.add('filled')});
     await wait(420);await play(gap,'pop',420);
     note('✓ '+qs[i].prompt.replace('___',word),'good');
     responses[i]=j;await wait(650);
     if(solved()<total){
       const card=panel.querySelector('.phrase-card');
       if(card&&!calm())await card.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translateX(-40px)'}],{duration:220,easing:'ease-in'}).finished;
       draw();
       const next=panel.querySelector('.phrase-card');
       next?.animate([{opacity:0,transform:'translateX(40px)'},{opacity:1,transform:'none'}],{duration:300,easing:ease});
       note('','');
     }else meterTo(total);
   }else{
     miss();button.classList.add('bad');
     await Promise.all([play(button,'shake',480),play(gap,'shake',480)]);
     button.classList.remove('bad');button.disabled=true;button.classList.add('discarded');
     note('Esa ficha no completa la frase. Probá otra.','retry');
   }
   await finishIfDone();
 }

 // ---------- Cierre ----------
 async function finishIfDone(){
   if(solved()<total)return;
   const stats={mistakes,ms:Date.now()-started,total};
   busy=true;note('Guardando tu avance…','');
   try{await complete([...responses],stats)}
   catch(e){busy=false;note(e.message||'No se pudo registrar el avance.','retry');retrySave(stats);return}
   if(area.isConnected)summary(stats,true);
 }
 function retrySave(stats){
   const b=h('button','primary','Reintentar guardado');b.type='button';
   b.onclick=async()=>{b.disabled=true;try{await complete([...responses],stats);if(area.isConnected)summary(stats,true)}catch(e){b.disabled=false;note(e.message,'retry')}};
   panel.append(b);
 }
 function summary(stats,celebrate){
   meterTo(total);streakChip.hidden=true;note('','');
   const accuracy=Math.max(0,Math.round(100*stats.total/(stats.total+stats.mistakes)));
   const stars=stats.mistakes===0?3:accuracy>=60?2:1;
   const box=h('div','drill-summary');
   const starRow=h('div','stars');starRow.setAttribute('aria-label',stars+' de 3 estrellas');
   for(let k=0;k<3;k++){const s=h('span',k<stars?'on':'','★');s.style.setProperty('--k',k);starRow.append(s)}
   const facts=h('dl','drill-stats');
   for(const [label,value] of [['Precisión',accuracy+' %'],['Errores',String(stats.mistakes)],['Tiempo',clock(stats.ms)]])facts.append(h('dt',null,label),h('dd',null,value));
   const again=h('button',null,'Volver a practicar');again.type='button';
   again.onclick=()=>{onReset?.();reset();note('','');panel.classList.remove('done');flip(panel,draw)};
   box.append(starRow,h('h3',null,stars===3?'¡Perfecto!':stars===2?'¡Muy bien!':'¡Ejercicio resuelto!'),
     h('p','muted',stars===3?'Resolviste todo sin errores.':'Practicá de nuevo para mejorar tu marca.'),facts,again);
   reviewButton.hidden=true;
   if(stats.mistakes&&review){const r=reviewLink(review);r.hidden=false;box.append(r)}
   panel.replaceChildren(box);panel.classList.add('done');
   if(celebrate){box.classList.add('rise');if(area.isConnected)confetti(area)}
 }

 if(saved?.stats){
   summary(saved.stats,!!saved.celebrate);
   // El confeti necesita el tablero en pantalla: se lanza al montarse, una sola vez.
   if(saved.celebrate){
     saved.celebrate=false;let tries=60;
     const launch=()=>{if(area.isConnected)confetti(area);else if(tries-->0)requestAnimationFrame(launch)};
     requestAnimationFrame(launch);
   }
 }else draw();
 return area;
}

/**
 * Ejercicio guiado de opción múltiple, una pregunta por paso.
 * @param evaluate (respuestas) => Promise<resultado|null>  — null si la app vuelve a renderizar
 * @param saved    resultado previo a mostrar
 */
export function guidedQuiz(a,{evaluate,saved,onReset,review,images=new Map(),pass=60}){
 const questions=a.questions,area=h('section','card guided');
 let position=0,responses=[],busy=false;
 const meter=h('div','drill-meter'),fill=h('span');meter.append(fill);meter.setAttribute('aria-hidden','true');
 const error=h('p','drill-error');error.setAttribute('role','status');
 area.setAttribute('aria-live','polite');
 function draw(){
   const question=questions[position],step=h('div','guided-step');
   fill.style.width=(100*position/questions.length)+'%';error.textContent='';
   step.append(h('small',null,'Paso '+(position+1)+' de '+questions.length));
   step.append(h('h3',null,question.prompt));
   async function submit(value,choice){
     if(busy)return;
     if(value==null||(question.type==='fill'&&value.some(x=>!x))){error.textContent='Completá la respuesta para avanzar.';return}
     busy=true;responses[position]=value;choice.classList.add('chosen');
     try{
       await wait(280);
       if(position+1<questions.length){position++;draw();return}
       fill.style.width='100%';
       const r=await evaluate([...responses]);
       if(r&&area.isConnected)result(r);
     }catch(e){error.textContent=e.message||'No se pudo comprobar.';choice.classList.remove('chosen')}
     finally{busy=false}
   }
   if(question.type==='fill'||question.option_images||question.type==='multi'){
     const field=answerField(question,{images});
     const next=h('button','primary',position+1===questions.length?'Comprobar':'Siguiente');
     next.type='button';next.onclick=()=>submit(field.get(),next);
     field.node.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();next.click()}};
     step.append(field.node,next);
   }else{
     const picture=images.get(question.image);
     if(picture){const img=h('img','question-image');img.src=picture;img.alt='';step.append(img)}
     for(const [index,option] of question.options.entries()){
       const choice=h('button','exercise-choice');choice.type='button';
       choice.append(h('span','choice-key',String.fromCharCode(65+index)),h('span',null,option));
       choice.onclick=()=>submit(index,choice);step.append(choice);
     }
   }
   area.replaceChildren(meter,step,error);
 }
 function result(r){
   const score=h('strong','score-value','0'),list=h('ol','feedback-list');
   r.feedback.forEach((item,i)=>{
     const li=h('li',item.ok?'ok':'review');li.style.setProperty('--i',i);
     const text=h('div');text.append(h('strong',null,questions[i].prompt),h('p',null,(item.ok?'Correcto. ':'Para revisar. ')+(item.text||'')));
     li.append(h('span','mark',item.ok?'✓':'✗'),text);list.append(li);
   });
   const ring=h('div','score-ring');ring.style.setProperty('--p',r.score);ring.append(score,h('small',null,'/ 100'));
   const top=h('div','result-head');top.append(ring,h('h3',null,r.score>=80?'¡Excelente!':r.score>=50?'Buen trabajo':'Seguí practicando'));
   const again=h('button',null,'Volver a practicar');again.type='button';
   again.onclick=()=>{onReset?.();position=0;responses=[];draw()};
   area.replaceChildren(top,list,again);
   if(r.feedback.some(f=>!f.ok)&&review){
     const hint=h('p','review-hint',r.score<pass?'Necesitás '+pass+' puntos para aprobar. Repasá la lección y volvé a intentarlo.':'Revisá los puntos marcados en la lección.');
     const link=reviewLink(review);link.hidden=false;area.insertBefore(hint,again);area.insertBefore(link,again);
   }
   if(r.score===100)requestAnimationFrame(()=>confetti(area));
   const start=performance.now();
   (function tick(t){const k=calm()?1:Math.min(1,(t-start)/900);score.textContent=String(Math.round(r.score*(1-Math.pow(1-k,3))));if(k<1)requestAnimationFrame(tick)})(start);
 }
 if(saved)result(saved);else draw();
 return area;
}

/** Botón "Repasar la lección" que lleva al material vinculado. */
export function reviewLink(review){
 const b=h('button','review-link');b.type='button';b.hidden=true;
 if(!review)return b;
 b.append(h('span','review-icon','↺'),h('span',null,'Repasar «'+review.title+'»'));
 b.onclick=()=>review.open();
 return b;
}

function withImage(q,images){
 const url=images.get(q.image);
 if(!url)return q.prompt;
 const img=h('img','tile-image');img.src=url;img.alt='';img.loading='lazy';
 return [img,h('span',null,q.prompt)];
}

/**
 * Mazo de tarjetas de estudio: frente (texto + imagen) y reverso. Se gira con clic, Espacio o Enter.
 * @param complete () => Promise  — marca la actividad como completada (opcional)
 */
export function cardDeck(a,{images=new Map(),complete,done=false}){
 const cards=a.cards||[],area=h('section','card-deck');
 let index=0,flipped=false;const seen=new Set();
 const stage=h('div','deck-stage'),dots=h('div','deck-dots'),controls=h('div','deck-controls'),footer=h('div','deck-footer');
 const prev=h('button',null,'← Anterior'),turn=h('button','primary','Girar tarjeta'),next=h('button',null,'Siguiente →');
 for(const b of [prev,turn,next])b.type='button';
 controls.append(prev,turn,next);area.append(stage,dots,controls,footer);
 area.tabIndex=0;area.setAttribute('aria-label','Tarjetas de estudio. Usá las flechas para avanzar y Espacio para girar.');
 function face(cls,text,image){
   const f=h('div','deck-face '+cls);
   const url=images.get(image);
   if(url){const img=h('img');img.src=url;img.alt='';f.append(img)}
   if(text)f.append(h('p',null,text));
   return f;
 }
 function draw(direction=0){
   const c=cards[index],flipper=h('button','deck-card');flipper.type='button';
   flipper.setAttribute('aria-label',flipped?'Reverso: '+c.back:'Frente: '+c.front+'. Tocá para girar.');
   const inner=h('div','deck-inner');if(flipped)inner.classList.add('flipped');
   inner.append(face('front',c.front,c.image),face('back',c.back,c.back_image));
   flipper.append(inner,h('span','deck-count',(index+1)+' / '+cards.length));
   flipper.onclick=toggle;
   stage.replaceChildren(flipper);
   if(direction&&!calm())flipper.animate([{opacity:0,transform:`translateX(${direction*60}px) rotate(${direction*4}deg)`},{opacity:1,transform:'none'}],{duration:320,easing:ease});
   dots.replaceChildren(...cards.map((_,k)=>{const d=h('span',k===index?'on':seen.has(k)?'seen':'');return d}));
   prev.disabled=index===0;next.disabled=index===cards.length-1;
   turn.textContent=flipped?'Ver frente':'Girar tarjeta';
   footer.replaceChildren();
   if(complete&&!done&&seen.size===cards.length){
     const finish=h('button','primary','Marcar como completada');finish.type='button';
     finish.onclick=async()=>{finish.disabled=true;try{await complete();done=true;confetti(area);draw()}catch(e){finish.disabled=false;footer.append(h('p','drill-error',e.message))}};
     footer.append(finish);
   }else if(done)footer.append(h('strong','deck-done','✓ Completada'));
   else if(complete)footer.append(h('small',null,'Girá todas las tarjetas para completar la actividad ('+seen.size+' / '+cards.length+').'));
 }
 function toggle(){
   flipped=!flipped;if(flipped)seen.add(index);
   const inner=stage.querySelector('.deck-inner');
   inner.classList.toggle('flipped',flipped);
   turn.textContent=flipped?'Ver frente':'Girar tarjeta';
   if(flipped&&seen.size===cards.length&&!footer.querySelector('button'))draw();
   else dots.children[index].className=flipped||seen.has(index)?'on':'on';
 }
 function go(step){const k=index+step;if(k<0||k>=cards.length)return;index=k;flipped=false;draw(step)}
 prev.onclick=()=>go(-1);next.onclick=()=>go(1);turn.onclick=toggle;
 area.onkeydown=e=>{if(e.key==='ArrowRight')go(1);else if(e.key==='ArrowLeft')go(-1);else if((e.key===' '||e.key==='Enter')&&e.target===area){e.preventDefault();toggle()}};
 if(!cards.length)area.append(h('p','muted','Este mazo no tiene tarjetas.'));else draw();
 return area;
}
