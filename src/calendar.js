// Calendario del curso: publicaciones programadas, aperturas de unidad, entregas y eventos.
// ctx = {db, user, course, teacher, preview, items, open(id), refresh()}
import {el,box,card,fold,btn,field,form,read,localInput,toIso,dateTime,relative,message} from './ui.js';
import {unitOrder} from './progress.js';
import {labels} from './builders.js';
import {googleLink,downloadIcs} from './ics.js';

const kinds={due:'Entrega',publish:'Publicación',unit:'Apertura de unidad',course:'Evento del curso',personal:'Recordatorio personal'};
const dayKey=d=>{const x=new Date(d);return x.getFullYear()+'-'+(x.getMonth()+1)+'-'+x.getDate()};
let shown=null; // mes visible, se conserva entre renders

async function gather(ctx){
 const {db,course,items,preview}=ctx;
 const stored=await read(db.from('calendar_events').select('*').eq('course_id',course.id).order('starts_at'));
 const events=[];
 for(const a of items){
   if(a.due_at)events.push({type:'due',at:a.due_at,title:a.title,detail:labels[a.kind]+' · '+a.module,activity:a.id});
   if(a.available_at)events.push({type:'publish',at:a.available_at,title:a.title,detail:'Se publica · '+a.module,activity:a.id});
 }
 for(const [unit,at] of Object.entries(course.unit_dates||{}))if(at)events.push({type:'unit',at,title:unit,detail:'Se habilita la unidad'});
 for(const e of [...stored,...(preview?.events||[])])events.push({type:e.private?'personal':'course',at:e.starts_at,title:e.title,detail:e.notes,id:e.id,own:e.author_id===ctx.user.id||!e.author_id});
 return events.sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
}

