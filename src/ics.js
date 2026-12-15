// Pasar fechas de la agenda a otros calendarios: enlace de Google Calendar y archivo .ics
// (Calendario del iPhone/Mac, Outlook y también Google, importándolo).
const pad=n=>String(n).padStart(2,'0');
const utc=d=>{d=new Date(d);return d.getUTCFullYear()+pad(d.getUTCMonth()+1)+pad(d.getUTCDate())+'T'+pad(d.getUTCHours())+pad(d.getUTCMinutes())+pad(d.getUTCSeconds())+'Z'};
// Las entregas terminan a la hora límite (bloque de 30 min antes); el resto dura una hora desde su inicio.
function span(e){
 const t=Date.parse(e.at);
 return e.type==='due'?[t-30*60000,t]:[t,t+60*60000];
}
const PREFIX={due:'Entrega: ',publish:'Se publica: ',unit:'Abre la unidad: ',course:'',personal:''};
const summary=(e,course)=>PREFIX[e.type]+e.title+' · '+course.title;
const details=(e,course)=>[e.detail,'Curso: '+course.title,location.origin+'/campus/'].filter(Boolean).join('\n');

/** Enlace que abre Google Calendar con el evento listo para guardar. */
export function googleLink(e,course){
 const [a,b]=span(e);
 const p=new URLSearchParams({action:'TEMPLATE',text:summary(e,course),dates:utc(a)+'/'+utc(b),details:details(e,course)});
 return 'https://calendar.google.com/calendar/render?'+p;
}

// Texto iCalendar (RFC 5545): escapes y líneas de hasta 75 octetos.
const esc=s=>String(s??'').replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n');
function fold(line){
 const bytes=new TextEncoder().encode(line);if(bytes.length<=75)return line;
 const out=[];let cur='',len=0;
 for(const ch of line){const n=new TextEncoder().encode(ch).length;if(len+n>(out.length?74:75)){out.push(cur);cur='';len=0}cur+=ch;len+=n}
 out.push(cur);return out.join('\r\n ');
}
async function uid(e,course){
 const raw=course.id+'|'+e.type+'|'+(e.activity||e.id||e.title)+'|'+e.at;
 const h=await crypto.subtle.digest('SHA-1',new TextEncoder().encode(raw));
 return [...new Uint8Array(h)].slice(0,12).map(b=>b.toString(16).padStart(2,'0')).join('')+'@cheap-lms';
}
export async function icsText(events,course){
 const now=utc(Date.now()),lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Cheap LMS//Agenda//ES','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:'+esc(course.title)];
 for(const e of events){
   const [a,b]=span(e);
   lines.push('BEGIN:VEVENT','UID:'+await uid(e,course),'DTSTAMP:'+now,'DTSTART:'+utc(a),'DTEND:'+utc(b),'SUMMARY:'+esc(summary(e,course)),'DESCRIPTION:'+esc(details(e,course)));
   // Aviso un día antes de cada entrega y una hora antes del resto.
   lines.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+esc(summary(e,course)),'TRIGGER:'+(e.type==='due'?'-P1D':'-PT1H'),'END:VALARM','END:VEVENT');
 }
 lines.push('END:VCALENDAR');
 return lines.map(fold).join('\r\n')+'\r\n';
}
const slug=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'').toLowerCase().slice(0,60)||'agenda';
/** Descarga un .ics: en iPhone/iPad se abre «Agregar al calendario»; en la compu se importa con doble clic. */
export async function downloadIcs(events,course,name){
 const blob=new Blob([await icsText(events,course)],{type:'text/calendar;charset=utf-8'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=slug(name||course.title)+'.ics';
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}
