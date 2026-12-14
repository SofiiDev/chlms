import {el,box,btn,signed,upload} from './ui.js';
import {isRight,rightText} from './questions.js';
import {guidedQuiz,practiceBoard,shuffle,drillNames} from './drills.js';

const hints={
 writing:'Escribí el texto y las respuestas en su lugar. Al practicar, el alumno verá los huecos vacíos.',
 pictures:'Armá una pregunta con dos a ocho imágenes y marcá la respuesta correcta.',
 pairs:'Escribí cada concepto frente a su significado. Al practicar se mezclan las dos columnas.',
 order:'Armá la secuencia correcta. Arrastrá los pasos o usá las flechas para moverlos.',
 blanks:'Escribí la frase alrededor de la ficha verde. Agregá otras opciones para que el alumno elija.'
};
const nouns={pictures:'pregunta',writing:'frase',pairs:'par',order:'paso',blanks:'frase'};

function tile(label,value='',max=500){
 const input=el('textarea',null,'drill-tile');
 input.rows=1;input.maxLength=max;input.value=value;input.placeholder=label;
 input.setAttribute('aria-label',label);
 return input;
}
function control(label,aria,work){
 const b=btn(label,work,'da-control');b.title=aria;b.setAttribute('aria-label',aria);return b;
}
function text(field){return field.value.trim()}

