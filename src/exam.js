// Examen protegido: preguntas que llegan al comenzar, temporizador con hora del servidor,
// orden aleatorio por estudiante, registro de salidas de pestaña y entrega automática.
// ctx = {db, user, course, teacher, preview}
import {el,box,card,read,dateTime,relative,message,signed,label as setLabel} from './ui.js';
import {answerField,questionPaths,evaluate} from './questions.js';

// Aleatorio con semilla: el mismo estudiante ve siempre el mismo orden (aunque recargue).
function seeded(text){let h=1779033703^text.length;for(const c of text){h=Math.imul(h^c.charCodeAt(0),3432918353);h=h<<13|h>>>19}
 return ()=>{h=Math.imul(h^h>>>16,2246822507);h=Math.imul(h^h>>>13,3266489909);return ((h^=h>>>16)>>>0)/4294967296}}
function order(n,rand,on){const a=[...Array(n).keys()];if(!on)return a;for(let i=n-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
// Fechas del servidor (con microsegundos y zona «+00») leídas igual en todos los navegadores, incluido Safari de iPhone.
const parseTime=v=>{if(!v)return NaN;const t=String(v).trim().replace(' ','T').replace(/(\.\d{3})\d+/,'$1').replace(/([+-]\d{2})(\d{2})?$/,(m,h,mm)=>h+':'+(mm||'00'));return Date.parse(/[zZ]|[+-]\d{2}:\d{2}$/.test(t)?t:t+'Z')};
const clock=ms=>{const s=Math.max(0,Math.ceil(ms/1000)),h=Math.floor(s/3600),m=Math.floor(s%3600/60);return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(s%60).padStart(2,'0')};

/** Reglas visibles antes de empezar. */
function rules(a){
 const list=el('ul',null,'exam-rules');
 const items=[
   a.draw_count?a.draw_count+' preguntas de opción múltiple, elegidas al azar de un banco: cada estudiante (y cada recuperatorio) recibe otra selección.':a.question_count?a.question_count+' preguntas de opción múltiple.':null,
   a.time_limit?'Tenés '+a.time_limit+' minutos desde que comenzás. El reloj sigue corriendo aunque cierres la página.':'Sin límite de tiempo por intento.',
   a.due_at?'Cierra el '+dateTime(a.due_at)+' ('+relative(a.due_at)+'). Si empezás cerca del cierre, tenés hasta esa hora.':null,
   a.retakes?'Tenés '+a.retakes+(a.retakes===1?' recuperatorio':' recuperatorios')+(a.retake_only_failed!==false?' si no aprobás':'')+', con las preguntas y respuestas en otro orden. Se conserva la mejor nota.':'Un solo intento.',
   'Al terminar el tiempo se entrega automáticamente lo que respondiste.',
   'Cambiar de pestaña o de ventana, salir de pantalla completa o intentar copiar queda registrado para tu docente.'+(a.max_incidents?' Con '+a.max_incidents+' incidentes el examen se entrega solo.':''),
   a.require_fullscreen?'El examen se rinde en pantalla completa.':null,
   a.lockdown!==false?'Si salís del examen (otra pestaña, otra app, otra ventana), las preguntas se ocultan hasta que vuelvas.':null,
   a.max_away_seconds!=null?(a.max_away_seconds===0?'No podés salir del examen: al salir se entrega automáticamente.':'Si pasás más de '+a.max_away_seconds+' segundos fuera del examen, se entrega automáticamente.'):null,
   a.block_split!==false?'La ventana tiene que estar maximizada: no se puede rendir con la pantalla dividida ni con otra ventana al lado.':null,
   a.shuffle_items?'Las preguntas y opciones aparecen en un orden distinto para cada estudiante.':null
 ].filter(Boolean);
 for(const t of items)list.append(el('li',t));
 return list;
}

/**
 * @param attempt  intento propio en curso o null
 * @param finish   (resultado) => Promise  — al entregar
 */
export function examRunner(ctx,a,{attempt,finish,attemptNo:wanted=1}){
 const {db,user,teacher}=ctx;
 const area=card();area.classList.add('exam-card');
 const resume=attempt&&!attempt.submitted_at;
 const start=el('button',resume?'Continuar examen':teacher?(wanted>1?'Probar el recuperatorio (vista docente)':'Probar el examen (vista docente)'):wanted>1?'Comenzar recuperatorio '+(wanted-1):'Comenzar examen','primary exam-start');start.type='button';
 area.append(el('h3',resume?'Tenés un examen en curso':wanted>1?'Recuperatorio '+(wanted-1)+' · antes de comenzar':'Antes de comenzar'),rules(a));
 if(resume&&attempt.deadline)area.append(el('p','Tu intento vence el '+dateTime(attempt.deadline)+'.','exam-warning'));
 area.append(start);
 if(teacher||ctx.preview)area.append(el('p','Modo de prueba: las advertencias, el bloqueo y la entrega automática funcionan igual que para un estudiante, pero no se guardan.','muted'));
 start.onclick=async()=>{
   if(!resume&&!teacher&&!confirm('¿Comenzar el examen ahora? El tiempo empieza a correr y no se puede pausar.'))return;
   start.disabled=true;
   try{
     if(a.require_fullscreen&&!teacher)await document.documentElement.requestFullscreen?.().catch(()=>{});
     const session=await read(db.rpc('start_exam',{aid:a.id}));
     const images=await signed(db,'course-images',questionPaths(session.items)).catch(()=>new Map());
     run(session,images);
   }catch(e){start.disabled=false;message(e.message||'No se pudo comenzar el examen.')}
 };

 function run(session,images=new Map()){
   const items=session.items||[],n=items.length,serverNow=parseTime(session.server_now),offset=Number.isFinite(serverNow)?serverNow-Date.now():0;
   const parsed=parseTime(session.deadline),deadline=Number.isFinite(parsed)?parsed:null;
   // Cada intento (examen o recuperatorio) tiene su propio orden de preguntas y de opciones.
   const attemptNo=session.preview?wanted:(session.attempt_no||1);
   const plan=k=>{const r=seeded(user.id+':'+a.id+':'+k),q=order(n,r,a.shuffle_items||k>1);return {q,o:items.map(x=>order((x.options||[]).length,r,a.shuffle_items||k>1))}};
   const differ=(x,y)=>x.length<2||x.some((v,i)=>v!==y[i]);
   const rot=x=>x.length<2?x:[...x.slice(1),x[0]];
   let {q:qOrder,o:oOrder}=plan(attemptNo);
   if(attemptNo>1){
     // Garantiza un orden distinto al del intento anterior (con pocas preguntas podría coincidir).
     const prev=plan(attemptNo-1);
     if(!differ(qOrder,prev.q))qOrder=rot(qOrder);
     oOrder=oOrder.map((o,i)=>differ(o,prev.o[i])?o:rot(o));
   }
   const store='exam:'+user.id+':'+a.id+':'+attemptNo,answers=JSON.parse(localStorage.getItem(store)||'{}');
   // Sin intento real en el servidor (docente o vista rápida) las advertencias se cuentan acá.
   const local=teacher||!!ctx.preview||!!session.preview;
   let incidents=session.incidents||0,lastIncident={},sent=false,asking=false;
   const stop=new AbortController(),on=(t,ev,fn)=>t.addEventListener(ev,fn,{signal:stop.signal});

   document.body.classList.add('exam-mode');
   const bar=el('div',null,'exam-bar'),timer=el('strong',deadline?'':'Sin límite','exam-timer'),progress=el('span',null,'exam-progress'),flags=el('span',null,'exam-flags');
   const submit=el('button','Entregar examen','primary');submit.type='button';
   bar.append(el('span',a.title+(attemptNo>1?' · Recuperatorio '+(attemptNo-1):''),'exam-title'),progress,flags,timer,submit);
   const sheet=el('div',null,'exam-sheet');
   const mark=el('div',null,'exam-watermark');mark.setAttribute('aria-hidden','true');
   // Marca de agua con identidad y hora: los celulares no avisan cuando se saca una captura, así que
   // cualquier captura que circule muestra quién la sacó y cuándo.
   const who=[localStorage.getItem('campus-name'),user.email].filter(Boolean).join(' · ');
   const stampNow=()=>who+' · '+new Date().toLocaleString('es-AR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
   for(let k=0;k<160;k++)mark.append(el('span',stampNow()));
   const restamp=setInterval(()=>{if(!mark.isConnected)return clearInterval(restamp);const t=stampNow();for(const s of mark.children)s.textContent=t},30000);
   const nav=el('nav',null,'exam-nav');nav.setAttribute('aria-label','Preguntas');
   area.replaceChildren(bar,nav,sheet,mark);
   area.classList.add('running');area.scrollIntoView({behavior:'smooth',block:'start'});

   function paintProgress(){
     const done=Object.keys(answers).length;progress.textContent=done+' / '+n+' respondidas';
     nav.querySelectorAll('a').forEach((x,k)=>x.classList.toggle('answered',answers[qOrder[k]]!=null));
   }
   qOrder.forEach((qi,k)=>{
     const q=items[qi];
     const field=answerField(q,{images,order:oOrder[qi],value:answers[qi]??null,legend:(k+1)+'. '+q.prompt,
       onChange:v=>{if(v==null)delete answers[qi];else answers[qi]=v;localStorage.setItem(store,JSON.stringify(answers));paintProgress()}});
     const set=field.node;set.classList.add('exam-q');set.id='q-'+a.id+'-'+k;
     const link=el('a',String(k+1));link.href='#'+set.id;nav.append(link);
     sheet.append(set);
   });
   paintProgress();

   async function send(reason){
     if(sent)return;sent=true;submit.disabled=true;
     const responses=items.map((_,qi)=>answers[qi]??null);
     try{
       const r=await evaluate(db,a.id,responses,localStorage.getItem('campus-name')||user.email||'Estudiante');
       stop.abort();localStorage.removeItem(store);document.body.classList.remove('exam-mode');
       if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
       if(reason)message(reason);
       await finish(r);
     }catch(e){sent=false;submit.disabled=false;message(e.message||'No se pudo entregar. Reintentá.')}
   }
   submit.onclick=()=>{
     const missing=n-Object.keys(answers).length;
     asking=true;const yes=confirm(missing?'Te faltan '+missing+' preguntas. ¿Entregar igual?':'¿Entregar el examen?');setTimeout(()=>{asking=false},600);
     if(yes)send();
   };

   // Temporizador con la hora del servidor (no depende del reloj de la computadora).
   if(deadline){
     let shown=false;
     const tick=()=>{
       if(sent)return;
       // Al retomar un intento la pantalla puede no estar dibujada todavía: se espera sin detener el reloj.
       if(!area.isConnected){if(shown)return;setTimeout(tick,250);return}
       shown=true;
       const left=deadline-(Date.now()+offset);
       setLabel(timer,'⏱ '+clock(left));
       timer.classList.toggle('low',left<300000);timer.classList.toggle('critical',left<60000);
       if(left<=0){send('Se terminó el tiempo: tu examen se entregó automáticamente.');return}
       setTimeout(tick,250);
     };
     tick();
   }

   // Si la pantalla cambia (por ejemplo, el docente sale de la prueba), se liberan los controles.
   // "alive" es falso solo si la pantalla del examen ya se mostró y después se quitó.
   let mounted=false;const alive=()=>{if(area.isConnected)mounted=true;return area.isConnected||!mounted};
   const guard=setInterval(()=>{if(!alive()){clearInterval(guard);stop.abort();document.body.classList.remove('exam-mode')}},1000);

   // ---- Antitrampa ----
   const warn=el('div',null,'exam-alert');warn.setAttribute('role','alert');area.append(warn);
   async function incident(kind,text){
     if(sent||Date.now()-(lastIncident[kind]||0)<1500)return;lastIncident[kind]=Date.now();
     let limit=a.max_incidents;
     if(!local){try{const r=await read(db.rpc('log_exam_event',{aid:a.id,what:kind}));incidents=Math.max(r.incidents||0,incidents+1);limit=r.limit??limit}catch{incidents++}}
     else incidents++;
     setLabel(flags,'⚠ '+incidents+(limit?' / '+limit:''));
     warn.textContent=text+(limit?' Advertencia '+incidents+' de '+limit+'.':' Quedó registrado.');
     warn.classList.remove('show');void warn.offsetWidth;warn.classList.add('show');
     if(limit&&incidents>=limit)send('Se alcanzó el máximo de incidentes: el examen se entregó automáticamente.');
   }
   if(incidents)setLabel(flags,'⚠ '+incidents+(a.max_incidents?' / '+a.max_incidents:''));
   on(document,'visibilitychange',()=>{if(document.hidden)leave('pestaña','Saliste de la pestaña del examen.')});
   on(window,'blur',()=>leave('foco','Cambiaste a otra ventana o aplicación.'));
   on(document,'fullscreenchange',()=>{if(a.require_fullscreen&&!document.fullscreenElement&&!sent){incident('pantalla','Saliste de la pantalla completa.');lock('pantalla','Volvé a pantalla completa','Este examen se rinde en pantalla completa. Tocá «Volver al examen» para continuar.')}});
   for(const ev of ['copy','cut','paste'])on(document,ev,e=>{e.preventDefault();incident('copiar','Copiar y pegar está deshabilitado durante el examen.')});
   on(document,'contextmenu',e=>e.preventDefault());
   on(document,'keydown',e=>{
     const k=e.key.toLowerCase();
     const snip=(e.metaKey||k==='meta'||k==='os')&&(e.shiftKey||k==='shift')&&['s','3','4','5','6'].includes(k);
     if(!snip&&(e.ctrlKey||e.metaKey)&&['c','x','v','p','s','u','a'].includes(k)){e.preventDefault();incident('atajo','Ese atajo de teclado está deshabilitado durante el examen.')}
     if(k==='printscreen'){e.preventDefault();capture(true)}
     // Win+Shift (Recortes) o Cmd+Shift (Mac): se ocultan las preguntas antes de que llegue la captura.
     if((e.metaKey||k==='meta'||k==='os')&&(e.shiftKey||k==='shift')){shot(true);if(['s','3','4','5','6'].includes(k)){e.preventDefault();capture(false)}}
     else if(k==='meta'||k==='os')shot(true);
   });
   on(document,'keyup',e=>{
     const k=e.key.toLowerCase();
     // En Windows la tecla Imprimir pantalla suele llegar solo al soltarse.
     if(k==='printscreen')capture(true);
     if(k==='meta'||k==='os'||k==='shift')setTimeout(()=>shot(false),700);
   });
   // Bloqueo de capturas: lo que se puede hacer desde una página web.
   let guardTimer=null;
   function shot(on){clearTimeout(guardTimer);area.classList.toggle('capture-guard',on);if(on)guardTimer=setTimeout(()=>area.classList.remove('capture-guard'),4000)}
   function capture(wipe){
     shot(true);
     // Reemplaza la imagen copiada al portapapeles por un aviso.
     if(wipe)navigator.clipboard?.writeText?.('Las capturas de pantalla están prohibidas durante el examen.').catch(()=>{});
     incident('captura','Las capturas de pantalla están prohibidas durante el examen y quedan registradas.');
   }
   on(window,'beforeprint',()=>incident('imprimir','Imprimir está deshabilitado durante el examen.'));
   on(window,'beforeunload',e=>{if(!sent){e.preventDefault();e.returnValue=''}});
   on(document,'dragstart',e=>e.preventDefault());

   // ---- Bloqueo de pantalla: las preguntas se ocultan si sale del examen ----
   const lockdown=a.lockdown!==false,maxAway=a.max_away_seconds??null;
   const shield=el('div',null,'exam-shield');shield.hidden=true;shield.setAttribute('role','alertdialog');
   const shieldTitle=el('h3'),shieldText=el('p'),resume=el('button','Volver al examen','primary');resume.type='button';
   shield.append(el('span','🔒','exam-shield-icon'),shieldTitle,shieldText,resume);area.append(shield);
   let awaySince=null,awayTotal=0,awayTimer=null,cause=null,smallLogged=false;
   const desktop=matchMedia('(pointer:fine)').matches&&screen.availWidth>=900;
   const tooSmall=()=>desktop&&a.block_split!==false&&(innerWidth<screen.availWidth*0.85||innerHeight<screen.availHeight*0.7);
   function lock(kind,title,text){
     if(sent||!lockdown&&kind!=='ventana')return;
     if(cause==='ventana'&&kind!=='ventana'&&tooSmall())return; // el aviso de ventana tiene prioridad
     cause=kind;shield.hidden=false;area.classList.add('locked');
     shieldTitle.textContent=title;shieldText.textContent=text;
     resume.hidden=kind==='ventana';
   }
   function unlock(){
     if(tooSmall())return lock('ventana','Agrandá la ventana','Maximizá la ventana del navegador para seguir. No se puede rendir con la pantalla dividida o con otra ventana al lado.');
     shield.hidden=true;area.classList.remove('locked');cause=null;
   }
   resume.onclick=()=>{if(a.require_fullscreen&&!teacher&&!document.fullscreenElement)document.documentElement.requestFullscreen?.().catch(()=>{});unlock()};
   function leave(kind,text){
     if(sent||asking)return;
     if(awaySince==null){
       awaySince=Date.now();
       incident(kind,text);
       if(maxAway!=null){
         const left=Math.max(0,maxAway-awayTotal/1000);
         clearTimeout(awayTimer);
         awayTimer=setTimeout(async()=>{if(!local)await read(db.rpc('log_exam_event',{aid:a.id,what:'fuera:'+Math.round(maxAway-awayTotal/1000)+'s'})).catch(()=>{});send('Estuviste fuera del examen más tiempo del permitido: se entregó automáticamente.')},left*1000);
         if(left===0)send('Saliste del examen: se entregó automáticamente.');
       }
     }
     lock(kind,'El examen está oculto','Saliste del examen. Las preguntas se ocultan mientras estás afuera y la salida quedó registrada para tu docente.');
   }
   function back(){
     if(awaySince==null||sent)return;
     const secs=Math.round((Date.now()-awaySince)/1000);awayTotal+=Date.now()-awaySince;awaySince=null;clearTimeout(awayTimer);
     if(secs>=3&&!local)read(db.rpc('log_exam_event',{aid:a.id,what:'fuera:'+secs+'s'})).catch(()=>{});
     if(maxAway!=null&&awayTotal/1000>maxAway)return send('Estuviste fuera del examen más tiempo del permitido: se entregó automáticamente.');
     shieldText.textContent='Estuviste '+secs+' s fuera del examen'+(maxAway?' (en total '+Math.round(awayTotal/1000)+' de '+maxAway+' s permitidos)':'')+'. Quedó registrado para tu docente.';
     shieldTitle.textContent='Volviste al examen';
   }
   // Además del evento blur, se revisa el foco periódicamente (detecta clics en otra app o en la barra del navegador).
   const focusPoll=setInterval(()=>{
     if(!alive()||sent){clearInterval(focusPoll);return}
     if(!area.isConnected)return;
     if(document.hidden||!document.hasFocus())leave(document.hidden?'pestaña':'foco',document.hidden?'Saliste de la pestaña del examen.':'Cambiaste a otra ventana o aplicación.');
     else back();
     if(tooSmall()){
       if(!smallLogged){smallLogged=true;incident('ventana','La ventana del examen se achicó o se dividió la pantalla.')}
       if(cause!=='ventana')lock('ventana','Agrandá la ventana','Maximizá la ventana del navegador para seguir. No se puede rendir con la pantalla dividida o con otra ventana al lado.');
     }else{smallLogged=false;if(cause==='ventana')unlock()}
   },400);
   on(window,'focus',back);
   // Varias pantallas conectadas (Chrome/Edge lo informan): se avisa y se registra una vez.
   if(screen.isExtended){incident('monitores','Tenés más de una pantalla conectada. Quedó registrado: usá solo esta pantalla.')}
   if(a.require_fullscreen&&!teacher&&!document.fullscreenElement){
     const again=el('button','Volver a pantalla completa');again.type='button';
     again.onclick=()=>document.documentElement.requestFullscreen?.();
     on(document,'fullscreenchange',()=>{again.hidden=!!document.fullscreenElement});
     bar.append(again);
   }
 }
 // Si el intento ya estaba en curso, se retoma directo.
 if(resume&&!teacher)queueMicrotask(()=>start.click());
 return area;
}