function chip(ctx,e,long=false){
 const b=el('button',null,'cal-chip '+e.type);b.type='button';
 b.append(el('span',new Date(e.at).toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit'}),'cal-time'),el('span',e.title));
 b.title=kinds[e.type]+': '+e.title;
 if(long)b.append(el('small',kinds[e.type]+(e.detail?' · '+e.detail:'')));
 b.onclick=()=>{if(e.activity)ctx.open(e.activity);else message(kinds[e.type]+': '+e.title+(e.detail?' — '+e.detail:''))};
 return b;
}

// Botones para pasar un evento a Google Calendar o al calendario del iPhone/Outlook (.ics).
function addTo(ctx,e){
 const box=el('div',null,'cal-add');box.setAttribute('role','group');box.setAttribute('aria-label','Agregar «'+e.title+'» a tu calendario');
 const g=el('a','📅 Google','cal-add-link');g.href=googleLink(e,ctx.course);g.target='_blank';g.rel='noopener';g.title='Abrir en Google Calendar';
 const i=btn('⬇ iPhone / Outlook',()=>downloadIcs([e],ctx.course,e.title),'cal-add-link');i.title='Descargar el evento (.ics) para el calendario del iPhone, Mac u Outlook';
 box.append(g,i);return box;
}
function exportCard(ctx,events){
 const future=events.filter(e=>Date.parse(e.at)>=Date.now()-3600000);
 const c=card(el('h3','📅 Llevá la agenda a tu calendario'));c.classList.add('cal-export');
 c.append(el('p',future.length?future.length+(future.length===1?' fecha próxima':' fechas próximas')+' de este curso, con aviso un día antes de cada entrega.':'Todavía no hay fechas próximas para exportar.','muted'));
 if(future.length){
   const row=el('div',null,'cal-export-row');
   row.append(btn('⬇ Descargar todas (.ics)',()=>downloadIcs(future,ctx.course),'primary'));
   c.append(row);
   const how=el('ul',null,'cal-how');
   for(const t of ['iPhone o iPad: abrí el archivo descargado y tocá «Agregar todo».','Google Calendar: en la compu, Configuración → Importar y exportar → elegí el archivo. Para una sola fecha, usá «Google» junto a cada evento.','Outlook o Mac: abrí el archivo con doble clic.'])how.append(el('li',t));
   c.append(fold('Cómo agregarlas',how));
   c.append(el('small','Si después cambian las fechas, volvé a descargarlas: los eventos repetidos se actualizan en vez de duplicarse.','hint'));
 }
 return c;
}

export async function calendarView(ctx){
 const events=await gather(ctx);
 const wrap=box(),now=new Date();
 shown??=new Date(now.getFullYear(),now.getMonth(),1);
 let selected=null;

 // Próximos 14 días
 const soon=events.filter(e=>{const t=Date.parse(e.at);return t>=Date.now()-3600000&&t<=Date.now()+14*86400000});
 const upcoming=card(el('h3','Próximos 14 días'));upcoming.classList.add('cal-upcoming');
 if(!soon.length)upcoming.append(el('p','No hay nada agendado por ahora.','muted'));
 for(const e of soon.slice(0,8)){
   const row=el('div',null,'cal-up-row '+e.type);
   row.append(el('strong',relative(e.at)),chip(ctx,e,true),addTo(ctx,e));upcoming.append(row);
 }

 const legend=el('div',null,'cal-legend');
 for(const [k,t] of Object.entries(kinds))legend.append(el('span',t,'cal-chip '+k));

 const grid=el('div',null,'cal-grid'),title=el('h3'),dayPanel=el('div',null,'cal-day');
 const nav=el('div',null,'cal-nav');
 nav.append(btn('←',()=>{shown=new Date(shown.getFullYear(),shown.getMonth()-1,1);paint()}),title,btn('→',()=>{shown=new Date(shown.getFullYear(),shown.getMonth()+1,1);paint()}),btn('Hoy',()=>{shown=new Date(now.getFullYear(),now.getMonth(),1);selected=dayKey(now);paint()}));
 function paint(){
   title.textContent=shown.toLocaleDateString('es-AR',{month:'long',year:'numeric'});
   grid.replaceChildren(...['lun','mar','mié','jue','vie','sáb','dom'].map(d=>el('span',d,'cal-head')));
   const first=(shown.getDay()+6)%7,days=new Date(shown.getFullYear(),shown.getMonth()+1,0).getDate();
   for(let i=0;i<first;i++)grid.append(el('span',null,'cal-pad'));
   for(let d=1;d<=days;d++){
     const date=new Date(shown.getFullYear(),shown.getMonth(),d),key=dayKey(date);
     const today=key===dayKey(now),list=events.filter(e=>dayKey(e.at)===key);
     const cell=el('button',null,'cal-cell');cell.type='button';
     if(today)cell.classList.add('today');if(key===selected)cell.classList.add('selected');
     cell.setAttribute('aria-label',date.toLocaleDateString('es-AR',{dateStyle:'full'})+(list.length?', '+list.length+' eventos':''));
     cell.append(el('span',String(d),'cal-num'));
     const dots=el('span',null,'cal-dots');
     for(const e of list.slice(0,3))dots.append(el('span',e.title,'cal-mini '+e.type));
     if(list.length>3)dots.append(el('span','+'+(list.length-3)+' más','cal-more'));
     cell.append(dots);
     cell.onclick=()=>{selected=key;paint();showDay(date,list)};
     grid.append(cell);
   }
 }
 function showDay(date,list){
   dayPanel.replaceChildren(el('h4',date.toLocaleDateString('es-AR',{dateStyle:'full'})));
   if(!list.length)dayPanel.append(el('p','Sin eventos.','muted'));
   for(const e of list){
     const row=el('div',null,'cal-day-row');row.append(chip(ctx,e,true),addTo(ctx,e));
     if(e.id&&e.own)row.append(btn('Eliminar',async()=>{
       if(ctx.preview){ctx.preview.events=ctx.preview.events.filter(x=>x.id!==e.id)}
       else await read(ctx.db.from('calendar_events').delete().eq('id',e.id));
       await ctx.refresh();
     },'link-button'));
     dayPanel.append(row);
   }
   dayPanel.append(eventForm(ctx,date));
   dayPanel.animate?.([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:220});
 }
 selected=dayKey(now);paint();showDay(now,events.filter(e=>dayKey(e.at)===selected));
 const month=card(nav,legend,grid,dayPanel);month.classList.add('cal-month');
 const side=el('div',null,'cal-side');side.append(upcoming,exportCard(ctx,events));
 const layout=el('div',null,'cal-layout');layout.append(month,side);
 wrap.append(layout);
 if(ctx.teacher)wrap.append(scheduler(ctx));
 return wrap;
}

function eventForm(ctx,date){
 const at=new Date(date),today=dayKey(at)===dayKey(new Date());
 at.setHours(today?Math.min(23,Math.max(18,new Date().getHours()+1)):18,0,0,0);
 const fields=[field('title',ctx.teacher?'Nuevo evento del curso':'Nuevo recordatorio de estudio','text','',{maxLength:160,placeholder:ctx.teacher?'Clase en vivo, consulta…':'Repasar la unidad 2…'}),
   field('starts_at','Fecha y hora','datetime-local',localInput(at)),field('notes','Notas','textarea','',{required:false,maxLength:2000})];
 if(ctx.teacher)fields.push(field('private','Solo para mí (no lo ve el alumnado)','checkbox',false));
 const f=form('',fields,'Agendar',async v=>{
   const row={course_id:ctx.course.id,title:v.title,notes:v.notes||'',starts_at:toIso(v.starts_at),private:ctx.teacher?!!v.private:true};
   if(ctx.preview)(ctx.preview.events||=[]).push({...row,id:crypto.randomUUID(),author_id:ctx.user.id});
   else await read(ctx.db.from('calendar_events').insert(row));
   shown=new Date(new Date(row.starts_at).getFullYear(),new Date(row.starts_at).getMonth(),1);
   await ctx.refresh();
 });
 f.classList.add('cal-form');return f;
}

/** Panel docente: fechas de apertura por unidad y fechas de cada actividad en un solo lugar. */
function scheduler(ctx){
 const {db,course,items}=ctx,units=[...new Set([...(course.module_order||[]),...unitOrder(course,items)])];
 const unitRows=units.map(u=>field('unit:'+u,u,'datetime-local',localInput(course.unit_dates?.[u]),{required:false}));
 const unitForm=form('Apertura de unidades',[el('p','Una unidad sin fecha se habilita enseguida (o al aprobar la anterior, si el curso es secuencial).','muted'),...unitRows],'Guardar fechas',async v=>{
   const dates={};for(const u of units){const x=toIso(v['unit:'+u]);if(x)dates[u]=x}
   await read(db.from('courses').update({unit_dates:dates}).eq('id',course.id));await ctx.refresh();
 });
 const table=el('div',null,'schedule-table');
 table.append(el('span','Actividad','th'),el('span','Se publica','th'),el('span','Entrega','th'),el('span','','th'));
 for(const a of items){
   const pub=el('input'),due=el('input');pub.type=due.type='datetime-local';
   pub.value=localInput(a.available_at);due.value=localInput(a.due_at);
   pub.setAttribute('aria-label','Publicación de '+a.title);due.setAttribute('aria-label','Entrega de '+a.title);
   due.disabled=a.kind!=='assignment';if(due.disabled)due.title='Solo las tareas tienen fecha de entrega';
   table.append(el('span',a.module+' · '+a.title,'td-title'),pub,due,btn('Guardar',async()=>{
     const row={available_at:toIso(pub.value)};if(a.kind==='assignment')row.due_at=toIso(due.value);
     await read(db.from('activities').update(row).eq('id',a.id));message('Fechas guardadas: '+a.title);await ctx.refresh();
   }));
 }
 return box(el('h2','Programación del curso'),unitForm,fold('Fechas de cada actividad',table,true));
}