export function drillEditor(ctx,mode,initial=[]){
 const root=box(),board=el('section',null,'practice-board da-board');
 const head=el('div',null,'drill-head'),total=el('strong');
 head.append(el('span',drillNames[mode]),total);
 const rows=el(mode==='order'?'ol':'div',null,mode==='order'?'sequence-slots':'da-rows');
 const add=btn('＋ Agregar '+nouns[mode],()=>append());
 const test=btn('Probar como alumno',preview,'da-test');
 const actions=el('div',null,'da-actions');actions.append(add,test);
 const error=el('p',null,'da-error');error.setAttribute('role','alert');
 const trial=box();
 board.append(head,el('p',hints[mode],'muted'));
 if(mode==='pairs'){
   const labels=el('div',null,'da-pair');
   labels.append(el('strong','Conceptos'),el('strong','Significados'));board.append(labels);
 }
 board.append(rows,actions,error);root.append(board,trial);
 const entries=[];
 const guided=['writing','pictures'].includes(mode);
 const min=guided||mode==='blanks'?1:2;
 let dragging=null;
 function refresh(){
   total.textContent=entries.length+' / 8';
   add.disabled=entries.length>=8;
   entries.forEach((entry,i)=>{
     entry.remove.disabled=entries.length<=min;
     entry.remove.setAttribute('aria-label','Quitar '+nouns[mode]+' '+(i+1));
     entry.node.setAttribute('aria-label',nouns[mode]+' '+(i+1));
     if(entry.number){
       entry.number.textContent=i+1;
       entry.up.disabled=i===0;entry.down.disabled=i===entries.length-1;
       entry.answer.setAttribute('aria-label','Paso '+(i+1));
       entry.answer.placeholder='Paso '+(i+1);
     }
   });
 }
 function move(entry,index){
   entries.splice(entries.indexOf(entry),1);entries.splice(index,0,entry);
   rows.replaceChildren(...entries.map(x=>x.node));refresh();entry.answer.focus();
 }
 function append(q={}){
   if(entries.length>=8)return;
   const answer=tile(mode==='pairs'?'Significado':mode==='order'?'Paso':'Respuesta correcta',q.options?.[q.correct]??'');
   const node=el(mode==='order'?'li':'div',null,mode==='order'?'slot':mode==='pairs'?'da-pair':'phrase-card');
   const entry={node,answer,image:q.image};
   const remove=control('×','Quitar '+nouns[mode],()=>{
     if(entries.length<=min)return;
     entries.splice(entries.indexOf(entry),1);node.remove();refresh();
   });
   entry.remove=remove;
   if(guided){
     const top=el('div',null,'drill-head');top.append(el('strong',drillNames[mode]),remove);node.append(top);
     entry.read=mode==='writing'?writing(node,q):pictures(ctx,node,q,error);
   }else if(mode==='pairs'){
     const concept=tile('Concepto',q.prompt,2000);entry.concept=concept;
     const left=box(concept),right=box(answer);
     const img=el('img',null,'tile-image');img.alt='Imagen del concepto';img.hidden=true;
     const file=el('input');file.type='file';file.accept='image/png,image/jpeg,image/webp,image/gif';file.hidden=true;
     const pick=btn('＋ Imagen',()=>file.click(),'da-control');
     const clear=control('×','Quitar imagen',()=>{entry.image=null;file.value='';showImage('')});
     function showImage(url){
       img.hidden=clear.hidden=!url;pick.textContent=url?'Cambiar imagen':'＋ Imagen';
       if(url)img.src=url;else img.removeAttribute('src');
     }
     showImage('');entry.file=file;entry.img=img;
     if(q.image)signed(ctx.db,'course-images',[q.image]).then(urls=>{
       if(entry.image&&!file.files.length)showImage(urls.get(q.image));
     }).catch(()=>{error.textContent='No se pudo cargar la imagen guardada.'});
     file.onchange=()=>{
       const selected=file.files[0];if(!selected)return;
       if(selected.size>5*1048576||!file.accept.split(',').includes(selected.type)){
         file.value='';error.textContent='Elegí una imagen PNG, JPEG, WebP o GIF de hasta 5 MB.';
         return;
       }
       const reader=new FileReader();
       reader.onload=()=>{if(file.files[0]===selected)showImage(reader.result)};
       reader.readAsDataURL(selected);
     };
     left.prepend(img);left.append(file,pick,clear);node.append(left,right,remove);
   }else if(mode==='order'){
     entry.number=el('span',null,'slot-number');
     entry.up=control('↑','Subir paso',()=>move(entry,entries.indexOf(entry)-1));
     entry.down=control('↓','Bajar paso',()=>move(entry,entries.indexOf(entry)+1));
     const handle=el('span','⠿','da-grip');handle.draggable=true;handle.title='Arrastrar paso';
     handle.ondragstart=e=>{dragging=entry;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',answer.value)};
     handle.ondragend=()=>{dragging=null;node.classList.remove('drop-here')};
     node.ondragover=e=>{if(dragging){e.preventDefault();node.classList.add('drop-here')}};
     node.ondragleave=()=>node.classList.remove('drop-here');
     node.ondrop=e=>{
       if(!dragging)return;
       e.preventDefault();node.classList.remove('drop-here');
       move(dragging,entries.indexOf(entry));dragging=null;
     };
     node.append(handle,entry.number,answer,entry.up,entry.down,remove);
   }else{
     const [before,...after]=(q.prompt||'').split('___');
     entry.before=tile('Inicio de la frase',before.trimEnd(),2000);
     entry.after=tile('Final de la frase',after.join('___').trimStart(),2000);
     entry.prefix=before&&!/\s$/.test(before)?'':' ';
     entry.suffix=after.length&&after[0]&&!/^\s/.test(after[0])?'':' ';
     answer.classList.add('good');
     const line=el('div',null,'da-sentence');
     line.append(entry.before,answer,entry.after);
     const bank=el('div',null,'word-bank');
     const extra=btn('＋ Opción',()=>option(''),'da-control');
     entry.options=[];
     function option(value){
       const input=tile('Otra opción',value);
       const wrap=box(input,control('×','Quitar opción',()=>{
         entry.options.splice(entry.options.indexOf(input),1);wrap.remove();extra.disabled=false;
       }));
       entry.options.push(input);bank.append(wrap);extra.disabled=entry.options.length>=7;
     }
     (q.options?q.options.filter((_,i)=>i!==Number(q.correct)):['']).forEach(option);
     const top=el('div',null,'drill-head');top.append(el('small','La ficha verde es la respuesta correcta'),remove);
     node.append(top,line,el('small','Otras fichas'),bank,extra);
   }
   entries.push(entry);rows.append(node);refresh();
 }
 if(initial.length)initial.forEach(append);else for(let i=0;i<min;i++)append();

 function build(){
   if(guided)return entries.map(e=>e.read());
   const answers=entries.map(e=>text(e.answer));
   if(answers.some(x=>!x))throw Error('Completá las fichas antes de continuar.');
   if(mode!=='blanks'&&new Set(answers).size!==answers.length)throw Error('Cada ficha de respuesta debe ser diferente.');
   if(entries.length<min)throw Error('Agregá al menos '+min+' fichas.');
   const shared=shuffle(answers);
   return entries.map((entry,i)=>{
     const answer=answers[i];
     let prompt='Paso '+(i+1),options=shared;
     if(mode==='pairs'){
       prompt=text(entry.concept);
       if(!prompt)throw Error('Falta el concepto del par '+(i+1)+'.');
     }else if(mode==='blanks'){
       const before=text(entry.before),after=text(entry.after);
       if(!before&&!after)throw Error('Completá el texto de la frase '+(i+1)+'.');
       if(before.includes('___')||after.includes('___'))throw Error('Usá la ficha verde para marcar el espacio de la frase '+(i+1)+'.');
       prompt=(before?before+entry.prefix:'')+'___'+(after?(/^[.,!?;:]/.test(after)?'':entry.suffix)+after:'');
       options=shuffle([answer,...entry.options.map(text).filter(Boolean)]);
       if(options.length<2||new Set(options).size!==options.length)throw Error('Agregá opciones distintas de la respuesta en la frase '+(i+1)+'.');
     }
     if(prompt.length>2000)throw Error('El texto de la ficha '+(i+1)+' supera los 2000 caracteres.');
     return {prompt,options,correct:options.indexOf(answer),explanation:mode==='blanks'?prompt.replace('___',()=>answer):answer};
   });
 }
 async function preview(){
   error.textContent='';
   let questions;
   try{questions=build()}catch(e){error.textContent=e.message;return}
   const images=new Map();
   if(mode==='pictures'){
     for(const q of questions){
       q.option_images=await Promise.all(q.option_images.map(async file=>{
         if(typeof file==='string'){
           const urls=await signed(ctx.db,'course-images',[file]);images.set(file,urls.get(file));return file;
         }
         const key=crypto.randomUUID();
         const src=await new Promise((resolve,reject)=>{
           const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(file);
         });
         images.set(key,src);return key;
       }));
     }
   }
   entries.forEach((e,i)=>{
     if(e.img&&!e.img.hidden){questions[i].image='local-'+i;images.set(questions[i].image,e.img.src)}
   });
   const back=btn('← Volver a editar',()=>{
     trial.replaceChildren();board.hidden=false;test.focus();
   });
   const game=guided?guidedQuiz({questions},{images,evaluate:responses=>{
     const feedback=questions.map((q,i)=>({ok:isRight(q,responses[i]),text:q.explanation||rightText(q)}));
     return {feedback,score:Math.round(100*feedback.filter(f=>f.ok).length/questions.length)};
   }}):practiceBoard({exercise_mode:mode,questions},{
     images,check:(i,j)=>questions[i].correct===j,complete:()=>{}
   });
   board.hidden=true;
   trial.replaceChildren(back,el('small','Prueba local · No guarda notas, intentos ni XP.'),game);
   back.focus();
 }
 return {node:root,async value(){
   const items=build();
   for(const q of items){
     if(!q.option_images)continue;
     for(const [i,file] of q.option_images.entries()){
       if(typeof file!=='string')q.option_images[i]=await upload(ctx.db,'course-images',ctx.course.id,file,5);
     }
   }
   const pictures=entries.map(e=>({file:e.file?.files[0],image:e.image}));
   for(const [i,{file,image}] of pictures.entries()){
     const path=file?await upload(ctx.db,'course-images',ctx.course.id,file,5):image;
     if(path)items[i].image=path;
   }
   return items;
 }};
}
function writing(node,q){
 const prompt=tile('Consigna de escritura',q.prompt||'Completá la frase.',2000);
 const line=el('div',null,'da-sentence');
 const start=tile('Inicio de la frase',q.segments?.[0]??'',2000);
 line.append(start);
 const gaps=[];
 const more=btn('＋ Agregar hueco',()=>gap(),'da-control');
 function gap(answers=[],after=''){
   const input=tile('Respuesta aceptada',answers.join('\n'),2010);input.classList.add('good');
   const tail=tile('Texto siguiente',after,2000);
   const pair={input,tail};gaps.push(pair);
   const remove=control('×','Quitar hueco',()=>{
     if(gaps.length<=1)return;
     const at=gaps.indexOf(pair);
     (at?gaps[at-1].tail:start).value+=tail.value;
     gaps.splice(at,1);wrap.remove();tail.remove();more.disabled=false;gaps[0].remove.disabled=gaps.length===1;
   });
   pair.remove=remove;gaps[0].remove.disabled=gaps.length===1;
   const wrap=box(input,remove);wrap.className='da-gap';
   line.append(wrap,tail);more.disabled=gaps.length>=10;
 }
 (q.answers||[[]]).forEach((answers,i)=>gap(answers,q.segments?.[i+1]));
 node.append(prompt,line,el('small','Cada ficha verde se convierte en un espacio para escribir. Podés aceptar varias respuestas, una por línea.'),more);
 return ()=>{
   if(!text(prompt))throw Error('Escribí la consigna.');
   const segments=[start.value,...gaps.map(g=>g.tail.value)];
   const answers=gaps.map(g=>g.input.value.split('\n').map(x=>x.trim()).filter(Boolean));
   if(answers.some(group=>!group.length||group.length>10||group.some(v=>v.length>200)))throw Error('Cada hueco admite entre 1 y 10 respuestas de hasta 200 caracteres.');
   return {type:'fill',prompt:text(prompt),segments,answers,explanation:q.explanation||''};
 };
}

function pictures(ctx,node,q,error){
 const prompt=tile('Pregunta sobre las imágenes',q.prompt,2000);
 const grid=el('div',null,'q-tiles'),options=[];
 const add=btn('＋ Agregar imagen',()=>append(),'da-control');
 const group='choice-'+crypto.randomUUID();
 function append(path=null,label='',correct=false){
   const card=el('div',null,'q-tile');
   const radio=el('input');radio.type='radio';radio.name=group;radio.checked=correct;
   radio.setAttribute('aria-label','Marcar imagen correcta');
   const image=el('img');image.alt='Opción';image.hidden=true;
   const file=el('input');file.type='file';file.accept='image/jpeg,image/png,image/webp,image/gif';file.hidden=true;
   const pick=btn('Elegir archivo',()=>file.click(),'da-pick');
   const caption=tile('Descripción opcional',label);
   const option={path,radio,caption,image};options.push(option);
   function show(url){image.src=url;image.hidden=false;pick.textContent='Cambiar imagen'}
   if(path)signed(ctx.db,'course-images',[path]).then(urls=>{
     if(!option.file&&urls.get(path))show(urls.get(path));
   }).catch(()=>{error.textContent='No se pudo cargar una imagen guardada.'});
   file.onchange=()=>{
     const selected=file.files[0];if(!selected)return;
     if(!file.accept.split(',').includes(selected.type)||selected.size>5242880){
       file.value='';error.textContent='Usá PNG, JPEG, WebP o GIF de hasta 5 MB.';return;
     }
     const reader=new FileReader();
     reader.onload=()=>{
       if(file.files[0]!==selected)return;
       option.file=selected;show(reader.result);error.textContent='';
     };
     reader.readAsDataURL(selected);
   };
   const remove=btn('Quitar imagen',()=>{
     if(options.length<=2){error.textContent='Usá al menos dos imágenes.';return}
     options.splice(options.indexOf(option),1);card.remove();add.disabled=false;
   },'da-control');
   image.onclick=()=>radio.click();
   card.append(image,radio,file,pick,caption,remove);grid.append(card);add.disabled=options.length>=8;
 }
 (q.option_images||[null,null]).forEach((path,i)=>append(path,q.options?.[i],q.correct===i));
 node.append(prompt,el('small','Seleccioná la imagen correcta tocándola o marcando su círculo.'),grid,add);
 return ()=>{
   if(!text(prompt))throw Error('Escribí la pregunta sobre las imágenes.');
   if(options.some(o=>!o.path&&!o.file))throw Error('Elegí un archivo para cada imagen.');
   const correct=options.findIndex(o=>o.radio.checked);
   if(correct<0)throw Error('Marcá la imagen correcta.');
   return {prompt:text(prompt),options:options.map(o=>text(o.caption)),correct,explanation:q.explanation||'',
     option_images:options.map(o=>o.file||o.path)};
 };
}

export function exerciseMode(a){
 if(a?.kind!=='exercise')return null;
 if(a.exercise_mode)return a.exercise_mode;
 if(!a.questions?.length)return null;
 if(a.questions.every(q=>q.type==='fill'&&!q.image))return 'writing';
 if(a.questions.every(q=>q.option_images?.length&&q.option_images.every(Boolean)&&q.type!=='multi'&&!q.image))return 'pictures';
 return null;
}
