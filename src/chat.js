// Chat privado docente ↔ estudiante, en tiempo real con Supabase Realtime.
// ctx = {db, user, course, teacher, preview, chatWith}
import {el,box,card,read,dateTime,relative,message} from './ui.js';

let channel=null;
export function closeChat(db){if(channel){db.removeChannel(channel);channel=null}}

export async function unreadCount(ctx){
 if(ctx.preview)return 0;
 const rows=await read(ctx.db.from('messages').select('id').eq('course_id',ctx.course.id).is('read_at',null).neq('sender_id',ctx.user.id));
 return rows.length;
}

const time=d=>new Date(d).toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit'});
const day=d=>new Date(d).toLocaleDateString('es-AR',{weekday:'long',day:'numeric',month:'long'});

export async function chatView(ctx){
 const {db,user,course,teacher}=ctx;
 closeChat(db);
 if(ctx.preview)return card(el('h3','Mensajes'),el('p','El chat no está disponible en la vista de alumno: probalo con una cuenta de estudiante real.','muted'));
 const wrap=el('div',null,'chat'+(teacher?' with-list':''));
 const people=el('aside',null,'chat-people'),pane=el('section',null,'chat-pane');
 let roster=[],current=teacher?ctx.chatWith||null:user.id,thread=[],summary=new Map();

 if(teacher){
   roster=await read(db.rpc('course_roster',{cid:course.id}));
   const all=await read(db.from('messages').select('student_id,sender_id,body,created_at,read_at').eq('course_id',course.id).order('created_at',{ascending:false}).limit(1000));
   for(const m of all){
     const s=summary.get(m.student_id)||{last:m,unread:0};
     if(!m.read_at&&m.sender_id!==user.id)s.unread++;
     summary.set(m.student_id,s);
   }
   roster.sort((a,b)=>Date.parse(summary.get(b.student_id)?.last.created_at||0)-Date.parse(summary.get(a.student_id)?.last.created_at||0));
   current??=roster[0]?.student_id||null;
 }
 const nameOf=id=>roster.find(r=>r.student_id===id)?.email||'Estudiante';

 function drawPeople(){
   if(!teacher)return;
   const search=el('input');search.type='search';search.placeholder='Buscar estudiante…';search.setAttribute('aria-label','Buscar estudiante');
   const list=el('div',null,'people-list');
   const fill=()=>{
     list.replaceChildren();
     for(const r of roster.filter(r=>r.email.toLowerCase().includes(search.value.toLowerCase()))){
       const s=summary.get(r.student_id),b=el('button',null,'person');b.type='button';
       if(r.student_id===current)b.setAttribute('aria-current','true');
       b.append(el('strong',r.email),el('small',s?(s.last.sender_id===user.id?'Vos: ':'')+s.last.body.slice(0,60):'Sin mensajes todavía'));
       if(s?.unread)b.append(el('span',String(s.unread),'badge'));
       b.onclick=()=>{current=r.student_id;ctx.chatWith=current;load()};
       list.append(b);
     }
     if(!roster.length)list.append(el('p','Todavía no hay estudiantes inscriptos.','muted'));
   };
   search.oninput=fill;fill();
   people.replaceChildren(el('h3','Estudiantes'),search,list);
 }

 const log=el('div',null,'chat-log');log.setAttribute('aria-live','polite');log.setAttribute('role','log');
 const composer=el('form',null,'chat-compose'),input=el('textarea');
 input.placeholder='Escribí un mensaje…';input.maxLength=4000;input.rows=1;input.setAttribute('aria-label','Mensaje');
 const send=el('button','Enviar','primary');send.type='submit';
 composer.append(input,send);
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();composer.requestSubmit()}};
 input.oninput=()=>{input.style.height='auto';input.style.height=Math.min(input.scrollHeight,160)+'px'};
 composer.onsubmit=async e=>{
   e.preventDefault();const body=input.value.trim();if(!body||!current)return;
   send.disabled=true;
   try{
     const row=await read(db.from('messages').insert({course_id:course.id,student_id:current,body}).select('*').single());
     input.value='';input.style.height='auto';add(row);
   }catch(err){message(err.message||'No se pudo enviar.')}
   finally{send.disabled=false;input.focus()}
 };

 function bubble(m,animate){
   const mine=m.sender_id===user.id,b=el('div',null,'bubble '+(mine?'mine':'theirs'));
   b.append(el('p',m.body),el('small',time(m.created_at)+(mine&&m.read_at?' · visto':'')));
   if(animate)b.classList.add('arrive');
   return b;
 }
 let lastDay='';
 function drawLog(){
   log.replaceChildren();lastDay='';
   if(!thread.length)log.append(el('p',teacher?'Escribile para empezar la conversación.':'¿Tenés una duda? Escribile a tu docente: solo lo ve esa persona.','chat-empty'));
   for(const m of thread){
     const d=day(m.created_at);if(d!==lastDay){log.append(el('span',d,'chat-day'));lastDay=d}
     log.append(bubble(m,false));
   }
   log.scrollTop=log.scrollHeight;
 }
 function add(m){
   if(thread.some(x=>x.id===m.id))return;
   thread.push(m);log.querySelector('.chat-empty')?.remove();
   const d=day(m.created_at);if(d!==lastDay){log.append(el('span',d,'chat-day'));lastDay=d}
   log.append(bubble(m,true));log.scrollTo({top:log.scrollHeight,behavior:'smooth'});
 }
 async function markRead(){
   await read(db.from('messages').update({read_at:new Date().toISOString()}).eq('course_id',course.id).eq('student_id',current).neq('sender_id',user.id).is('read_at',null));
   const s=summary.get(current);if(s)s.unread=0;
   // Actualiza el contador de la pestaña Mensajes.
   const left=teacher?[...summary.values()].reduce((n,x)=>n+x.unread,0):0;
   const badge=document.querySelector('.tabs .badge');
   if(badge){if(left)badge.textContent=String(left);else badge.remove()}
 }
 async function load(){
   drawPeople();
   if(!current){pane.replaceChildren(el('p','Elegí un estudiante para ver la conversación.','muted'));return}
   const title=el('div',null,'chat-title');
   title.append(el('strong',teacher?nameOf(current):'Docente del curso'),el('small',teacher?'Conversación privada':'Mensajes privados con tu docente'));
   pane.replaceChildren(title,log,composer);
   thread=await read(db.from('messages').select('*').eq('course_id',course.id).eq('student_id',current).order('created_at').limit(500));
   drawLog();await markRead();drawPeople();
 }

 channel=db.channel('chat-'+course.id).on('postgres_changes',{event:'INSERT',schema:'public',table:'messages',filter:'course_id=eq.'+course.id},payload=>{
   const m=payload.new;
   if(m.student_id===current){add(m);if(m.sender_id!==user.id)markRead()}
   else if(teacher){const s=summary.get(m.student_id)||{unread:0};s.last=m;s.unread++;summary.set(m.student_id,s);drawPeople()}
 }).subscribe();

 if(teacher)wrap.append(people);
 wrap.append(pane);
 await load();
 return wrap;
}
