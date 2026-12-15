// Lecciones armadas con bloques: editor del docente (arrastrar y soltar, con bloques dentro de
// secciones, columnas y desplegables) y la vista del alumnado. Todo se dibuja sin innerHTML.
import {el,upload,signed,message,label as setLabel} from './ui.js';
import {parseResource,resourceLinks} from './resources.js';
import {ICONS,COLORS,icon,badge,colorOf} from './icons.js';
import {askAI} from './ai.js';
import {QUIZ,QUIZ_TYPES,toItem,served,answerField,isRight,rightText} from './questions.js';

export const TYPES={
 h:{icon:'H',label:'Título',group:'Texto',make:()=>({text:'',level:2})},
 p:{icon:'¶',label:'Párrafo',group:'Texto',make:()=>({text:''})},
 list:{icon:'☰',label:'Lista',group:'Texto',make:()=>({items:[''],ordered:false})},
 note:{icon:'💡',label:'Destacado',group:'Texto',make:()=>({tone:'info',text:''})},
 quote:{icon:'❝',label:'Cita',group:'Texto',make:()=>({text:''})},
 img:{icon:'🖼',label:'Imagen',group:'Multimedia',make:()=>({path:null,alt:'',caption:''})},
 yt:{icon:'▶',label:'Video',group:'Multimedia',make:()=>({vid:null})},
 file:{icon:'📎',label:'Archivo',group:'Multimedia',make:()=>({path:null,name:'',size:0})},
 drive:{icon:'📄',label:'Documento de Drive',group:'Multimedia',make:()=>({ref:null,title:''})},
 link:{icon:'🔗',label:'Enlace',group:'Multimedia',make:()=>({url:'',label:''})},
 section:{icon:'▭',label:'Sección',group:'Estructura',box:true,make:()=>({title:'',kids:[[]],icon:null,color:'teal',label:''})},
 cols:{icon:'▥',label:'Columnas',group:'Estructura',box:true,make:()=>({kids:[[],[]]})},
 toggle:{icon:'▸',label:'Desplegable',group:'Estructura',box:true,make:()=>({title:'',kids:[[]],icon:null,color:'teal',label:''})},
 hr:{icon:'—',label:'Separador',group:'Estructura',make:()=>({})},
 ...Object.fromEntries(Object.entries(QUIZ_TYPES).map(([k,v])=>[k,{...v,group:'Preguntas'}]))
};
const TONES={info:['💡','Para tener en cuenta'],tip:['✅','Consejo'],warn:['⚠️','Atención']};
const MAX_DEPTH=3,MAX_BLOCKS=300;
const uid=()=>Math.random().toString(36).slice(2,10);
const newBlock=t=>({id:uid(),t,...TYPES[t].make()});
export const newQuiz=newBlock;
/**
 * Bloques que vienen de un archivo importado → bloques del editor.
 * Se reconstruye cada bloque solo con los campos conocidos y con límites; las imágenes y archivos
 * (que necesitan subirse) no se importan. Lanza un error claro si algo no es válido.
 */
export function sanitizeBlocks(raw,where='Contenido'){
 if(raw==null)return [];
 if(!Array.isArray(raw))throw Error(where+': el contenido tiene que ser una lista de bloques.');
 let n=0;
 const s=(v,max)=>typeof v==='string'?v.slice(0,max):'';
 const one=(b,depth)=>{
   if(++n>MAX_BLOCKS)throw Error(where+': se admiten hasta '+MAX_BLOCKS+' bloques.');
   if(!b||typeof b!=='object')return null;
   const t=b.t;
   switch(t){
     case 'h':return {t,text:s(b.text,500),level:b.level===3?3:2};
     case 'p':return {t,text:s(b.text,5000)};
     case 'quote':return {t,text:s(b.text,2000)};
     case 'note':return {t,text:s(b.text,2000),tone:TONES[b.tone]?b.tone:'info'};
     case 'list':return {t,items:(Array.isArray(b.items)?b.items:[]).slice(0,60).map(x=>s(x,500)),ordered:!!b.ordered};
     case 'hr':return {t};
     case 'link':return {t,url:s(b.url,1000),label:s(b.label,200)};
     case 'yt':{
       const src=typeof b.vid==='string'&&/^[\w-]{11}$/.test(b.vid)?b.vid:null;
       if(src)return {t,vid:src};
       const r=parseResource(String(b.url||''));if(r.resource_provider!=='youtube')throw Error(where+': el video tiene que ser de YouTube.');
       return {t,vid:r.resource_id};
     }
     case 'section':case 'toggle':case 'cols':{
       if(depth>=MAX_DEPTH)throw Error(where+': hay secciones dentro de secciones demasiado profundas.');
       const kids=(Array.isArray(b.kids)?b.kids:[]).slice(0,t==='cols'?3:1).map(k=>(Array.isArray(k)?k:[]).map(x=>one(x,depth+1)).filter(Boolean));
       if(t==='cols'){while(kids.length<2)kids.push([]);return {t,kids}}
       if(!kids.length)kids.push([]);
       return {t,kids,title:s(b.title,160),label:s(b.label,60),icon:ICONS[b.icon]?b.icon:null,color:COLORS[b.color]?b.color:'teal'};
     }
     case 'q1':case 'qm':{
       const options=(Array.isArray(b.options)?b.options:[]).slice(0,8).map(o=>({text:s(typeof o==='string'?o:o?.text,500),image:null}));
       const correct=[...new Set((Array.isArray(b.correct)?b.correct:[b.correct]).filter(i=>Number.isInteger(i)&&i>=0&&i<options.length))];
       return {t,prompt:s(b.prompt,2000),image:null,options,correct:t==='q1'?correct.slice(0,1):correct,explanation:s(b.explanation,2000)};
     }
     case 'qtf':return {t,prompt:s(b.prompt,2000),image:null,answer:b.answer!==false,explanation:s(b.explanation,2000)};
     case 'qfill':return {t,prompt:s(b.prompt,2000)||'Completá la frase.',text:s(b.text,2000),image:null,explanation:s(b.explanation,2000)};
     default:throw Error(where+': tipo de bloque no admitido ('+String(t).slice(0,20)+'). Las imágenes y archivos se agregan después desde el aula.');
   }
 };
 const tree=raw.map(b=>one(b,0)).filter(Boolean);
 walk(tree,b=>b.id=uid());
 try{return clean(tree)}catch(e){throw Error(where+': '+e.message)}
}
/** Bloques que devuelve la IA → bloques del editor (solo tipos simples, con límites). */
export function fromAI(raw){
 const out=[];
 for(const x of (raw||[]).slice(0,40)){
   const text=String(x?.text??'').slice(0,8000);
   if(x?.type==='h'&&text.trim())out.push({...newBlock('h'),text:text.slice(0,200)});
   else if(x?.type==='p'&&text.trim())out.push({...newBlock('p'),text});
   else if(x?.type==='quote'&&text.trim())out.push({...newBlock('quote'),text});
   else if(x?.type==='note'&&text.trim())out.push({...newBlock('note'),tone:['info','tip','warn'].includes(x.tone)?x.tone:'info',text});
   else if(x?.type==='list'){const items=(x.items||[]).map(s=>String(s).slice(0,1000)).filter(s=>s.trim());if(items.length)out.push({...newBlock('list'),items,ordered:!!x.ordered})}
 }
 return out;
}
const themed=(k,color)=>({...newBlock('section'),icon:k,color});
const height=b=>TYPES[b.t]?.box?1+Math.max(0,...b.kids.flat().map(height)):0;
const walk=(list,fn)=>{for(const b of list){fn(b);if(b.kids)for(const k of b.kids)walk(k,fn)}};
const count=list=>{let n=0;walk(list,()=>n++);return n};
const clone=b=>{const c=structuredClone(b);walk([c],x=>x.id=uid());return c};

