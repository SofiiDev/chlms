// Campana de notificaciones: entregas para corregir (docente) y correcciones recibidas (estudiante).
// Las crea la base de datos con un trigger; acá se muestran y llegan en tiempo real.
import {el,read,relative} from './ui.js';

const icons={submission:'📥',exam:'📝',graded:'✅',reminder:'⏰'};
let channel=null,list=[],bell,panel,badge,db,user,go,emailOn=true;

export async function startNotifications(client,me,navigate){
 stopNotifications();
 db=client;user=me;go=navigate;
 bell=document.querySelector('#bell');if(!bell||!user)return;
 bell.hidden=false;badge=bell.querySelector('.badge')||bell.appendChild(el('span',null,'badge'));
 panel=document.querySelector('#notices')||document.body.appendChild(Object.assign(el('div',null,'notices'),{id:'notices',hidden:true}));
 panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Notificaciones');
 bell.onclick=e=>{e.stopPropagation();panel.hidden=!panel.hidden;if(!panel.hidden)draw()};
 document.addEventListener('click',e=>{if(!panel.hidden&&!panel.contains(e.target))panel.hidden=true});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')panel.hidden=true});
 try{list=await read(db.from('notifications').select('*').eq('user_id',user.id).order('created_at',{ascending:false}).limit(30))}catch{list=[]}
 paintBadge();
 try{const p=await read(db.from('email_prefs').select('enabled').eq('user_id',user.id));emailOn=p[0]?.enabled??true}catch{emailOn=true}
 channel=db.channel('notices-'+user.id).on('postgres_changes',{event:'INSERT',schema:'public',table:'notifications',filter:'user_id=eq.'+user.id},p=>{
   list.unshift(p.new);paintBadge();bell.classList.remove('ring');void bell.offsetWidth;bell.classList.add('ring');
   if(!panel.hidden)draw();
   if(document.hidden&&'Notification' in window&&Notification.permission==='granted')new Notification(p.new.title,{body:p.new.body});
 }).subscribe();
}
export function stopNotifications(){
 if(channel&&db){db.removeChannel(channel);channel=null}
 const b=document.querySelector('#bell');if(b)b.hidden=true;
 const p=document.querySelector('#notices');if(p)p.hidden=true;
}
function paintBadge(){
 const n=list.filter(x=>!x.read_at).length;
 badge.textContent=n>9?'9+':String(n);badge.hidden=!n;
 bell.setAttribute('aria-label',n?n+' notificaciones sin leer':'Notificaciones');
}
async function markAll(){
 const ids=list.filter(x=>!x.read_at).map(x=>x.id);if(!ids.length)return;
 await read(db.from('notifications').update({read_at:new Date().toISOString()}).in('id',ids));
 for(const x of list)x.read_at??=new Date().toISOString();paintBadge();draw();
}
function draw(){
 const head=el('div',null,'notices-head');head.append(el('strong','Notificaciones'));
 const all=el('button','Marcar todo como leído','link-button');all.type='button';all.onclick=()=>markAll();
 head.append(all);
 const items=el('div',null,'notices-list');
 if(!list.length)items.append(el('p','No tenés notificaciones.','muted'));
 for(const n of list){
   const b=el('button',null,'notice-item'+(n.read_at?'':' unread'));b.type='button';
   b.append(el('span',icons[n.kind]||'🔔','notice-icon'),Object.assign(el('span'),{className:'notice-text'}));
   b.lastChild.append(el('strong',n.title),el('small',n.body),el('small',relative(n.created_at),'notice-time'));
   b.onclick=async()=>{
     panel.hidden=true;
     if(!n.read_at){n.read_at=new Date().toISOString();paintBadge();read(db.from('notifications').update({read_at:n.read_at}).eq('id',n.id)).catch(()=>{})}
     go(n);
   };
   items.append(b);
 }
 const foot=el('div',null,'notices-foot');
 if('Notification' in window&&Notification.permission==='default'){
   const ask=el('button','Avisarme también con notificaciones del navegador','link-button');ask.type='button';
   ask.onclick=async()=>{await Notification.requestPermission();draw()};foot.append(ask);
 }
 if(!user.is_anonymous){
   const label=el('label',null,'check email-pref'),box=el('input');box.type='checkbox';box.checked=emailOn;
   box.onchange=async()=>{
     box.disabled=true;
     try{
       const rows=await read(db.from('email_prefs').select('user_id').eq('user_id',user.id));
       await read(rows.length?db.from('email_prefs').update({enabled:box.checked}).eq('user_id',user.id):db.from('email_prefs').insert({enabled:box.checked}));
       emailOn=box.checked;
     }catch{box.checked=emailOn}
     box.disabled=false;
   };
   label.append(box,document.createTextNode(' ✉ Recibir estos avisos también por email'));foot.append(label);
 }
 panel.replaceChildren(head,items,foot);
}