/** Pasa una lección vieja (texto + adjuntos) a bloques. */
export function legacyBlocks(a){
 const out=[];
 for(const part of String(a?.body||'').split(/\n\s*\n/).map(s=>s.trim()).filter(Boolean))out.push({...newBlock('p'),text:part});
 for(const x of a?.attachments||[]){
   if(x.type==='youtube')out.push({...newBlock('yt'),vid:x.id});
   if(x.type==='file')out.push({...newBlock('file'),path:x.path,name:x.name,size:x.size||0});
 }
 return out;
}
/** Texto plano de la lección (se guarda en «body» para búsquedas y avisos). */
export function blocksText(list){
 const out=[];
 walk(list,b=>{const t=QUIZ.has(b.t)?b.prompt:b.t==='list'?b.items.join('\n'):b.text??b.title??b.caption??b.label??'';if(t&&t.trim())out.push(t.trim())});
 return out.join('\n\n').slice(0,20000);
}
/** Rutas de almacenamiento usadas por la lección. */
export function blockPaths(list){
 const images=[],files=[];
 walk(list||[],b=>{if(QUIZ.has(b.t)){if(b.image)images.push(b.image);for(const o of b.options||[])if(o.image)images.push(o.image)}if(b.t==='img'&&b.path)images.push(b.path);if(b.t==='file'&&b.path)files.push(b.path)});
 return {images,files};
}
/** Quita bloques vacíos y valida antes de guardar. */
function clean(list,count={n:0}){
 const out=[];
 for(const b of list){
   if(QUIZ.has(b.t)){
     const blank=!b.prompt?.trim()&&!(b.options||[]).some(o=>o.text.trim()||o.image)&&!(b.text||'').trim();
     if(blank)continue;
     toItem(b,++count.n);out.push(b);continue;
   }
   if(b.kids){b.kids=b.kids.map(k=>clean(k,count));if(b.t!=='cols'&&!b.kids[0].length&&!b.title?.trim())continue;if(b.t==='cols'&&b.kids.every(k=>!k.length))continue;out.push(b);continue}
   if(b.t==='list'){b.items=b.items.map(s=>s.trim()).filter(Boolean);if(!b.items.length)continue}
   if(['h','p','note','quote'].includes(b.t)&&!b.text.trim())continue;
   if(b.t==='img'&&!b.path)continue;
   if(b.t==='file'&&!b.path)continue;
   if(b.t==='yt'&&!b.vid)continue;
   if(b.t==='drive'&&!b.ref)continue;
   if(b.t==='link'){if(!b.url.trim())continue;let u;try{u=new URL(b.url.trim())}catch{throw Error('El enlace «'+b.url+'» no es válido.')}if(!/^https?:$/.test(u.protocol))throw Error('Los enlaces tienen que empezar con https://');b.url=u.href}
   out.push(b);
 }
 return out;
}

// ---------- Texto con **negrita** y *cursiva* ----------
function rich(text,tag='p',cls){
 const n=el(tag,null,cls);
 for(const part of String(text).split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/)){
   if(/^\*\*[^*]+\*\*$/.test(part))n.append(el('strong',part.slice(2,-2)));
   else if(/^\*[^*]+\*$/.test(part))n.append(el('em',part.slice(1,-1)));
   else if(part)n.append(document.createTextNode(part));
 }
 return n;
}
const sizeText=s=>!s?'':s<1048576?Math.max(1,Math.round(s/1024))+' KB':(s/1048576).toFixed(1)+' MB';
const fileIcon=name=>{const e=(name.split('.').pop()||'').toLowerCase();return e==='pdf'?'📕':['doc','docx'].includes(e)?'📘':['xls','xlsx','csv'].includes(e)?'📗':['ppt','pptx'].includes(e)?'📙':'📎'};

/** Dibuja la lección para el alumnado. video(id) devuelve el reproductor protegido. */
export function renderBlocks(list,{images=new Map(),files=new Map(),video,drive}={}){
 const root=el('div',null,'lesson-blocks');
 const draw=(items,into)=>{for(const b of items){const n=one(b);if(n)into.append(n)}};
 function one(b){
   switch(b.t){
     case 'h':return el(b.level===3?'h4':'h3',b.text,'bx-h');
     case 'p':{const w=el('div',null,'bx-p');for(const part of b.text.split(/\n\s*\n/))w.append(rich(part));return w}
     case 'list':{const l=el(b.ordered?'ol':'ul',null,'bx-list-view');for(const it of b.items)l.append(rich(it,'li'));return l}
     case 'note':{const [icon,label]=TONES[b.tone]||TONES.info,n=el('aside',null,'bx-note '+(b.tone||'info'));n.append(el('span',icon,'bx-note-icon'),box2(el('strong',label),rich(b.text)));return n}
     case 'quote':return rich(b.text,'blockquote','bx-quote');
     case 'hr':return el('hr','','bx-hr');
     case 'q1':case 'qm':case 'qtf':case 'qimg':case 'qfill':return quizView(b,images);
     case 'img':{const f=el('figure',null,'bx-figure'),i=el('img');i.src=images.get(b.path)||'';i.alt=b.alt||'';i.loading='lazy';f.append(i);if(b.caption)f.append(el('figcaption',b.caption));return f}
     case 'yt':return video?video(b.vid):null;
     case 'drive':return drive?drive(b):driveViewer(b);
     case 'file':{const a=el('a',null,'attachment bx-file');a.href=files.get(b.path)||'#';a.target='_blank';a.rel='noopener';a.append(el('span',fileIcon(b.name),'attachment-icon'),el('span',b.name,'attachment-name'),el('small',/\.pdf$/i.test(b.name)?'Leer ahí mismo · '+sizeText(b.size):sizeText(b.size)));return readInline(a,b.name)}
     case 'link':{const a=el('a',null,'bx-linkcard');a.href=b.url;a.target='_blank';a.rel='noopener noreferrer';let host='';try{host=new URL(b.url).hostname.replace(/^www\./,'')}catch{}a.append(el('span','🔗','bx-link-icon'),box2(el('strong',b.label||host),el('small',host+' ↗')));return a}
     case 'section':{const s=el('section',null,'bx-section');
       if(b.icon&&ICONS[b.icon]){s.classList.add('themed');s.style.setProperty('--tc',colorOf(b.color));const h=el('div',null,'bx-theme-head'),t=el('div');t.append(el('small',b.label||ICONS[b.icon].label,'bx-theme-label'));if(b.title)t.append(el('h3',b.title));h.append(badge(b.icon,b.color,26),t);s.append(h)}
       else if(b.title)s.append(el('h3',b.title));
       draw(b.kids[0],s);return s}
     case 'cols':{const g=el('div',null,'bx-cols-view');g.style.setProperty('--n',b.kids.length);for(const k of b.kids){const c=el('div');draw(k,c);g.append(c)}return g}
     case 'toggle':{const d=el('details',null,'bx-toggle');const sm=el('summary');
       if(b.icon&&ICONS[b.icon]){d.classList.add('themed');d.style.setProperty('--tc',colorOf(b.color));sm.append(badge(b.icon,b.color,20),el('span',b.title||b.label||ICONS[b.icon].label))}else sm.textContent=b.title||'Ver más';
       d.append(sm);const inner=el('div');draw(b.kids[0],inner);d.append(inner);return d}
   }
   return null;
 }
 draw(list,root);
 return root;
}
const box2=(...n)=>{const d=el('div');d.append(...n);return d};
/** Pregunta de repaso dentro de una lección: se comprueba al instante y no cuenta para la nota. */
function quizView(b,images){
 let item;try{item=toItem(b)}catch{return null}
 const card=el('section',null,'bx-quiz');card.setAttribute('aria-label','Pregunta de repaso');
 const head=el('div',null,'bx-quiz-head');head.append(el('span',QUIZ_TYPES[b.t].icon,'bx-quiz-icon'),el('small','Pregunta de repaso · '+QUIZ_TYPES[b.t].label));
 const prompt=rich(item.prompt,'p','bx-quiz-prompt');
 const out=el('div',null,'bx-quiz-result');out.setAttribute('aria-live','polite');
 const field=answerField(served(item),{images,onChange:()=>{out.replaceChildren();card.classList.remove('ok','review')}});
 const check=el('button','Comprobar','primary');check.type='button';
 check.onclick=()=>{
   const r=field.get();
   if(r==null){out.replaceChildren(el('p','Elegí o escribí una respuesta primero.','muted'));return}
   const ok=isRight(item,r);card.classList.toggle('ok',ok);card.classList.toggle('review',!ok);
   out.replaceChildren(el('strong',ok?'✓ ¡Correcto!':'✗ Todavía no.'));
   if(!ok)out.append(el('p','Respuesta correcta: '+rightText(item)));
   if(item.explanation)out.append(rich(item.explanation));
 };
 card.append(head,prompt,field.node,check,out);
 return card;
}


// ---------- Editor ----------
export function blockEditor(ctx,initial,{only,kinds}={}){
 const questionsOnly=only==='quiz';
 let tree=structuredClone(initial||[]);
 const pending=new Set(),previewUrls=new Map();
 const lists=new WeakMap(),blocks=new WeakMap();
 const root=el('div',null,'bx-editor');
 const head=el('div',null,'bx-head');
 const palette=el('div',null,'bx-palette');palette.setAttribute('role','toolbar');palette.setAttribute('aria-label','Bloques para agregar');
 const modeBtn=el('button','👁 Vista previa','bx-mode');modeBtn.type='button';
 const tip=el('p','Arrastrá un bloque (⠿) al lugar que quieras, también adentro de secciones, columnas y desplegables. Tocá un bloque de la barra para sumarlo al final.','bx-tip');
 // Una fila por grupo: etiqueta a la izquierda y sus bloques al lado.
 const groupRow=name=>{const g=el('div',null,'bx-pgroup'),chips=el('div',null,'bx-pchips');g.append(el('span',name,'bx-group'),chips);palette.append(g);return chips};
 let lastGroup='',chips=null;
 for(const [t,m] of Object.entries(TYPES)){
   if(questionsOnly&&(m.group!=='Preguntas'||(kinds&&!kinds.includes(t))))continue;
   if(m.group!==lastGroup){chips=groupRow(m.group);lastGroup=m.group}
   const b=el('button',null,'bx-chip');b.type='button';b.dataset.t=t;b.append(el('span',m.icon,'bx-chip-icon'),el('span',m.label));
   b.title='Agregar '+m.label.toLowerCase()+' (o arrastralo)';
   b.addEventListener('pointerdown',e=>startDrag(e,{fresh:t,label:m.icon+' '+m.label}));
   b.addEventListener('click',e=>{if(b.dataset.dragged){delete b.dataset.dragged;return}add(newBlock(t))});
   chips.append(b);
 }
 const splitBtn=el('button','◧ Vista previa al costado','bx-mode bx-split-btn');splitBtn.type='button';splitBtn.setAttribute('aria-pressed','false');
 const aiBtn=el('button','✨ Escribir con IA','bx-mode bx-ai-btn');aiBtn.type='button';aiBtn.setAttribute('aria-expanded','false');
 const modes=el('div',null,'bx-modes');modes.append(aiBtn,splitBtn,modeBtn);aiBtn.hidden=questionsOnly;
 if(questionsOnly){tip.textContent='Tocá un tipo de pregunta para agregarla al final. Arrastrá (⠿) para cambiar el orden.'}
 // Secciones temáticas listas para usar (ícono y color ya elegidos, se pueden cambiar).
 const PRESETS=[['vocab','purple'],['tools','orange'],['files','blue'],['video','rose'],['task','teal'],['idea','amber']];
 if(!questionsOnly)chips=groupRow('Temáticas');
 for(const [k,color] of questionsOnly?[]:PRESETS){
   const b=el('button',null,'bx-chip bx-chip-theme');b.type='button';b.style.setProperty('--tc',colorOf(color));
   b.append(badge(k,color,16),el('span',ICONS[k].label));b.title='Agregar sección «'+ICONS[k].label+'» (o arrastrala)';
   b.addEventListener('pointerdown',e=>startDrag(e,{fresh:'section',preset:[k,color],label:ICONS[k].label}));
   b.addEventListener('click',()=>{if(b.dataset.dragged){delete b.dataset.dragged;return}add(themed(k,color))});
   chips.append(b);
 }
 head.append(palette,modes);
 const canvas=el('div',null,'bx-canvas');
 const live=el('aside',null,'bx-live');live.setAttribute('aria-label','Vista previa de la lección');
 const liveHead=el('div',null,'bx-live-head');liveHead.append(el('strong','👁 Así lo ve el alumnado'),el('small','Se actualiza mientras editás'));
 const liveBody=el('div',null,'bx-live-body');live.append(liveHead,liveBody);
 const work=el('div',null,'bx-work');work.append(canvas,live);
 const aiPanel=el('section',null,'bx-ai');aiPanel.hidden=true;aiPanel.setAttribute('aria-label','Asistente de escritura con IA');
 root.append(aiPanel,head,tip,work);
 aiBtn.onclick=()=>{aiPanel.hidden=!aiPanel.hidden;aiBtn.setAttribute('aria-expanded',String(!aiPanel.hidden));if(!aiPanel.hidden){if(!aiPanel.childElementCount)buildAI();aiPanel.querySelector("textarea").focus();aiPanel.scrollIntoView({block:"nearest",behavior:"smooth"})}};
 new ResizeObserver(()=>root.style.setProperty('--bx-head',head.offsetHeight+'px')).observe(head);
 // Vista previa: firma las imágenes y archivos una sola vez y muestra videos y Drive livianos (sin recargar iframes).
 const cache={img:new Map(),file:new Map()};
 async function signAll(){
   const {images,files}=blockPaths(tree),need=(m,l)=>l.filter(p=>!m.has(p));
   const [a,b]=await Promise.all([signed(ctx.db,'course-images',need(cache.img,images)),signed(ctx.db,'course-files',need(cache.file,files))]).catch(()=>[new Map(),new Map()]);
   for(const [k,v] of a)cache.img.set(k,v);for(const [k,v] of b)cache.file.set(k,v);
 }
 const thumb=id=>{const f=el('div',null,'bx-yt-thumb');const i=el('img');i.alt='Video de YouTube';i.src='https://i.ytimg.com/vi/'+id+'/hqdefault.jpg';f.append(i,Object.assign(el('span','▶','bx-yt-play'),{ariaHidden:'true'}));return f};
 const driveCard=b=>{const c=el('div',null,'bx-live-drive');c.append(el('span','📄','bx-link-icon'),el('span',(b.title||'Documento de Drive')+' · se lee dentro de la lección'));return c};
 async function previewNode(){await signAll();const v=renderBlocks(tree,{images:cache.img,files:cache.file,video:thumb,drive:driveCard});v.classList.add('bx-preview');return v.childNodes.length?v:el('p','Todavía no hay contenido.','muted')}
 let split=false,liveTimer;
 const refresh=()=>{if(!split)return;clearTimeout(liveTimer);liveTimer=setTimeout(async()=>{const top=liveBody.scrollTop;liveBody.replaceChildren(await previewNode());liveBody.scrollTop=top},250)};
 for(const ev of ['input','change','click'])canvas.addEventListener(ev,refresh);
 function setSplit(on,user){
   split=on;root.classList.toggle('split',on);splitBtn.setAttribute('aria-pressed',on);setLabel(splitBtn,on?'✕ Cerrar vista al costado':'◧ Vista previa al costado');
   if(user)localStorage.setItem('bx-split',on?'1':'');
   if(on){if(previewing)modeBtn.click();if(user)document.querySelector('.room:not(.collapsed) .outline-head .outline-toggle')?.click();refresh()}
 }
 splitBtn.onclick=()=>setSplit(!split,true);
 let previewing=false;
 modeBtn.onclick=async()=>{
   if(split)setSplit(false,true);
   previewing=!previewing;setLabel(modeBtn,previewing?'✎ Seguir editando':'👁 Vista previa');modeBtn.setAttribute('aria-pressed',previewing);
   palette.hidden=tip.hidden=previewing;
   if(!previewing)return paint();
   canvas.replaceChildren(await previewNode());
 };

 function add(b,list=tree){
   if(QUIZ.has(b.t)&&list===tree)return insertQuestion(b);
   if(count(tree)>=MAX_BLOCKS)return message('Se admiten hasta '+MAX_BLOCKS+' bloques por lección.');
   list.push(b);paint();focusBlock(b);
 }
 function locate(target,list=tree){
   for(let i=0;i<list.length;i++){
     if(list[i]===target)return {list,index:i};
     if(list[i].kids)for(const k of list[i].kids){const r=locate(target,k);if(r)return r}
   }
   return null;
 }
 function focusBlock(b){requestAnimationFrame(()=>{const n=[...canvas.querySelectorAll('.bx-block')].find(x=>blocks.get(x)===b);if(!n)return;n.scrollIntoView({block:'nearest',behavior:'smooth'});(n.querySelector('.bx-body input,.bx-body textarea')||n.querySelector('.bx-handle')).focus({preventScroll:true});n.classList.add('bx-flash');setTimeout(()=>n.classList.remove('bx-flash'),900)})}

 // ---------- Tarjetas de pregunta (contraíbles, estilo formulario) ----------
 const collapsed=new Set(),qnum=new Map();let undoBox=null;
 const allowed=()=>Object.keys(QUIZ_TYPES).filter(t=>!kinds||kinds.includes(t));
 function quizStatus(b){try{toItem(b,qnum.get(b)||1);return null}catch(e){return e.message.replace(/^Pregunta \d+: /,'')}}
 function quizSummary(b){
   try{const it=toItem(b);return 'Respuesta: '+rightText(it)}catch{return ''}
 }
 /** Cambia el tipo conservando enunciado, imagen, explicación y, si se puede, las opciones. */
 function convert(b,t){
   if(b.t===t)return;
   const keep={prompt:b.prompt,image:b.image,explanation:b.explanation};
   let opts=b.options?.map(o=>({...o}));let correct=b.correct?[...b.correct]:null;
   if(b.t==='qtf'){opts=[{text:'Verdadero',image:null},{text:'Falso',image:null}];correct=[b.answer?0:1]}
   const fresh=QUIZ_TYPES[t].make();
   Object.keys(b).forEach(k=>{if(k!=='id')delete b[k]});
   Object.assign(b,fresh,{t},keep);
   if(['q1','qm','qimg'].includes(t)&&opts?.length){b.options=opts;b.correct=t==='qm'?correct||[]:(correct||[0]).slice(0,1);if(t!=='qm'&&!b.correct.length)b.correct=[0]}
   if(t==='qtf'&&opts&&correct?.length)b.answer=!/^falso$/i.test(opts[correct[0]]?.text||'');
 }
 function addMenu(anchor,after){
   const old=root.querySelector('.qx-menu');if(old){old.remove();if(old._anchor===anchor)return}
   const menu=el('div',null,'qx-menu');menu._anchor=anchor;menu.setAttribute('role','menu');
   const DESC={q1:'Una sola respuesta correcta',qm:'Varias respuestas correctas',qtf:'Afirmación verdadera o falsa',qimg:'Las opciones son imágenes',qfill:'Huecos para escribir la respuesta'};
   for(const t of allowed()){
     const m=QUIZ_TYPES[t],x=el('button',null,'qx-menu-item');x.type='button';x.setAttribute('role','menuitem');
     x.append(el('span',m.icon,'bx-quiz-icon'),el('strong',m.label),el('small',DESC[t]));
     x.onclick=()=>{menu.remove();insertQuestion(newBlock(t),after)};
     menu.append(x);
   }
   anchor.after(menu);menu.querySelector('button').focus();
   menu.addEventListener('keydown',e=>{if(e.key==='Escape'){menu.remove();anchor.focus()}});
 }
 function insertQuestion(b,after){
   if(count(tree)>=MAX_BLOCKS)return message('Se admiten hasta '+MAX_BLOCKS+' bloques.');
   // Al sumar una pregunta, las que ya están completas se contraen para ver mejor el conjunto.
   walk(tree,x=>{if(QUIZ.has(x.t)&&!quizStatus(x))collapsed.add(x.id)});
   if(after){const r=locate(after);r.list.splice(r.index+1,0,b)}else tree.push(b);
   paint();focusBlock(b);
 }
 function removeQuestion(b){
   const r=locate(b),n=qnum.get(b);r.list.splice(r.index,1);paint();
   undoBox?.remove();
   undoBox=el('div',null,'qx-undo');undoBox.setAttribute('role','status');
   const u=el('button','Deshacer','link-button');u.type='button';
   u.onclick=()=>{r.list.splice(Math.min(r.index,r.list.length),0,b);undoBox.remove();undoBox=null;paint();focusBlock(b)};
   undoBox.append(el('span','Pregunta '+n+' eliminada.'),u);
   canvas.before(undoBox);const box=undoBox;setTimeout(()=>{if(undoBox===box){box.remove();undoBox=null}},10000);
 }
 function questionBar(){
   const qs=[];walk(tree,b=>{if(QUIZ.has(b.t))qs.push(b)});
   if(!qs.length)return null;
   const bar=el('div',null,'qx-listbar'),pending=qs.filter(b=>quizStatus(b)).length;
   bar.append(el('strong',qs.length+(qs.length===1?' pregunta':' preguntas')),
     el('span',pending?'⚠ '+pending+' sin completar':'✓ Todas listas','qx-count'+(pending?' warn':' ok')));
   const all=qs.every(b=>collapsed.has(b.id));
   const t=el('button',all?'▾ Expandir todas':'▸ Contraer todas','qx-toggle-all');t.type='button';
   t.onclick=()=>{for(const b of qs)all?collapsed.delete(b.id):collapsed.add(b.id);paint()};
   bar.append(t);return bar;
 }
 function drawQuestion(b,list,depth){
   const m=TYPES[b.t],n=el('div',null,'bx-block qx-card');n.dataset.type=b.t;blocks.set(n,b);
   const closed=collapsed.has(b.id);n.classList.toggle('closed',closed);
   const head=el('div',null,'qx-head');
   const handle=el('button','⠿','bx-handle');handle.type='button';handle.setAttribute('aria-label','Mover pregunta '+qnum.get(b)+': arrastrá, o usá las flechas ↑ ↓');
   handle.addEventListener('pointerdown',e=>startDrag(e,{block:b,label:'Pregunta '+qnum.get(b),node:n}));
   handle.addEventListener('keydown',e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();step(b,e.key==='ArrowUp'?-1:1)}});
   const num=el('span',String(qnum.get(b)),'qx-num');
   const toggle=el('button',null,'qx-toggle');toggle.type='button';toggle.setAttribute('aria-expanded',String(!closed));
   const title=el('span',null,'qx-title'),sum=el('small',null,'qx-sum'),chip=el('span',null,'qx-status');
   toggle.append(el('span',closed?'▸':'▾','qx-caret'),title);
   const paintHead=()=>{
     title.textContent=(b.prompt||'').trim()||'Pregunta sin enunciado';title.classList.toggle('muted',!(b.prompt||'').trim());
     const s=quizStatus(b);setLabel(chip,s?'⚠ Incompleta':'✓ Lista');chip.title=s||'Lista para publicar';chip.className='qx-status '+(s?'warn':'ok');
     sum.textContent=m.icon+' '+m.label+(closed?' · '+(s||quizSummary(b)):'');
   };
   toggle.onclick=()=>{closed?collapsed.delete(b.id):collapsed.add(b.id);paint();focusBlock(b)};
   const type=el('select',null,'qx-type');type.setAttribute('aria-label','Tipo de pregunta');
   for(const t of allowed()){const o=el('option',QUIZ_TYPES[t].icon+' '+QUIZ_TYPES[t].label);o.value=t;o.selected=t===b.t;type.append(o)}
   type.onchange=()=>{convert(b,type.value);collapsed.delete(b.id);paint();focusBlock(b)};
   const tools=el('div',null,'bx-tools');
   const tool=(txt,label,fn,cls)=>{const x=el('button',txt,'bx-tool'+(cls?' '+cls:''));x.type='button';x.title=label;x.setAttribute('aria-label',label);x.onclick=fn;return x};
   tools.append(tool('↑','Subir',()=>step(b,-1)),tool('↓','Bajar',()=>step(b,1)),
     tool('⧉','Duplicar pregunta',()=>{const c=clone(b);collapsed.delete(c.id);const r=locate(b);r.list.splice(r.index+1,0,c);paint();focusBlock(c)}),
     tool('🗑','Eliminar pregunta',()=>removeQuestion(b),'bx-del'));
   const line=el('div',null,'qx-line');line.append(toggle,chip);
   head.append(handle,num,line,tools,sum);
   n.append(head);
   if(!closed){
     const body=el('div',null,'bx-body qx-body');
     const tl=el('label',null,'qx-typerow');tl.append(el('span','Tipo de pregunta','bx-field-label'),type);body.append(tl);
     fill(b,body,depth);
     const plus=el('button','＋ Agregar pregunta debajo','qx-add-below');plus.type='button';plus.onclick=()=>addMenu(plus,b);
     body.append(plus);n.append(body);
     let t;n.addEventListener('input',()=>{clearTimeout(t);t=setTimeout(()=>{paintHead();updateBar()},200)});
     n.addEventListener('change',()=>{clearTimeout(t);t=setTimeout(()=>{paintHead();updateBar()},50)});
   }
   paintHead();
   return n;
 }
 function updateBar(){const old=canvas.querySelector('.qx-listbar'),nb=questionBar();if(old&&nb)old.replaceWith(nb)}

 function paint(){
   if(previewing)return;
   qnum.clear();let k=0;walk(tree,b=>{if(QUIZ.has(b.t))qnum.set(b,++k)});
   const list=drawList(tree,0),parts=[];
   if(questionsOnly){
     const bar=questionBar();if(bar)parts.push(bar);parts.push(list);
     const add=el('button','＋ Agregar pregunta','qx-add');add.type='button';add.onclick=()=>addMenu(add,null);parts.push(add);
   }else parts.push(list);
   canvas.replaceChildren(...parts);refresh();
 }
 function drawList(list,depth){
   const n=el('div',null,'bx-list');lists.set(n,list);n.dataset.depth=depth;
   if(!list.length)n.append(el('div',depth?'Soltá bloques acá':(questionsOnly?'Todavía no hay preguntas. Tocá un tipo de pregunta de la barra para empezar.':'La lección está vacía. Arrastrá o tocá un bloque de la barra para empezar.'),'bx-empty'));
   for(const b of list)n.append(drawBlock(b,list,depth));
   return n;
 }
 function drawBlock(b,list,depth){
   if(QUIZ.has(b.t))return drawQuestion(b,list,depth);
   const m=TYPES[b.t],n=el('div',null,'bx-block'+(m.box?' bx-box':''));n.dataset.type=b.t;blocks.set(n,b);
   const bar=el('div',null,'bx-bar');
   const handle=el('button','⠿','bx-handle');handle.type='button';handle.setAttribute('aria-label','Mover '+m.label.toLowerCase()+': arrastrá, o usá las flechas ↑ ↓');
   handle.addEventListener('pointerdown',e=>startDrag(e,{block:b,label:m.icon+' '+m.label,node:n}));
   handle.addEventListener('keydown',e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();step(b,e.key==='ArrowUp'?-1:1)}});
   const tools=el('div',null,'bx-tools');
   const tool=(txt,label,fn,cls)=>{const x=el('button',txt,'bx-tool'+(cls?' '+cls:''));x.type='button';x.title=label;x.setAttribute('aria-label',label);x.onclick=fn;return x};
   if(['p','note','quote','list','h'].includes(b.t))tools.append(tool('✨','Mejorar con IA',e=>aiMenu(b,n,e.currentTarget),'bx-ai-tool'));
   tools.append(tool('↑','Subir',()=>step(b,-1)),tool('↓','Bajar',()=>step(b,1)),tool('⧉','Duplicar',()=>{const r=locate(b);const c=clone(b);if(depthOf(r.list)+height(c)>MAX_DEPTH)return;r.list.splice(r.index+1,0,c);paint();focusBlock(c)}),
     tool('✕','Eliminar bloque',()=>{const r=locate(b);if((b.kids&&count(b.kids.flat())>0)&&!confirm('¿Eliminar «'+(b.title||m.label)+'» con todo lo que tiene adentro?'))return;r.list.splice(r.index,1);paint()},'bx-del'));
   bar.append(handle,el('span',m.icon+' '+m.label,'bx-kind'),tools);
   const body=el('div',null,'bx-body');
   fill(b,body,depth);
   n.append(bar,body);
   return n;
 }
 const depthOf=list=>{let d=0;const find=(l,dep)=>{if(l===list){d=dep;return true}for(const b of l)if(b.kids)for(const k of b.kids)if(find(k,dep+1))return true;return false};find(tree,0);return d};
 function step(b,dir){
   const r=locate(b),to=r.index+dir;
   if(to<0||to>=r.list.length){
     // En el borde: sale del contenedor (antes o después de él).
     const parent=parentOf(r.list);if(!parent)return;
     const pr=locate(parent);r.list.splice(r.index,1);pr.list.splice(pr.index+(dir>0?1:0),0,b);
   }else{r.list.splice(r.index,1);r.list.splice(to,0,b)}
   paint();requestAnimationFrame(()=>{const n=[...canvas.querySelectorAll('.bx-block')].find(x=>blocks.get(x)===b);n?.querySelector('.bx-handle').focus()});
 }
 function parentOf(list){let found=null;walk(tree,b=>{if(b.kids?.includes(list))found=b});return found}

 // Campos de cada bloque: se editan en el lugar y actualizan el modelo sin redibujar.
 function input(type,value,label,on,extra={}){
   const i=el(type==='textarea'?'textarea':'input',null,extra.cls);if(type!=='textarea')i.type=type;
   i.value=value??'';i.setAttribute('aria-label',label);i.placeholder=extra.placeholder||label;
   if(extra.maxLength)i.maxLength=extra.maxLength;
   i.addEventListener('input',()=>{on(i.value);if(type==='textarea')grow(i)});
   if(type==='textarea'){i.rows=extra.rows||2;sizer.observe(i)}
   else i.addEventListener('keydown',e=>{if(e.key==='Enter')e.preventDefault()});
   return i;
 }
 // El texto crece con su contenido. Se vuelve a medir cuando el campo aparece en pantalla o cambia de ancho
 // (al abrir la edición, un desplegable o la vista al costado), porque oculto no se puede medir.
 const sizer=new ResizeObserver(list=>{for(const e of list){const w=Math.round(e.contentRect.width);if(w&&w!==e.target._w){e.target._w=w;grow(e.target)}}});
 const grow=i=>{if(!i.isConnected||!i.offsetWidth)return;i.style.height='auto';i.style.height=i.scrollHeight+2+'px'};
 function fill(b,body,depth){
   switch(b.t){
     case 'h':{
       const sel=el('select',null,'bx-level');sel.setAttribute('aria-label','Tamaño del título');
       for(const [v,t] of [[2,'Grande'],[3,'Mediano']]){const o=el('option',t);o.value=v;sel.append(o)}sel.value=b.level;sel.onchange=()=>{b.level=Number(sel.value);txt.className='bx-in-h l'+b.level};
       const txt=input('text',b.text,'Texto del título',v=>b.text=v,{cls:'bx-in-h l'+b.level,maxLength:200});
       const row=el('div',null,'bx-row');row.append(txt,sel);body.append(row);break;
     }
     case 'p':body.append(input('textarea',b.text,'Escribí el párrafo…',v=>b.text=v,{rows:3,maxLength:8000}),el('small','Tip: **negrita** y *cursiva*. Dejá una línea en blanco para separar párrafos.','bx-hint'));break;
     case 'quote':body.append(input('textarea',b.text,'Texto de la cita',v=>b.text=v,{cls:'bx-in-quote',maxLength:2000}));break;
     case 'list':{
       const sel=el('select',null,'bx-level');sel.setAttribute('aria-label','Tipo de lista');
       for(const [v,t] of [['0','• Viñetas'],['1','1. Numerada']]){const o=el('option',t);o.value=v;sel.append(o)}sel.value=b.ordered?'1':'0';sel.onchange=()=>b.ordered=sel.value==='1';
       body.append(sel,input('textarea',b.items.join('\n'),'Un elemento por línea',v=>b.items=v.split('\n'),{rows:3,maxLength:4000}));break;
     }
     case 'note':{
       const row=el('div',null,'bx-tones');row.setAttribute('role','radiogroup');row.setAttribute('aria-label','Tipo de destacado');
       for(const [v,[icon,label]] of Object.entries(TONES)){
         const x=el('button',icon+' '+label,'bx-tone '+v);x.type='button';x.setAttribute('role','radio');x.setAttribute('aria-checked',b.tone===v);
         x.onclick=()=>{b.tone=v;for(const y of row.children)y.setAttribute('aria-checked',y===x);body.closest('.bx-block').dataset.tone=v};row.append(x);
       }
       queueMicrotask(()=>{const blk=body.closest('.bx-block');if(blk)blk.dataset.tone=b.tone});
       body.append(row,input('textarea',b.text,'Texto destacado',v=>b.text=v,{maxLength:2000}));break;
     }
     case 'img':{
       const preview=el('div',null,'bx-media');
       const show=async()=>{preview.replaceChildren();if(!b.path){preview.append(el('span','Sin imagen todavía','muted'));return}
         let url=previewUrls.get(b.path);if(!url){url=(await signed(ctx.db,'course-images',[b.path]).catch(()=>new Map())).get(b.path);if(url)previewUrls.set(b.path,url)}
         const i=el('img');i.src=url||'';i.alt=b.alt||'';preview.append(i)};
       const pick=filePick('image/png,image/jpeg,image/webp,image/gif',b.path?'Cambiar imagen':'Elegir imagen (hasta 5 MB)',async f=>{b.path=await upload(ctx.db,'course-images',ctx.course.id,f,5);if(!b.alt)alt.value=b.alt=f.name.replace(/\.[^.]+$/,'').replace(/[-_]+/g,' ');show()});
       const alt=input('text',b.alt,'Descripción para lectores de pantalla',v=>b.alt=v,{maxLength:300});
       body.append(preview,pick,alt,input('text',b.caption,'Epígrafe (opcional)',v=>b.caption=v,{maxLength:300}));show();break;
     }
     case 'file':{
       const info=el('div',null,'bx-media bx-file-info');
       const show=()=>{info.replaceChildren(b.path?el('span',fileIcon(b.name)+' '+b.name+' · '+sizeText(b.size)):el('span','Sin archivo todavía','muted'))};
       body.append(info,filePick('.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.png,.jpg,.jpeg,.webp,.gif,.mp3',b.path?'Cambiar archivo':'Elegir archivo (hasta 50 MB)',async f=>{b.path=await upload(ctx.db,'course-files',ctx.course.id,f,50);b.name=f.name;b.size=f.size;show()}));show();break;
     }
     case 'yt':{
       const thumb=el('div',null,'bx-media');
       const show=()=>{thumb.replaceChildren();if(!b.vid){thumb.append(el('span','Pegá el enlace del video','muted'));return}const f=el('div',null,'bx-yt-thumb');const i=el('img');i.alt='Miniatura del video';i.src='https://i.ytimg.com/vi/'+b.vid+'/hqdefault.jpg';f.append(i,Object.assign(el('span','▶','bx-yt-play'),{ariaHidden:'true'}));thumb.append(f)};
       const err=el('small',null,'bx-error');
       const url=input('url',b.vid?'https://youtu.be/'+b.vid:'','Enlace de YouTube',v=>{err.textContent='';if(!v.trim()){b.vid=null;return show()}try{const r=parseResource(v);if(r.resource_provider!=='youtube')throw Error('Solo enlaces de YouTube.');b.vid=r.resource_id;show()}catch(e){b.vid=null;err.textContent=e.message;show()}},{placeholder:'https://www.youtube.com/watch?v=…'});
       body.append(url,err,thumb);show();break;
     }
     case 'drive':{
       const holder=el('div',null,'bx-media');const err=el('small',null,'bx-error');
       const show=()=>{holder.replaceChildren(b.ref?el('span','📄 '+(b.ref.resource_meta.type==='folder'?'Carpeta':b.ref.resource_meta.type==='file'?'Archivo (PDF u otro)':'Documento de Google')+' listo: se va a leer dentro de la lección.'):el('span','Pegá el enlace compartido del archivo de Drive','muted'))};
       const url=input('url',b.ref?resourceLinks(b.ref).open:'','Enlace de Google Drive',v=>{err.textContent='';if(!v.trim()){b.ref=null;return show()}try{const r=parseResource(v);if(r.resource_provider!=='drive')throw Error('Para videos de YouTube usá el bloque «Video».');b.ref=r;show()}catch(e){b.ref=null;err.textContent=e.message;show()}},{placeholder:'https://drive.google.com/file/d/…'});
       body.append(url,err,input('text',b.title,'Título (opcional)',v=>b.title=v,{maxLength:200}),holder,el('small','Compartilo en Drive como «Cualquier persona con el enlace» para que el alumnado lo pueda ver.','bx-hint'));show();break;
     }
     case 'link':body.append(input('url',b.url,'Dirección (https://…)',v=>b.url=v,{placeholder:'https://…'}),input('text',b.label,'Texto del enlace (opcional)',v=>b.label=v,{maxLength:200}));break;
     case 'hr':body.append(el('hr'));break;
     case 'q1':case 'qm':case 'qtf':case 'qimg':case 'qfill':quizEditor(b,body);break;
     case 'section':case 'toggle':
       body.append(themePicker(b,body));
       {const fillBtn=el('button','✨ Completar esta sección con IA','bx-ai-fill');fillBtn.type='button';fillBtn.onclick=()=>aiSection(b,body,fillBtn);body.append(fillBtn)}
       body.append(input('text',b.title,b.t==='toggle'?'Lo que se ve antes de desplegar':'Título de la sección (opcional)',v=>b.title=v,{cls:'bx-in-title',maxLength:200}),drawList(b.kids[0],depth+1));break;
     case 'cols':{
       const sel=el('select',null,'bx-level');sel.setAttribute('aria-label','Cantidad de columnas');
       for(const v of [2,3]){const o=el('option',v+' columnas');o.value=v;sel.append(o)}sel.value=b.kids.length;
       sel.onchange=()=>{const n=Number(sel.value);if(n>b.kids.length)b.kids.push([]);else{const last=b.kids.pop();b.kids[b.kids.length-1].push(...last)}paint()};
       const grid=el('div',null,'bx-cols');grid.style.setProperty('--n',b.kids.length);for(const k of b.kids)grid.append(drawList(k,depth+1));
       body.append(sel,grid,el('small','En el celular las columnas se ven una debajo de la otra.','bx-hint'));break;
     }
   }
 }
 // ---------- Asistente de escritura (IA) ----------
 const lessonMeta=()=>{const f=root.closest('form');return {lesson:f?.elements.title?.value||'',unit:f?.elements.module?.value||''}};
 const aiContext=extra=>({...lessonMeta(),outline:blocksText(tree).slice(0,6000),...extra});
 const run=async(button,busyText,payload)=>{
   const label=button.textContent;button.disabled=true;button.textContent=busyText;button.classList.add('bx-busy');
   try{return fromAI(await askAI(ctx.db,{course_id:ctx.course.id,...payload}))}
   catch(e){message(e.message);return null}
   finally{button.disabled=false;button.textContent=label;button.classList.remove('bx-busy')}
 };
 /** Muestra lo que propone la IA para revisar antes de usarlo. */
 function suggestion(blocksOut,{accept,again,acceptLabel='Insertar'}){
   const box=el('div',null,'bx-suggest');box.setAttribute('role','region');box.setAttribute('aria-label','Propuesta de la IA');
   const head=el('div',null,'bx-suggest-head');head.append(el('strong','✨ Propuesta de la IA'),el('small','Revisala antes de usarla: la IA puede equivocarse.'));
   const view=renderBlocks(blocksOut,{video:thumb,drive:driveCard});view.classList.add('bx-suggest-view');
   const bar=el('div',null,'bx-suggest-bar');
   const ok=el('button','✓ '+acceptLabel,'primary');ok.type='button';ok.onclick=()=>{box.remove();accept(blocksOut)};
   const re=el('button','↻ Otra versión');re.type='button';re.onclick=()=>again(re);
   const no=el('button','Descartar');no.type='button';no.onclick=()=>box.remove();
   bar.append(ok,re,no);box.append(head,blocksOut.length?view:el('p','La IA no devolvió contenido. Probá con otro pedido.','muted'),bar);
   requestAnimationFrame(()=>box.scrollIntoView({block:'nearest',behavior:'smooth'}));
   return box;
 }
 const IDEAS=[['Introducción','Una introducción breve que explique para qué sirve este tema y qué vamos a ver en la lección.'],
   ['Vocabulario','Un glosario con 6 términos clave del tema, cada uno con una definición simple.'],
   ['Ejemplos','Tres ejemplos prácticos de la vida cotidiana o del trabajo que muestren el tema aplicado.'],
   ['Errores comunes','Los errores más comunes al aplicar este tema y cómo evitarlos.'],
   ['Resumen','Un resumen final con las ideas principales de la lección.'],
   ['Para reflexionar','Tres preguntas para que el estudiante reflexione sobre lo aprendido.']];
 function buildAI(){
   const ask=el('textarea');ask.rows=3;ask.maxLength=2000;ask.placeholder='Ej.: una introducción que explique para qué sirve planificar, con un ejemplo de la vida cotidiana';ask.setAttribute('aria-label','¿Qué querés que escriba la IA?');
   const ideas=el('div',null,'bx-ai-ideas');
   for(const [label,text] of IDEAS){const c=el('button',label,'bx-ai-idea');c.type='button';c.onclick=()=>{ask.value=text;ask.focus()};ideas.append(c)}
   const where=el('select');where.setAttribute('aria-label','Dónde insertarlo');
   const len=el('select');len.setAttribute('aria-label','Extensión');for(const [v,t] of [['short','Breve'],['normal','Normal'],['long','Detallado']]){const o=el('option',t);o.value=v;len.append(o)}len.value='normal';
   const fillWhere=()=>{where.replaceChildren();const o=el('option','Al final de la lección');o.value='';where.append(o);walk(tree,b=>{if(b.t==='section'||b.t==='toggle'){const x=el('option','Dentro de «'+(b.title||b.label||(b.icon&&ICONS[b.icon]?.label)||TYPES[b.t].label)+'»');x.value=b.id;where.append(x)}})};
   where.addEventListener('focus',fillWhere);fillWhere();
   const go=el('button','✨ Generar','primary bx-ai-go');go.type='button';
   const results=el('div',null,'bx-ai-results');
   const generate=async button=>{
     if(!ask.value.trim()){message('Escribí qué querés que genere la IA (o elegí una idea).');ask.focus();return}
     const target=where.value?(()=>{let t=null;walk(tree,b=>{if(b.id===where.value)t=b});return t})():null;
     const out=await run(button,'✨ Escribiendo…',{action:target?'section':'write',instruction:ask.value.trim(),length:len.value,context:aiContext(target?{section:[target.label||(target.icon&&ICONS[target.icon]?.label),target.title].filter(Boolean).join(' · ')}:{})});
     if(!out)return;
     results.replaceChildren(suggestion(out,{acceptLabel:target?'Insertar en la sección':'Insertar al final',accept:list=>{(target?target.kids[0]:tree).push(...list);paint();focusBlock(list[0])},again:generate}));
   };
   go.onclick=()=>generate(go);
   const row=el('div',null,'bx-ai-row');row.append(where,len,go);
   const close=el('button','✕','bx-tool');close.type='button';close.setAttribute('aria-label','Cerrar asistente');close.onclick=()=>aiBtn.click();
   const top=el('div',null,'bx-ai-top');top.append(el('strong','✨ Asistente de escritura'),close);
   aiPanel.append(top,el('small','Contale qué necesitás. La IA usa el título y el contenido de la lección para mantener el tema, y vos revisás todo antes de insertarlo.','bx-hint'),ideas,ask,row,results);
 }
 const ACTIONS=[['improve','Mejorar redacción'],['simplify','Más simple'],['expand','Más detallado'],['shorten','Más corto'],['continue','Continuar'],['fix','Corregir ortografía']];
 const blockText=b=>b.t==='list'?b.items.join('\n'):b.text;
 function aiMenu(b,node,anchor){
   const open=node.querySelector(':scope>.bx-ai-menu');if(open){open.remove();return}
   if(!blockText(b).trim()){message('Escribí algo en el bloque primero; la IA trabaja sobre ese texto.');return}
   const menu=el('div',null,'bx-ai-menu');menu.setAttribute('role','menu');
   for(const [act,label] of ACTIONS){
     const x=el('button',label);x.type='button';x.setAttribute('role','menuitem');
     const go=async button=>{
       const out=await run(button,'✨ …',{action:act,context:aiContext({text:blockText(b)})});
       if(!out)return;menu.remove();
       const add=act==='continue';
       node.querySelector(':scope>.bx-suggest')?.remove();
       node.append(suggestion(out,{acceptLabel:add?'Agregar debajo':'Reemplazar',again:go,accept:list=>{const r=locate(b);if(!r||!list.length)return;
         if(add)r.list.splice(r.index+1,0,...list);
         else{const first=list[0];if(first.t===b.t){const {id,...rest}=first;Object.assign(b,rest);r.list.splice(r.index+1,0,...list.slice(1))}else r.list.splice(r.index,1,...list)}
         paint();focusBlock(add?list[0]:b)}}));
     };
     x.onclick=()=>go(x);menu.append(x);
   }
   node.querySelector(':scope>.bx-bar').after(menu);menu.querySelector('button').focus();
 }
 async function aiSection(b,body,button){
   const out=await run(button,'✨ Escribiendo…',{action:'section',length:'normal',context:aiContext({section:[b.label||(b.icon&&ICONS[b.icon]?.label),b.title].filter(Boolean).join(' · ')||'Sección sin título'})});
   if(!out)return;
   body.querySelector(':scope>.bx-suggest')?.remove();
   button.after(suggestion(out,{acceptLabel:'Insertar en la sección',again:x=>aiSection(b,body,x),accept:list=>{b.kids[0].push(...list);paint();focusBlock(list[0])}}));
 }

 /** Ícono, color y nombre de la etiqueta de una sección o desplegable. */
 function themePicker(b,body){
   const d=el('details',null,'bx-theme');const sum=el('summary');
   const paintSum=()=>{sum.replaceChildren(b.icon?badge(b.icon,b.color,18):el('span','☆','bx-theme-none'),el('span',b.icon?(b.label||ICONS[b.icon].label)+' · cambiar ícono y color':'Agregar ícono temático'));body.closest('.bx-block')?.style.setProperty('--tc',b.icon?colorOf(b.color):'');body.closest('.bx-block')?.classList.toggle('themed',!!b.icon)};
   const grid=el('div',null,'bx-icon-grid');grid.setAttribute('role','radiogroup');grid.setAttribute('aria-label','Ícono');
   const pick=(key,node,label)=>{const x=el('button',null,'bx-icon-opt');x.type='button';x.setAttribute('role','radio');x.setAttribute('aria-checked',String(b.icon===key));x.title=label;x.append(node,el('span',label));
     x.onclick=()=>{b.icon=key;for(const y of grid.children)y.setAttribute('aria-checked',String(y===x));label_.placeholder=key?ICONS[key].label:'Nombre de la etiqueta';paintSum()};return x};
   grid.append(pick(null,el('span','∅','bx-theme-none'),'Sin ícono'));
   for(const [k,v] of Object.entries(ICONS))grid.append(pick(k,icon(k,{size:22}),v.label));
   const colors=el('div',null,'bx-colors');colors.setAttribute('role','radiogroup');colors.setAttribute('aria-label','Color');
   for(const [k,[name,hex]] of Object.entries(COLORS)){const c=el('button',null,'bx-color');c.type='button';c.style.background=hex;c.title=name;c.setAttribute('aria-label',name);c.setAttribute('role','radio');c.setAttribute('aria-checked',String(b.color===k));
     c.onclick=()=>{b.color=k;for(const y of colors.children)y.setAttribute('aria-checked',String(y===c));paintSum()};colors.append(c)}
   const label_=input('text',b.label,'Nombre de la etiqueta',v=>{b.label=v;paintSum()},{maxLength:40,placeholder:b.icon?ICONS[b.icon].label:'Nombre de la etiqueta'});
   d.append(sum,el('small','Ícono','bx-hint'),grid,el('small','Color','bx-hint'),colors,label_);
   queueMicrotask(paintSum);
   return d;
 }
 // ---------- Preguntas ----------
 async function imageUrl(p){let url=previewUrls.get(p);if(!url){url=(await signed(ctx.db,'course-images',[p]).catch(()=>new Map())).get(p);if(url)previewUrls.set(p,url)}return url}
 function imageSlot(get,set,label){
   const wrap=el('div',null,'bx-qimage');
   const show=async()=>{
     wrap.replaceChildren();const p=get();
     if(p){const i=el('img');i.alt='';wrap.append(i);imageUrl(p).then(u=>{i.src=u||''});
       const rm=el('button','Quitar imagen','link-button');rm.type='button';rm.onclick=()=>{set(null);show();refresh()};wrap.append(rm)}
     wrap.append(filePick('image/png,image/jpeg,image/webp,image/gif',p?'Cambiar imagen':label,async f=>{set(await upload(ctx.db,'course-images',ctx.course.id,f,5));show()}));
   };
   show();return wrap;
 }
 function quizEditor(b,body){
   body.append(input('textarea',b.prompt,'Enunciado de la pregunta',v=>b.prompt=v,{maxLength:2000,cls:'bx-qprompt'}),
     imageSlot(()=>b.image,p=>b.image=p,'🖼 Imagen para la pregunta (opcional)'));
   const multi=()=>b.t==='qm'||(b.t==='qimg'&&b.multi);
   if(b.t==='qtf'){
     const seg=el('div',null,'bx-qtf');seg.setAttribute('role','group');seg.setAttribute('aria-label','Respuesta correcta');
     const draw=()=>{seg.replaceChildren(el('span','La respuesta correcta es:','bx-field-label'));
       for(const [v,t] of [[true,'Verdadero'],[false,'Falso']]){const x=el('button',(b.answer===v?'✓ ':'')+t,'bx-qtf-btn');x.type='button';x.setAttribute('aria-pressed',String(b.answer===v));x.onclick=()=>{b.answer=v;draw();refresh()};seg.append(x)}};
     draw();body.append(seg);
   }else if(b.t==='qfill'){
     const count=el('small',null,'bx-qcount');
     const upd=()=>{const n=(b.text.match(/\[[^\]]*\]/g)||[]).length;setLabel(count,n?'✓ '+n+(n===1?' hueco':' huecos')+' para completar':'Todavía no hay huecos: poné la respuesta entre corchetes.');count.classList.toggle('ok',n>0)};
     body.append(el('small','Escribí la frase y poné cada respuesta entre corchetes. Si vale más de una forma, separalas con /. No importan mayúsculas ni tildes. Ej.: «El agua hierve a [100] grados» o «La capital de Francia es [París / Paris]».','bx-hint'),
       input('textarea',b.text,'Frase con huecos',v=>{b.text=v;upd()},{maxLength:2000}),count);upd();
   }else{
     if(b.t==='qimg'){
       const l=el('label',null,'bx-check');const c=el('input');c.type='checkbox';c.checked=!!b.multi;
       c.onchange=()=>{b.multi=c.checked;if(!b.multi)b.correct=b.correct.slice(0,1);if(!b.multi&&!b.correct.length)b.correct=[0];paintOpts();refresh()};
       l.append(c,el('span','Puede haber más de una imagen correcta'));body.append(l);
     }
     const list=el('div',null,'bx-qopts'+(b.t==='qimg'?' tiles':''));list.setAttribute('role','group');list.setAttribute('aria-label','Opciones');
     function paintOpts(){
       list.replaceChildren();
       b.options.forEach((o,i)=>{
         const row=el('div',null,'bx-qopt'),mark=el('input');
         mark.type=multi()?'checkbox':'radio';mark.name='c-'+b.id;mark.checked=b.correct.includes(i);
         mark.onchange=()=>{b.correct=multi()?(mark.checked?[...new Set([...b.correct,i])]:b.correct.filter(x=>x!==i)):[i];paintOpts();refresh()};
         const lab=el('label',null,'bx-qcorrect');lab.append(mark,el('span',mark.checked?'Correcta':'Marcar correcta'));
         row.classList.toggle('is-correct',mark.checked);row.append(lab);
         if(b.t==='qimg')row.append(imageSlot(()=>o.image,p=>o.image=p,'Elegir imagen'));
         row.append(input('text',o.text,b.t==='qimg'?'Texto debajo de la imagen (opcional)':'Opción '+String.fromCharCode(65+i),v=>o.text=v,{maxLength:500}));
         if(b.options.length>2){const rm=el('button','✕','bx-tool bx-del');rm.type='button';rm.title=rm.ariaLabel='Quitar opción '+(i+1);
           rm.onclick=()=>{b.options.splice(i,1);b.correct=b.correct.filter(x=>x!==i).map(x=>x>i?x-1:x);if(!multi()&&!b.correct.length)b.correct=[0];paintOpts();refresh()};row.append(rm)}
         list.append(row);
       });
     }
     paintOpts();
     const more=el('button','＋ Agregar opción','bx-qmore');more.type='button';
     more.onclick=()=>{if(b.options.length>=8)return message('Se admiten hasta 8 opciones.');b.options.push({text:'',image:null});paintOpts();list.querySelector('.bx-qopt:last-child input[type=text]')?.focus()};
     body.append(el('span',multi()?'Opciones · marcá todas las correctas':'Opciones · marcá la correcta','bx-field-label'),list,more);
   }
   body.append(input('textarea',b.explanation,'Explicación al corregir (opcional): por qué esa es la respuesta',v=>b.explanation=v,{maxLength:2000}));
 }

 function filePick(accept,label,work){
   const l=el('label',null,'bx-pick');const i=el('input');i.type='file';i.accept=accept;const s=el('span',label);l.append(i,s);
   i.onchange=async()=>{const f=i.files[0];if(!f)return;s.textContent='Subiendo '+f.name+'…';const job=work(f);pending.add(job);
     try{await job;setLabel(s,'✓ '+f.name+' (tocá para cambiar)');refresh()}catch(e){s.textContent=label;message(e.message||'No se pudo subir el archivo.')}finally{pending.delete(job);i.value=''}};
   return l;
 }

 // ---------- Arrastrar y soltar (mouse y touch, con puntero) ----------
 let drag=null;
 function startDrag(e,src){
   if(e.button>0)return;
   const x0=e.clientX,y0=e.clientY,origin=e.currentTarget;
   const move=ev=>{
     if(!drag){if(Math.hypot(ev.clientX-x0,ev.clientY-y0)<6)return;begin()}
     ev.preventDefault();
     drag.ghost.style.transform='translate('+(ev.clientX+12)+'px,'+(ev.clientY+8)+'px)';
     target(ev.clientX,ev.clientY);
     const edge=70;if(ev.clientY<edge)scrollBy(0,-14);else if(ev.clientY>innerHeight-edge)scrollBy(0,14);
   };
   const begin=()=>{
     const ghost=el('div',src.label,'bx-ghost');document.body.append(ghost);
     const ph=el('div',null,'bx-drop');ph.setAttribute('aria-hidden','true');
     drag={src,ghost,ph,list:null,index:0};
     root.classList.add('bx-dragging');src.node?.classList.add('bx-moving');
     if(src.fresh)origin.dataset.dragged='1';
   };
   const end=ev=>{
     removeEventListener('pointermove',move);removeEventListener('pointerup',end);removeEventListener('pointercancel',cancel);removeEventListener('keydown',esc);
     if(!drag)return;
     const {list,index,ghost,ph}=drag;ghost.remove();ph.remove();root.classList.remove('bx-dragging');src.node?.classList.remove('bx-moving');drag=null;
     if(ev&&list)drop(src,list,index);
   };
   const cancel=()=>end(null);
   const esc=ev=>{if(ev.key==='Escape')cancel()};
   addEventListener('pointermove',move,{passive:false});addEventListener('pointerup',end);addEventListener('pointercancel',cancel);addEventListener('keydown',esc);
 }
 function target(x,y){
   drag.ghost.hidden=true;let at=document.elementFromPoint(x,y);drag.ghost.hidden=false;
   let listEl=at?.closest('.bx-list');
   if(!listEl||!canvas.contains(listEl)){
     // Fuera de una lista: si está sobre el lienzo, va al final de la lista principal.
     if(at&&root.contains(at)&&!palette.contains(at))listEl=canvas.querySelector('.bx-list');else{drag.ph.remove();drag.list=null;return}
   }
   const list=lists.get(listEl),moving=drag.src.block;
   if(moving&&drag.src.node.contains(listEl)){drag.ph.remove();drag.list=null;return}// no adentro de sí mismo
   const depth=Number(listEl.dataset.depth),h=moving?height(moving):TYPES[drag.src.fresh].box?1:0;
   if(depth+h>MAX_DEPTH){drag.ph.remove();drag.list=null;drag.ghost.dataset.bad='1';return}
   delete drag.ghost.dataset.bad;
   const kids=[...listEl.children].filter(c=>c.classList.contains('bx-block')&&c!==drag.src.node);
   let idx=kids.findIndex(c=>{const r=c.getBoundingClientRect();return y<r.top+r.height/2});if(idx<0)idx=kids.length;
   const before=kids[idx];if(before)listEl.insertBefore(drag.ph,before);else listEl.append(drag.ph);
   // Índice en el modelo (sin contar el bloque que se mueve si está en la misma lista).
   drag.list=list;drag.index=before?list.indexOf(blocks.get(before)):list.length;
 }
 function drop(src,list,index){
   let b=src.block;
   if(src.fresh){if(count(tree)>=MAX_BLOCKS)return message('Se admiten hasta '+MAX_BLOCKS+' bloques por lección.');b=src.preset?themed(...src.preset):newBlock(src.fresh)}
   else{const r=locate(b);r.list.splice(r.index,1);if(r.list===list&&r.index<index)index--}
   list.splice(Math.max(0,Math.min(index,list.length)),0,b);
   paint();focusBlock(b);
 }

 paint();
 if(localStorage.getItem('bx-split')==='1')setSplit(true,false);
 return {
   node:root,
   /** Tipos de bloque cargados (sin validar), p. ej. para sugerir instrucciones. */
   types(){const t=[];walk(tree,b=>{if(QUIZ.has(b.t)&&!b.prompt?.trim()&&!(b.text||'').trim())return;t.push(b.t)});return t},
   async value(){
     if(pending.size){message('Esperando que terminen de subir los archivos…');await Promise.all(pending)}
     const out=clean(structuredClone(tree));
     if(!out.length)throw Error(questionsOnly?'Agregá al menos una pregunta.':'La lección no tiene contenido: agregá al menos un bloque.');
     if(questionsOnly&&out.length>30)throw Error('Se admiten hasta 30 preguntas.');
     return out;
   }
 };
}

/** Documento de Drive que se lee dentro del campus (sin descargarlo), con pantalla completa. */
export function driveViewer(b){
 const {embed,open,label}=resourceLinks(b.ref);
 const wrap=el('figure',null,'doc-viewer');
 if(b.title)wrap.append(el('figcaption',b.title));
 if(embed){
   const f=el('iframe',null,'doc-frame');f.src=embed;f.title=b.title||'Documento';f.allow='fullscreen';f.allowFullscreen=true;f.loading='lazy';f.referrerPolicy='strict-origin-when-cross-origin';
   wrap.append(f);
 }
 const bar=el('div',null,'doc-bar');
 if(embed){const fs=el('button','⛶ Pantalla completa','secondary');fs.type='button';fs.onclick=()=>{const f=wrap.querySelector('iframe');(f.requestFullscreen||f.webkitRequestFullscreen)?.call(f)};bar.append(fs)}
 const a=el('a',label+' ↗','material-link');a.href=open;a.target='_blank';a.rel='noopener noreferrer';bar.append(a);
 wrap.append(bar);
 return wrap;
}

/** Los PDF se leen en un visor dentro del campus (en computadoras), sin descargarlos. */
export function readInline(link,name){
 if(!/\.pdf$/i.test(name))return link;
 link.addEventListener('click',e=>{
   if(!matchMedia('(pointer:fine)').matches||!link.href||link.href.endsWith('#'))return;// en el celular lo abre el visor del sistema
   e.preventDefault();
   const d=el('dialog',null,'pdf-dialog'),bar=el('div',null,'pdf-bar');
   const close=el('button','✕ Cerrar','secondary');close.type='button';close.onclick=()=>d.close();
   const tab=el('a','Abrir en otra pestaña ↗','material-link');tab.href=link.href;tab.target='_blank';tab.rel='noopener';
   bar.append(el('strong',name),tab,close);
   const f=el('iframe',null,'pdf-frame');f.src=link.href+'#view=FitH';f.title=name;
   d.append(bar,f);d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal();
 });
 return link;
}
